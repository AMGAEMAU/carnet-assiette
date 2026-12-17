// Le mot du coach et les suggestions de rééquilibrage.
// Règle de ton : factuel, encourageant, jamais culpabilisant ; on propose d'ajouter, pas de supprimer ou de sauter un repas.

import { FAMILLE } from './data/referentiels.js';
import { INDICATEURS } from './scoring.js';

const NOM = Object.fromEntries(INDICATEURS.map(i => [i.id, i.nom.toLowerCase()]));

const FORCES = {
  equilibre: 'La répartition de tes repas est solide.',
  variete: 'Tu varies bien tes aliments.',
  regularite: 'Tes repas sont réguliers, c’est une base précieuse.',
  qualite: 'Tes choix de produits sont de bonne qualité.',
  balance: 'Ta balance va dans le sens de ton objectif.',
};
const PISTES = {
  equilibre: 'Le point à travailler est l’équilibre : un fruit ou des légumes de plus par jour fait vite bouger ce score.',
  variete: 'Pour la variété, essaie un aliment que tu n’as pas mangé cette semaine.',
  regularite: 'La régularité peut progresser : des repas à heures proches d’un jour à l’autre aident à mieux gérer la faim.',
  qualite: 'Côté qualité, des produits plus bruts ou mieux notés au Nutri-Score feront la différence.',
  balance: 'La balance s’écarte de ton objectif : regarde surtout les en-cas et les boissons, ce sont les leviers les plus simples.',
};

/**
 * @param profil
 * @param jour  scores du jour (scoresJour)
 * @param evo   évolution 7 jours (evolution)
 */
export function motDuCoach(profil, jour, evo) {
  const prenom = profil.nom?.split(' ')[0] || '';
  if (!jour.stats.nbSaisies) {
    const n = evo.actuel.joursSaisis;
    return {
      titre: n ? 'Nouvelle journée' : 'Premier pas',
      texte: n ? `Tu as renseigné ${n} jour${n > 1 ? 's' : ''} sur les 7 derniers. Une saisie rapide après chaque repas suffit pour garder une vue juste.`
        : 'Commence par saisir ton prochain repas. Une saisie rapide prend une dizaine de secondes.',
    };
  }
  if (jour.balanceInfo && jour.balanceInfo.ecart < -25) {
    return { titre: 'Prends soin de toi', texte: 'Tes apports semblent nettement plus bas que ta dépense ces derniers jours. Manger trop peu fatigue et entretient l’envie de grignoter : un vrai repas complet est un bon choix. Si cela dure, parles-en à ton médecin.' };
  }
  const ids = INDICATEURS.map(i => i.id).filter(k => evo.actuel.moyennes[k] != null && (k !== 'balance' || profil.type === 'adulte_poids'));
  if (!ids.length) return { titre: 'C’est parti', texte: 'Continue à saisir tes repas : les tendances apparaissent après quelques jours.' };
  const tri = [...ids].sort((a, b) => evo.actuel.moyennes[b] - evo.actuel.moyennes[a]);
  const fort = tri[0], faible = tri[tri.length - 1];
  const progres = ids.filter(k => (evo.delta[k] ?? 0) >= 5).sort((a, b) => evo.delta[b] - evo.delta[a])[0];
  const parts = [];
  if (progres) parts.push(`Ton score de ${NOM[progres]} progresse de ${Math.round(evo.delta[progres])} points par rapport à la semaine précédente.`);
  else parts.push(FORCES[fort]);
  if (faible !== fort && evo.actuel.moyennes[faible] < 75) parts.push(PISTES[faible]);
  else parts.push('Garde ce rythme, il est bien installé.');
  const g = evo.actuel.moyennes.global;
  const titre = g == null ? 'En route' : g >= 80 ? `Très belle semaine${prenom ? ', ' + prenom : ''}` : g >= 60 ? 'Bonne dynamique' : 'Chaque repas compte';
  return { titre, texte: parts.join(' ') };
}

/** Ce qui est déjà couvert et ce qui manque aujourd'hui, en portions. */
export function bilanAssiette(profil, stats, P) {
  const enfant = profil.type === 'enfant'; const E = P.equilibre; const cat = enfant ? 'enfant' : 'adulte';
  const cibles = [
    { id: 'fl', nom: 'Fruits et légumes', cible: E.fl_cible[cat], val: stats.groupes.fl },
    { id: 'feculents', nom: 'Féculents et pain', cible: E.feculents_cible, val: stats.groupes.feculents },
    { id: 'proteines', nom: 'Protéines', cible: 2, val: stats.groupes.proteines },
    { id: 'laitiers', nom: 'Produits laitiers', cible: E.laitiers_cible[cat], val: stats.groupes.laitiers },
  ];
  return {
    couvert: cibles.filter(c => c.val >= c.cible * 0.9),
    manque: cibles.filter(c => c.val < c.cible * 0.9).map(c => ({ ...c, reste: Math.max(0, c.cible - c.val) })),
    moderer: stats.groupes.moderer,
  };
}

/** Suggestions pour le prochain repas ou en-cas, selon l'heure. */
export function suggestions(profil, stats, P, heureMin = new Date().getHours() * 60 + new Date().getMinutes()) {
  const out = []; if (!stats) return out;
  const b = bilanAssiette(profil, stats, P);
  const prochain = heureMin < 630 ? 'petit-déjeuner' : heureMin < 900 ? 'déjeuner' : heureMin < 1080 ? 'goûter' : heureMin < 1380 ? 'dîner' : null;
  const manque = Object.fromEntries(b.manque.map(m => [m.id, m]));
  if (manque.fl) {
    const r = Math.ceil(manque.fl.reste);
    out.push(prochain === 'goûter' ? 'Pour le goûter, un fruit complète bien la journée.'
      : `Il reste environ ${r} portion${r > 1 ? 's' : ''} de fruits ou légumes à placer${prochain ? ' : au ' + prochain + ', des crudités, une soupe ou un fruit en dessert' : ''}.`);
  }
  if (manque.proteines && prochain && ['déjeuner', 'dîner'].includes(prochain)) out.push(`Au ${prochain}, une source de protéines (œufs, poisson, viande, légumineuses) aidera à tenir jusqu’au repas suivant.`);
  if (manque.feculents && prochain && ['déjeuner', 'dîner', 'petit-déjeuner'].includes(prochain)) out.push('Un féculent au prochain repas (pain, pâtes, riz, pommes de terre) apporte de l’énergie durable.');
  if (manque.laitiers && profil.type === 'enfant') out.push('Un produit laitier (yaourt, fromage blanc, verre de lait) au goûter ou au dîner.');
  if (b.moderer > (profil.type === 'enfant' ? 1 : 1.5)) out.push('Pour les prochains en-cas, un fruit, un yaourt ou une poignée de fruits secs remplacent bien les produits sucrés ou salés.');
  if (stats.boissons.sucree > 0) out.push('Côté boissons, l’eau plate ou pétillante, éventuellement aromatisée d’un trait de citron, est la meilleure alliée.');
  else if (stats.boissons.eau < 500 && heureMin > 900) out.push('Pense à boire de l’eau régulièrement dans l’après-midi.');
  if (!out.length) out.push('Ta journée est bien construite. Continue simplement à écouter ta faim.');
  return out.slice(0, 3);
}

export function couleurFamille(id) { return `var(--f-${FAMILLE[id]?.couleur || 'plats'})`; }
