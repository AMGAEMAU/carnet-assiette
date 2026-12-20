// Tableau de bord du jour : score, assiette, mot du coach, suggestions, journal des repas.

import * as store from '../store.js';
import { profilActif, donnees, paramsActifs, saisiesDuJour, dernierePesee } from '../etat.js';
import { scoresJour, evolution, indicateursProfil, itemLibelle, itemFamille, zoneBalance, tendancePoids, energieJour, jaugeEnergieVisible, nutrimentsJour } from '../scoring.js';
import { motDuCoach, bilanAssiette, suggestions, couleurFamille } from '../coach.js';
import { anneau, assiette } from '../charts.js';
import { FAMILLES, MOMENT, ACTIVITE } from '../data/referentiels.js';
import { esc, today, addDays, fmtDate, daysBetween, round, toast, fmtNum } from '../util.js';
import { delta, dialogueActivite, dialoguePesee, confirmer, vide } from './commun.js';
import { photo } from '../sync.js';
import { exemplesPresents } from '../data/exemple.js';

export function rendre(el, app) {
  const p = profilActif();
  if (!p) { el.innerHTML = vide('Aucun profil', 'Crée un profil pour commencer.', '<a class="btn btn-primaire" href="#profils">Créer un profil</a>'); return; }
  const P = paramsActifs();
  const date = app.ctx.date;
  const idx = donnees(p);
  const j = scoresJour(idx, date, P);
  const evo = evolution(idx, date, 7, P);
  const ind = indicateursProfil(p);
  const coach = motDuCoach(p, j, evo);
  const ba = bilanAssiette(p, j.stats, P);
  const sugg = date === today() ? suggestions(p, j.stats, P) : [];
  const saisies = saisiesDuJour(p.id, date);
  const acts = store.all('activites').filter(a => a.profil_id === p.id && a.date === date);
  const pesee = store.all('pesees').find(x => x.profil_id === p.id && x.date === date);
  const dp = dernierePesee(p.id);
  const rappelPesee = p.type === 'adulte_poids' && date === today() && (!dp || daysBetween(dp.date, today()) >= 7);
  const pistes = store.all('pistes').filter(x => x.profil_id === p.id && x.statut === 'adoptee').slice(0, 3);
  const estAuj = date === today();

  el.innerHTML = `<section class="vue">
    <div class="vue-titre">
      <div style="display:grid;gap:2px"><span class="label">${esc(p.nom)}</span><h1>${estAuj ? 'Aujourd’hui' : esc(fmtDate(date))}</h1></div>
      <div class="rangee">
        <button class="btn btn-icone" type="button" id="j-prec" aria-label="Jour précédent">‹</button>
        <input type="date" id="j-date" value="${date}" max="${today()}" aria-label="Choisir le jour" style="width:auto">
        <button class="btn btn-icone" type="button" id="j-suiv" aria-label="Jour suivant" ${estAuj ? 'disabled' : ''}>›</button>
      </div>
    </div>
    ${exemplesPresents() ? `<div class="bandeau attention"><div class="contenu"><b>Données d’exemple</b><span class="petit">Ces profils et repas sont fictifs. Supprime-les depuis les réglages quand tu commences pour de vrai.</span></div><a class="btn btn-petit" href="#reglages">Réglages</a></div>` : ''}
    ${rappelPesee ? `<div class="bandeau"><div class="contenu"><b>Pesée de la semaine</b><span class="petit">${dp ? `Dernière pesée il y a ${daysBetween(dp.date, today())} jours.` : 'Aucune pesée enregistrée.'} Une mesure par semaine suffit pour suivre la tendance.</span></div><button class="btn btn-petit btn-primaire" type="button" data-pesee>Noter mon poids</button></div>` : ''}
    <div class="grille-2">
      <div class="pile">
        ${jaugeEnergieVisible(p) ? blocEnergie(p, idx, date, estAuj) : ''}
        ${jaugeEnergieVisible(p) ? blocNutriments(idx, date, estAuj) : ''}
        <div class="carte">
          <div class="score-tete">
            ${anneau(j.global, { libelle: 'Score du jour' })}
            <div style="display:grid;gap:6px;min-width:0">
              <span class="label">Score du jour</span>
              <p>${j.global == null ? 'Pas encore de saisie ce jour-là.' : `Moyenne sur 7 jours : <b class="num">${fmtNum(evo.actuel.moyennes.global)}</b> ${delta(evo.delta.global, { unite: ' pts' })}`}</p>
              <p class="petit discret">${evo.actuel.joursSaisis} jour${evo.actuel.joursSaisis > 1 ? 's' : ''} renseigné${evo.actuel.joursSaisis > 1 ? 's' : ''} sur 7</p>
            </div>
          </div>
          <div class="indicateurs">${ind.map(i => `<div class="indicateur" title="${esc(i.aide)}">
            <span class="label">${esc(i.nom)}</span>
            <span class="val">${j[i.id] == null ? '–' : j[i.id]}${delta(evo.delta[i.id])}</span>
            <span class="jauge"><span style="width:${j[i.id] || 0}%"></span></span>
            <span class="petit discret">7 j : ${fmtNum(evo.actuel.moyennes[i.id])}</span></div>`).join('')}</div>
        </div>

        <div class="carte">
          <div class="carte-titre"><h2>Repas du jour</h2><a class="btn btn-petit btn-primaire" href="#ajouter">Ajouter</a></div>
          ${saisies.length ? `<div class="journal">${saisies.map(s => `<div class="repas">
              <span class="heure">${esc(s.heure || '')}</span>
              <div style="min-width:0"><span class="moment">${esc(MOMENT[s.moment]?.nom || 'Repas')}</span>
                <ul>${(s.items || []).map(it => { const f = itemFamille(it); return `<li>${f ? `<span class="pastille-fam" style="background:${couleurFamille(f)}"></span>` : '<span class="pastille-fam" style="background:var(--f-laitiers);opacity:.4"></span>'}${esc(itemLibelle(it))}</li>`; }).join('')}</ul>
                ${s.contexte?.note ? `<p class="petit discret" style="margin-top:4px">« ${esc(s.contexte.note)} »</p>` : ''}
              </div>
              <div class="repas-actions">
                ${s.photo?.id ? `<img class="vignette" data-photo="${s.id}" alt="Photo du repas">` : ''}
                <button class="btn btn-discret btn-icone" type="button" data-modifier="${s.id}" aria-label="Modifier ce repas" title="Modifier"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/></svg></button>
                <button class="btn btn-discret btn-icone btn-danger" type="button" data-supprimer="${s.id}" aria-label="Supprimer ce repas" title="Supprimer"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
              </div></div>`).join('')}</div>`
            : `<p class="discret">Rien de saisi${estAuj ? ' pour l’instant' : ' ce jour-là'}. Une saisie rapide prend une dizaine de secondes.</p>`}
          <div class="separe rangee" style="justify-content:space-between">
            <div class="petit discret" style="min-width:0">${acts.length ? acts.map(a => `${a.duree_min ? esc(ACTIVITE[a.type]?.nom || 'Activité') + ' ' + a.duree_min + ' min' : ''}${a.duree_min && a.pas ? ', ' : ''}${a.pas ? fmtNum(a.pas) + ' pas' : ''}`).join(' · ') : 'Aucune activité saisie : estimation à partir de ton activité habituelle.'}${pesee ? ` · Poids : ${fmtNum(pesee.poids_kg, 1)} kg` : ''}</div>
            <div class="rangee"><button class="btn btn-petit" type="button" data-activite>+ Activité</button>${p.type === 'adulte_poids' ? '<button class="btn btn-petit" type="button" data-pesee>+ Poids</button>' : ''}</div>
          </div>
        </div>
      </div>

      <div class="pile">
        <div class="carte">
          <div class="carte-titre"><h2>Assiette du jour</h2><span class="petit discret">en portions</span></div>
          <div class="assiette-bloc">
            ${assiette(j.stats.portions)}
            <div class="legende">${FAMILLES.filter(f => j.stats.portions[f.id]).map(f => `<div><i style="background:var(--f-${f.couleur})"></i><span>${esc(f.nom)}</span><span class="num discret">${fmtNum(j.stats.portions[f.id], 1)}</span></div>`).join('') || '<p class="discret petit">Les familles d’aliments apparaîtront ici au fil des saisies.</p>'}</div>
          </div>
          ${j.stats.nbSaisies ? `<div class="couvert separe">
            ${ba.couvert.length ? `<div><span class="label">Déjà bien couvert</span><ul>${ba.couvert.map(c => `<li class="ok">${esc(c.nom)}</li>`).join('')}</ul></div>` : ''}
            ${ba.manque.length ? `<div><span class="label">À ajouter</span><ul>${ba.manque.map(c => `<li class="manque">${esc(c.nom)} <span class="petit discret num">${fmtNum(c.val, 1)} / ${c.cible} portions</span></li>`).join('')}</ul></div>` : ''}
          </div>` : ''}
        </div>

        <div class="carte">
          <div class="coach"><span class="label">Le mot du coach</span><h3>${esc(coach.titre)}</h3><p>${esc(coach.texte)}</p></div>
          ${sugg.length ? `<div class="separe" style="display:grid;gap:6px"><span class="label">Pour la suite de la journée</span><ul class="suggestions">${sugg.map(s => `<li>${esc(s)}</li>`).join('')}</ul></div>` : ''}
          ${pistes.length ? `<div class="separe" style="display:grid;gap:6px"><span class="label">Mes pistes en cours</span><ul class="suggestions">${pistes.map(x => `<li>${esc(x.titre)}</li>`).join('')}</ul></div>` : ''}
        </div>

        ${p.type === 'adulte_poids' ? blocBalance(p, idx, j, date) : ''}
      </div>
    </div>
  </section>`;

  const allerA = d => { app.ctx.date = d > today() ? today() : d; app.rerendre(); };
  el.querySelector('#j-prec').addEventListener('click', () => allerA(addDays(date, -1)));
  el.querySelector('#j-suiv').addEventListener('click', () => allerA(addDays(date, 1)));
  el.querySelector('#j-date').addEventListener('change', e => e.target.value && allerA(e.target.value));
  el.querySelectorAll('[data-pesee]').forEach(b => b.addEventListener('click', () => dialoguePesee(p, date)));
  el.querySelector('[data-activite]').addEventListener('click', () => dialogueActivite(p, date));
  el.querySelectorAll('[data-modifier]').forEach(b => b.addEventListener('click', () => app.naviguer('ajouter', { modifier: b.dataset.modifier })));
  el.querySelectorAll('[data-supprimer]').forEach(b => b.addEventListener('click', async () => {
    const s = store.get('saisies', b.dataset.supprimer);
    const ok = await confirmer({ titre: 'Supprimer ce repas ?', texte: `${MOMENT[s.moment]?.nom || 'Repas'} de ${s.heure || ''} sera retiré du journal.`, bouton: 'Supprimer' });
    if (!ok) return;
    await store.remove('saisies', s.id);
    toast('Repas supprimé', { action: 'Annuler', onAction: () => store.put('saisies', { ...s, deleted_at: null }) });
  }));
  el.querySelectorAll('img[data-photo]').forEach(async img => {
    const b = await photo(store.get('saisies', img.dataset.photo));
    if (b) img.src = URL.createObjectURL(b); else img.remove();
  });
}

function blocBalance(p, idx, j, date) {
  const bi = j.balanceInfo; const z = zoneBalance(bi?.ecart);
  const tp = tendancePoids(idx, date, 30);
  const pos = bi ? Math.max(0, Math.min(100, (bi.ecart + 40) / 80 * 100)) : null;
  return `<div class="carte">
    <div class="carte-titre"><h2>Balance sur 7 jours</h2>${z ? `<span class="etiquette ${['equilibre', 'leger_deficit'].includes(z.id) ? 'verte' : 'orange'}">${esc(z.nom)}</span>` : ''}</div>
    ${bi ? `<div style="display:grid;gap:4px"><div class="balance-jauge" role="img" aria-label="Écart apports dépense : ${round(bi.ecart)} %"><span class="curseur" style="left:${pos}%"></span></div>
      <div class="balance-graduations"><span>apports plus bas</span><span>équilibre</span><span>apports plus hauts</span></div></div>
      <p class="petit discret">Calculé sur ${bi.jours} journée${bi.jours > 1 ? 's' : ''} complète${bi.jours > 1 ? 's' : ''} : les estimations « à la main » donnent une tendance, pas une mesure exacte.</p>`
      : `<p class="discret petit">La balance apparaît après ${paramsActifs().balance.jours_min} journées complètes (les trois repas principaux saisis, ou deux repas principaux et un en-cas)${!p.taille_cm || !p.annee_naissance ? ', et nécessite ta taille et ton année de naissance dans ton profil' : ''}.</p>`}
    ${tp.pente != null ? `<p class="petit">Poids sur 30 jours : <b class="num">${tp.pente > 0 ? '+' : ''}${fmtNum(tp.pente, 2)} kg</b> par semaine en moyenne.</p>` : ''}
  </div>`;
}

const CAT_ENERGIE = [
  { id: 'base', nom: 'Aliments à privilégier', couleur: 'var(--f-legumes)' },
  { id: 'gras', nom: 'Matières grasses ajoutées', couleur: 'var(--f-gras)' },
  { id: 'moderer', nom: 'Sucré, salé, tout prêt', couleur: 'var(--f-sucre)' },
  { id: 'boissons', nom: 'Boissons sucrées, alcool', couleur: 'var(--f-plats)' },
];

function blocEnergie(p, idx, date, estAuj) {
  const e = energieJour(idx, date, paramsActifs());
  if (!e) {
    return `<div class="carte"><div class="carte-titre"><h2>Énergie du jour</h2></div>
      <p class="petit discret">Pour estimer ce que tu dépenses dans la journée, l’appli a besoin de ta taille, de ton année de naissance et d’un poids noté.</p>
      <div class="rangee"><a class="btn btn-petit" href="#profils">Compléter mon profil</a>${p.type === 'adulte_poids' ? '<button class="btn btn-petit" type="button" data-pesee>Noter mon poids</button>' : ''}</div></div>`;
  }
  const { apports, maintien, cat, zone } = e;
  const echelle = Math.max(maintien * 1.3, apports * 1.05);
  const pc = v => (v / echelle * 100).toFixed(2);
  const r = v => Math.round(v / 10) * 10;
  const ecart = apports - maintien;
  const moderer = cat.moderer + cat.boissons;
  let message;
  if (!e.nbSaisies) message = `Rien de saisi pour l’instant. Le repère de maintien est estimé à ≈ ${fmtNum(r(maintien))} kcal pour la journée.`;
  else if (e.complet && apports < maintien * 0.6) message = 'Tes apports semblent bas pour une journée complète. Manger à sa faim aide à éviter les fringales : un vrai repas complet est un bon choix.';
  else if (Math.abs(ecart) <= maintien * 0.05) message = 'Tu es au niveau du maintien : de quoi stabiliser ton poids.';
  else if (ecart < 0) message = `Marge estimée avant le repère de maintien : ≈ ${fmtNum(r(-ecart))} kcal${estAuj ? ' pour la suite de la journée' : ''}.`;
  else message = `Au-dessus du repère de maintien d’environ ${fmtNum(r(ecart))} kcal. Une journée isolée pèse peu : c’est la moyenne sur plusieurs jours qui fait évoluer le poids.`;
  return `<div class="carte energie">
    <div class="carte-titre"><h2>Énergie du jour</h2><span class="petit discret">estimation</span></div>
    <p><b class="energie-valeur num">${fmtNum(r(apports))}</b> kcal <span class="discret">sur un repère de maintien ≈ ${fmtNum(r(maintien))} kcal</span></p>
    <div class="energie-jauge" role="img" aria-label="${fmtNum(r(apports))} kilocalories consommées pour un repère de maintien d’environ ${fmtNum(r(maintien))}">
      ${zone ? `<span class="energie-zone" style="left:${pc(zone[0])}%;width:${(zone[1] - zone[0]) / echelle * 100}%" title="Zone visée pour ton objectif"></span>` : ''}
      <span class="energie-segments">${CAT_ENERGIE.filter(c => cat[c.id] > 0.5).map(c => `<span style="width:${pc(cat[c.id])}%;background:${c.couleur}" title="${esc(c.nom)} : ${fmtNum(r(cat[c.id]))} kcal"></span>`).join('')}</span>
      <span class="energie-repere" style="left:${pc(maintien)}%"></span>
    </div>
    <div class="energie-graduations"><span>0</span><span style="left:${pc(maintien)}%">maintien</span></div>
    ${e.nbSaisies ? `<div class="legende energie-legende">${CAT_ENERGIE.filter(c => cat[c.id] > 0.5).map(c => `<div><i style="background:${c.couleur}"></i><span>${esc(c.nom)}</span><span class="num discret">${fmtNum(r(cat[c.id]))} kcal</span></div>`).join('')}</div>` : ''}
    <p class="petit">${esc(message)}</p>
    ${zone ? `<p class="petit discret">Zone visée pour ton objectif : ≈ ${fmtNum(r(zone[0]))} à ${fmtNum(r(zone[1]))} kcal (bande claire).</p>` : ''}
    ${e.nbSaisies && apports > 0 && moderer / apports > 0.3 ? `<p class="petit discret">${Math.round(moderer / apports * 100)} % de tes calories du jour viennent de produits à modérer : elles comptent autant pour le poids, mais rassasient moins.</p>` : ''}
    <p class="petit discret">${e.source === 'estimation' ? 'Dépense estimée d’après ton activité habituelle ; ajoute une activité pour l’affiner.' : 'Dépense estimée avec les activités saisies.'}</p>
  </div>`;
}

function blocNutriments(idx, date, estAuj) {
  const n = nutrimentsJour(idx, date, paramsActifs());
  if (!n || !n.nbSaisies) return '';
  const f1Base = v => v >= 10 ? fmtNum(v) : fmtNum(v, 1);
  const cible = (l, f1 = f1Base) => l.min != null && l.max != null ? `${f1(l.min)} à ${f1(l.max)} g`
    : l.max != null ? `max. ${f1(l.max)} g` : l.min != null ? `min. ${f1(l.min)} g` : '';
  const etiquette = l => {
    if (l.etat === 'dessus') return '<span class="etiquette orange">au-dessus</span>';
    if (l.etat === 'sous') return estAuj && !n.complet ? '<span class="etiquette">à compléter</span>' : '<span class="etiquette orange">en dessous</span>';
    return '<span class="etiquette verte">dans le repère</span>';
  };
  const ligne = l => {
    // près d'une borne, une décimale évite d'afficher « 31 g · max. 31 g » pour un léger dépassement
    const pres = [l.min, l.max].some(b => b != null && Math.abs(l.valeur - b) < 1);
    const f1 = v => pres ? fmtNum(v, 1) : f1Base(v);
    const haut = Math.max((l.max ?? l.min * 1.4) * 1.25, l.valeur * 1.05, 1);
    const pc = v => Math.min(100, v / haut * 100).toFixed(2);
    const debut = l.min ?? 0; const fin = l.max ?? haut;
    const couleur = l.etat === 'dessus' ? 'var(--warn)' : l.etat === 'ok' ? 'var(--good)' : 'var(--ink-2)';
    return `<div class="nutri-ligne ${l.sous ? 'nutri-sous' : ''}">
      <div class="nutri-tete"><span class="nutri-nom">${esc(l.nom)}</span><span class="num"><b>${f1(l.valeur)} g</b> <span class="discret petit">· ${cible(l, f1)}</span></span>${etiquette(l)}</div>
      <div class="nutri-piste" role="img" aria-label="${esc(l.nom)} : ${f1(l.valeur)} grammes, repère ${cible(l, f1)}">
        <span class="nutri-zone" style="left:${pc(debut)}%;width:${(pc(fin) - pc(debut)).toFixed(2)}%"></span>
        <span class="nutri-barre" style="width:${pc(l.valeur)}%;background:${couleur}"></span>
      </div></div>`;
  };
  const r = n.repartition; const rp = n.reperes;
  const pourcent = (id, nom) => { const v = r[id]; const [a, b] = rp[id]; const ok = v >= a && v <= b;
    return `<span class="nutri-part"><b class="num">${Math.round(v)} %</b> ${nom} <span class="discret">(${a}–${b} %)</span>${ok ? '' : ' <span class="nutri-alerte">•</span>'}</span>`; };
  return `<div class="carte nutriments">
    <div class="carte-titre"><h2>Nutriments du jour</h2><span class="petit discret">repères ANSES</span></div>
    ${r ? `<div class="nutri-repartition"><span class="petit discret">Part de l’énergie</span>${pourcent('proteines', 'protéines')}${pourcent('glucides', 'glucides')}${pourcent('lipides', 'lipides')}</div>` : ''}
    <div class="nutri-liste">${n.lignes.map(ligne).join('')}</div>
    <p class="petit discret">La bande claire marque le repère, calculé pour une journée à ≈\u00a0${fmtNum(Math.round(n.reference / 10) * 10)} kcal (${n.selonObjectif ? 'le milieu de ta zone visée' : 'ton maintien'}) : il suit ton objectif.${estAuj && !n.complet ? ' Journée en cours : les minimums se complètent au fil des repas.' : ''}</p>
    <p class="petit discret">${Math.round(n.partExacte)} % des calories viennent de produits aux valeurs exactes (scannés ou choisis dans la liste) ; le reste est estimé d’après la composition moyenne des familles d’aliments.</p>
  </div>`;
}
