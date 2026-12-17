// Outils génériques : identifiants, dates, DOM, notifications à l'écran.

export function uuid() {
  if (globalThis.crypto?.randomUUID) return crypto.randomUUID();
  const b = new Uint8Array(16);
  (globalThis.crypto || { getRandomValues: a => a.map(() => Math.floor(Math.random() * 256)) }).getRandomValues(b);
  b[6] = (b[6] & 0x0f) | 0x40; b[8] = (b[8] & 0x3f) | 0x80;
  const x = [...b].map(v => v.toString(16).padStart(2, '0')).join('');
  return `${x.slice(0, 8)}-${x.slice(8, 12)}-${x.slice(12, 16)}-${x.slice(16, 20)}-${x.slice(20)}`;
}

export const nowIso = () => new Date().toISOString();

const pad = n => String(n).padStart(2, '0');

/** Date locale au format AAAA-MM-JJ. */
export function dateStr(d = new Date()) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
export const today = () => dateStr();
export function heureStr(d = new Date()) { return `${pad(d.getHours())}:${pad(d.getMinutes())}`; }

export function parseDate(s) { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d, 12); }
export function addDays(s, n) { const d = parseDate(s); d.setDate(d.getDate() + n); return dateStr(d); }
export function daysBetween(a, b) { return Math.round((parseDate(b) - parseDate(a)) / 864e5); }
export function rangeDays(fin, n) { const out = []; for (let i = n - 1; i >= 0; i--) out.push(addDays(fin, -i)); return out; }
export function minutes(h) { if (!h) return null; const [a, b] = h.split(':').map(Number); return a * 60 + b; }

const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
export function fmtDate(s, { jour = true, annee = false } = {}) {
  const d = parseDate(s);
  return `${jour ? JOURS[d.getDay()] + ' ' : ''}${d.getDate()} ${MOIS[d.getMonth()]}${annee ? ' ' + d.getFullYear() : ''}`;
}
export function fmtDateCourt(s) { const d = parseDate(s); return `${d.getDate()}/${pad(d.getMonth() + 1)}`; }
export function moisLabel(s) { const d = parseDate(s); return `${MOIS[d.getMonth()]} ${d.getFullYear()}`; }
export function debutSemaine(s) { const d = parseDate(s); const k = (d.getDay() + 6) % 7; return addDays(s, -k); }
export function debutMois(s) { return s.slice(0, 8) + '01'; }
export function finMois(s) { const d = parseDate(s); return dateStr(new Date(d.getFullYear(), d.getMonth() + 1, 0, 12)); }

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const round = (v, n = 0) => { const p = 10 ** n; return Math.round(v * p) / p; };
export function avg(arr) { const a = arr.filter(v => v != null && !Number.isNaN(v)); return a.length ? a.reduce((s, v) => s + v, 0) / a.length : null; }
export function sum(arr) { return arr.reduce((s, v) => s + (v || 0), 0); }
export function median(arr) { const a = arr.filter(v => v != null).sort((x, y) => x - y); if (!a.length) return null; const m = a.length >> 1; return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2; }
export function fmtNum(v, n = 0) { return v == null ? '–' : round(v, n).toLocaleString('fr-FR'); }

export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/** Petit gabarit HTML : les valeurs interpolées sont échappées, sauf si elles sont marquées avec raw(). */
const RAW = Symbol('raw');
export const raw = s => ({ [RAW]: true, s: String(s ?? '') });
export function html(strings, ...vals) {
  let out = '';
  strings.forEach((str, i) => {
    out += str;
    if (i < vals.length) {
      const v = vals[i];
      if (v == null || v === false) return;
      if (Array.isArray(v)) out += v.map(x => (x && x[RAW]) ? x.s : esc(x)).join('');
      else if (v[RAW]) out += v.s;
      else out += esc(v);
    }
  });
  return raw(out);
}

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

export function debounce(fn, ms) { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; }

let toastTimer;
export function toast(msg, { action, onAction, duree = 3500 } = {}) {
  let el = document.getElementById('toast');
  if (!el) { el = document.createElement('div'); el.id = 'toast'; el.setAttribute('role', 'status'); document.body.appendChild(el); }
  el.innerHTML = '';
  const span = document.createElement('span'); span.textContent = msg; el.appendChild(span);
  if (action) {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = action;
    b.addEventListener('click', () => { el.classList.remove('visible'); onAction?.(); });
    el.appendChild(b);
  }
  el.classList.add('visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('visible'), duree);
}

/** Copie dans le presse-papiers, avec repli sur la sélection du texte. */
export async function copier(texte, champ) {
  try { await navigator.clipboard.writeText(texte); toast('Copié dans le presse-papiers'); return true; }
  catch {
    if (champ) { champ.focus(); champ.select(); toast('Texte sélectionné : copie-le avec Ctrl+C ou un appui long'); }
    else toast('Copie impossible ici');
    return false;
  }
}

/** Téléchargement d'un fichier texte (peut être bloqué dans certains cadres intégrés). */
export function telecharger(nom, contenu, type = 'application/json') {
  try {
    const blob = contenu instanceof Blob ? contenu : new Blob([contenu], { type: type + ';charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = nom; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 1500);
    return true;
  } catch { return false; }
}

export function initiales(nom) { const m = (nom || '?').replace(/\(.*?\)/g, '').match(/\p{L}+/gu) || ['?']; return m.map(w => w[0]).join('').slice(0, 2).toUpperCase(); }

export function age(anneeNaissance, ref = new Date()) { return anneeNaissance ? ref.getFullYear() - anneeNaissance : null; }
