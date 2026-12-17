// Synchronisation « hors ligne d'abord » :
// 1. chaque modification est enregistrée localement et marquée « à envoyer » ;
// 2. dès que le réseau est là, on envoie, puis on récupère ce qui a changé ailleurs ;
// 3. le temps réel prévient les autres appareils, qui relancent une récupération ;
// 4. en cas de conflit, la modification la plus récente l'emporte, enregistrement par enregistrement.

import * as store from './store.js';
import { serveur, initialiser } from './server/adapter.js';
import { foyer, creerFoyer } from './etat.js';
import { completerEnAttente } from './off.js';
import { debounce, nowIso } from './util.js';

export const etat = { statut: 'local', message: 'Données sur cet appareil uniquement', dernier: null, aEnvoyer: 0 };
const bus = new EventTarget();
export function onSync(fn) { bus.addEventListener('sync', () => fn(etat)); }
function maj(statut, message) { Object.assign(etat, { statut, message }); etat.aEnvoyer = store.TABLES.reduce((n, t) => n + store.aEnvoyer(t).filter(r => !r.exemple).length, 0); bus.dispatchEvent(new Event('sync')); }

let enCours = null; let desabonner = null; let relancer = false;

export function lie() { const f = foyer(); return !!f && store.meta('foyer_lie') === f.id; }

export async function demarrer() {
  await initialiser().catch(e => console.warn('Serveur indisponible :', e.message));
  window.addEventListener('online', () => synchroniser());
  window.addEventListener('offline', () => maj('hors_ligne', 'Hors ligne : les saisies sont gardées sur l’appareil'));
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') synchroniser(); });
  store.onChange(({ origine }) => { if (origine === 'local') planifier(); });
  setInterval(() => synchroniser(), 5 * 60 * 1000);
  abonnerTempsReel();
  return synchroniser();
}

const planifier = debounce(() => synchroniser(), 1500);

function abonnerTempsReel() {
  desabonner?.(); desabonner = null;
  if (serveur.actif && serveur.session() && lie()) desabonner = serveur.abonner(foyer().id, debounce(() => synchroniser({ envoi: false }), 600));
}

/** Cas possibles après connexion : quel foyer utiliser ? */
export async function rapprocher() {
  const local = foyer(); const distant = await serveur.monFoyer();
  if (!distant) return { cas: 'nouveau', local, distant };
  if (local && distant.id === local.id) return { cas: 'identique', local, distant };
  return { cas: 'different', local, distant };
}

/** Vrai si l'appareil ne contient aucune donnée réelle (données d'exemple mises à part). */
export function appareilVide() {
  return !store.all('profils').some(p => !p.exemple) && !store.all('saisies').some(s => !s.exemple);
}

/**
 * Après connexion : relie l'appareil sans rien demander quand le choix est évident
 * (même foyer, ou nouvel appareil vide qui récupère les données du foyer).
 * Sinon renvoie le rapprochement, pour laisser choisir.
 */
export async function connecterAuFoyer(distantConnu = null) {
  const r = distantConnu ? { cas: foyer()?.id === distantConnu.id ? 'identique' : 'different', local: foyer(), distant: distantConnu } : await rapprocher();
  if (r.cas === 'identique') { await lier('identique', r.distant); return { fait: true }; }
  if (r.cas === 'different' && appareilVide()) { await lier('remplacer', r.distant); return { fait: true, recupere: true }; }
  return r;
}

/** Rattache l'appareil au foyer du serveur. choix : 'creer' | 'fusionner' | 'remplacer' */
export async function lier(choix, distant) {
  // Les données d'exemple ne quittent jamais l'appareil.
  for (const t of store.TABLES) { const ex = store.all(t, { avecSupprimes: true }).filter(r => r.exemple).map(r => r.id); if (ex.length) await store.purger(t, ex); }
  if (choix === 'creer') {
    const f = foyer() || await creerFoyer(); const cree = await serveur.creerFoyer({ id: f.id, nom: f.nom });
    await store.put('foyers', { ...f, code_invitation: cree.code_invitation }, { aEnvoyer: false });
    for (const t of store.TABLES) await store.putMany(t, store.all(t, { avecSupprimes: true }).map(r => ({ ...r, _dirty: 1 })), { aEnvoyer: false, silencieux: true });
  } else if (choix === 'fusionner') {
    const ancien = foyer()?.id;
    for (const t of store.TABLES) {
      if (t === 'foyers') { if (ancien) await store.purger('foyers', [ancien]); continue; }
      await store.putMany(t, store.all(t, { avecSupprimes: true }).map(r => ({ ...r, foyer_id: distant.id })), { silencieux: true });
    }
    await store.put('foyers', { ...distant, _dirty: 0 }, { aEnvoyer: false });
  } else if (choix === 'remplacer') {
    await store.toutEffacer({ garder: store.REGLAGES_APPAREIL });
    await store.put('foyers', { ...distant, _dirty: 0 }, { aEnvoyer: false });
  }
  if (choix !== 'creer') for (const t of store.TABLES) await store.setMeta('curseur_' + t, null);
  await store.setMeta('foyer_id', foyer().id);
  await store.setMeta('foyer_lie', foyer().id);
  abonnerTempsReel();
  return synchroniser();
}

export async function delier() {
  desabonner?.(); desabonner = null;
  await store.setMeta('foyer_lie', null);
  for (const t of store.TABLES) await store.setMeta('curseur_' + t, null);
  maj('local', 'Données sur cet appareil uniquement');
}

export function synchroniser(opts) {
  if (enCours) { relancer = true; return enCours; }
  enCours = executer(opts).finally(() => { enCours = null; if (relancer) { relancer = false; synchroniser(); } });
  return enCours;
}

async function executer({ envoi = true } = {}) {
  if (!serveur.actif) return maj('local', 'Données sur cet appareil uniquement');
  if (!serveur.session()) return maj('connexion', 'Connecte-toi pour synchroniser');
  if (!lie()) return maj('connexion', 'Choisis le foyer à synchroniser');
  if (!navigator.onLine) return maj('hors_ligne', 'Hors ligne : les saisies sont gardées sur l’appareil');
  maj('synchro', 'Synchronisation…');
  try {
    const moi = serveur.session().userId;
    if (envoi) {
      await envoyerPhotos();
      for (const t of store.TABLES) {
        const lot = store.aEnvoyer(t).filter(r => !r.exemple).map(r =>
          t === 'profils' && !r.proprietaire && r.type !== 'enfant' ? { ...r, proprietaire: moi }
          : t === 'journal_ia' && !r.auteur ? { ...r, auteur: moi } : r);
        if (!lot.length) continue;
        await serveur.envoyer(t, lot);
        await store.marquerEnvoyes(t, lot);
      }
    }
    for (const t of store.TABLES) {
      const { lignes, curseur } = await serveur.recevoir(t, store.meta('curseur_' + t));
      if (lignes.length) await store.appliquerDistant(t, lignes);
      if (curseur) await store.setMeta('curseur_' + t, curseur);
    }
    completerEnAttente().catch(() => {});
    etat.dernier = nowIso();
    maj('a_jour', 'Synchronisé');
  } catch (e) {
    console.error(e);
    maj('erreur', navigator.onLine ? 'Synchronisation interrompue : ' + e.message : 'Hors ligne : les saisies sont gardées sur l’appareil');
  }
}

async function envoyerPhotos() {
  const f = foyer();
  for (const s of store.all('saisies')) {
    if (!s.photo?.id || s.photo.chemin || s.exemple) continue;
    const blob = await store.getPhoto(s.photo.id); if (!blob) continue;
    const chemin = `${f.id}/${s.photo.id}.${blob.type === 'image/jpeg' ? 'jpg' : 'webp'}`;
    await serveur.envoyerPhoto(chemin, blob);
    await store.put('saisies', { ...s, photo: { ...s.photo, chemin } });
  }
}

/** Photo d'une saisie : locale si présente, sinon téléchargée puis mise en cache. */
export async function photo(s) {
  if (!s.photo?.id) return null;
  let b = await store.getPhoto(s.photo.id);
  if (!b && s.photo.chemin && serveur.actif && serveur.session()) { try { b = await serveur.lirePhoto(s.photo.chemin); await store.putPhoto(s.photo.id, b); } catch { /* hors ligne */ } }
  return b;
}
