// Prise de photo directe (raccourci « Photo d'un repas » de l'icône de l'appli).
// La caméra s'ouvre dans l'appli ; un code-barres visible sur la photo est reconnu (paquet de gâteaux…),
// puis on passe à l'écran Ajouter avec la photo jointe.

import { profilActif } from '../etat.js';
import { esc, toast } from '../util.js';
import { compresser } from '../photo.js';
import { scanDisponible } from '../scan.js';

let flux = null;
function couper() { flux?.getTracks().forEach(t => t.stop()); flux = null; }
window.addEventListener('hashchange', () => { if (location.hash !== '#photo') couper(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) couper(); else if (location.hash === '#photo' && !flux) document.dispatchEvent(new CustomEvent('carnet-photo-relancer')); });

export function rendre(el, app) {
  const p = profilActif();
  el.innerHTML = `<section class="vue photo-directe">
    <div class="photo-cadre">
      <video id="ph-video" playsinline muted autoplay aria-label="Aperçu de la caméra"></video>
      <p class="photo-aide" id="ph-aide">Ouverture de la caméra…</p>
    </div>
    <div class="photo-barre">
      <a class="btn btn-discret" href="#aujourdhui">Fermer</a>
      <button type="button" class="declencheur" id="ph-declencher" aria-label="Prendre la photo" disabled><span></span></button>
      <label class="btn btn-discret" for="ph-fichier">Galerie</label>
      <input type="file" id="ph-fichier" accept="image/*" hidden>
    </div>
    <p class="petit discret photo-legende">Photo pour ${esc(p?.nom || 'le profil actif')}. Assiette ou emballage : si un code-barres est lisible sur la photo, le produit est recherché tout seul. Tu complètes ensuite le repas, maintenant ou plus tard.</p>
  </section>`;
  const video = el.querySelector('#ph-video'); const aide = el.querySelector('#ph-aide'); const bouton = el.querySelector('#ph-declencher');

  async function demarrer() {
    couper();
    try {
      flux = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1440 } }, audio: false });
      if (location.hash !== '#photo') { couper(); return; }
      video.srcObject = flux; await video.play().catch(() => {});
      aide.hidden = true; bouton.disabled = false;
    } catch {
      aide.innerHTML = 'La caméra n’est pas accessible ici. Autorise-la dans les réglages du site, ou utilise <b>Galerie</b> (qui propose aussi l’appareil photo).';
      el.querySelector('#ph-fichier').setAttribute('capture', 'environment');
    }
  }
  document.addEventListener('carnet-photo-relancer', demarrer, { once: true });

  async function terminer(source) {
    bouton.disabled = true;
    let code = null;
    if (scanDisponible()) {
      try { const r = await new BarcodeDetector({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e'] }).detect(source); code = r[0]?.rawValue || null; } catch { /* pas de code lisible */ }
    }
    let blob = source instanceof Blob ? source : await new Promise(ok => source.toBlob(ok, 'image/jpeg', 0.9));
    try { blob = await compresser(blob); } catch { toast('Cette image n’a pas pu être lue'); bouton.disabled = false; return; }
    couper(); navigator.vibrate?.(40);
    app.naviguer('ajouter', { photo: blob, code });
  }

  bouton.addEventListener('click', () => {
    if (!video.videoWidth) return;
    const c = document.createElement('canvas'); c.width = video.videoWidth; c.height = video.videoHeight;
    c.getContext('2d').drawImage(video, 0, 0);
    terminer(c);
  });
  el.querySelector('#ph-fichier').addEventListener('change', e => { const f = e.target.files[0]; if (f) terminer(f); });
  if (navigator.mediaDevices?.getUserMedia) demarrer(); else aide.textContent = 'Cet appareil ne permet pas d’ouvrir la caméra dans l’appli : utilise Galerie.';
}
