// Données d'exemple : deux profils et un mois de saisies, pour découvrir l'application.
// Tout est marqué « exemple » : ces données ne sont jamais synchronisées ni exportées, et se suppriment en un geste.

import * as store from '../store.js';
import { foyer, creerFoyer, choisirProfil } from '../etat.js';
import { GENERIQUE } from './aliments-generiques.js';
import { instantane } from '../off.js';
import { addDays, today, uuid } from '../util.js';

function alea(graine) { let s = graine >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

const LEG = ['carottes', 'haricots verts', 'salade', 'courgettes', 'tomates', 'brocoli', 'poireaux', 'soupe de légumes', 'épinards', 'chou-fleur'];
const FRU = ['pomme', 'banane', 'clémentine', 'poire', 'kiwi', 'raisin'];
const FEC = ['pâtes', 'riz', 'pommes de terre', 'semoule', 'lentilles', 'quinoa'];
const PRO = ['poulet', 'œufs', 'poisson blanc', 'saumon', 'jambon', 'steak haché', 'tofu'];
const SUC = ['biscuits', 'chocolat', 'viennoiserie', 'glace', 'gâteau'];

export async function chargerExemples() {
  const f = foyer() || await creerFoyer('Notre foyer');
  const r = alea(42);
  const pick = a => a[Math.floor(r() * a.length)];
  const fam = (famille, libelle, nb = 1, taille = 'normal') => ({ type: 'famille', famille, libelle, nb, taille });
  const ali = (id, grammes) => { const a = GENERIQUE[id]; return { type: 'aliment', aliment: instantane(a), grammes: grammes ?? a.portion_g }; };
  const boi = (boisson, contenant, nb = 1) => ({ type: 'boisson', boisson, contenant, nb });

  const muesli = await store.put('aliments', { source: 'off', code_barres: '3000000000017', nom: 'Muesli aux fruits · Exemple', famille: 'pain', portion_g: 45, kcal_100: 370, proteines_100: 9, glucides_100: 62, sucres_100: 18, lipides_100: 7, fibres_100: 8, sel_100: 0.1, nutriscore: 'b', nova: 3, foyer_id: f.id, exemple: true });

  const alex = await store.put('profils', { foyer_id: f.id, nom: 'Alex (exemple)', type: 'adulte_poids', objectif: 'perdre', annee_naissance: 1984, sexe: 'h', taille_cm: 178, activite_habituelle: 'faible', contraintes: ['pas de champignons'], couleur: '#2F7D5B', ordre: 0, partage: false, exemple: true });
  const leo = await store.put('profils', { foyer_id: f.id, nom: 'Léo (exemple)', type: 'enfant', objectif: 'equilibre', annee_naissance: 2018, sexe: 'h', taille_cm: 128, activite_habituelle: 'moderee', contraintes: [], couleur: '#C2603B', ordre: 1, partage: true, exemple: true });

  const fin = today(); const N = 34;
  const saisies = [], activites = [], pesees = [];
  const S = (profil, date, moment, heure, items, contexte) => saisies.push({ id: uuid(), foyer_id: f.id, profil_id: profil.id, date, moment, heure, items, contexte: contexte || null, exemple: true });

  for (let i = N - 1; i >= 0; i--) {
    const d = addDays(fin, -i); const progres = 1 - i / N; // les dernières semaines sont plus équilibrées
    const weekend = [0, 6].includes(new Date(d).getDay());
    if (i === 0) {
      // Aujourd'hui : petit-déjeuner et déjeuner seulement, pour montrer une journée en cours.
      S(alex, d, 'petit_dej', '07:20', [ali('gen-pain-complet', 60), fam('gras', 'beurre'), ali('gen-yaourt-nature'), boi('cafe_the', 'tasse')]);
      S(alex, d, 'dejeuner', '12:35', [fam('legumes', 'salade de tomates'), fam('feculents', 'riz'), fam('proteines', 'poulet'), boi('eau', 'verre', 2)], { faim: 'Faim', humeur: 'Serein', lieu: 'Travail, école', situation: 'Entre amis, collègues', apres: 'Rassasié' });
      S(leo, d, 'petit_dej', '07:40', [{ type: 'aliment', aliment: instantane(muesli), grammes: 40 }, ali('gen-lait-demi-ecreme'), fam('fruits', 'banane')]);
      S(leo, d, 'dejeuner', '12:00', [fam('legumes', 'carottes râpées'), fam('feculents', 'pâtes'), fam('proteines', 'poisson blanc'), fam('laitiers', 'yaourt'), boi('eau', 'verre', 2)]);
      continue;
    }
    if (r() < 0.06) continue; // quelques journées oubliées
    // ---- Alex ----
    const pdj = r() < 0.5
      ? [ali('gen-baguette', 100), fam('gras', 'beurre', 2), ali('gen-confiture', 30), boi('cafe_the', 'tasse')]
      : [{ type: 'aliment', aliment: instantane(muesli), grammes: 70 }, ali('gen-lait-demi-ecreme', 250), boi('cafe_the', 'tasse')];
    if (r() < 0.3 + progres * 0.4) pdj.push(fam('fruits', pick(FRU)));
    S(alex, d, 'petit_dej', `07:${String(5 + Math.floor(r() * 40)).padStart(2, '0')}`, pdj);

    const grosse = () => (r() < 0.5 - progres * 0.45 ? 'beaucoup' : 'normal');
    const double = () => (r() < 0.45 - progres * 0.4 ? 2 : 1);
    if (r() < 0.25 - progres * 0.1) {
      S(alex, d, 'dejeuner', '12:50', [ali('gen-sandwich-jambon-beurre', 250), ali('gen-chips'), fam('sucre', 'cookie', 1, 'beaucoup'), boi('soda', 'canette')], r() < 0.5 ? { faim: 'Très faim', humeur: 'Stressé', lieu: 'Dehors, en route', situation: 'Seul', apres: 'Trop mangé' } : null);
    } else {
      const dej = [fam('feculents', pick(FEC), double(), grosse()), fam('proteines', pick(PRO), 1, grosse()), fam('gras', 'huile, sauce'), boi('eau', 'verre', 2)];
      if (r() < 0.7 - progres * 0.4) dej.push(fam('pain', 'pain'));
      if (r() < 0.45 + progres * 0.45) dej.unshift(fam('legumes', pick(LEG), r() < 0.4 ? 2 : 1));
      if (r() < 0.5 - progres * 0.2) dej.push(fam('fromage', 'fromage', r() < 0.4 ? 2 : 1));
      if (r() < 0.35 + progres * 0.3) dej.push(fam('fruits', pick(FRU))); else dej.push(fam('sucre', pick(SUC)));
      S(alex, d, 'dejeuner', `12:${String(10 + Math.floor(r() * 45)).padStart(2, '0')}`, dej);
    }
    if (r() < 0.6 - progres * 0.35) S(alex, d, 'encas', `16:${String(Math.floor(r() * 50)).padStart(2, '0')}`, [(r() < 0.6 ? fam('sucre', pick(SUC), r() < 0.4 ? 2 : 1, r() < 0.4 ? 'beaucoup' : 'normal') : fam('sale', 'chips', 1, r() < 0.4 ? 'beaucoup' : 'normal'))], r() < 0.7 ? { faim: pick(['Pas faim', 'Un peu']), humeur: pick(['Fatigué', 'Stressé', 'Ennuyé']), lieu: 'Travail, école', situation: pick(['Seul', 'Devant un écran']), apres: pick(['Rassasié', 'Trop mangé']) } : null);
    const din = [fam('feculents', pick(FEC), double(), grosse()), fam('gras', 'beurre, huile'), boi('eau', 'verre', 2)];
    if (r() < 0.6 - progres * 0.4) din.push(fam('pain', 'pain'));
    if (r() < 0.5 + progres * 0.4) din.unshift(fam('legumes', pick(LEG), r() < 0.5 ? 2 : 1));
    if (r() < 0.7) din.push(fam('proteines', pick(PRO), 1, grosse()));
    if (r() < 0.45 - progres * 0.25) din.push(fam('fromage', 'fromage'));
    if (r() < 0.55 - progres * 0.4) din.push(fam('sucre', pick(SUC)));
    if (weekend && r() < 0.6) { din.push(boi('vin', 'verre_vin', r() < 0.5 ? 2 : 1)); if (r() < 0.5) din.push(fam('sale', 'apéritif', 2)); }
    if (r() < 0.2) { din.length = 0; din.push(ali('gen-pizza', 400), fam('sucre', 'glace'), boi('soda', 'verre')); }
    S(alex, d, 'diner', `${r() < 0.3 ? '20' : '19'}:${String(10 + Math.floor(r() * 45)).padStart(2, '0')}`, din, r() < 0.4 ? { faim: pick(['Faim', 'Très faim']), humeur: pick(['Serein', 'Fatigué', 'Content']), lieu: 'Maison', situation: pick(['En famille', 'Devant un écran']), apres: pick(['Rassasié', 'Rassasié', 'Trop mangé']) } : null);

    if (r() < 0.45) activites.push({ id: uuid(), foyer_id: f.id, profil_id: alex.id, date: d, type: pick(['marche', 'marche_rapide', 'velo']), duree_min: pick([30, 40, 45, 60]), intensite: 'moderee', exemple: true });
    if (r() < 0.35) activites.push({ id: uuid(), foyer_id: f.id, profil_id: alex.id, date: d, type: 'autre', pas: 6000 + Math.floor(r() * 6000), exemple: true });
    if (i % 7 === 3 || i === N - 1) pesees.push({ id: uuid(), foyer_id: f.id, profil_id: alex.id, date: d, poids_kg: Math.round((86.6 - (N - i) * 0.045 + (r() - 0.5) * 0.6) * 10) / 10, exemple: true });

    // ---- Léo ----
    S(leo, d, 'petit_dej', '07:40', r() < 0.5 ? [ali('gen-cereales-du-petit-dejeuner', 35), ali('gen-lait-demi-ecreme')] : [ali('gen-baguette', 40), ali('gen-pate-a-tartiner'), ali('gen-lait-demi-ecreme')]);
    const dl = [fam('feculents', pick(FEC)), fam('proteines', pick(PRO)), boi('eau', 'verre')];
    if (r() < 0.6) dl.unshift(fam('legumes', pick(LEG)));
    dl.push(r() < 0.5 ? fam('fruits', pick(FRU)) : fam('laitiers', 'fromage blanc'));
    S(leo, d, 'dejeuner', '12:00', dl);
    S(leo, d, 'gouter', '16:30', r() < 0.45 ? [fam('fruits', pick(FRU)), fam('laitiers', 'yaourt')] : [fam('sucre', pick(SUC)), r() < 0.4 ? boi('jus', 'verre') : boi('eau', 'verre')]);
    const dnl = [fam('feculents', pick(FEC)), fam('laitiers', 'yaourt'), boi('eau', 'verre')];
    if (r() < 0.55) dnl.unshift(fam('legumes', pick(LEG)));
    if (r() < 0.5) dnl.push(fam('proteines', pick(PRO)));
    if (r() < 0.3) dnl.push(fam('fromage', 'fromage'));
    S(leo, d, 'diner', '19:00', dnl);
  }

  await store.putMany('saisies', saisies);
  await store.putMany('activites', activites);
  await store.putMany('pesees', pesees);
  await store.put('repas_types', { foyer_id: f.id, profil_id: alex.id, nom: 'Petit-déj tartines', moment: 'petit_dej', items: [ali('gen-pain-complet', 60), fam('gras', 'beurre'), ali('gen-yaourt-nature'), boi('cafe_the', 'tasse')], utilisations: 9, exemple: true });
  await store.put('repas_types', { foyer_id: f.id, profil_id: alex.id, nom: 'Café seul', moment: 'encas', items: [boi('cafe_the', 'tasse')], utilisations: 4, exemple: true });
  await store.put('repas_types', { foyer_id: f.id, profil_id: leo.id, nom: 'Goûter fruit et yaourt', moment: 'gouter', items: [fam('fruits', 'pomme'), fam('laitiers', 'yaourt')], utilisations: 6, exemple: true });
  await store.put('pistes', { foyer_id: f.id, profil_id: alex.id, horizon: 'court', titre: 'Un fruit au petit-déjeuner', detail: 'Ajouter une clémentine ou une pomme aux tartines du matin.', statut: 'adoptee', source: 'exemple', exemple: true });
  await choisirProfil(alex.id);
}

export function exemplesPresents() { return store.all('profils').some(p => p.exemple); }

export async function supprimerExemples() {
  for (const t of store.TABLES) {
    const ids = store.all(t, { avecSupprimes: true }).filter(r => r.exemple).map(r => r.id);
    if (ids.length) await store.purger(t, ids);
  }
  await store.setMeta('profil_actif', null);
}
