// Bilans journalier, hebdomadaire, mensuel : vue synthétique, puis rapport détaillé à la demande.

import { profilActif, donnees, paramsActifs } from '../etat.js';
import { bilan, bornes } from '../bilans.js';
import { zoneBalance, itemLibelle } from '../scoring.js';
import { anneau, barres, courbes } from '../charts.js';
import { FAMILLES, FAMILLE, CONTEXTE } from '../data/referentiels.js';
import { esc, today, addDays, fmtNum, fmtDate, rangeDays, copier, parseDate, dateStr } from '../util.js';
import { delta, vide } from './commun.js';
import { carteNutriments, texteNutriments } from './nutriments.js';

let type = 'semaine';
let dateRef = null;

function nutrimentsAffichables(b) { return b.nutriments && (b.type !== 'jour' || b.nutriments.nbSaisies); }

export function texteBilan(b) {
  const L = [b.titre, `Profil : ${b.profil.nom}`, `Jours renseignés : ${b.joursSaisis} sur ${b.joursPeriode}`, `Score global : ${fmtNum(b.global)} (période précédente : ${fmtNum(b.globalAvant)})`];
  b.indicateurs.forEach(i => L.push(`- ${i.nom} : ${fmtNum(i.valeur)}${i.delta != null ? ` (${i.delta >= 0 ? '+' : ''}${Math.round(i.delta)})` : ''}`));
  if (b.pointFort) L.push(`Point fort : ${b.pointFort.nom.toLowerCase()}`);
  if (b.pointAttention) L.push(`Point d’attention : ${b.pointAttention.nom.toLowerCase()}`);
  if (b.energie?.ecart_lisse != null) L.push(`Balance lissée : ${zoneBalance(b.energie.ecart_lisse)?.nom.toLowerCase()} (${Math.round(b.energie.ecart_lisse)} %)`);
  if (b.poids?.pente != null) L.push(`Poids : ${b.poids.pente > 0 ? '+' : ''}${fmtNum(b.poids.pente, 2)} kg par semaine`);
  if (nutrimentsAffichables(b)) L.push(...texteNutriments(b.nutriments, b.type !== 'jour'));
  return L.join('\n');
}

export function rendre(el, app) {
  const p = profilActif();
  if (!p) { el.innerHTML = vide('Aucun profil', 'Crée un profil pour consulter tes bilans.'); return; }
  dateRef = dateRef || today();
  const b = bilan(donnees(p), type, dateRef, paramsActifs());
  const pas = { jour: 1, semaine: 7 }[type];
  const decaler = s => type === 'mois' ? (() => { const d = parseDate(dateRef); d.setDate(1); d.setMonth(d.getMonth() + s); return dateStr(d); })() : addDays(dateRef, s * pas);
  const maxP = Math.max(3, ...Object.values(b.portions));

  el.innerHTML = `<section class="vue">
    <div class="vue-titre"><div style="display:grid;gap:2px"><span class="label">${esc(p.nom)}</span><h1>Bilans</h1></div>
      <div class="segments" role="group" aria-label="Type de bilan">${[['jour', 'Jour'], ['semaine', 'Semaine'], ['mois', 'Mois']].map(([k, n]) => `<button type="button" data-type="${k}" aria-pressed="${type === k}">${n}</button>`).join('')}</div></div>
    <div class="rangee"><button class="btn btn-icone" type="button" id="b-prec" aria-label="Période précédente">‹</button><h2 style="flex:1;min-width:0">${esc(b.titre)}</h2><button class="btn btn-icone" type="button" id="b-suiv" aria-label="Période suivante" ${b.fin >= today() ? 'disabled' : ''}>›</button></div>

    ${b.joursSaisis ? `
    <div class="carte">
      <div class="score-tete">${anneau(b.global, { libelle: 'Score moyen' })}
        <div style="display:grid;gap:6px;min-width:0"><span class="label">Synthèse</span>
          <p>Score moyen <b class="num">${fmtNum(b.global)}</b> ${delta(b.global != null && b.globalAvant != null ? b.global - b.globalAvant : null, { unite: ' pts' })} sur ${b.joursSaisis} jour${b.joursSaisis > 1 ? 's' : ''} renseigné${b.joursSaisis > 1 ? 's' : ''}${type !== 'jour' ? ' sur ' + b.joursPeriode : ''}.</p>
          ${b.pointFort ? `<p>Point fort : <b>${esc(b.pointFort.nom.toLowerCase())}</b>${b.pointAttention && b.pointAttention.id !== b.pointFort.id ? ` · à travailler : <b>${esc(b.pointAttention.nom.toLowerCase())}</b>` : ''}.</p>` : ''}
        </div></div>
      <div class="indicateurs">${b.indicateurs.map(i => `<div class="indicateur"><span class="label">${esc(i.nom)}</span><span class="val">${fmtNum(i.valeur)}${delta(i.delta)}</span><span class="jauge"><span style="width:${i.valeur || 0}%"></span></span></div>`).join('')}</div>
      <div class="rangee no-print">
        <button class="btn btn-petit" type="button" id="b-copier">Copier la synthèse</button>
        <button class="btn btn-petit btn-primaire" type="button" id="b-ia">Préparer une requête IA sur ce bilan</button>
      </div>
    </div>

    ${nutrimentsAffichables(b) ? carteNutriments(b.nutriments, {
      titre: type === 'jour' ? 'Nutriments du jour' : `Nutriments, moyenne ${type === 'semaine' ? 'de la semaine' : 'du mois'}`,
      periode: type !== 'jour', enCours: type === 'jour' && b.fin === today() && !b.nutriments.complet }) : ''}

    <details class="repli carte" ${type === 'jour' && !nutrimentsAffichables(b) ? 'open' : ''}><summary>Rapport détaillé</summary><div>
      ${type !== 'jour' ? `<div style="display:grid;gap:8px"><h3>Score jour par jour</h3>${courbes([{ nom: 'Score global', couleur: 'var(--ink)', points: b.jours.map(j => ({ x: j.date, y: j.global })), aire: true, points_visibles: type === 'semaine' }], { jours: rangeDays(b.finEffective, b.jours.length), hauteur: 160 })}
        <p class="petit discret">${b.meilleur ? `Meilleure journée : ${esc(fmtDate(b.meilleur.date))} (${b.meilleur.global}).` : ''} ${b.aRevoir ? `Journée la plus basse : ${esc(fmtDate(b.aRevoir.date))} (${b.aRevoir.global}).` : ''}</p></div>` : ''}
      <div style="display:grid;gap:8px"><h3>Portions moyennes par jour</h3>${barres(FAMILLES.filter(f => b.portions[f.id]).map(f => ({ nom: f.nom, valeur: b.portions[f.id], max: maxP, couleur: `var(--f-${f.couleur})`, texte: fmtNum(b.portions[f.id], 1) })))}</div>
      <div class="champs">
        <div class="indicateur"><span class="label">Repas principaux / jour</span><span class="val">${fmtNum(b.repas.principaux_moy, 1)}</span></div>
        <div class="indicateur"><span class="label">En-cas / jour</span><span class="val">${fmtNum(b.repas.encas_moy, 1)}</span></div>
        <div class="indicateur"><span class="label">Eau / jour</span><span class="val">${fmtNum((b.boissons.eau_ml_moy || 0) / 1000, 1)} L</span></div>
        <div class="indicateur"><span class="label">Boissons sucrées / jour</span><span class="val">${fmtNum(b.boissons.sucree_ml_moy)} ml</span></div>
        ${b.boissons.verres_alcool_total ? `<div class="indicateur"><span class="label">Verres d’alcool</span><span class="val">${b.boissons.verres_alcool_total}</span></div>` : ''}
      </div>
      ${b.energie ? `<div style="display:grid;gap:6px"><h3>Balance</h3>
        <p>${b.energie.ecart_lisse != null ? `Tendance : <b>${esc(zoneBalance(b.energie.ecart_lisse).nom.toLowerCase())}</b> (écart lissé ${fmtNum(b.energie.ecart_lisse)} %).` : 'Pas assez de journées complètes pour estimer la balance.'}</p>
        <p class="petit discret">Estimations sur les journées complètes : apports ≈ ${fmtNum(b.energie.apports_moy)} kcal, dépense ≈ ${fmtNum(b.energie.depense_moy)} kcal par jour. Ces chiffres servent à lire une tendance, pas à fixer un objectif.</p>
        ${b.poids?.pente != null ? `<p>Poids : <b class="num">${b.poids.pente > 0 ? '+' : ''}${fmtNum(b.poids.pente, 2)} kg</b> par semaine (de ${fmtNum(b.poids.debut, 1)} à ${fmtNum(b.poids.fin, 1)} kg).</p>` : ''}</div>` : ''}
      ${b.contexte ? `<div style="display:grid;gap:6px"><h3>Contexte des repas</h3><p class="petit discret">${b.contexte.saisies} repas avec un contexte renseigné.</p>
        <ul class="suggestions">
          ${b.contexte.faim_moy != null ? `<li>Faim moyenne avant de manger : ${esc(CONTEXTE.faim[Math.round(b.contexte.faim_moy)].toLowerCase())}</li>` : ''}
          ${b.contexte.situations.length ? `<li>Situations : ${b.contexte.situations.map(([k, n]) => `${esc(k.toLowerCase())} (${n})`).join(', ')}</li>` : ''}
          ${b.contexte.humeurs.length ? `<li>Humeurs : ${b.contexte.humeurs.map(([k, n]) => `${esc(k.toLowerCase())} (${n})`).join(', ')}</li>` : ''}
          ${b.contexte.apres.length ? `<li>Après le repas : ${b.contexte.apres.map(([k, n]) => `${esc(k.toLowerCase())} (${n})`).join(', ')}</li>` : ''}
        </ul></div>` : ''}
    </div></details>`
    : `<div class="carte"><p class="discret">Aucune saisie sur cette période.</p></div>`}
  </section>`;

  el.querySelectorAll('[data-type]').forEach(x => x.addEventListener('click', () => { type = x.dataset.type; app.rerendre(); }));
  el.querySelector('#b-prec').addEventListener('click', () => { dateRef = decaler(-1); app.rerendre(); });
  el.querySelector('#b-suiv').addEventListener('click', () => { const d = decaler(1); dateRef = d > today() ? today() : d; app.rerendre(); });
  el.querySelector('#b-copier')?.addEventListener('click', () => copier(texteBilan(b)));
  el.querySelector('#b-ia')?.addEventListener('click', () => {
    const { debut } = bornes(type, dateRef);
    app.naviguer('ia', { requete: { type: 'rapport', debut, fin: b.finEffective, extrait: texteBilan(b) } });
  });
}
