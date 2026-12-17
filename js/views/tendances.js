// Tendances à court, moyen et long terme : scores, poids, balance, portions par famille.

import { profilActif, profils, donnees, paramsActifs } from '../etat.js';
import { evolution, indicateursProfil, tendancePoids, portionsMoyennes, resumePeriode } from '../scoring.js';
import { courbes, barres } from '../charts.js';
import { FAMILLES } from '../data/referentiels.js';
import { esc, today, rangeDays, fmtNum, round } from '../util.js';
import { delta, pastille, vide } from './commun.js';

const COUL = { global: 'var(--ink)', equilibre: 'var(--f-legumes)', variete: 'var(--f-fruits)', regularite: 'var(--f-laitiers)', qualite: 'var(--f-plats)', balance: 'var(--f-proteines)' };
let horizon = 30;
let visibles = new Set(['global']);

export function rendre(el, app) {
  const p = profilActif();
  if (!p) { el.innerHTML = vide('Aucun profil', 'Crée un profil pour voir tes tendances.'); return; }
  const P = paramsActifs(); const fin = today(); const idx = donnees(p);
  const evo = evolution(idx, fin, horizon, P);
  const jours = rangeDays(fin, horizon);
  const ind = indicateursProfil(p);
  const series = [{ id: 'global', nom: 'Score global' }, ...ind].filter(i => visibles.has(i.id)).map(i => ({
    nom: i.nom, couleur: COUL[i.id], epaisseur: i.id === 'global' ? 2.5 : 1.8, aire: i.id === 'global' && visibles.size === 1,
    points: evo.actuel.jours.map(j => ({ x: j.date, y: j[i.id] })), relier: horizon > 30 ? 4 : 2,
  }));
  const tp = p.type === 'adulte_poids' ? tendancePoids(idx, fin, horizon) : null;
  const pm = portionsMoyennes(idx, fin, horizon, P);
  const cat = p.type === 'enfant' ? 'enfant' : 'adulte';
  const reperes = { legumes: P.equilibre.fl_cible[cat] / 2, fruits: P.equilibre.fl_cible[cat] / 2, feculents: P.equilibre.feculents_cible };
  const maxP = Math.max(3, ...Object.values(pm));

  el.innerHTML = `<section class="vue">
    <div class="vue-titre"><div style="display:grid;gap:2px"><span class="label">${esc(p.nom)}</span><h1>Tendances</h1></div>
      <div class="segments" role="group" aria-label="Horizon">${[[7, '7 jours'], [30, '30 jours'], [90, '90 jours']].map(([n, l]) => `<button type="button" data-h="${n}" aria-pressed="${horizon === n}">${l}</button>`).join('')}</div></div>
    <p class="discret petit">${horizon === 7 ? 'Court terme' : horizon === 30 ? 'Moyen terme' : 'Long terme'} : ${evo.actuel.joursSaisis} jour${evo.actuel.joursSaisis > 1 ? 's' : ''} renseigné${evo.actuel.joursSaisis > 1 ? 's' : ''} sur ${horizon}. Les évolutions comparent aux ${horizon} jours précédents.</p>

    <div class="carte">
      <div class="carte-titre"><h2>Évolution des scores</h2><div class="puces">${[{ id: 'global', nom: 'Global' }, ...ind].map(i => `<button type="button" class="puce" data-serie="${i.id}" aria-pressed="${visibles.has(i.id)}"><span style="display:inline-block;width:10px;height:3px;background:${COUL[i.id]};vertical-align:middle;margin-right:6px;border-radius:2px"></span>${esc(i.nom)}</button>`).join('')}</div></div>
      ${evo.actuel.joursSaisis ? courbes(series, { jours }) : '<p class="discret">Pas encore de données sur cette période.</p>'}
      <div class="tableau-wrap"><table><thead><tr><th>Indicateur</th><th class="num">${horizon} j</th><th class="num">Avant</th><th class="num">Évolution</th></tr></thead><tbody>
        ${[{ id: 'global', nom: 'Score global' }, ...ind].map(i => `<tr><td>${esc(i.nom)}</td><td class="num">${fmtNum(evo.actuel.moyennes[i.id])}</td><td class="num">${fmtNum(evo.precedent.moyennes[i.id])}</td><td class="num">${delta(evo.delta[i.id]) || '–'}</td></tr>`).join('')}
      </tbody></table></div>
    </div>

    <div class="grille-2">
      <div class="carte">
        <div class="carte-titre"><h2>Portions moyennes par jour</h2><span class="petit discret">jours renseignés</span></div>
        ${Object.keys(pm).length ? barres(FAMILLES.filter(f => pm[f.id] || reperes[f.id]).map(f => ({ nom: f.nom, valeur: pm[f.id] || 0, max: maxP, couleur: `var(--f-${f.couleur})`, texte: fmtNum(pm[f.id] || 0, 1), repere: reperes[f.id] }))) : '<p class="discret">Pas encore de données.</p>'}
        <p class="petit discret">Le trait vertical marque un repère indicatif (fruits, légumes, féculents).</p>
      </div>
      ${tp ? `<div class="carte">
        <div class="carte-titre"><h2>Poids</h2>${tp.pente != null ? `<span class="petit"><b class="num">${tp.pente > 0 ? '+' : ''}${fmtNum(tp.pente, 2)} kg</b> par semaine</span>` : ''}</div>
        ${tp.points.length ? courbes([{ nom: 'Poids', couleur: 'var(--accent)', points: tp.points.map(x => ({ x: x.date, y: x.poids_kg })), points_visibles: true, relier: 60 }],
          { jours, ymin: Math.floor(Math.min(...tp.points.map(x => x.poids_kg)) - 1), ymax: Math.ceil(Math.max(...tp.points.map(x => x.poids_kg)) + 1), unite: '', hauteur: 180,
            graduations: (() => { const a = Math.floor(Math.min(...tp.points.map(x => x.poids_kg)) - 1), b = Math.ceil(Math.max(...tp.points.map(x => x.poids_kg)) + 1); return [a, round((a + b) / 2, 1), b]; })() })
          : '<p class="discret">Aucune pesée sur cette période.</p>'}
        <p class="petit discret">Une pesée par semaine, à la même heure, suffit pour lire la tendance.</p>
      </div>` : ''}
      ${p.type === 'adulte_poids' ? blocBalance(evo, jours, P, p) : ''}
    </div>

    ${profils().length > 1 ? `<div class="carte">
      <div class="carte-titre"><h2>La famille cette semaine</h2><span class="petit discret">sans comparaison : chacun son objectif</span></div>
      <ul class="liste-simple">${profils().map(x => { const r = resumePeriode(donnees(x), fin, 7, P); return `<li><span class="rangee">${pastille(x)} ${esc(x.nom)}</span><span class="petit discret">${r.joursSaisis} jour${r.joursSaisis > 1 ? 's' : ''} renseigné${r.joursSaisis > 1 ? 's' : ''} · score moyen <b class="num" style="color:var(--ink)">${fmtNum(r.moyennes.global)}</b></span></li>`; }).join('')}</ul>
    </div>` : ''}
  </section>`;

  el.querySelectorAll('[data-h]').forEach(b => b.addEventListener('click', () => { horizon = Number(b.dataset.h); app.rerendre(); }));
  el.querySelectorAll('[data-serie]').forEach(b => b.addEventListener('click', () => {
    const k = b.dataset.serie; if (visibles.has(k) && visibles.size > 1) visibles.delete(k); else visibles.add(k); app.rerendre();
  }));
}

function blocBalance(evo, jours, P, p) {
  const pts = evo.actuel.jours.map(j => ({ x: j.date, y: j.balanceInfo ? Math.max(-40, Math.min(40, j.balanceInfo.ecart)) : null }));
  if (!pts.some(x => x.y != null)) return `<div class="carte"><h2>Balance</h2><p class="discret petit">Pas assez de journées complètes pour l’instant.</p></div>`;
  const zone = P.balance.zone_ideale[p.objectif] || P.balance.zone_ideale.maintenir;
  return `<div class="carte">
    <div class="carte-titre"><h2>Balance lissée sur 7 jours</h2><span class="petit discret">écart apports / dépense, en %</span></div>
    ${courbes([{ nom: 'Écart', couleur: 'var(--f-proteines)', points: pts, relier: 3 }], { jours, ymin: -40, ymax: 40, unite: ' %', hauteur: 180, graduations: [-40, -20, 0, 20, 40], bande: zone })}
    <p class="petit discret">La bande colorée correspond à la zone visée par ton objectif. Ce sont des estimations : la courbe du poids reste la référence.</p>
  </div>`;
}
