// État de l'application : foyer, profil actif, paramètres d'algorithme actifs, accès aux données d'un profil.

import * as store from './store.js';
import { indexer, PARAMS_DEFAUT } from './scoring.js';
import { ALIMENTS_GENERIQUES } from './data/aliments-generiques.js';
import { COULEURS_PROFIL } from './data/referentiels.js';
import { uuid, nowIso } from './util.js';

export const VERSION_APPLI = '1.2.1';

export function foyer() { return store.all('foyers')[0] || null; }

export async function creerFoyer(nom = 'Notre foyer') {
  const f = await store.put('foyers', { id: uuid(), nom, code_invitation: null });
  await store.setMeta('foyer_id', f.id);
  return f;
}

export function profils() {
  return store.all('profils').sort((a, b) => (a.ordre ?? 0) - (b.ordre ?? 0) || (a.created_at || '').localeCompare(b.created_at || ''));
}
export function profilActif() {
  const id = store.meta('profil_actif'); const ps = profils();
  return ps.find(p => p.id === id) || ps[0] || null;
}
export async function choisirProfil(id) { await store.setMeta('profil_actif', id); }

export async function enregistrerProfil(p) {
  const f = foyer();
  const n = profils().length;
  const r = await store.put('profils', {
    couleur: COULEURS_PROFIL[n % COULEURS_PROFIL.length], ordre: n, contraintes: [], partage: false, proprietaire: null,
    ...p, foyer_id: f.id,
  });
  if (!store.meta('profil_actif')) await choisirProfil(r.id);
  return r;
}

/** Paramètres de l'algorithme en vigueur pour le foyer. */
export function paramsActifs() {
  const actifs = store.all('params_algo').filter(p => p.actif).sort((a, b) => (b.updated_at || '').localeCompare(a.updated_at || ''));
  return actifs[0]?.params ? { ...PARAMS_DEFAUT, ...actifs[0].params } : PARAMS_DEFAUT;
}
export function versionsAlgo() {
  const v = store.all('params_algo').sort((a, b) => (a.created_at || '').localeCompare(b.created_at || ''));
  return v;
}

/** Index des données d'un profil, pour le moteur de scores. */
export function donnees(profil) {
  return indexer(profil, { saisies: store.all('saisies'), activites: store.all('activites'), pesees: store.all('pesees') });
}

/** Tous les aliments connus : aliments courants + aliments du foyer (scannés ou créés). */
export function aliments() {
  const perso = store.all('aliments');
  return [...perso, ...ALIMENTS_GENERIQUES];
}

export function saisiesDuJour(profilId, date) {
  return store.all('saisies').filter(s => s.profil_id === profilId && s.date === date)
    .sort((a, b) => (a.heure || '').localeCompare(b.heure || ''));
}

export function repasTypes(profilId) {
  return store.all('repas_types').filter(r => r.profil_id === profilId)
    .sort((a, b) => (b.utilisations || 0) - (a.utilisations || 0));
}

/** Habitudes apprises : aliments et libellés les plus fréquents du profil. */
export function habitudes(profilId, limite = 12) {
  const compte = new Map();
  for (const s of store.all('saisies')) {
    if (s.profil_id !== profilId) continue;
    for (const it of s.items || []) {
      let cle, val;
      if (it.type === 'aliment') { cle = 'a:' + it.aliment?.id; val = { type: 'aliment', aliment: it.aliment, grammes: it.grammes }; }
      else if (it.type === 'famille' && it.libelle) { cle = 'f:' + it.famille + ':' + it.libelle.toLowerCase(); val = it.mesure === 'g' ? { type: 'famille', famille: it.famille, libelle: it.libelle, mesure: 'g', grammes: it.grammes }
        : it.mesure === 'piece' ? { type: 'famille', famille: it.famille, libelle: it.libelle, mesure: 'piece', nb: it.nb || 1, g_piece: it.g_piece }
        : { type: 'famille', famille: it.famille, libelle: it.libelle, nb: 1, taille: 'normal' }; }
      else continue;
      const c = compte.get(cle) || { n: 0, val }; c.n++; compte.set(cle, c);
    }
  }
  return [...compte.values()].sort((a, b) => b.n - a.n).slice(0, limite).map(c => ({ ...c.val, frequence: c.n }));
}

export function dernierePesee(profilId) {
  return store.all('pesees').filter(p => p.profil_id === profilId).sort((a, b) => b.date.localeCompare(a.date))[0] || null;
}

export function marqueExport() { return store.setMeta('dernier_export', nowIso()); }
