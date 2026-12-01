'use client';
/* Livros: arquivo no Drive (ou no app), cópia local em IndexedDB para abrir rápido e offline, capa e utilidades de texto. */
import { driveEnabled, uploadToDrive } from './drive';
import { getSupabase } from './supabase';
import { photoUrl } from './files';
import { uid } from './utils';

export type BookFormat = 'epub' | 'pdf';

/* ───── IndexedDB (cache dos arquivos) ───── */
const DB = 'vivalo-books';
function idb(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore('files');
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
export async function cachePut(key: string, data: Blob) {
  const db = await idb();
  await new Promise<void>((res, rej) => { const tx = db.transaction('files', 'readwrite'); tx.objectStore('files').put(data, key); tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error); });
}
export async function cacheGet(key: string): Promise<Blob | null> {
  try {
    const db = await idb();
    return await new Promise((res) => { const r = db.transaction('files').objectStore('files').get(key); r.onsuccess = () => res((r.result as Blob) ?? null); r.onerror = () => res(null); });
  } catch { return null; }
}
export async function cacheDel(key: string) {
  try { const db = await idb(); db.transaction('files', 'readwrite').objectStore('files').delete(key); } catch { /* noop */ }
}

/* ───── envio e leitura do arquivo ───── */
export async function uploadBook(file: Blob, name: string, coupleId: string, demo: boolean): Promise<string> {
  const key = `local:${uid()}`;
  if (demo) { await cachePut(key, file); return key; }
  if (driveEnabled()) {
    try { const p = await uploadToDrive(file, name); await cachePut(p, file); return p; } catch { /* cai para o armazenamento do app */ }
  }
  const sb = getSupabase();
  if (sb) {
    const path = `${coupleId}/books/${uid()}.${name.split('.').pop()}`;
    const { error } = await sb.storage.from('atlas').upload(path, file, { contentType: file.type || 'application/octet-stream' });
    if (!error) { await cachePut(path, file); return path; }
  }
  await cachePut(key, file);
  return key; // só neste aparelho
}

export async function loadBook(path: string, onProgress?: (p: number) => void): Promise<Blob> {
  const c = await cacheGet(path);
  if (c) return c;
  if (path.startsWith('local:')) throw new Error('Este livro foi adicionado em outro aparelho sem conexão com o Drive.');
  const url = await photoUrl(path);
  if (!url) throw new Error('Não foi possível baixar o livro.');
  const res = await fetch(url);
  if (!res.ok || !res.body) throw new Error('Não foi possível baixar o livro.');
  const total = Number(res.headers.get('content-length') || 0);
  const reader = res.body.getReader();
  const chunks: BlobPart[] = [];
  let got = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value as BlobPart); got += value.length;
    if (total && onProgress) onProgress(got / total);
  }
  const blob = new Blob(chunks);
  cachePut(path, blob).catch(() => {});
  return blob;
}

/* ───── capa ───── */
export async function shrinkToJpeg(src: Blob | HTMLCanvasElement, maxW = 360): Promise<Blob> {
  let canvas: HTMLCanvasElement;
  if (src instanceof HTMLCanvasElement) canvas = src;
  else {
    const img = await createImageBitmap(src);
    canvas = document.createElement('canvas');
    canvas.width = img.width; canvas.height = img.height;
    canvas.getContext('2d')!.drawImage(img, 0, 0);
  }
  const k = Math.min(1, maxW / canvas.width);
  const out = document.createElement('canvas');
  out.width = Math.round(canvas.width * k); out.height = Math.round(canvas.height * k);
  out.getContext('2d')!.drawImage(canvas, 0, 0, out.width, out.height);
  return new Promise((res) => out.toBlob((b) => res(b!), 'image/jpeg', 0.85));
}

export const loadPdfjs = async () => {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.js';
  return pdfjs;
};

/** Lê título, autor, capa e nº de páginas do arquivo. */
export async function inspectBook(file: File): Promise<{ format: BookFormat; title: string; author: string; cover: Blob | null; pages?: number }> {
  const base = file.name.replace(/\.(epub|pdf)$/i, '').replace(/[_-]+/g, ' ').trim();
  if (/\.pdf$/i.test(file.name) || file.type === 'application/pdf') {
    const pdfjs = await loadPdfjs();
    const doc = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
    const meta = await doc.getMetadata().catch(() => null);
    const info = (meta?.info ?? {}) as { Title?: string; Author?: string };
    const page = await doc.getPage(1);
    const vp = page.getViewport({ scale: 1 });
    const scale = 600 / vp.width;
    const canvas = document.createElement('canvas');
    const v2 = page.getViewport({ scale });
    canvas.width = v2.width; canvas.height = v2.height;
    await page.render({ canvasContext: canvas.getContext('2d')!, viewport: v2 }).promise;
    const cover = await shrinkToJpeg(canvas);
    const pages = doc.numPages;
    doc.destroy();
    return { format: 'pdf', title: info.Title?.trim() || base, author: info.Author?.trim() || '', cover, pages };
  }
  const ePub = (await import('epubjs')).default;
  const book = ePub(await file.arrayBuffer());
  await book.ready;
  const md = (await book.loaded.metadata) as { title?: string; creator?: string };
  let cover: Blob | null = null;
  try {
    const url = await book.coverUrl();
    if (url) cover = await shrinkToJpeg(await (await fetch(url)).blob());
  } catch { /* sem capa */ }
  book.destroy();
  return { format: 'epub', title: md.title?.trim() || base, author: md.creator?.trim() || '', cover };
}

/* ───── texto ───── */
export function sentences(text: string): string[] {
  const t = text.replace(/\s+/g, ' ').trim();
  if (!t) return [];
  const parts = t.match(/[^.!?…]+(?:[.!?…]+["”’»)]*|$)/g) ?? [t];
  const out: string[] = [];
  for (const p of parts) {
    const s = p.trim();
    if (!s) continue;
    if (out.length && (s.length < 4 || /^(Sr|Sra|Dr|Dra|Prof|etc)\.$/i.test(out[out.length - 1].split(' ').pop() ?? ''))) out[out.length - 1] += ' ' + s;
    else out.push(s);
  }
  // frases muito longas viram pedaços menores (melhor para ouvir e para o modo frase)
  return out.flatMap((s) => (s.length > 260 ? s.split(/(?<=[,;:])\s+/).reduce<string[]>((a, c) => { if (a.length && (a[a.length - 1] + ' ' + c).length < 200) a[a.length - 1] += ' ' + c; else a.push(c); return a; }, []) : [s]));
}
export const words = (t: string) => t.split(/\s+/).filter(Boolean);
export function guessLang(text: string): 'pt-BR' | 'en-US' | 'es-ES' {
  const s = ` ${text.slice(0, 3000).toLowerCase()} `;
  const n = (re: RegExp) => (s.match(re) ?? []).length;
  const pt = n(/ (não|você|que|uma|com|para|está|isso|ção|ões) /g);
  const en = n(/ (the|and|you|that|with|this|is|was|of) /g);
  const es = n(/ (el|los|que|una|con|para|está|esto|pero|muy|usted) /g);
  return en > pt && en > es ? 'en-US' : es > pt * 1.2 ? 'es-ES' : 'pt-BR';
}
export const fmtMin = (m: number) => (m < 60 ? `${Math.max(1, Math.round(m))} min` : `${Math.floor(m / 60)}h${String(Math.round(m % 60)).padStart(2, '0')}`);
