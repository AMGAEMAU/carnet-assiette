// Base locale (IndexedDB) : toutes les données vivent d'abord ici, puis se synchronisent.
// Aucun autre module n'accède directement à IndexedDB.

import { nowIso, uuid } from './util.js';

const DB_NOM = 'carnet-assiette';
const DB_VERSION = 1;

/** Tables synchronisées avec le serveur (mêmes noms côté Supabase / PocketBase). */
export const TABLES = ['foyers', 'profils', 'aliments', 'repas_types', 'saisies', 'activites', 'pesees',
  'params_algo', 'modeles_ia', 'journal_ia', 'pistes'];
/** Stockage purement local : réglages et photos en attente. */
const LOCAL = ['meta', 'photos'];

/** Champs propres à l'appareil, jamais envoyés au serveur ni exportés. */
export const CHAMPS_LOCAUX = ['_dirty', '_photo_locale'];

const bus = new EventTarget();
export function onChange(fn) { const h = e => fn(e.detail); bus.addEventListener('change', h); return () => bus.removeEventListener('change', h); }
function emit(table, origine = 'local') { bus.dispatchEvent(new CustomEvent('change', { detail: { table, origine } })); }

let db = null;           // IDBDatabase
let memoire = null;      // repli en mémoire si IndexedDB est indisponible
const cache = new Map(); // table -> Map(id -> enregistrement)

function req(r) { return new Promise((ok, ko) => { r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); }); }

export async function ouvrir() {
  try {
    if (!globalThis.indexedDB) throw new Error('IndexedDB absent');
    db = await new Promise((ok, ko) => {
      const r = indexedDB.open(DB_NOM, DB_VERSION);
      r.onupgradeneeded = () => {
        const d = r.result;
        for (const t of [...TABLES, ...LOCAL]) if (!d.objectStoreNames.contains(t)) d.createObjectStore(t, { keyPath: t === 'meta' ? 'cle' : 'id' });
      };
      r.onsuccess = () => ok(r.result);
      r.onerror = () => ko(r.error);
      r.onblocked = () => ko(new Error('Base bloquée par un autre onglet'));
    });
  } catch (e) {
    console.warn('Base locale en mémoire seulement :', e.message);
    memoire = new Map([...TABLES, ...LOCAL].map(t => [t, new Map()]));
  }
  // Charge tout en cache : les volumes d'un foyer restent modestes (quelques Mo).
  for (const t of [...TABLES, 'meta']) {
    const rows = await lireTout(t);
    cache.set(t, new Map(rows.map(r => [t === 'meta' ? r.cle : r.id, r])));
  }
  return { persistant: !memoire };
}

async function lireTout(t) {
  if (memoire) return [...memoire.get(t).values()];
  return req(db.transaction(t).objectStore(t).getAll());
}
async function ecrire(t, rows) {
  if (memoire) { rows.forEach(r => memoire.get(t).set(t === 'meta' ? r.cle : r.id, structuredClone(r))); return; }
  const tx = db.transaction(t, 'readwrite'); const s = tx.objectStore(t);
  rows.forEach(r => s.put(r));
  await new Promise((ok, ko) => { tx.oncomplete = ok; tx.onerror = () => ko(tx.error); tx.onabort = () => ko(tx.error); });
}
async function effacer(t, ids) {
  if (memoire) { ids.forEach(id => memoire.get(t).delete(id)); return; }
  const tx = db.transaction(t, 'readwrite'); const s = tx.objectStore(t);
  ids.forEach(id => s.delete(id));
  await new Promise((ok, ko) => { tx.oncomplete = ok; tx.onerror = () => ko(tx.error); });
}

// ---------- Lecture ----------
export function get(t, id) { const r = cache.get(t)?.get(id); return r && !r.deleted_at ? r : null; }
export function getBrut(t, id) { return cache.get(t)?.get(id) || null; }
export function all(t, { avecSupprimes = false } = {}) {
  const rows = [...(cache.get(t)?.values() || [])];
  return avecSupprimes ? rows : rows.filter(r => !r.deleted_at);
}
export function where(t, pred) { return all(t).filter(pred); }
export function count(t) { return all(t).length; }

// ---------- Écriture ----------
/** Crée ou met à jour un enregistrement ; il est marqué « à envoyer » sauf indication contraire. */
export async function put(t, rec, { aEnvoyer = true, silencieux = false } = {}) {
  const ancien = cache.get(t).get(rec.id);
  const r = { ...rec };
  if (!r.id) r.id = uuid();
  const maintenant = nowIso();
  if (aEnvoyer) { r.created_at = r.created_at || ancien?.created_at || maintenant; r.updated_at = maintenant; r._dirty = 1; }
  if (r.deleted_at === undefined) r.deleted_at = ancien?.deleted_at ?? null;
  cache.get(t).set(r.id, r);
  await ecrire(t, [r]);
  if (!silencieux) emit(t, aEnvoyer ? 'local' : 'serveur');
  return r;
}
export async function putMany(t, recs, opts = {}) {
  const out = [];
  for (const rec of recs) out.push(await put(t, rec, { ...opts, silencieux: true }));
  if (!opts.silencieux) emit(t, opts.aEnvoyer === false ? 'serveur' : 'local');
  return out;
}
/** Suppression « douce » : l'effacement se propage aux autres appareils par la synchronisation. */
export async function remove(t, id) {
  const r = cache.get(t).get(id); if (!r) return;
  return put(t, { ...r, deleted_at: nowIso() });
}
/** Effacement définitif local (utilisé pour les données d'exemple jamais synchronisées, ou une remise à zéro). */
export async function purger(t, ids) {
  ids.forEach(id => cache.get(t).delete(id));
  await effacer(t, ids); emit(t);
}

// ---------- Synchronisation ----------
export function aEnvoyer(t) { return all(t, { avecSupprimes: true }).filter(r => r._dirty); }
export async function marquerEnvoyes(t, envoyes) {
  const rows = [];
  for (const e of envoyes) {
    const r = cache.get(t).get(e.id);
    // Seulement si l'enregistrement n'a pas été modifié entre-temps.
    if (r && r.updated_at === e.updated_at) { const c = { ...r, _dirty: 0 }; cache.get(t).set(c.id, c); rows.push(c); }
  }
  if (rows.length) await ecrire(t, rows);
}
/** Applique un enregistrement reçu du serveur : la modification la plus récente l'emporte. */
export async function appliquerDistant(t, distants) {
  const rows = [];
  for (const d of distants) {
    const l = cache.get(t).get(d.id);
    if (l && l._dirty && l.updated_at > d.updated_at) continue;
    const r = { ...d, _dirty: 0 };
    if (l?._photo_locale) r._photo_locale = l._photo_locale;
    delete r.srv_updated_at;
    cache.get(t).set(r.id, r); rows.push(r);
  }
  if (rows.length) { await ecrire(t, rows); emit(t, 'serveur'); }
  return rows.length;
}

// ---------- Réglages locaux ----------
export function meta(cle, defaut = null) { const r = cache.get('meta').get(cle); return r ? r.valeur : defaut; }
export async function setMeta(cle, valeur) { const r = { cle, valeur }; cache.get('meta').set(cle, r); await ecrire('meta', [r]); }

// ---------- Photos (blobs locaux) ----------
export async function putPhoto(id, blob) { await ecrire('photos', [{ id, blob }]); }
export async function getPhoto(id) {
  if (memoire) return memoire.get('photos').get(id)?.blob || null;
  const r = await req(db.transaction('photos').objectStore('photos').get(id)); return r?.blob || null;
}
export async function supprimerPhoto(id) { await effacer('photos', [id]); }

/** Réglages propres à l'appareil, conservés quand on remplace ses données par celles du foyer. */
export const REGLAGES_APPAREIL = ['serveur', 'theme'];

/** Remise à zéro de l'appareil ; `garder` liste les réglages locaux à conserver. */
export async function toutEffacer({ garder = [] } = {}) {
  const gardes = garder.map(k => cache.get('meta')?.get(k)).filter(Boolean);
  for (const t of [...TABLES, ...LOCAL]) {
    if (memoire) memoire.get(t).clear();
    else { const tx = db.transaction(t, 'readwrite'); tx.objectStore(t).clear(); await new Promise(ok => { tx.oncomplete = ok; }); }
    cache.get(t)?.clear();
  }
  if (gardes.length) { gardes.forEach(r => cache.get('meta').set(r.cle, r)); await ecrire('meta', gardes); }
  emit('*');
}

/** Estimation de la place occupée localement (octets JSON). */
export function tailleLocale() {
  let n = 0; for (const t of TABLES) for (const r of cache.get(t).values()) n += JSON.stringify(r).length; return n;
}
