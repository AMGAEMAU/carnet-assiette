// Données de référence : familles d'aliments, portions « à la main », moments, boissons, activités.
// Les valeurs énergétiques sont des ordres de grandeur, suffisants pour suivre des tendances.

/** Groupes utilisés par le score d'équilibre. */
export const GROUPES = {
  fl: 'Fruits et légumes', feculents: 'Féculents et pain', proteines: 'Protéines',
  laitiers: 'Produits laitiers', gras: 'Matières grasses ajoutées', moderer: 'À modérer',
};

/**
 * Familles proposées en saisie rapide.
 * unite : repère de la main ; g : grammes pour une unité « normale » ; kcal : par 100 g ; qualite : note par défaut sur 100.
 */
export const FAMILLES = [
  { id: 'legumes', nom: 'Légumes', groupe: 'fl', unite: 'poing', g: 80, kcal: 30, qualite: 100, couleur: 'legumes', exemples: 'crudités, légumes cuits, soupe' },
  { id: 'fruits', nom: 'Fruits', groupe: 'fl', unite: 'poing', g: 120, kcal: 55, qualite: 100, couleur: 'fruits', exemples: 'un fruit, une compote' },
  { id: 'feculents', nom: 'Féculents', groupe: 'feculents', unite: 'poing', g: 150, kcal: 140, qualite: 80, couleur: 'feculents', exemples: 'pâtes, riz, pommes de terre, légumineuses' },
  { id: 'pain', nom: 'Pain, céréales', groupe: 'feculents', unite: 'paume', g: 50, kcal: 270, qualite: 75, couleur: 'pain', exemples: 'pain, biscottes, céréales du matin' },
  { id: 'proteines', nom: 'Viande, poisson, œufs', groupe: 'proteines', unite: 'paume', g: 110, kcal: 170, qualite: 80, couleur: 'proteines', exemples: 'viande, poisson, œufs, tofu' },
  { id: 'laitiers', nom: 'Lait, yaourt', groupe: 'laitiers', unite: 'pot', g: 125, kcal: 75, qualite: 85, couleur: 'laitiers', exemples: 'yaourt, fromage blanc, verre de lait' },
  { id: 'fromage', nom: 'Fromage', groupe: 'laitiers', unite: 'pouce', g: 30, kcal: 350, qualite: 65, couleur: 'fromage', exemples: 'une portion de fromage' },
  { id: 'gras', nom: 'Beurre, huile, sauce', groupe: 'gras', unite: 'pouce', g: 10, kcal: 750, qualite: 60, couleur: 'gras', exemples: 'beurre, huile, mayonnaise' },
  { id: 'sucre', nom: 'Produits sucrés', groupe: 'moderer', unite: 'poignée', g: 40, kcal: 450, qualite: 30, couleur: 'sucre', exemples: 'biscuits, chocolat, viennoiserie, dessert' },
  { id: 'sale', nom: 'Grignotage salé', groupe: 'moderer', unite: 'poignée', g: 30, kcal: 520, qualite: 30, couleur: 'sale', exemples: 'chips, biscuits apéritif' },
  { id: 'plats', nom: 'Plat tout prêt', groupe: 'moderer', unite: 'assiette', g: 300, kcal: 200, qualite: 40, couleur: 'plats', exemples: 'pizza, burger, plat cuisiné, sandwich' },
];
export const FAMILLE = Object.fromEntries(FAMILLES.map(f => [f.id, f]));

/** Repères de la main : ce qui aide à estimer sans balance. */
export const MAINS = {
  pouce: 'Pouce : une cuillère à soupe environ',
  paume: 'Paume : épaisseur et taille de la paume, sans les doigts',
  poing: 'Poing fermé : une portion de légumes ou de féculents cuits',
  'poignée': 'Poignée : ce que tient une main ouverte',
  pot: 'Pot ou verre : un yaourt, un bol de lait',
  assiette: 'Assiette : une part de plat complet',
};

export const TAILLES = [
  { id: 'peu', nom: 'Un peu', mult: 0.5 },
  { id: 'normal', nom: 'Normal', mult: 1 },
  { id: 'beaucoup', nom: 'Beaucoup', mult: 1.75 },
];
export const TAILLE = Object.fromEntries(TAILLES.map(t => [t.id, t]));

export const MOMENTS = [
  { id: 'petit_dej', nom: 'Petit-déjeuner', principal: true, de: 300, a: 630 },
  { id: 'dejeuner', nom: 'Déjeuner', principal: true, de: 660, a: 900 },
  { id: 'gouter', nom: 'Goûter', principal: false, de: 930, a: 1080 },
  { id: 'diner', nom: 'Dîner', principal: true, de: 1110, a: 1380 },
  { id: 'encas', nom: 'En-cas', principal: false, de: null, a: null },
];
export const MOMENT = Object.fromEntries(MOMENTS.map(m => [m.id, m]));
export function momentPourHeure(min) {
  const m = MOMENTS.find(x => x.de != null && min >= x.de && min <= x.a);
  return m ? m.id : 'encas';
}

/** Boissons : kcal pour 100 ml ; categorie sert aux scores. */
export const BOISSONS = [
  { id: 'eau', nom: 'Eau', kcal: 0, categorie: 'eau' },
  { id: 'cafe_the', nom: 'Café, thé, tisane', kcal: 2, categorie: 'neutre' },
  { id: 'lait', nom: 'Lait, boisson lactée', kcal: 50, categorie: 'neutre' },
  { id: 'jus', nom: 'Jus de fruits', kcal: 45, categorie: 'sucree' },
  { id: 'soda', nom: 'Soda, sirop', kcal: 42, categorie: 'sucree' },
  { id: 'zero', nom: 'Boisson « zéro »', kcal: 1, categorie: 'edulcoree' },
  { id: 'biere', nom: 'Bière', kcal: 42, categorie: 'alcool' },
  { id: 'vin', nom: 'Vin', kcal: 70, categorie: 'alcool' },
  { id: 'alcool_fort', nom: 'Apéritif, alcool fort', kcal: 220, categorie: 'alcool' },
];
export const BOISSON = Object.fromEntries(BOISSONS.map(b => [b.id, b]));
export const CONTENANTS = [
  { id: 'verre', nom: 'Verre', ml: 200 },
  { id: 'tasse', nom: 'Tasse', ml: 150 },
  { id: 'canette', nom: 'Canette', ml: 330 },
  { id: 'verre_vin', nom: 'Verre à vin', ml: 120 },
  { id: 'dose', nom: 'Dose (alcool fort)', ml: 40 },
  { id: 'bouteille', nom: 'Petite bouteille', ml: 500 },
];
export const CONTENANT = Object.fromEntries(CONTENANTS.map(c => [c.id, c]));

/** Activités : équivalent métabolique (MET), modéré. */
export const ACTIVITES = [
  { id: 'marche', nom: 'Marche', met: 3.5 },
  { id: 'marche_rapide', nom: 'Marche rapide, randonnée', met: 4.8 },
  { id: 'course', nom: 'Course à pied', met: 8.5 },
  { id: 'velo', nom: 'Vélo', met: 6 },
  { id: 'natation', nom: 'Natation', met: 7 },
  { id: 'musculation', nom: 'Renforcement, musculation', met: 5 },
  { id: 'sport_co', nom: 'Sport collectif, raquette', met: 7 },
  { id: 'danse', nom: 'Danse, fitness', met: 5.5 },
  { id: 'yoga', nom: 'Yoga, étirements', met: 2.5 },
  { id: 'jardinage', nom: 'Jardinage, bricolage', met: 4 },
  { id: 'menage', nom: 'Ménage, rangement actif', met: 3.3 },
  { id: 'autre', nom: 'Autre activité', met: 4 },
];
export const ACTIVITE = Object.fromEntries(ACTIVITES.map(a => [a.id, a]));
export const INTENSITES = [
  { id: 'legere', nom: 'Légère', mult: 0.8 },
  { id: 'moderee', nom: 'Modérée', mult: 1 },
  { id: 'soutenue', nom: 'Soutenue', mult: 1.25 },
];
export const INTENSITE = Object.fromEntries(INTENSITES.map(i => [i.id, i]));

export const NIVEAUX_ACTIVITE = [
  { id: 'faible', nom: 'Plutôt assis (bureau, peu de marche)', facteur: 1.35 },
  { id: 'moderee', nom: 'Moyennement actif (debout, marche régulière)', facteur: 1.55 },
  { id: 'elevee', nom: 'Très actif (métier physique, sport fréquent)', facteur: 1.75 },
];
export const NIVEAU_ACTIVITE = Object.fromEntries(NIVEAUX_ACTIVITE.map(n => [n.id, n]));

export const TYPES_PROFIL = [
  { id: 'adulte_poids', nom: 'Adulte, objectif de poids', court: 'Objectif poids' },
  { id: 'adulte_equilibre', nom: 'Adulte, objectif équilibre', court: 'Équilibre' },
  { id: 'enfant', nom: 'Enfant', court: 'Enfant' },
];
export const TYPE_PROFIL = Object.fromEntries(TYPES_PROFIL.map(t => [t.id, t]));
export const OBJECTIFS = {
  perdre: 'Perdre du poids', maintenir: 'Maintenir mon poids', prendre: 'Reprendre du poids', equilibre: 'Manger plus équilibré',
};

export const NUTRISCORE = ['a', 'b', 'c', 'd', 'e'];

export const CONTEXTE = {
  faim: ['Pas faim', 'Un peu', 'Faim', 'Très faim', 'Affamé'],
  humeur: ['Serein', 'Content', 'Fatigué', 'Stressé', 'Triste', 'Ennuyé', 'Énervé'],
  lieu: ['Maison', 'Travail, école', 'Restaurant', 'Chez des proches', 'Dehors, en route'],
  situation: ['Seul', 'En famille', 'Entre amis, collègues', 'Devant un écran'],
  apres: ['Rassasié', 'Encore faim', 'Trop mangé'],
};

export const COULEURS_PROFIL = ['#2F7D5B', '#C2603B', '#3D6FA8', '#8A5BB5', '#B7862A', '#2A8C8C'];

// ---------- Saisie à la pièce ----------
/** Poids moyen d'une pièce, reconnu d'après la précision saisie (premier motif trouvé). */
export const PIECES = [
  [/œuf|oeuf/i, 'œuf', 55],
  [/clémentine|clementine|mandarine/i, 'clémentine', 70],
  [/kiwi/i, 'kiwi', 75],
  [/abricot/i, 'abricot', 45],
  [/prune|mirabelle/i, 'prune', 35],
  [/fraise/i, 'fraise', 15],
  [/banane/i, 'banane', 120],
  [/pommes? de terre|patates?/i, 'pomme de terre', 100],
  [/pomme|poire|orange|pêche|peche|nectarine/i, 'fruit moyen', 150],
  [/tomate/i, 'tomate', 120],
  [/carotte/i, 'carotte', 80],
  [/petit[- ]suisse/i, 'petit-suisse', 60],
  [/yaourt|yogourt|crème dessert|creme dessert/i, 'pot', 125],
  [/biscotte/i, 'biscotte', 10],
  [/tranche.*pain|tartine|pain de mie/i, 'tranche de pain', 30],
  [/pain au chocolat|chocolatine/i, 'pain au chocolat', 70],
  [/croissant|viennoiserie|brioche/i, 'viennoiserie', 60],
  [/jambon/i, 'tranche de jambon', 45],
  [/saucisse|merguez/i, 'saucisse', 100],
  [/steak|burger/i, 'steak', 100],
  [/nugget|pané/i, 'nugget', 20],
  [/carré.*chocolat|chocolat/i, 'carré de chocolat', 5],
  [/cookie/i, 'cookie', 20],
  [/biscuit|gâteau sec|gateau sec/i, 'biscuit', 10],
  [/bonbon/i, 'bonbon', 5],
  [/portion|fromage/i, 'portion de fromage', 30],
];

/** Poids par défaut d'une pièce quand la précision ne dit rien. */
export const PIECE_DEFAUT = {
  legumes: 80, fruits: 120, feculents: 100, pain: 30, proteines: 55, laitiers: 125,
  fromage: 30, gras: 10, sucre: 10, sale: 3, plats: 300,
};

export function poidsPiece(famille, libelle = '') {
  const t = PIECES.find(([re]) => re.test(libelle || ''));
  return t ? t[2] : (PIECE_DEFAUT[famille] ?? FAMILLE[famille]?.g ?? 50);
}

/** Raccourcis de la saisie rapide pour ce qui se compte. */
export const PIECES_COURANTES = [
  { famille: 'proteines', libelle: 'œuf', g: 55, nom: 'Œuf' },
  { famille: 'fruits', libelle: 'fruit', g: 120, nom: 'Fruit' },
  { famille: 'laitiers', libelle: 'yaourt', g: 125, nom: 'Yaourt' },
  { famille: 'pain', libelle: 'tranche de pain', g: 30, nom: 'Tranche de pain' },
  { famille: 'proteines', libelle: 'tranche de jambon', g: 45, nom: 'Tranche de jambon' },
  { famille: 'sucre', libelle: 'biscuit', g: 10, nom: 'Biscuit' },
  { famille: 'sucre', libelle: 'carré de chocolat', g: 5, nom: 'Carré de chocolat' },
];

export const MESURES = [
  { id: 'main', nom: 'À la main' },
  { id: 'piece', nom: 'Pièces' },
  { id: 'g', nom: 'Grammes' },
];

// ---------- Composition moyenne par famille (pour 100 g) ----------
// Sert à estimer les nutriments des saisies rapides et à compléter une fiche produit incomplète.
// Valeurs cohérentes avec l'énergie de chaque famille (4 kcal/g protéines et glucides, 9 kcal/g lipides, 2 kcal/g fibres).
export const NUTRI_FAMILLE = {
  legumes:   { proteines: 1.5, glucides: 4,   sucres: 2.5, lipides: 0.3, ags: 0.05, fibres: 2.5, sel: 0.1 },
  fruits:    { proteines: 0.7, glucides: 12,  sucres: 10,  lipides: 0.3, ags: 0.05, fibres: 2.2, sel: 0 },
  feculents: { proteines: 4.5, glucides: 27,  sucres: 0.8, lipides: 1,   ags: 0.2,  fibres: 2.5, sel: 0.3 },
  pain:      { proteines: 9,   glucides: 52,  sucres: 4,   lipides: 2.5, ags: 0.5,  fibres: 4,   sel: 1.2 },
  proteines: { proteines: 22,  glucides: 0.5, sucres: 0.3, lipides: 9,   ags: 3,    fibres: 0,   sel: 0.6 },
  laitiers:  { proteines: 4.5, glucides: 6.5, sucres: 6,   lipides: 3,   ags: 2,    fibres: 0,   sel: 0.1 },
  fromage:   { proteines: 24,  glucides: 1,   sucres: 0.5, lipides: 28,  ags: 18,   fibres: 0,   sel: 1.5 },
  gras:      { proteines: 0.5, glucides: 0.5, sucres: 0.5, lipides: 83,  ags: 35,   fibres: 0,   sel: 0.3 },
  sucre:     { proteines: 5.5, glucides: 60,  sucres: 38,  lipides: 21,  ags: 11,   fibres: 2,   sel: 0.4 },
  sale:      { proteines: 7,   glucides: 50,  sucres: 3,   lipides: 32,  ags: 4,    fibres: 4,   sel: 1.6 },
  plats:     { proteines: 9,   glucides: 22,  sucres: 3,   lipides: 8,   ags: 3.5,  fibres: 1.8, sel: 1.1 },
};

/** Composition des boissons, pour 100 ml (l'énergie de l'alcool n'est rattachée à aucun nutriment). */
export const NUTRI_BOISSON = {
  lait: { proteines: 3.3, glucides: 4.8, sucres: 4.8, lipides: 1.6, ags: 1, fibres: 0, sel: 0.1 },
  jus: { proteines: 0.5, glucides: 10, sucres: 9, lipides: 0.1, ags: 0, fibres: 0.2, sel: 0 },
  soda: { proteines: 0, glucides: 10.5, sucres: 10.5, lipides: 0, ags: 0, fibres: 0, sel: 0 },
  biere: { proteines: 0.4, glucides: 3, sucres: 0.2, lipides: 0, ags: 0, fibres: 0, sel: 0 },
  vin: { proteines: 0.1, glucides: 0.3, sucres: 0.3, lipides: 0, ags: 0, fibres: 0, sel: 0 },
  alcool_fort: { proteines: 0, glucides: 0.5, sucres: 0.5, lipides: 0, ags: 0, fibres: 0, sel: 0 },
};
