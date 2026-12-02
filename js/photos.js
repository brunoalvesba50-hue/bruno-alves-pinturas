// Fotos: compressão no aparelho e armazenamento no banco local.
import { db } from './db.js';
import { uid } from './format.js';
import { log } from './store.js';

export const STAGES = [
  { key: 'antes', label: 'Antes' },
  { key: 'durante', label: 'Durante' },
  { key: 'depois', label: 'Depois' },
];

function loadImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error(`Não foi possível ler a foto "${file.name}".`)); };
    img.src = url;
  });
}

function resize(img, max, quality) {
  const r = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.round(img.naturalWidth * r), h = Math.round(img.naturalHeight * r);
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  c.getContext('2d').drawImage(img, 0, 0, w, h);
  return new Promise(resolve => c.toBlob(b => resolve(b), 'image/jpeg', quality));
}

function blobToDataURL(blob) {
  return new Promise((resolve, reject) => { const r = new FileReader(); r.onload = () => resolve(r.result); r.onerror = () => reject(r.error); r.readAsDataURL(blob); });
}

/** Comprime e salva as fotos. Retorna a lista salva. */
export async function addPhotos(files, meta) {
  const out = [];
  for (const file of files) {
    if (!file.type.startsWith('image/')) continue;
    const img = await loadImage(file);
    const blob = await resize(img, 1600, 0.82);
    const thumbBlob = await resize(img, 360, 0.7);
    const rec = { id: uid(), createdAt: Date.now(), blob, thumb: await blobToDataURL(thumbBlob), selected: false, caption: '', ...meta };
    await db.put('photos', rec);
    out.push(rec);
  }
  if (out.length) await log('photos', meta.jobId || '', 'create', `${out.length} foto(s) adicionada(s) (${meta.stage})`);
  return out;
}

export async function photosOf(jobId) {
  const all = await db.all('photos');
  return all.filter(p => p.jobId === jobId).sort((a, b) => a.createdAt - b.createdAt);
}
