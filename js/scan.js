// Lecture de codes-barres avec l'API BarcodeDetector du navigateur (Chrome et Edge sur Android, Chrome sur macOS).
// Repli : lecture depuis une photo, puis saisie manuelle du code.

const FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e'];

export function scanDisponible() { return 'BarcodeDetector' in globalThis; }

/**
 * Démarre la caméra dans <video> et appelle onCode(code) au premier code lu.
 * @returns {Promise<() => void>} fonction d'arrêt
 */
export async function demarrerScan(video, onCode) {
  if (!scanDisponible()) throw new Error('lecture-indisponible');
  const detecteur = new BarcodeDetector({ formats: FORMATS });
  const flux = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
  video.srcObject = flux; video.setAttribute('playsinline', ''); await video.play();
  let actif = true;
  const arreter = () => { actif = false; flux.getTracks().forEach(t => t.stop()); video.srcObject = null; };
  const boucle = async () => {
    if (!actif) return;
    try {
      const res = await detecteur.detect(video);
      if (res.length) { const code = res[0].rawValue; arreter(); navigator.vibrate?.(60); onCode(code); return; }
    } catch { /* image pas encore prête */ }
    setTimeout(boucle, 250);
  };
  boucle();
  return arreter;
}

/** Lit un code-barres sur une photo (fichier). */
export async function lireDepuisImage(fichier) {
  if (!scanDisponible()) throw new Error('lecture-indisponible');
  const img = await createImageBitmap(fichier);
  const res = await new BarcodeDetector({ formats: FORMATS }).detect(img);
  return res[0]?.rawValue || null;
}

export function codeValide(code) { return /^\d{8}$|^\d{12,14}$/.test(String(code).trim()); }
