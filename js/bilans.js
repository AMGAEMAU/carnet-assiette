// Bilans journalier, hebdomadaire et mensuel, calculés à la demande.

import { resumePeriode, portionsMoyennes, tendancePoids, statsJour, INDICATEURS, nutrimentsJour, nutrimentsPeriode } from './scoring.js';
import { addDays, debutSemaine, debutMois, finMois, daysBetween, avg, sum, today, fmtDate, moisLabel } from './util.js';
import { CONTEXTE } from './data/referentiels.js';

export function bornes(type, dateRef) {
  if (type === 'jour') return { debut: dateRef, fin: dateRef };
  if (type === 'semaine') { const d = debutSemaine(dateRef); return { debut: d, fin: addDays(d, 6) }; }
  return { debut: debutMois(dateRef), fin: finMois(dateRef) };
}

export function titreBilan(type, dateRef) {
  const { debut, fin } = bornes(type, dateRef);
  if (type === 'jour') return `Bilan du ${fmtDate(dateRef, { annee: true })}`;
  if (type === 'semaine') return `Semaine du ${fmtDate(debut, { jour: false })} au ${fmtDate(fin, { jour: false, annee: true })}`;
  return `Bilan de ${moisLabel(dateRef)}`;
}

function frequences(liste) {
  const m = {}; liste.filter(Boolean).forEach(v => { m[v] = (m[v] || 0) + 1; });
  return Object.entries(m).sort((a, b) => b[1] - a[1]);
}

export function bilan(idx, type, dateRef, P) {
  const { debut, fin: finTheo } = bornes(type, dateRef);
  const fin = finTheo > today() ? today() : finTheo;
  const n = Math.max(1, daysBetween(debut, fin) + 1);
  const res = resumePeriode(idx, fin, n, P);
  const prec = resumePeriode(idx, addDays(debut, -1), daysBetween(debut, finTheo) + 1, P);
  const jours = res.jours.filter(j => j.stats.nbSaisies);
  const st = jours.map(j => j.stats);
  const profil = idx.profil;

  const indic = INDICATEURS.filter(i => i.id !== 'balance' || profil.type === 'adulte_poids').map(i => ({
    ...i, valeur: res.moyennes[i.id], avant: prec.moyennes[i.id],
    delta: res.moyennes[i.id] != null && prec.moyennes[i.id] != null ? res.moyennes[i.id] - prec.moyennes[i.id] : null,
  }));
  const notes = indic.filter(i => i.valeur != null).sort((a, b) => b.valeur - a.valeur);

  const ctx = st.flatMap(s => s.contextes);
  const faimIdx = ctx.map(c => CONTEXTE.faim.indexOf(c.faim)).filter(i => i >= 0);
  const repas = {
    principaux_moy: avg(st.map(s => s.principauxPresents)),
    encas_moy: avg(st.map(s => s.encas)),
    jours_complets: st.filter(s => s.complet).length,
  };
  const boissons = {
    eau_ml_moy: avg(st.map(s => s.boissons.eau)),
    sucree_ml_moy: avg(st.map(s => s.boissons.sucree)),
    verres_alcool_total: sum(st.map(s => s.boissons.verres_alcool)),
  };
  const energie = profil.type === 'adulte_poids' ? {
    apports_moy: avg(st.filter(s => s.complet).map(s => s.kcal)),
    depense_moy: avg(st.filter(s => s.complet && s.depense).map(s => s.depense.total)),
    ecart_lisse: res.jours[res.jours.length - 1]?.balanceInfo?.ecart ?? null,
  } : null;

  const classement = jours.filter(j => j.global != null).sort((a, b) => b.global - a.global);
  return {
    type, debut, fin: finTheo, finEffective: fin, titre: titreBilan(type, dateRef), profil,
    joursPeriode: daysBetween(debut, finTheo) + 1, joursSaisis: jours.length,
    global: res.moyennes.global, globalAvant: prec.moyennes.global,
    indicateurs: indic,
    pointFort: notes[0] || null,
    pointAttention: notes.length > 1 ? notes[notes.length - 1] : null,
    portions: portionsMoyennes(idx, fin, n, P),
    repas, boissons, energie,
    poids: profil.type === 'adulte_poids' ? tendancePoids(idx, fin, Math.max(n, 14)) : null,
    contexte: ctx.length ? {
      saisies: ctx.length,
      faim_moy: faimIdx.length ? avg(faimIdx) : null,
      humeurs: frequences(ctx.map(c => c.humeur)),
      situations: frequences(ctx.map(c => c.situation)),
      lieux: frequences(ctx.map(c => c.lieu)),
      apres: frequences(ctx.map(c => c.apres)),
    } : null,
    meilleur: classement[0] || null,
    aRevoir: classement.length > 1 ? classement[classement.length - 1] : null,
    jours: res.jours,
    statsJour: type === 'jour' ? statsJour(idx, dateRef, P) : null,
    // repères ANSES pour l'adulte : pas de détail des nutriments pour un profil enfant
    nutriments: profil.type === 'enfant' ? null : type === 'jour' ? nutrimentsJour(idx, dateRef, P) : nutrimentsPeriode(idx, debut, fin, P),
  };
}
