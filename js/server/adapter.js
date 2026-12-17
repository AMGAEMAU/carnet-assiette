// Adaptateur serveur : le SEUL point de contact entre l'application et l'hébergement.
// Pour migrer vers PocketBase, il suffit d'écrire js/server/pocketbase.js avec les mêmes fonctions
// et de le sélectionner ici. Rien d'autre dans l'application ne connaît Supabase.
//
// Contrat de toute implémentation :
//   session()                      -> { userId, email } | null
//   inscription(email, mdp)        -> { userId, email, confirmationRequise }
//   connexion(email, mdp)          -> { userId, email }
//   deconnexion()
//   monFoyer()                     -> { id, nom, code_invitation } | null
//   creerFoyer({ id, nom })        -> { id, nom, code_invitation }
//   rejoindreFoyer(code)           -> { id, nom }
//   envoyer(table, lignes)         -> lignes acceptées (upsert par id)
//   recevoir(table, depuis)        -> { lignes, curseur }  (modifiées après le curseur serveur)
//   abonner(foyerId, rappel)       -> fonction de désabonnement (temps réel)
//   envoyerPhoto(chemin, blob)     -> chemin
//   lirePhoto(chemin)              -> Blob
//   sante()                        -> { base_octets, fichiers_octets, limites }

import * as store from '../store.js';

let impl = null;
let config = null;

export function configuration() { return store.meta('serveur', null); }

/** Charge l'implémentation correspondant à la configuration enregistrée. */
export async function initialiser() {
  config = configuration();
  impl = null;
  if (!config?.type || !config.url || !config.cle) return null;
  if (config.type === 'supabase') { const m = await import('./supabase.js'); impl = await m.creer(config); }
  // else if (config.type === 'pocketbase') { const m = await import('./pocketbase.js'); impl = await m.creer(config); }
  return impl;
}

/** Réservé aux tests automatisés : branche une implémentation fournie. */
export function _injecter(i) { impl = i; config = { type: 'test', url: 'test', cle: 'test' }; }

export async function configurer(c) { await store.setMeta('serveur', c); return initialiser(); }
export async function oublier() { try { await impl?.deconnexion(); } catch { /* hors ligne */ } await store.setMeta('serveur', null); impl = null; }

export const serveur = {
  get actif() { return !!impl; },
  get type() { return config?.type || null; },
  session: () => impl?.session() ?? null,
  inscription: (e, m) => impl.inscription(e, m),
  connexion: (e, m) => impl.connexion(e, m),
  deconnexion: () => impl?.deconnexion(),
  monFoyer: () => impl.monFoyer(),
  creerFoyer: f => impl.creerFoyer(f),
  rejoindreFoyer: c => impl.rejoindreFoyer(c),
  envoyer: (t, l) => impl.envoyer(t, l),
  recevoir: (t, d) => impl.recevoir(t, d),
  abonner: (f, cb) => impl?.abonner(f, cb) || (() => {}),
  envoyerPhoto: (c, b) => impl.envoyerPhoto(c, b),
  lirePhoto: c => impl.lirePhoto(c),
  sante: () => impl.sante(),
};
