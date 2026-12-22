// Moteur de scores. Fonctions pures : elles reçoivent les données et les paramètres,
// ne lisent ni la base ni le serveur. Elles fonctionnent donc à l'identique quel que soit l'hébergement.

import { FAMILLE, BOISSON, CONTENANT, TAILLE, ACTIVITE, INTENSITE, NIVEAU_ACTIVITE, MOMENT, NUTRI_FAMILLE, NUTRI_BOISSON } from './data/referentiels.js';
import { addDays, daysBetween, rangeDays, avg, sum, clamp, median, minutes, age } from './util.js';

/** Paramètres de l'algorithme, version initiale. Toute version suivante a la même forme. */
export const PARAMS_DEFAUT = {
  version: 'algo-1',
  description: 'Paramètres initiaux',
  poids: { equilibre: 0.3, variete: 0.2, regularite: 0.2, qualite: 0.3, balance: 0.25 },
  equilibre: {
    fl_cible: { adulte: 5, enfant: 5 },
    feculents_cible: 2,
    laitiers_cible: { adulte: 2, enfant: 3 },
    moderer_tolere: { adulte: 1.5, enfant: 1 },
    gras_tolere: 3,
    points: { fl: 40, proteines: 20, feculents: 15, laitiers: 10, moderer: 15 },
  },
  variete: { fenetre_jours: 7, familles_cible: 7, aliments_cible: 18, points: { familles: 40, aliments: 40, jours_fl: 20 } },
  regularite: { points: { principaux: 50, encas: 20, horaires: 30 }, encas_tolere: 2, tolerance_min: 60, historique_jours: 14 },
  qualite: {
    nutriscore: { a: 100, b: 80, c: 60, d: 40, e: 20 },
    nova: { 1: 100, 2: 85, 3: 60, 4: 30 },
    penalite_250ml_sucre: 8, penalite_verre_alcool: 8, bonus_eau: 5, eau_cible_ml: 1000,
  },
  // Repères ANSES pour l'adulte (2016) ; sel : repère OMS repris par le PNNS.
  nutriments: {
    proteines: { pct: [10, 20] },
    glucides: { pct: [40, 55] },
    lipides: { pct: [35, 40] },
    sucres: { max_g: 100 },
    ags: { pct_max: 12 },
    fibres: { min_g: 30 },
    sel: { max_g: 5 },
  },
  balance: {
    facteur_vie_courante: 1.3,
    // Les estimations à la main oublient souvent les matières grasses de cuisson et les sauces.
    majoration_saisie_rapide: 1.15,
    pas_offerts: 4000, kcal_par_pas_kg: 0.0005,
    lissage_jours: 7, jours_min: 3,
    zone_ideale: { perdre: [-15, -5], maintenir: [-5, 5], prendre: [5, 12] },
    seuil_tres_bas: -25,
    pente: 4,
  },
};

export const INDICATEURS = [
  { id: 'equilibre', nom: 'Équilibre', aide: 'Répartition des familles d’aliments sur la journée' },
  { id: 'variete', nom: 'Variété', aide: 'Diversité des aliments sur 7 jours' },
  { id: 'regularite', nom: 'Régularité', aide: 'Repas principaux, en-cas, horaires stables' },
  { id: 'qualite', nom: 'Qualité', aide: 'Nutri-Score, transformation des produits, boissons' },
  { id: 'balance', nom: 'Balance', aide: 'Apports estimés face à la dépense estimée, lissés sur 7 jours' },
];

const estEnfant = p => p.type === 'enfant';
const avecBalance = p => p.type === 'adulte_poids';

// ---------- Index des données d'un profil ----------
/** Regroupe par date les saisies, activités et pesées d'un profil (à reconstruire à chaque rendu). */
export function indexer(profil, { saisies, activites, pesees }) {
  const parDate = (rows) => { const m = new Map(); for (const r of rows) { if (r.profil_id !== profil.id) continue; if (!m.has(r.date)) m.set(r.date, []); m.get(r.date).push(r); } return m; };
  return {
    profil,
    saisies: parDate(saisies.filter(s => s.items?.length)), // une photo pas encore complétée ne compte pas
    activites: parDate(activites),
    pesees: pesees.filter(p => p.profil_id === profil.id).sort((a, b) => a.date.localeCompare(b.date)),
    memo: new Map(),
  };
}

// ---------- Mesure d'un élément ----------
export function itemGrammes(it) {
  if (it.type === 'aliment') return it.grammes || 0;
  if (it.type === 'famille') {
    const f = FAMILLE[it.famille]; if (!f) return 0;
    if (it.mesure === 'g') return it.grammes || 0;
    if (it.mesure === 'piece') return (it.g_piece || f.g) * (it.nb || 1);
    return f.g * (it.nb || 1) * (TAILLE[it.taille || 'normal']?.mult || 1);
  }
  return 0;
}
export function itemMl(it) { return it.type === 'boisson' ? (CONTENANT[it.contenant]?.ml || 200) * (it.nb || 1) : 0; }
export function itemKcal(it) {
  if (it.type === 'aliment') return (it.aliment?.kcal_100 ?? FAMILLE[it.aliment?.famille]?.kcal ?? 0) * itemGrammes(it) / 100;
  if (it.type === 'famille') return (FAMILLE[it.famille]?.kcal || 0) * itemGrammes(it) / 100;
  if (it.type === 'boisson') return (BOISSON[it.boisson]?.kcal || 0) * itemMl(it) / 100;
  return 0;
}
export const NUTRIMENTS = [
  { id: 'proteines', nom: 'Protéines', champ: 'proteines_100', kcal_g: 4 },
  { id: 'glucides', nom: 'Glucides', champ: 'glucides_100', kcal_g: 4 },
  { id: 'sucres', nom: 'dont sucres', champ: 'sucres_100', sous: true },
  { id: 'lipides', nom: 'Lipides', champ: 'lipides_100', kcal_g: 9 },
  { id: 'ags', nom: 'dont acides gras saturés', champ: 'ags_100', sous: true, kcal_g: 9 },
  { id: 'fibres', nom: 'Fibres', champ: 'fibres_100' },
  { id: 'sel', nom: 'Sel', champ: 'sel_100' },
];

/** Nutriments d'un élément, en grammes. exact = valeurs du produit lui-même, sinon moyenne de sa famille. */
export function itemNutriments(it) {
  const out = { exact: false };
  if (it.type === 'boisson') {
    const ref = NUTRI_BOISSON[it.boisson]; const ml = itemMl(it);
    for (const n of NUTRIMENTS) out[n.id] = ref ? (ref[n.id] || 0) * ml / 100 : 0;
    out.exact = true;
    return out;
  }
  const fam = itemFamille(it); const ref = NUTRI_FAMILLE[fam] || {}; const g = itemGrammes(it);
  const a = it.type === 'aliment' ? it.aliment || {} : {};
  for (const n of NUTRIMENTS) out[n.id] = (a[n.champ] ?? ref[n.id] ?? 0) * g / 100;
  out.exact = it.type === 'aliment' && a.proteines_100 != null && a.glucides_100 != null && a.lipides_100 != null;
  return out;
}

export function itemFamille(it) { return it.type === 'aliment' ? it.aliment?.famille : it.type === 'famille' ? it.famille : null; }
/** Nombre de portions de référence de la famille. */
export function itemPortions(it) { const f = FAMILLE[itemFamille(it)]; return f ? itemGrammes(it) / f.g : 0; }
export function itemQualite(it, P) {
  const f = FAMILLE[itemFamille(it)]; if (!f) return null;
  if (it.type === 'aliment') {
    const notes = [];
    if (it.aliment?.nutriscore && P.qualite.nutriscore[it.aliment.nutriscore] != null) notes.push(P.qualite.nutriscore[it.aliment.nutriscore]);
    if (it.aliment?.nova && P.qualite.nova[it.aliment.nova] != null) notes.push(P.qualite.nova[it.aliment.nova]);
    return notes.length ? avg(notes) : f.qualite;
  }
  return f.qualite;
}
export function itemLibelle(it) {
  if (it.type === 'aliment') return `${it.aliment?.nom || 'Aliment'} · ${Math.round(it.grammes)} g`;
  if (it.type === 'famille') {
    const f = FAMILLE[it.famille]; const t = TAILLE[it.taille || 'normal'];
    const base = it.libelle ? `${it.libelle} (${f?.nom.toLowerCase()})` : f?.nom || it.famille;
    if (it.mesure === 'g') return `${base} · ${Math.round(it.grammes || 0)} g`;
    if (it.mesure === 'piece') { const n = it.nb || 1; return `${base} · ${n} pièce${n > 1 ? 's' : ''} de ${Math.round(it.g_piece || 0)} g`; }
    return `${base} · ${it.nb > 1 ? it.nb + ' × ' : ''}${f?.unite}${t && t.id !== 'normal' ? ', ' + t.nom.toLowerCase() : ''}`;
  }
  if (it.type === 'boisson') { const b = BOISSON[it.boisson]; const c = CONTENANT[it.contenant]; return `${b?.nom || 'Boisson'} · ${it.nb > 1 ? it.nb + ' × ' : ''}${(c?.nom || '').toLowerCase()}`; }
  return '';
}

/**
 * Catégorie d'énergie d'un élément, pour la jauge du jour.
 * base : aliments à privilégier ; gras : matières grasses ajoutées ;
 * moderer : produits sucrés, salés, plats tout prêts, produits notés D ou E ; boissons : sucrées et alcool.
 */
export function categorieEnergie(it) {
  if (it.type === 'boisson') return ['sucree', 'alcool'].includes(BOISSON[it.boisson]?.categorie) ? 'boissons' : 'base';
  if (it.type === 'aliment' && ['d', 'e'].includes(it.aliment?.nutriscore)) return 'moderer';
  const g = FAMILLE[itemFamille(it)]?.groupe;
  return g === 'moderer' ? 'moderer' : g === 'gras' ? 'gras' : 'base';
}

/** La jauge d'énergie s'affiche pour les adultes avec objectif de poids, ou sur demande ; jamais pour un enfant. */
export function jaugeEnergieVisible(p) { return p.type !== 'enfant' && (p.jauge_energie ?? p.type === 'adulte_poids'); }

/** Énergie du jour face au repère de maintien (dépense estimée de la journée). */
export function energieJour(idx, date, P = PARAMS_DEFAUT) {
  const s = statsJour(idx, date, P);
  if (!s.depense) return null;
  const maintien = s.depense.total;
  const z = P.balance.zone_ideale[idx.profil.objectif];
  return {
    apports: s.kcal, cat: s.kcalCat, maintien, source: s.depense.source, complet: s.complet, nbSaisies: s.nbSaisies,
    zone: idx.profil.objectif && idx.profil.objectif !== 'maintenir' && z ? [maintien * (1 + z[0] / 100), maintien * (1 + z[1] / 100)] : null,
  };
}

// ---------- Poids et dépense ----------
export function poidsAu(idx, date) {
  const avant = idx.pesees.filter(p => p.date <= date);
  if (avant.length) return avant[avant.length - 1].poids_kg;
  return idx.pesees[0]?.poids_kg ?? idx.profil.poids_ref ?? null;
}

export function depense(idx, date, P) {
  const p = idx.profil; const poids = poidsAu(idx, date);
  if (!poids || !p.taille_cm || !p.annee_naissance) return null;
  const a = age(p.annee_naissance, new Date(date));
  const sexe = p.sexe === 'h' ? 5 : p.sexe === 'f' ? -161 : -78;
  const metabolisme = 10 * poids + 6.25 * p.taille_cm - 5 * a + sexe;
  const acts = idx.activites.get(date) || [];
  if (!acts.length) {
    const f = NIVEAU_ACTIVITE[p.activite_habituelle || 'moderee']?.facteur || 1.55;
    return { metabolisme, total: metabolisme * f, source: 'estimation' };
  }
  let sport = 0, pas = 0;
  for (const ac of acts) {
    if (ac.pas) pas += ac.pas;
    if (ac.duree_min) { const met = (ACTIVITE[ac.type]?.met || 4) * (INTENSITE[ac.intensite || 'moderee']?.mult || 1); sport += Math.max(0, met - 1) * poids * ac.duree_min / 60; }
  }
  const pasKcal = Math.max(0, pas - P.balance.pas_offerts) * P.balance.kcal_par_pas_kg * poids;
  return { metabolisme, total: metabolisme * P.balance.facteur_vie_courante + sport + pasKcal, source: 'saisie', sport, pas };
}

// ---------- Statistiques d'une journée ----------
export function statsJour(idx, date, P) {
  const cle = 's' + date; if (idx.memo.has(cle)) return idx.memo.get(cle);
  const saisies = idx.saisies.get(date) || [];
  const s = {
    date, nbSaisies: saisies.length, moments: {}, portions: {}, groupes: { fl: 0, feculents: 0, proteines: 0, laitiers: 0, gras: 0, moderer: 0 },
    aliments: new Set(), familles: new Set(), boissons: { eau: 0, sucree: 0, alcool: 0, edulcoree: 0, verres_alcool: 0 },
    kcal: 0, kcalCat: { base: 0, gras: 0, moderer: 0, boissons: 0 }, kcalExact: 0,
    nutri: { proteines: 0, glucides: 0, sucres: 0, lipides: 0, ags: 0, fibres: 0, sel: 0 }, qualites: [], principauxAvecProteines: 0, principaux: 0, encas: 0, contextes: [],
  };
  for (const sa of saisies) {
    const m = sa.moment || 'encas';
    (s.moments[m] ||= []).push(sa.heure);
    if (m === 'encas') s.encas++;
    let proteines = false;
    for (const it of sa.items || []) {
      const kBrut = itemKcal(it);
      // l'IA compte à part les matières grasses visibles : pas de majoration pour ses propositions
      const k = kBrut * (it.type === 'famille' && it.source !== 'ia' ? (P.balance.majoration_saisie_rapide || 1) : 1);
      s.kcal += k; s.kcalCat[categorieEnergie(it)] += k;
      const nu = itemNutriments(it);
      for (const key of Object.keys(s.nutri)) s.nutri[key] += nu[key] || 0;
      s.nutri.lipides += (k - kBrut) / 9; // la majoration des saisies rapides correspond aux matières grasses oubliées
      if (nu.exact) s.kcalExact += k;
      if (it.type === 'boisson') {
        const b = BOISSON[it.boisson]; const ml = itemMl(it);
        if (b?.categorie === 'eau') s.boissons.eau += ml;
        if (b?.categorie === 'sucree') s.boissons.sucree += ml;
        if (b?.categorie === 'edulcoree') s.boissons.edulcoree += ml;
        if (b?.categorie === 'alcool') { s.boissons.alcool += ml; s.boissons.verres_alcool += it.nb || 1; }
        continue;
      }
      const fam = itemFamille(it); const f = FAMILLE[fam]; if (!f) continue;
      const n = itemPortions(it);
      s.portions[fam] = (s.portions[fam] || 0) + n;
      s.groupes[f.groupe] += n;
      s.familles.add(fam);
      if (fam === 'proteines' || (fam === 'feculents' && /lentill|pois|haricots secs|légumineuse/i.test(it.libelle || it.aliment?.nom || ''))) proteines = true;
      const nom = it.type === 'aliment' ? it.aliment?.nom : it.libelle;
      if (nom) s.aliments.add(nom.trim().toLowerCase());
      const q = itemQualite(it, P); if (q != null) s.qualites.push({ q, w: Math.max(0.5, n) });
    }
    if (MOMENT[m]?.principal && m !== 'petit_dej') { s.principaux++; if (proteines) s.principauxAvecProteines++; }
    if (sa.contexte && Object.keys(sa.contexte).length) s.contextes.push({ moment: m, ...sa.contexte });
  }
  const principauxPresents = ['petit_dej', 'dejeuner', 'diner'].filter(k => s.moments[k]).length;
  s.principauxPresents = principauxPresents;
  // Complète : les trois repas principaux, ou deux repas principaux et au moins une autre prise.
  s.complet = principauxPresents >= 3 || (principauxPresents >= 2 && saisies.length >= 3);
  s.depense = depense(idx, date, P);
  idx.memo.set(cle, s);
  return s;
}

// ---------- Scores ----------
function scoreEquilibre(p, s, P) {
  if (!s.nbSaisies) return null;
  const E = P.equilibre; const cat = estEnfant(p) ? 'enfant' : 'adulte'; const pts = E.points;
  const fl = Math.min(1, s.groupes.fl / E.fl_cible[cat]) * pts.fl;
  const prot = (s.principaux ? s.principauxAvecProteines / s.principaux : 0.5) * pts.proteines;
  const fec = Math.min(1, s.groupes.feculents / E.feculents_cible) * pts.feculents;
  const lait = Math.min(1, s.groupes.laitiers / E.laitiers_cible[cat]) * pts.laitiers;
  const exces = Math.max(0, s.groupes.moderer - E.moderer_tolere[cat]) + Math.max(0, s.groupes.gras - E.gras_tolere) * 0.5;
  const mod = Math.max(0, 1 - exces / 3) * pts.moderer;
  return clamp(Math.round(fl + prot + fec + lait + mod), 0, 100);
}

function scoreVariete(idx, date, P) {
  const V = P.variete; const jours = rangeDays(date, V.fenetre_jours).map(d => statsJour(idx, d, P)).filter(s => s.nbSaisies);
  if (!jours.length) return null;
  const familles = new Set(); const aliments = new Set(); let joursFl = 0;
  for (const s of jours) {
    s.familles.forEach(f => { if (!['sucre', 'sale', 'plats', 'gras'].includes(f)) familles.add(f); });
    s.aliments.forEach(a => aliments.add(a));
    if ((s.portions.fruits || 0) > 0 && (s.portions.legumes || 0) > 0) joursFl++;
  }
  const pts = V.points;
  return clamp(Math.round(
    Math.min(1, familles.size / V.familles_cible) * pts.familles +
    Math.min(1, aliments.size / V.aliments_cible) * pts.aliments +
    (joursFl / jours.length) * pts.jours_fl), 0, 100);
}

function scoreRegularite(idx, s, P) {
  if (!s.nbSaisies) return null;
  const R = P.regularite; const pts = R.points;
  const principaux = s.principauxPresents / 3 * pts.principaux;
  const encas = (s.encas <= R.encas_tolere ? 1 : Math.max(0, 1 - (s.encas - R.encas_tolere) / 3)) * pts.encas;
  let ok = 0, n = 0;
  for (const k of ['petit_dej', 'dejeuner', 'diner']) {
    const h = minutes(s.moments[k]?.[0]); if (h == null) continue;
    const hist = [];
    for (let i = 1; i <= R.historique_jours; i++) { const d = addDays(s.date, -i); const st = idx.saisies.get(d)?.filter(x => x.moment === k)[0]; if (st?.heure) hist.push(minutes(st.heure)); }
    n++; const med = median(hist);
    if (med == null || Math.abs(h - med) <= R.tolerance_min) ok++;
    else ok += Math.max(0, 1 - (Math.abs(h - med) - R.tolerance_min) / 120);
  }
  const horaires = (n ? ok / n : 1) * pts.horaires;
  return clamp(Math.round(principaux + encas + horaires), 0, 100);
}

function scoreQualite(s, P) {
  if (!s.qualites.length && !s.boissons.sucree && !s.boissons.alcool) return s.nbSaisies ? 70 : null;
  const Q = P.qualite;
  const base = s.qualites.length ? sum(s.qualites.map(x => x.q * x.w)) / sum(s.qualites.map(x => x.w)) : 70;
  const pen = (s.boissons.sucree / 250) * Q.penalite_250ml_sucre + s.boissons.verres_alcool * Q.penalite_verre_alcool;
  const bonus = s.boissons.eau >= Q.eau_cible_ml ? Q.bonus_eau : 0;
  return clamp(Math.round(base - pen + bonus), 0, 100);
}

/** Écart lissé entre apports et dépense, en % de la dépense. */
export function balanceLissee(idx, date, P) {
  const B = P.balance; let apports = 0, dep = 0, n = 0;
  for (const d of rangeDays(date, B.lissage_jours)) {
    const s = statsJour(idx, d, P);
    if (!s.complet || !s.depense) continue;
    apports += s.kcal; dep += s.depense.total; n++;
  }
  if (n < B.jours_min || !dep) return null;
  return { ecart: (apports - dep) / dep * 100, jours: n, apports_moy: apports / n, depense_moy: dep / n };
}

export function zoneBalance(ecart) {
  if (ecart == null) return null;
  if (ecart < -25) return { id: 'deficit_marque', nom: 'Déficit marqué' };
  if (ecart < -5) return { id: 'leger_deficit', nom: 'Léger déficit' };
  if (ecart <= 5) return { id: 'equilibre', nom: 'Équilibre' };
  if (ecart <= 15) return { id: 'leger_exces', nom: 'Léger excédent' };
  return { id: 'exces_marque', nom: 'Excédent marqué' };
}

function scoreBalance(p, bl, P) {
  if (!bl) return null;
  const B = P.balance; const [lo, hi] = B.zone_ideale[p.objectif] || B.zone_ideale.maintenir;
  const d = bl.ecart < lo ? lo - bl.ecart : bl.ecart > hi ? bl.ecart - hi : 0;
  let sc = 100 - d * B.pente;
  if (bl.ecart < B.seuil_tres_bas) sc = Math.min(sc, 30);
  return clamp(Math.round(sc), 15, 100);
}

/** Tous les scores d'une journée pour un profil. */
export function scoresJour(idx, date, P = PARAMS_DEFAUT) {
  const cle = 'j' + date; if (idx.memo.has(cle)) return idx.memo.get(cle);
  const p = idx.profil; const s = statsJour(idx, date, P);
  const r = { date, stats: s, equilibre: scoreEquilibre(p, s, P), variete: s.nbSaisies ? scoreVariete(idx, date, P) : null, regularite: scoreRegularite(idx, s, P), qualite: scoreQualite(s, P), balance: null, balanceInfo: null };
  if (avecBalance(p)) { r.balanceInfo = balanceLissee(idx, date, P); r.balance = s.nbSaisies ? scoreBalance(p, r.balanceInfo, P) : null; }
  r.global = scoreGlobal(r, p, P);
  idx.memo.set(cle, r);
  return r;
}

export function scoreGlobal(r, p, P) {
  let tot = 0, w = 0;
  for (const k of ['equilibre', 'variete', 'regularite', 'qualite', ...(avecBalance(p) ? ['balance'] : [])]) {
    if (r[k] == null) continue; tot += r[k] * P.poids[k]; w += P.poids[k];
  }
  return w ? Math.round(tot / w) : null;
}

export function indicateursProfil(p) { return INDICATEURS.filter(i => i.id !== 'balance' || avecBalance(p)); }

/** Moyennes sur une période (jours renseignés seulement) + série jour par jour. */
export function resumePeriode(idx, fin, n, P = PARAMS_DEFAUT) {
  const jours = rangeDays(fin, n).map(d => scoresJour(idx, d, P));
  const saisis = jours.filter(j => j.stats.nbSaisies);
  const moy = {};
  for (const k of ['global', 'equilibre', 'variete', 'regularite', 'qualite', 'balance']) moy[k] = avg(saisis.map(j => j[k]));
  return { fin, n, jours, joursSaisis: saisis.length, moyennes: moy };
}

/** Variation entre les n derniers jours et les n jours précédents. */
export function evolution(idx, fin, n, P = PARAMS_DEFAUT) {
  const a = resumePeriode(idx, fin, n, P); const b = resumePeriode(idx, addDays(fin, -n), n, P);
  const delta = {};
  for (const k of Object.keys(a.moyennes)) delta[k] = (a.moyennes[k] != null && b.moyennes[k] != null) ? a.moyennes[k] - b.moyennes[k] : null;
  return { actuel: a, precedent: b, delta };
}

/** Tendance du poids : pente de la droite de régression, en kg par semaine. */
export function tendancePoids(idx, fin, n) {
  const debut = addDays(fin, -n + 1);
  const pts = idx.pesees.filter(p => p.date >= debut && p.date <= fin);
  if (pts.length < 2) return { points: pts, pente: null };
  const t0 = new Date(pts[0].date).getTime();
  const xs = pts.map(p => (new Date(p.date).getTime() - t0) / 864e5); const ys = pts.map(p => p.poids_kg);
  const mx = avg(xs), my = avg(ys);
  const den = sum(xs.map(x => (x - mx) ** 2));
  const pente = den ? sum(xs.map((x, i) => (x - mx) * (ys[i] - my))) / den * 7 : null;
  return { points: pts, pente, debut: ys[0], fin: ys[ys.length - 1] };
}

/** Moyenne des portions par famille et par jour renseigné. */
export function portionsMoyennes(idx, fin, n, P = PARAMS_DEFAUT) {
  const jours = rangeDays(fin, n).map(d => statsJour(idx, d, P)).filter(s => s.nbSaisies);
  const out = {}; if (!jours.length) return out;
  for (const s of jours) for (const [f, v] of Object.entries(s.portions)) out[f] = (out[f] || 0) + v;
  for (const f of Object.keys(out)) out[f] /= jours.length;
  return out;
}

// Énergie de référence pour les repères : le maintien, ou le milieu de la zone visée si l'objectif est de perdre ou de prendre.
function energieReference(idx, s, P) {
  if (!s.depense) return null;
  const z = P.balance.zone_ideale?.[idx.profil.objectif];
  const zone = idx.profil.objectif && idx.profil.objectif !== 'maintenir' && z;
  return { E: s.depense.total * (zone ? 1 + (z[0] + z[1]) / 200 : 1), selonObjectif: !!zone };
}

function reperesNutriments(P) { return { ...PARAMS_DEFAUT.nutriments, ...(P.nutriments || {}) }; }

/** Compare des quantités (g) aux repères calculés pour une énergie de référence E (kcal). */
function evaluerNutriments(nutri, E, P) {
  const R = reperesNutriments(P);
  return NUTRIMENTS.map(n => {
    const r = R[n.id] || {}; let min = null, max = null;
    if (r.pct) { min = E * r.pct[0] / 100 / n.kcal_g; max = E * r.pct[1] / 100 / n.kcal_g; }
    if (r.pct_max) max = E * r.pct_max / 100 / n.kcal_g;
    if (r.max_g != null) max = r.max_g;
    if (r.min_g != null) min = r.min_g;
    const v = nutri[n.id];
    const etat = min != null && v < min ? 'sous' : max != null && v > max ? 'dessus' : 'ok';
    return { ...n, valeur: v, min, max, etat };
  });
}

function repartitionEnergie(nutri) {
  const kP = nutri.proteines * 4, kG = nutri.glucides * 4, kL = nutri.lipides * 9; const tot = kP + kG + kL;
  return tot ? { proteines: kP / tot * 100, glucides: kG / tot * 100, lipides: kL / tot * 100 } : null;
}

function reperesRepartition(P) { const R = reperesNutriments(P); return { proteines: R.proteines.pct, glucides: R.glucides.pct, lipides: R.lipides.pct }; }

/**
 * Nutriments du jour face aux repères, cibles en grammes calculées pour l'énergie de référence.
 * Renvoie null si la dépense n'est pas calculable (profil incomplet).
 */
export function nutrimentsJour(idx, date, P = PARAMS_DEFAUT) {
  const s = statsJour(idx, date, P);
  const ref = energieReference(idx, s, P);
  if (!ref) return null;
  return {
    lignes: evaluerNutriments(s.nutri, ref.E, P), reference: ref.E, selonObjectif: ref.selonObjectif,
    complet: s.complet, nbSaisies: s.nbSaisies,
    repartition: repartitionEnergie(s.nutri), reperes: reperesRepartition(P),
    partExacte: s.kcal ? s.kcalExact / s.kcal * 100 : 0,
  };
}

/**
 * Moyenne des nutriments sur une période, sur les journées complètes (à défaut, sur les journées renseignées),
 * avec, pour chaque nutriment, le nombre de journées dans le repère.
 */
export function nutrimentsPeriode(idx, debut, fin, P = PARAMS_DEFAUT) {
  const n = daysBetween(debut, fin) + 1; const jours = [];
  for (let i = 0; i < n; i++) {
    const d = addDays(debut, i); const s = statsJour(idx, d, P);
    if (!s.nbSaisies) continue;
    const ref = energieReference(idx, s, P); if (!ref) continue;
    jours.push({ date: d, s, ref, lignes: evaluerNutriments(s.nutri, ref.E, P) });
  }
  const complets = jours.filter(j => j.s.complet);
  const retenus = complets.length ? complets : jours;
  if (!retenus.length) return null;
  const moy = {}; for (const k of Object.keys(retenus[0].s.nutri)) moy[k] = retenus.reduce((t, j) => t + j.s.nutri[k], 0) / retenus.length;
  const E = retenus.reduce((t, j) => t + j.ref.E, 0) / retenus.length;
  const kcal = retenus.reduce((t, j) => t + j.s.kcal, 0); const kcalExact = retenus.reduce((t, j) => t + j.s.kcalExact, 0);
  const lignes = evaluerNutriments(moy, E, P).map((l, i) => ({
    ...l, joursOk: retenus.filter(j => j.lignes[i].etat === 'ok').length,
    parJour: retenus.map(j => ({ date: j.date, valeur: j.lignes[i].valeur, etat: j.lignes[i].etat })),
  }));
  return {
    lignes, reference: E, selonObjectif: retenus[0].ref.selonObjectif, nbJours: retenus.length, joursComplets: complets.length,
    repartition: repartitionEnergie(moy), reperes: reperesRepartition(P), partExacte: kcal ? kcalExact / kcal * 100 : 0,
  };
}
