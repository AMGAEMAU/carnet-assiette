// Export et import complets. Le fichier JSON est à la fois la sauvegarde et la passerelle de migration
// (Supabase → PocketBase ou tout autre outil). Format documenté dans docs/FORMAT_EXPORT.md.

import * as store from './store.js';
import { VERSION_APPLI, foyer } from './etat.js';
import { nowIso } from './util.js';
import { blobVersDataUrl } from './photo.js';

export const FORMAT_EXPORT = 'suivi-alim/export';

function nettoyer(r) { const c = { ...r }; for (const k of store.CHAMPS_LOCAUX) delete c[k]; return c; }

export async function exporterJSON({ avecPhotos = false, avecSupprimes = true } = {}) {
  const tables = {};
  for (const t of store.TABLES) tables[t] = store.all(t, { avecSupprimes }).filter(r => !r.exemple).map(nettoyer);
  const out = { format: FORMAT_EXPORT, version_format: 1, application: 'Carnet d’Assiette', version_application: VERSION_APPLI, exporte_le: nowIso(), foyer_id: foyer()?.id || null, tables };
  if (avecPhotos) {
    out.photos = {};
    for (const s of store.all('saisies')) {
      const id = s.photo?.id; if (!id) continue;
      const b = await store.getPhoto(id); if (b) out.photos[id] = await blobVersDataUrl(b);
    }
  }
  return out;
}

export function compter(exp) { return Object.fromEntries(Object.entries(exp.tables || {}).map(([t, r]) => [t, r.length])); }

const csvVal = v => {
  if (v == null) return '';
  const s = typeof v === 'object' ? JSON.stringify(v) : String(v);
  return /[";\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
};
/** CSV séparé par des points-virgules (ouverture directe dans Excel en français). */
export function versCSV(rows) {
  if (!rows.length) return '';
  const cols = [...new Set(rows.flatMap(r => Object.keys(r)))];
  return '﻿' + [cols.join(';'), ...rows.map(r => cols.map(c => csvVal(r[c])).join(';'))].join('\r\n');
}
export function exporterCSV(table) { return versCSV(store.all(table).filter(r => !r.exemple).map(nettoyer)); }

/** Vérifie un fichier d'export avant import. */
export function verifier(obj) {
  const erreurs = [];
  if (!obj || obj.format !== FORMAT_EXPORT) erreurs.push('Ce fichier n’est pas un export de Carnet d’Assiette.');
  else if (obj.version_format > 1) erreurs.push('Ce fichier vient d’une version plus récente de l’application.');
  else for (const [t, rows] of Object.entries(obj.tables || {})) {
    if (!store.TABLES.includes(t)) erreurs.push(`Table inconnue : ${t}`);
    else if (!Array.isArray(rows) || rows.some(r => !r.id)) erreurs.push(`Table ${t} : enregistrements sans identifiant.`);
  }
  return erreurs;
}

/**
 * Importe un export.
 * mode 'fusion' : ajoute et met à jour sans rien effacer ; 'remplacer' : vide d'abord l'appareil.
 * Le foyer de l'export devient le foyer de l'appareil, sauf en fusion avec un foyer existant (les données y sont rattachées).
 */
export async function importer(obj, { mode = 'fusion' } = {}) {
  const err = verifier(obj); if (err.length) throw new Error(err.join(' '));
  const avant = Object.fromEntries(store.TABLES.map(t => [t, store.count(t)]));
  if (mode === 'remplacer') await store.toutEffacer({ garder: store.REGLAGES_APPAREIL });
  const cible = mode === 'fusion' ? foyer() : null;
  for (const t of store.TABLES) {
    let rows = obj.tables[t] || [];
    if (cible) {
      if (t === 'foyers') continue;
      rows = rows.map(r => ('foyer_id' in r ? { ...r, foyer_id: cible.id } : r));
    }
    // Dates d'origine conservées ; marqués « à envoyer » pour rejoindre le serveur s'il est configuré.
    await store.putMany(t, rows.map(r => ({ ...r, _dirty: 1 })), { aEnvoyer: false });
  }
  if (!cible) { const f = obj.foyer_id || obj.tables.foyers?.[0]?.id; if (f) await store.setMeta('foyer_id', f); }
  if (obj.photos) {
    for (const [id, url] of Object.entries(obj.photos)) { const b = await (await fetch(url)).blob(); await store.putPhoto(id, b); }
  }
  const apres = Object.fromEntries(store.TABLES.map(t => [t, store.count(t)]));
  return { avant, apres, attendu: compter(obj) };
}
