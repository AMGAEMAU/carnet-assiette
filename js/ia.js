// Atelier IA : préparation de requêtes à coller manuellement dans l'IA de son choix,
// puis lecture de la réponse. Aucune connexion à une API.

import * as store from './store.js';
import { donnees, paramsActifs, foyer } from './etat.js';
import { resumePeriode, portionsMoyennes, tendancePoids, itemLibelle, indicateursProfil } from './scoring.js';
import { FAMILLE, MOMENT, OBJECTIFS, TYPE_PROFIL, ACTIVITE, INTENSITE, NIVEAU_ACTIVITE } from './data/referentiels.js';
import { rangeDays, daysBetween, fmtDate, round, age, avg, nowIso, uuid } from './util.js';

export const FORMAT_REPONSE = 'suivi-alim/ia-reponse';

export const TYPES_REQUETE = {
  verifier: {
    nom: 'Vérifier une analyse',
    aide: 'Contrôler que les scores et bilans affichés sont cohérents avec les données.',
    consigne: `Vérifie la pertinence des scores calculés par l'application au regard des données brutes et des paramètres de l'algorithme fournis. Signale les incohérences (score trop sévère ou trop indulgent, donnée mal interprétée, jour incomplet compté comme complet…) et explique ce qui les provoque.`,
    json: `{"format":"${FORMAT_REPONSE}","version_format":1,"type":"verification","verdict":"coherent | a_revoir","ecarts":[{"indicateur":"equilibre","date":"AAAA-MM-JJ ou null","constat":"…","suggestion":"…"}]}`,
  },
  algo: {
    nom: 'Améliorer l’algorithme',
    aide: 'Proposer de nouveaux réglages des scores à partir de l’historique.',
    consigne: `À partir de l'historique et des paramètres actuels, propose des ajustements des paramètres de l'algorithme (pondérations, seuils, cibles) qui rendraient les scores plus justes et plus motivants. Ne propose que des modifications de valeurs existantes, explique chacune et indique l'effet attendu. Reste prudent : pas de cible qui pousserait à manger trop peu.`,
    json: `{"format":"${FORMAT_REPONSE}","version_format":1,"type":"parametres_algorithme","base_version":"<version actuelle>","modifications":[{"parametre":"chemin.du.parametre","ancienne":0,"nouvelle":0,"raison":"…"}]}`,
  },
  rapport: {
    nom: 'Rapport approfondi',
    aide: 'Un bilan rédigé et argumenté sur la période.',
    consigne: `Rédige un rapport approfondi sur la période : synthèse, évolution des indicateurs, points forts, points d'attention, liens possibles avec le contexte des repas (faim, humeur, situation) quand il est fourni, et ce que les données ne permettent pas de conclure. Ton factuel et encourageant.`,
    json: `{"format":"${FORMAT_REPONSE}","version_format":1,"type":"rapport","resume":"…","points_forts":["…"],"points_attention":["…"]}`,
  },
  pistes: {
    nom: 'Pistes d’amélioration',
    aide: 'Des propositions concrètes à court, moyen et long terme.',
    consigne: `Propose des pistes concrètes d'amélioration de l'alimentation et des habitudes, classées par horizon : court terme (cette semaine), moyen terme (ce mois-ci), long terme (les prochains mois). Chaque piste doit être simple, réaliste, formulée positivement (ajouter, remplacer, organiser) et tenir compte des contraintes du profil.`,
    json: `{"format":"${FORMAT_REPONSE}","version_format":1,"type":"pistes","pistes":[{"horizon":"court | moyen | long","titre":"…","detail":"…"}]}`,
  },
  question: {
    nom: 'Question libre',
    aide: 'Poser une question précise ou apporter des informations absentes de l’outil.',
    consigne: `Réponds à la question ci-dessous en t'appuyant sur les données fournies. Si une information manque pour bien répondre, dis lesquelles.`,
    json: `{"format":"${FORMAT_REPONSE}","version_format":1,"type":"reponse","informations_manquantes":["…"]}`,
  },
};

export const CADRE = `Tu aides une famille qui utilise une application personnelle de suivi alimentaire. Règles à respecter :
- Ton factuel, bienveillant et encourageant. Ne culpabilise jamais.
- Ne propose ni régime restrictif, ni jeûne, ni saut de repas, ni objectif calorique chiffré.
- Pour un profil enfant : aucun conseil sur le poids, les calories ou la quantité ; uniquement l'équilibre, la variété, la régularité et le plaisir de manger.
- Si les données évoquent des difficultés avec la nourriture (crises, restriction, culpabilité, perte de contrôle), recommande avec douceur d'en parler à un médecin ou à un professionnel de santé.
- Les quantités sont souvent estimées « à la main » : tiens compte de cette marge d'incertitude.
- Les profils sont pseudonymisés ; n'essaie pas de les identifier.
- Réponds en français.`;

export function consigne(type) {
  const perso = store.all('modeles_ia').find(m => m.type === type && m.foyer_id === foyer()?.id);
  return perso?.consigne || TYPES_REQUETE[type].consigne;
}
export async function enregistrerConsigne(type, texte) {
  const ex = store.all('modeles_ia').find(m => m.type === type);
  const defaut = TYPES_REQUETE[type].consigne;
  if (!texte.trim() || texte.trim() === defaut) { if (ex) await store.remove('modeles_ia', ex.id); return; }
  await store.put('modeles_ia', { ...(ex || {}), type, consigne: texte.trim(), version: (ex?.version || 0) + 1, foyer_id: foyer().id });
}

function trancheAge(p) {
  const a = age(p.annee_naissance); if (a == null) return 'âge non renseigné';
  if (p.type === 'enfant') return a < 6 ? 'moins de 6 ans' : a < 12 ? '6 à 11 ans' : '12 à 17 ans';
  const d = Math.floor(a / 10) * 10; return `${d} à ${d + 9} ans`;
}
const n1 = v => v == null ? '–' : round(v, 1).toLocaleString('fr-FR');
const n0 = v => v == null ? '–' : Math.round(v).toString();

function blocProfil(p, pseudo, { debut, fin, detail: detailDemande, detailEnfants, contexte, P }) {
  const detail = detailDemande && (p.type !== 'enfant' || detailEnfants);
  const idx = donnees(p); const n = daysBetween(debut, fin) + 1;
  const res = resumePeriode(idx, fin, n, P);
  const L = [];
  L.push(`### ${pseudo}`);
  L.push(`- Type : ${TYPE_PROFIL[p.type]?.nom}${p.objectif ? ' ; objectif : ' + OBJECTIFS[p.objectif].toLowerCase() : ''}`);
  L.push(`- Tranche d'âge : ${trancheAge(p)}`);
  if (p.type === 'adulte_poids' && detail) L.push(`- Sexe : ${p.sexe === 'h' ? 'homme' : p.sexe === 'f' ? 'femme' : 'non précisé'} ; taille : ${p.taille_cm || '–'} cm ; activité habituelle : ${(NIVEAU_ACTIVITE[p.activite_habituelle]?.nom || '–').toLowerCase()}`);
  if (p.contraintes?.length) L.push(`- Contraintes et préférences : ${p.contraintes.join(', ')}`);
  L.push(`- Jours renseignés : ${res.joursSaisis} sur ${n}`);
  const ind = indicateursProfil(p);
  L.push('', `Scores moyens sur la période (sur 100) : global ${n0(res.moyennes.global)}, ` + ind.map(i => `${i.nom.toLowerCase()} ${n0(res.moyennes[i.id])}`).join(', '));
  L.push('', '| Date | Global | ' + ind.map(i => i.nom).join(' | ') + (p.type === 'adulte_poids' ? ' | Écart apports/dépense lissé (%)' : '') + ' |');
  L.push('|' + ' --- |'.repeat(2 + ind.length + (p.type === 'adulte_poids' ? 1 : 0)));
  for (const j of res.jours) {
    if (!j.stats.nbSaisies) continue;
    L.push(`| ${j.date} | ${n0(j.global)} | ` + ind.map(i => n0(j[i.id])).join(' | ') + (p.type === 'adulte_poids' ? ` | ${n1(j.balanceInfo?.ecart)}` : '') + ' |');
  }
  const pm = portionsMoyennes(idx, fin, n, P);
  if (Object.keys(pm).length) L.push('', 'Portions moyennes par jour renseigné : ' + Object.entries(pm).sort((a, b) => b[1] - a[1]).map(([f, v]) => `${FAMILLE[f]?.nom.toLowerCase()} ${n1(v)}`).join(', '));
  const sts = res.jours.filter(j => j.stats.nbSaisies).map(j => j.stats);
  if (sts.length) {
    L.push(`Repas principaux par jour : ${n1(avg(sts.map(s => s.principauxPresents)))} ; en-cas par jour : ${n1(avg(sts.map(s => s.encas)))}`);
    L.push(`Boissons par jour (ml) : eau ${n0(avg(sts.map(s => s.boissons.eau)))}, sucrées ${n0(avg(sts.map(s => s.boissons.sucree)))} ; verres d'alcool sur la période : ${sts.reduce((s, x) => s + x.boissons.verres_alcool, 0)}`);
  }
  if (p.type === 'adulte_poids') {
    const tp = tendancePoids(idx, fin, Math.max(n, 14));
    if (tp.points.length) L.push(`Poids : ${tp.points.map(x => `${x.date} ${n1(x.poids_kg)} kg`).join(', ')}${tp.pente != null ? ` ; tendance ${n1(tp.pente)} kg par semaine` : ''}`);
  }
  if (detail) {
    L.push('', 'Détail des saisies :');
    for (const d of rangeDays(fin, n)) {
      const ss = (idx.saisies.get(d) || []).sort((a, b) => (a.heure || '').localeCompare(b.heure || ''));
      const acts = idx.activites.get(d) || [];
      if (!ss.length && !acts.length) continue;
      L.push(`- ${d}`);
      for (const s of ss) {
        let ligne = `  - ${s.heure || '--:--'} ${MOMENT[s.moment]?.nom || s.moment} : ${(s.items || []).map(itemLibelle).join(' ; ') || '(vide)'}`;
        if (contexte && s.contexte) {
          const c = s.contexte; const parts = [c.faim && 'faim : ' + c.faim, c.humeur && 'humeur : ' + c.humeur, c.lieu, c.situation, c.apres && 'après : ' + c.apres, c.note && 'note : « ' + c.note + ' »'].filter(Boolean);
          if (parts.length) ligne += ` [${parts.join(', ')}]`;
        }
        L.push(ligne);
      }
      for (const a of acts) L.push(`  - Activité : ${a.pas ? a.pas + ' pas' : ''}${a.pas && a.duree_min ? ', ' : ''}${a.duree_min ? `${ACTIVITE[a.type]?.nom || a.type} ${a.duree_min} min, intensité ${(INTENSITE[a.intensite]?.nom || 'modérée').toLowerCase()}` : ''}`);
    }
  }
  return L.join('\n');
}

/**
 * Construit le texte complet de la requête.
 * @param o { type, profils: [profil], debut, fin, detail: bool, contexte: bool, question, extrait }
 */
export function construireRequete(o) {
  const P = paramsActifs(); const T = TYPES_REQUETE[o.type];
  const L = [];
  L.push(`# ${T.nom} — Carnet d'Assiette`, '');
  L.push('## Cadre', CADRE, '');
  L.push('## Contexte', `Période : du ${fmtDate(o.debut, { annee: true })} au ${fmtDate(o.fin, { annee: true })}. Version de l'algorithme : ${P.version}.`);
  L.push(`Les scores (sur 100) sont calculés par l'application : équilibre (répartition des familles sur la journée), variété (diversité sur 7 jours glissants), régularité (repas principaux, en-cas, horaires), qualité (Nutri-Score, NOVA, boissons), balance (écart entre apports et dépense estimés, lissé sur 7 jours, profils avec objectif de poids uniquement). Une « portion » correspond à un repère de la main (poing, paume, pouce, poignée).`, '');
  L.push('## Données');
  o.profils.forEach((p, i) => { L.push(blocProfil(p, `Profil ${String.fromCharCode(65 + i)}`, { ...o, P }), ''); });
  if (o.extrait) L.push('## Analyse affichée par l’application', o.extrait, '');
  if (['verifier', 'algo'].includes(o.type)) {
    L.push('## Paramètres actuels de l’algorithme', '```json', JSON.stringify(P, null, 2), '```', '');
  }
  L.push('## Demande', consigne(o.type));
  if (o.question?.trim()) L.push('', 'Précision : ' + o.question.trim());
  L.push('', '## Format de réponse attendu',
    'Réponds d’abord en texte lisible, avec des titres courts. Termine ta réponse par un bloc de code json unique, de cette forme (sans commentaire) :',
    '```json', T.json, '```');
  return L.join('\n');
}

export function taille(texte) {
  const car = texte.length;
  return { caracteres: car, jetons: Math.round(car / 3.6), lourd: car > 60000 };
}

/** Extrait le bloc JSON de fin de réponse. */
export function lireReponse(texte) {
  const blocs = [...texte.matchAll(/```(?:json)?\s*([\s\S]*?)```/g)].map(m => m[1].trim());
  const candidats = blocs.length ? blocs : [texte.slice(texte.lastIndexOf('{"format"'))].filter(s => s.startsWith('{'));
  for (const b of candidats.reverse()) {
    try { const j = JSON.parse(b); if (j && (j.format === FORMAT_REPONSE || j.type)) return { bloc: j, erreur: null }; } catch { /* suivant */ }
  }
  return { bloc: null, erreur: blocs.length ? 'Un bloc de code a été trouvé mais il n’est pas un JSON valide.' : 'Aucun bloc de données trouvé : la réponse est enregistrée comme texte.' };
}

export async function journaliser({ type, profils, debut, fin, detail, contexte, requete, reponse }) {
  const { bloc } = lireReponse(reponse || '');
  return store.put('journal_ia', {
    id: uuid(), foyer_id: foyer().id, type, profil_ids: profils.map(p => p.id), debut, fin, detail, contexte,
    algo_version: paramsActifs().version, requete, reponse, bloc, statut: 'enregistre', recu_le: nowIso(), auteur: null,
  });
}

/** Ajoute des pistes reçues de l'IA à la liste du profil. */
export async function importerPistes(entree, profilId) {
  const pistes = entree.bloc?.pistes || [];
  for (const p of pistes) {
    await store.put('pistes', { profil_id: profilId, foyer_id: foyer().id, horizon: ['court', 'moyen', 'long'].includes(p.horizon) ? p.horizon : 'court', titre: p.titre || p.texte || 'Piste', detail: p.detail || '', statut: 'proposee', source: 'ia', journal_id: entree.id });
  }
  await store.put('journal_ia', { ...entree, statut: 'applique' });
  return pistes.length;
}
