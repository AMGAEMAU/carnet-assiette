// Graphiques en SVG, dessinés à la main (aucune bibliothèque, fonctionne hors ligne).
// Toutes les couleurs viennent des variables CSS du thème.

import { esc, fmtDateCourt, round } from './util.js';
import { FAMILLES } from './data/referentiels.js';

/** Anneau de score (0–100). */
export function anneau(valeur, { taille = 112, epaisseur = 10, libelle = 'Score' } = {}) {
  const r = (taille - epaisseur) / 2, c = 2 * Math.PI * r;
  const v = valeur == null ? 0 : Math.max(0, Math.min(100, valeur));
  const ton = valeur == null ? 'var(--line)' : v >= 75 ? 'var(--good)' : v >= 50 ? 'var(--accent)' : 'var(--warn)';
  return `<svg class="anneau" viewBox="0 0 ${taille} ${taille}" width="${taille}" height="${taille}" role="img" aria-label="${esc(libelle)} : ${valeur == null ? 'pas encore de donnée' : Math.round(v) + ' sur 100'}">
    <circle cx="${taille / 2}" cy="${taille / 2}" r="${r}" fill="none" stroke="var(--surface-2)" stroke-width="${epaisseur}"/>
    <circle cx="${taille / 2}" cy="${taille / 2}" r="${r}" fill="none" stroke="${ton}" stroke-width="${epaisseur}" stroke-linecap="round"
      stroke-dasharray="${(c * v / 100).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 ${taille / 2} ${taille / 2})"/>
    <text x="50%" y="50%" text-anchor="middle" dominant-baseline="central" class="anneau-val" fill="var(--ink)">${valeur == null ? '–' : Math.round(v)}</text>
  </svg>`;
}

/**
 * L'assiette du jour : chaque famille occupe une part proportionnelle à ses portions.
 * @param portions  { famille: nombre de portions }
 */
export function assiette(portions, { taille = 200 } = {}) {
  const items = FAMILLES.map(f => ({ f, v: portions[f.id] || 0 })).filter(x => x.v > 0.01);
  const total = items.reduce((s, x) => s + x.v, 0);
  const cx = taille / 2, R = taille / 2 - 6, r = R * 0.55;
  let svg = `<svg class="assiette" viewBox="0 0 ${taille} ${taille}" width="${taille}" height="${taille}" role="img" aria-label="Assiette du jour : ${items.map(x => `${x.f.nom} ${round(x.v, 1)} portion`).join(', ') || 'vide'}">`;
  svg += `<circle cx="${cx}" cy="${cx}" r="${R + 4}" fill="var(--plate)" stroke="var(--line)"/>`;
  if (!total) {
    svg += `<circle cx="${cx}" cy="${cx}" r="${r}" fill="none" stroke="var(--line)" stroke-dasharray="4 5"/>`;
    svg += `<text x="50%" y="50%" text-anchor="middle" dominant-baseline="central" class="assiette-vide" fill="var(--ink-2)">Assiette vide</text>`;
    return svg + '</svg>';
  }
  let a0 = -Math.PI / 2;
  for (const { f, v } of items) {
    const a1 = a0 + (v / total) * Math.PI * 2;
    const gap = items.length > 1 ? 0.025 : 0;
    const p = (a, rad) => [cx + rad * Math.cos(a), cx + rad * Math.sin(a)];
    const [x0, y0] = p(a0 + gap, R), [x1, y1] = p(a1 - gap, R), [x2, y2] = p(a1 - gap, r), [x3, y3] = p(a0 + gap, r);
    const large = a1 - a0 > Math.PI ? 1 : 0;
    if (items.length === 1) {
      svg += `<circle cx="${cx}" cy="${cx}" r="${(R + r) / 2}" fill="none" stroke="var(--f-${f.couleur})" stroke-width="${R - r}"><title>${esc(f.nom)}</title></circle>`;
    } else {
      svg += `<path d="M${x0.toFixed(1)} ${y0.toFixed(1)}A${R} ${R} 0 ${large} 1 ${x1.toFixed(1)} ${y1.toFixed(1)}L${x2.toFixed(1)} ${y2.toFixed(1)}A${r} ${r} 0 ${large} 0 ${x3.toFixed(1)} ${y3.toFixed(1)}Z" fill="var(--f-${f.couleur})"><title>${esc(f.nom)} : ${round(v, 1)} portion(s)</title></path>`;
    }
    a0 = a1;
  }
  svg += `<text x="50%" y="47%" text-anchor="middle" class="assiette-total" fill="var(--ink)">${round(total, 1).toLocaleString('fr-FR')}</text>`;
  svg += `<text x="50%" y="60%" text-anchor="middle" class="assiette-unite" fill="var(--ink-2)">portions</text>`;
  return svg + '</svg>';
}

/**
 * Courbes sur un axe de dates.
 * @param series [{ nom, couleur, points: [{ x: 'AAAA-MM-JJ', y }] , epaisseur }]
 */
export function courbes(series, { jours, ymin = 0, ymax = 100, hauteur = 220, unite = '', graduations = null, bande = null } = {}) {
  const W = Math.round(Math.max(300, Math.min(640, (globalThis.innerWidth || 640) - 72))), H = hauteur, g = 40, d = 16, h = 14, b = 28;
  const n = jours.length; if (!n) return '';
  const X = i => g + (n === 1 ? (W - g - d) / 2 : i * (W - g - d) / (n - 1));
  const Y = v => h + (1 - (v - ymin) / (ymax - ymin || 1)) * (H - h - b);
  const ticks = graduations || [ymin, (ymin + ymax) / 2, ymax];
  let s = `<svg class="courbes" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(series.map(x => x.nom).join(', '))}">`;
  if (bande) s += `<rect x="${g}" y="${Y(bande[1])}" width="${W - g - d}" height="${Y(bande[0]) - Y(bande[1])}" fill="var(--band)"/>`;
  for (const t of ticks) s += `<line x1="${g}" x2="${W - d}" y1="${Y(t)}" y2="${Y(t)}" stroke="var(--grid)"/><text x="${g - 6}" y="${Y(t)}" text-anchor="end" dominant-baseline="central" class="axe">${round(t, 1).toLocaleString('fr-FR')}${unite}</text>`;
  const pas = Math.max(1, Math.ceil(n / 7));
  jours.forEach((j, i) => { if (i % pas === 0 || i === n - 1) s += `<text x="${X(i)}" y="${H - 8}" text-anchor="middle" class="axe">${fmtDateCourt(j)}</text>`; });
  for (const se of series) {
    const pts = se.points.map(p => ({ i: jours.indexOf(p.x), y: p.y })).filter(p => p.i >= 0 && p.y != null);
    if (!pts.length) continue;
    // Segments continus seulement entre jours renseignés proches.
    const segments = []; let cur = null; let prev = null;
    for (const p of pts) { if (prev == null || p.i - prev > (se.relier || 3)) { cur = []; segments.push(cur); } cur.push(p); prev = p.i; }
    for (const seg of segments) {
      const dpath = seg.map((p, k) => `${k ? 'L' : 'M'}${X(p.i).toFixed(1)} ${Y(p.y).toFixed(1)}`).join('');
      if (se.aire && seg.length > 1) s += `<path d="${dpath}L${X(seg[seg.length - 1].i).toFixed(1)} ${Y(ymin)}L${X(seg[0].i).toFixed(1)} ${Y(ymin)}Z" fill="${se.couleur}" opacity=".12"/>`;
      s += `<path d="${dpath}" fill="none" stroke="${se.couleur}" stroke-width="${se.epaisseur || 2}" stroke-linejoin="round" stroke-linecap="round"/>`;
    }
    if (se.points_visibles) pts.forEach(p => { s += `<circle cx="${X(p.i)}" cy="${Y(p.y)}" r="3" fill="${se.couleur}"/>`; });
    const last = pts[pts.length - 1];
    s += `<circle cx="${X(last.i)}" cy="${Y(last.y)}" r="4.5" fill="var(--surface)" stroke="${se.couleur}" stroke-width="2.5"/>`;
  }
  return s + '</svg>';
}

/** Barres horizontales simples (HTML) : [{ nom, valeur, max, couleur, texte }] */
export function barres(lignes) {
  return `<div class="barres">${lignes.map(l => `<div class="barre-ligne"><span class="barre-nom">${esc(l.nom)}</span>
    <span class="barre-piste"><span class="barre" style="width:${Math.max(2, Math.min(100, (l.valeur / (l.max || 1)) * 100)).toFixed(1)}%;background:${l.couleur}"></span>${l.repere != null ? `<span class="barre-repere" style="left:${Math.min(100, l.repere / (l.max || 1) * 100).toFixed(1)}%" title="Repère"></span>` : ''}</span>
    <span class="barre-val">${esc(l.texte)}</span></div>`).join('')}</div>`;
}
