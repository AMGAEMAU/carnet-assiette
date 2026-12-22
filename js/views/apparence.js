// Écran « Apparence » : choix du visuel du profil affiché, avec un aperçu de chacun, et clair ou sombre.

import * as store from '../store.js';
import { profilActif } from '../etat.js';
import { VISUELS, visuelActif, modeActif, appliquerApparence, choisirVisuel } from '../visuels.js';
import { esc, toast } from '../util.js';

export function rendre(el, app) {
  const p = profilActif(); const actif = visuelActif(); const mode = modeActif();
  el.innerHTML = `<section class="vue">
    <div class="vue-titre"><div style="display:grid;gap:2px"><span class="label">${esc(p.nom)}</span><h1>Apparence</h1></div>
      <div class="segments" role="group" aria-label="Clair ou sombre">${[['systeme', 'Automatique'], ['light', 'Clair'], ['dark', 'Sombre']].map(([k, n]) => `<button type="button" data-theme-choix="${k}" aria-pressed="${store.meta('theme', 'systeme') === k}">${n}</button>`).join('')}</div></div>
    <p class="discret">Chaque profil garde son visuel, sur tous les appareils. Clair ou sombre se règle appareil par appareil.</p>
    <div class="visuels">${VISUELS.map(v => `<button type="button" class="visuel" data-visuel="${v.id}" data-mode="${mode}" data-choix="${v.id}" aria-pressed="${v.id === actif}">
      <span class="visuel-tete"><span>${esc(v.nom)}</span>${v.id === actif ? '<small>✓ choisi</small>' : ''}</span>
      <span class="visuel-corps"><span class="visuel-couleurs" aria-hidden="true">${['legumes', 'fruits', 'feculents', 'proteines', 'laitiers'].map(f => `<i style="background:var(--f-${f})"></i>`).join('')}</span>
      <span>${esc(v.detail)}</span></span></button>`).join('')}</div>
  </section>`;
  el.querySelectorAll('[data-choix]').forEach(b => b.addEventListener('click', async () => {
    if (b.dataset.choix === visuelActif()) return;
    await choisirVisuel(b.dataset.choix); app.rerendre();
    toast(`Visuel « ${VISUELS.find(v => v.id === b.dataset.choix).nom} » appliqué pour ${p.nom}`);
  }));
  el.querySelectorAll('[data-theme-choix]').forEach(b => b.addEventListener('click', async () => {
    await store.setMeta('theme', b.dataset.themeChoix); appliquerApparence(); app.rerendre();
  }));
}
