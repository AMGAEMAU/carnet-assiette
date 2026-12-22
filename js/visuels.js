// Visuels de l'appli : chaque profil a le sien (champ `visuel` de la fiche profil, donc synchronisé),
// en clair ou en sombre selon le réglage de l'appareil. Les couleurs sont dans css/visuels.css.

import * as store from './store.js';
import { profilActif } from './etat.js';

export const VISUELS = [
  { id: 'potager', nom: 'Potager', detail: 'L’apparence d’origine, sobre et verte.' },
  { id: 'marche', nom: 'Marché', detail: 'Tomate et citron, avec le store rayé des étals.' },
  { id: 'bistrot', nom: 'Bistrot', detail: 'Nappe à carreaux en clair, ardoise et craie en sombre.' },
  { id: 'maree', nom: 'Marée', detail: 'Bleu du large et rayures de marinière.' },
  { id: 'bonbon', nom: 'Bonbon', detail: 'Violet et rose, tout en rondeurs.' },
];

const sombreSysteme = window.matchMedia?.('(prefers-color-scheme: dark)');

export function modeActif() {
  const t = store.meta('theme', 'systeme');
  return t === 'systeme' ? (sombreSysteme?.matches ? 'dark' : 'light') : t;
}
export function visuelActif() {
  const v = profilActif()?.visuel;
  return VISUELS.some(x => x.id === v) ? v : 'potager';
}

/** Applique le thème (clair, sombre, système) et le visuel du profil affiché. */
export function appliquerApparence() {
  const h = document.documentElement; const t = store.meta('theme', 'systeme');
  if (t === 'systeme') h.removeAttribute('data-theme'); else h.setAttribute('data-theme', t);
  const v = visuelActif(); const m = modeActif();
  if (h.dataset.visuel === v && h.dataset.mode === m) return;
  h.dataset.visuel = v; h.dataset.mode = m;
  // couleur de la barre système du téléphone
  const tete = v === 'potager' ? '#2F7D5B' : getComputedStyle(h).getPropertyValue('--tete').trim();
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', tete);
}
sombreSysteme?.addEventListener?.('change', () => { appliquerApparence(); window.dispatchEvent(new CustomEvent('carnet-apparence')); });

export async function choisirVisuel(id) {
  const p = profilActif(); if (!p) return;
  await store.put('profils', { ...p, visuel: id });
  appliquerApparence();
}
