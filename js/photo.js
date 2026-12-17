// Compression des photos dans le téléphone, avant tout envoi (offre gratuite : 1 Go de fichiers).

export async function compresser(fichier, { cote = 1024, qualite = 0.72 } = {}) {
  const img = await createImageBitmap(fichier);
  const k = Math.min(1, cote / Math.max(img.width, img.height));
  const w = Math.round(img.width * k), h = Math.round(img.height * k);
  const canvas = document.createElement('canvas'); canvas.width = w; canvas.height = h;
  canvas.getContext('2d').drawImage(img, 0, 0, w, h);
  const blob = await new Promise(ok => canvas.toBlob(ok, 'image/webp', qualite));
  if (blob && blob.type === 'image/webp') return blob;
  return new Promise(ok => canvas.toBlob(ok, 'image/jpeg', qualite));
}

export const vignette = f => compresser(f, { cote: 360, qualite: 0.7 });

export function blobVersDataUrl(blob) {
  return new Promise((ok, ko) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = ko; r.readAsDataURL(blob); });
}
