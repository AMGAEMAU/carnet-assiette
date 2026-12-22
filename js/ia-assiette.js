// Analyse d'une photo de repas par l'IA, sans API : l'appli prépare la demande (texte + photo),
// la personne la transmet à l'IA de son choix, puis colle la réponse, que l'appli transforme en éléments de repas.

import * as store from './store.js';
import { foyer, paramsActifs } from './etat.js';
import { FAMILLES, FAMILLE } from './data/referentiels.js';
import { FORMAT_REPONSE, lireReponse } from './ia.js';
import { instantane } from './off.js';
import { nowIso, uuid } from './util.js';

export const NOM_ANALYSE_PHOTO = 'Analyse d’une photo de repas';

const FORMAT = `{"format":"${FORMAT_REPONSE}","version_format":1,"type":"assiette",
 "aliments":[{"libelle":"riz blanc","famille":"feculents","grammes":150,"confiance":"haute | moyenne | faible"},
  {"libelle":"Biscuits Petit Beurre","famille":"sucre","grammes":40,"confiance":"moyenne","valeurs_100g":{"kcal":440,"proteines":7.5,"glucides":74,"sucres":24,"lipides":12,"ags":7.5,"fibres":2.5,"sel":0.8}}],
 "remarque":"…"}`;

/** Texte de la demande à transmettre avec la photo. */
export function demandeAssiette({ precision = '', moment = '' } = {}) {
  return [
    '# Analyse d’une photo de repas — Carnet d’Assiette',
    '',
    'La photo jointe montre un repas (une assiette, un plat) ou un produit emballé, pour une application personnelle de suivi alimentaire.' + (moment ? ` Repas : ${moment}.` : ''),
    '',
    '## Demande',
    '- Liste chaque aliment visible et estime la quantité en grammes de ce qui est servi, en te servant des repères de taille (assiette d’environ 26 cm, couverts, emballage).',
    '- Compte les matières grasses visibles (beurre, huile, sauce, vinaigrette) comme un aliment à part, famille « gras ».',
    '- Range chaque aliment dans une seule de ces familles (utilise l’identifiant) :',
    ...FAMILLES.map(f => `  - ${f.id} : ${f.nom} (${f.exemples})`),
    '- Un plat composé que l’on ne peut pas séparer (lasagnes, pizza, quiche…) va en « plats » en un seul élément.',
    '- Pour un produit emballé dont le tableau nutritionnel ou le nom est lisible, ajoute « valeurs_100g » avec les valeurs lues sur l’emballage, sinon ne mets pas ce champ. N’invente pas de valeurs.',
    '- Indique ta confiance pour chaque quantité. Si la photo ne permet pas de juger, dis-le dans la remarque.',
    '- Ne donne aucun conseil diététique ni jugement : seulement le contenu et les quantités.',
    ...(precision.trim() ? ['', 'Précision de la personne : ' + precision.trim()] : []),
    '',
    '## Format de réponse',
    'Réponds par une courte liste lisible, puis termine par un bloc de code json unique de cette forme (sans commentaire) :',
    '```json', FORMAT.replace(/\n\s*/g, ''), '```',
  ].join('\n');
}

const nombre = (v, min, max) => { const n = Number(String(v ?? '').replace(',', '.')); return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : null; };

/**
 * Lit la réponse de l'IA. Renvoie { propositions: [{ item, libelle, famille, grammes, confiance, exact }], remarque, erreur }.
 */
export function lireAssiette(texte) {
  const { bloc, erreur } = lireReponse(texte || '');
  if (!bloc) return { propositions: [], remarque: '', erreur: erreur || 'Réponse illisible.' };
  const liste = Array.isArray(bloc.aliments) ? bloc.aliments : [];
  const propositions = [];
  for (const a of liste) {
    const famille = FAMILLE[a.famille] ? a.famille : null;
    const grammes = Math.round(nombre(a.grammes, 1, 3000) || 0);
    if (!famille || !grammes) continue;
    const libelle = String(a.libelle || a.nom || FAMILLE[famille].nom).slice(0, 80);
    const v = a.valeurs_100g && typeof a.valeurs_100g === 'object' ? a.valeurs_100g : null;
    let item;
    if (v && nombre(v.kcal, 0, 950) != null) {
      const val = k => nombre(v[k], 0, 100);
      item = { type: 'aliment', grammes, source: 'ia', aliment: instantane({
        id: uuid(), nom: libelle, famille, source: 'ia', kcal_100: nombre(v.kcal, 0, 950),
        proteines_100: val('proteines'), glucides_100: val('glucides'), sucres_100: val('sucres'), lipides_100: val('lipides'),
        ags_100: val('ags'), fibres_100: val('fibres'), sel_100: nombre(v.sel, 0, 50), nutriscore: null, nova: null, code_barres: null }) };
    } else {
      item = { type: 'famille', famille, libelle, mesure: 'g', grammes, source: 'ia' };
    }
    propositions.push({ item, libelle, famille, grammes, confiance: ['haute', 'moyenne', 'faible'].includes(a.confiance) ? a.confiance : null, exact: item.type === 'aliment' });
  }
  return { propositions, remarque: typeof bloc.remarque === 'string' ? bloc.remarque : '', erreur: propositions.length ? null : 'Aucun aliment exploitable dans la réponse.' };
}

/** Garde la trace de l'échange dans le journal de l'Atelier IA. */
export function journaliserAssiette({ profilId, date, requete, reponse, applique }) {
  const { bloc } = lireReponse(reponse || '');
  return store.put('journal_ia', {
    id: uuid(), foyer_id: foyer().id, type: 'assiette', profil_ids: [profilId], debut: date, fin: date, detail: false, contexte: false,
    algo_version: paramsActifs().version, requete, reponse, bloc, statut: applique ? 'applique' : 'enregistre', recu_le: nowIso(), auteur: null,
  });
}
