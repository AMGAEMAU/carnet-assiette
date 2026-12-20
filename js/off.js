// Open Food Facts : fiches produits par code-barres ou par nom.
// Seuls les champs utiles sont conservés, pour rester léger dans la base (offre gratuite).

import * as store from './store.js';
import { foyer } from './etat.js';

const API = 'https://world.openfoodfacts.org';
const CHAMPS = 'code,product_name,product_name_fr,generic_name_fr,brands,nutriscore_grade,nova_group,nutriments,serving_quantity,categories_tags';

/** Devine la famille de l'appli à partir des catégories Open Food Facts. */
export function familleDepuisCategories(tags = []) {
  const t = tags.join(' ');
  const regles = [
    [/en:(cheeses)/, 'fromage'],
    [/en:(yogurts|fermented-milk|milks|dairy-desserts|fromages-blancs|cottage)/, 'laitiers'],
    [/en:(breakfast-cereals|breads|crispbreads|rusks|cereal-bars|biscottes)/, 'pain'],
    [/en:(chocolates|biscuits|cakes|pastries|candies|confectioneries|sweet-spreads|jams|ice-creams|sweet-snacks|desserts|viennoiseries)/, 'sucre'],
    [/en:(chips|crisps|salty-snacks|appetizers|nuts|crackers)/, 'sale'],
    [/en:(pizzas|meals|sandwiches|prepared|ready-meals|burgers|quiches|lasagnes)/, 'plats'],
    [/en:(fats|butters|oils|vegetable-oils|mayonnaises|sauces|margarines)/, 'gras'],
    [/en:(meats|poultries|fishes|seafood|eggs|hams|sausages|tofu|plant-based-meat)/, 'proteines'],
    [/en:(pastas|rices|potatoes|legumes|lentils|semolinas|quinoa|cereals-and-their-products)/, 'feculents'],
    [/en:(fruits|compotes|fruit-based)/, 'fruits'],
    [/en:(vegetables|soups|salads|vegetable-based)/, 'legumes'],
  ];
  for (const [re, fam] of regles) if (re.test(t)) return fam;
  return null;
}

export function versAliment(p) {
  const n = p.nutriments || {};
  const num = v => (v === undefined || v === null || v === '' ? null : Number(v));
  return {
    source: 'off', code_barres: p.code, en_attente: false,
    nom: [p.product_name_fr || p.product_name || p.generic_name_fr || 'Produit ' + p.code, p.brands?.split(',')[0]].filter(Boolean).join(' · '),
    famille: familleDepuisCategories(p.categories_tags) || 'plats',
    famille_devinee: !familleDepuisCategories(p.categories_tags),
    portion_g: num(p.serving_quantity) || 100,
    kcal_100: num(n['energy-kcal_100g']) ?? (num(n.energy_100g) != null ? num(n.energy_100g) / 4.184 : null),
    proteines_100: num(n.proteins_100g), glucides_100: num(n.carbohydrates_100g), sucres_100: num(n.sugars_100g),
    lipides_100: num(n.fat_100g), ags_100: num(n['saturated-fat_100g']), fibres_100: num(n.fiber_100g), sel_100: num(n.salt_100g),
    nutriscore: /^[a-e]$/.test(p.nutriscore_grade || '') ? p.nutriscore_grade : null,
    nova: [1, 2, 3, 4].includes(Number(p.nova_group)) ? Number(p.nova_group) : null,
  };
}

async function getJson(url, ms = 8000) {
  const c = new AbortController(); const t = setTimeout(() => c.abort(), ms);
  try { const r = await fetch(url, { signal: c.signal }); if (!r.ok) throw new Error('HTTP ' + r.status); return await r.json(); }
  finally { clearTimeout(t); }
}

/**
 * Cherche un produit par code-barres : d'abord dans la base locale, puis sur Open Food Facts.
 * Hors ligne, crée une fiche « en attente » qui sera complétée à la reconnexion.
 * @returns {Promise<{aliment, statut: 'local'|'trouve'|'introuvable'|'en_attente'}>}
 */
export async function parCodeBarres(code) {
  code = String(code).replace(/\D/g, '');
  const local = store.all('aliments').find(a => a.code_barres === code);
  if (local && !local.en_attente) return { aliment: local, statut: 'local' };
  try {
    const j = await getJson(`${API}/api/v2/product/${code}.json?fields=${CHAMPS}`);
    if (j.status !== 1 || !j.product) return { aliment: null, statut: 'introuvable' };
    const a = await store.put('aliments', { ...(local || {}), ...versAliment(j.product), foyer_id: foyer()?.id });
    return { aliment: a, statut: 'trouve' };
  } catch (e) {
    if (local) return { aliment: local, statut: 'en_attente' };
    const a = await store.put('aliments', { source: 'off', code_barres: code, en_attente: true, nom: `Produit ${code} (à compléter)`, famille: 'plats', famille_devinee: true, portion_g: 100, foyer_id: foyer()?.id });
    return { aliment: a, statut: 'en_attente' };
  }
}

/** Recherche par nom (nécessite le réseau). */
export async function rechercher(terme) {
  const url = `${API}/cgi/search.pl?search_terms=${encodeURIComponent(terme)}&search_simple=1&action=process&json=1&page_size=12&lc=fr&fields=${CHAMPS}`;
  const j = await getJson(url, 10000);
  return (j.products || []).filter(p => p.code).map(p => ({ ...versAliment(p), id: null }));
}

/** Complète les fiches scannées hors ligne. */
export async function completerEnAttente() {
  const attente = store.all('aliments').filter(a => a.en_attente && a.code_barres);
  let n = 0;
  for (const a of attente) {
    try {
      const j = await getJson(`${API}/api/v2/product/${a.code_barres}.json?fields=${CHAMPS}`);
      if (j.status === 1 && j.product) { await store.put('aliments', { ...a, ...versAliment(j.product) }); n++; }
    } catch { break; }
  }
  return n;
}

/** Copie figée d'un aliment dans une saisie : la saisie reste lisible même si la fiche change. */
export function instantane(a) {
  const { id, nom, famille, kcal_100, proteines_100, glucides_100, sucres_100, lipides_100, ags_100, fibres_100, sel_100, nutriscore, nova, code_barres, source } = a;
  return { id, nom, famille, kcal_100, proteines_100, glucides_100, sucres_100, lipides_100, ags_100, fibres_100, sel_100, nutriscore, nova, code_barres, source };
}
