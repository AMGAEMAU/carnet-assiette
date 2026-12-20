// Carte « Nutriments » : détail des macronutriments, fibres et sel face aux repères ANSES.
// Sert pour la journée (écran Aujourd'hui, bilan du jour) et pour une période (bilan de la semaine ou du mois).

import { esc, fmtNum, fmtDate } from '../util.js';

const ETAT_TEXTE = { ok: 'dans le repère', sous: 'en dessous', dessus: 'au-dessus' };

/**
 * n : résultat de nutrimentsJour (mode jour) ou de nutrimentsPeriode (mode période).
 * enCours : journée pas terminée (un minimum non atteint s'affiche « à compléter »).
 */
export function carteNutriments(n, { titre = 'Nutriments du jour', periode = false, enCours = false } = {}) {
  if (!n) return '';
  const f1Base = v => v >= 10 ? fmtNum(v) : fmtNum(v, 1);
  const cible = (l, f1) => l.min != null && l.max != null ? `${f1(l.min)} à ${f1(l.max)} g`
    : l.max != null ? `max. ${f1(l.max)} g` : l.min != null ? `min. ${f1(l.min)} g` : '';
  const etiquette = l => {
    if (l.etat === 'sous' && enCours) return '<span class="etiquette">à compléter</span>';
    return `<span class="etiquette ${l.etat === 'ok' ? 'verte' : 'orange'}">${ETAT_TEXTE[l.etat]}</span>`;
  };
  const couleur = e => e === 'dessus' ? 'var(--warn)' : e === 'ok' ? 'var(--good)' : 'var(--ink-2)';
  const ligne = l => {
    // près d'une borne, une décimale évite d'afficher « 31 g · max. 31 g » pour un léger dépassement
    const pres = [l.min, l.max].some(b => b != null && Math.abs(l.valeur - b) < 1);
    const f1 = v => pres ? fmtNum(v, 1) : f1Base(v);
    const haut = Math.max((l.max ?? l.min * 1.4) * 1.25, l.valeur * 1.05, 1);
    const pc = v => Math.min(100, v / haut * 100);
    const debut = pc(l.min ?? 0); const fin = pc(l.max ?? haut);
    const jours = periode && l.parJour?.length > 1 ? `<div class="nutri-jours" aria-label="Dans le repère ${l.joursOk} jour${l.joursOk > 1 ? 's' : ''} sur ${l.parJour.length}">
        ${l.parJour.map(j => `<span class="nutri-jour nutri-${j.etat}" title="${esc(fmtDate(j.date))} : ${f1(j.valeur)} g, ${ETAT_TEXTE[j.etat]}"></span>`).join('')}
        <span class="petit discret">${l.joursOk}/${l.parJour.length} j dans le repère</span></div>` : '';
    return `<div class="nutri-ligne ${l.sous ? 'nutri-sous' : ''}">
      <div class="nutri-tete"><span class="nutri-nom">${esc(l.nom)}</span><span class="num">${periode ? '<span class="discret petit">moy. </span>' : ''}<b>${f1(l.valeur)} g</b> <span class="discret petit">· ${cible(l, f1)}</span></span>${etiquette(l)}</div>
      <div class="nutri-piste" role="img" aria-label="${esc(l.nom)} : ${f1(l.valeur)} grammes, repère ${cible(l, f1)}">
        <span class="nutri-zone" style="left:${debut.toFixed(2)}%;width:${(fin - debut).toFixed(2)}%"></span>
        <span class="nutri-barre" style="width:${pc(l.valeur).toFixed(2)}%;background:${couleur(l.etat)}"></span>
      </div>${jours}</div>`;
  };
  const r = n.repartition; const rp = n.reperes;
  const pourcent = (id, nom) => { const v = r[id]; const [a, b] = rp[id]; const ok = v >= a && v <= b;
    return `<span class="nutri-part"><b class="num">${Math.round(v)} %</b> ${nom} <span class="discret">(${a}–${b} %)</span>${ok ? '' : ' <span class="nutri-alerte" title="hors de la fourchette">•</span>'}</span>`; };
  const ref = `≈\u00a0${fmtNum(Math.round(n.reference / 10) * 10)} kcal (${n.selonObjectif ? 'le milieu de ta zone visée' : 'ton maintien'})`;
  const base = periode
    ? `Moyenne par jour sur ${n.nbJours} journée${n.nbJours > 1 ? 's' : ''} ${n.joursComplets ? `complète${n.nbJours > 1 ? 's' : ''}` : `renseignée${n.nbJours > 1 ? 's' : ''} (aucune journée complète : moyenne sous-estimée)`}. Repères calculés pour une journée à ${ref}.`
    : `La bande claire marque le repère, calculé pour une journée à ${ref} : il suit ton objectif.${enCours ? ' Journée en cours : les minimums se complètent au fil des repas.' : ''}`;
  return `<div class="carte nutriments">
    <div class="carte-titre"><h2>${esc(titre)}</h2><span class="petit discret">repères ANSES</span></div>
    ${r ? `<div class="nutri-repartition"><span class="petit discret">Part de l’énergie${periode ? ' (moyenne)' : ''}</span>${pourcent('proteines', 'protéines')}${pourcent('glucides', 'glucides')}${pourcent('lipides', 'lipides')}</div>` : ''}
    <div class="nutri-liste">${n.lignes.map(ligne).join('')}</div>
    <p class="petit discret">${base}</p>
    <p class="petit discret">${Math.round(n.partExacte)} % des calories viennent de produits aux valeurs exactes (scannés ou choisis dans la liste) ; le reste est estimé d’après la composition moyenne des familles d’aliments.</p>
  </div>`;
}

/** Lignes de texte pour la synthèse copiée et les requêtes IA. */
export function texteNutriments(n, periode = false) {
  if (!n) return [];
  const g = v => v == null ? '' : v >= 10 ? fmtNum(v) : fmtNum(v, 1);
  const L = [periode ? `Nutriments (moyenne par jour sur ${n.nbJours} journée(s) ${n.joursComplets ? 'complète(s)' : 'renseignée(s)'}, repères ANSES pour ≈ ${fmtNum(Math.round(n.reference / 10) * 10)} kcal) :` : `Nutriments (repères ANSES pour ≈ ${fmtNum(Math.round(n.reference / 10) * 10)} kcal) :`];
  if (n.repartition) L.push(`- Part de l’énergie : protéines ${Math.round(n.repartition.proteines)} % (${n.reperes.proteines.join('–')} %), glucides ${Math.round(n.repartition.glucides)} % (${n.reperes.glucides.join('–')} %), lipides ${Math.round(n.repartition.lipides)} % (${n.reperes.lipides.join('–')} %)`);
  n.lignes.forEach(l => {
    const c = l.min != null && l.max != null ? `${g(l.min)}–${g(l.max)} g` : l.max != null ? `max ${g(l.max)} g` : `min ${g(l.min)} g`;
    L.push(`- ${l.nom} : ${g(l.valeur)} g, repère ${c} : ${ETAT_TEXTE[l.etat]}${periode && l.parJour?.length > 1 ? ` (jours conformes : ${l.joursOk}/${l.parJour.length})` : ''}`);
  });
  L.push(`- Part des calories aux valeurs exactes : ${Math.round(n.partExacte)} %`);
  return L;
}
