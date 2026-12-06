'use client';
/* Biblioteca de estudo no estilo MySword: comentários, dicionários, léxico Strong, interlinear e referências
   cruzadas. Os módulos que vêm com o Vivalo ficam no site e são baixados por livro (com cópia offline);
   os módulos importados (MySword, MyBible, e-Sword, CSV) ficam só no aparelho. */
import { SITE } from '@/lib/version';

export const STUDY_URL = process.env.NEXT_PUBLIC_STUDY_URL || `${SITE}study/`;

/* ───── módulos que vêm com o app ───── */
export interface CmEntry { c: number; v: number; e: number; t: string; h?: boolean }
export interface ModMeta { id: string; name: string; kind: 'cm' | 'dict' | 'bible'; author?: string; note?: string; builtin?: boolean; count?: number; html?: boolean }
export const BUILTIN_CM: ModMeta[] = [
  { id: 'mh', name: 'Matthew Henry', kind: 'cm', author: 'Matthew Henry (1706–1714)', note: 'Comentário completo, devocional e prático. Domínio público. Tradução automática.', builtin: true },
  { id: 'wesley', name: 'Notas de Wesley', kind: 'cm', author: 'John Wesley (1754–1765)', note: 'Notas curtas versículo a versículo. Domínio público. Tradução automática.', builtin: true },
  { id: 'jfb', name: 'Jamieson, Fausset e Brown', kind: 'cm', author: 'Jamieson, Fausset e Brown (1871)', note: 'Comentário crítico e explicativo. Domínio público. Tradução automática.', builtin: true },
];
export const BUILTIN_DICT: ModMeta[] = [
  { id: 'easton', name: 'Dicionário Bíblico Easton', kind: 'dict', author: 'M. G. Easton (1897)', note: 'Pessoas, lugares, temas e costumes. Domínio público. Tradução automática.', builtin: true },
  { id: 'hitchcock', name: 'Significado dos nomes (Hitchcock)', kind: 'dict', author: 'Roswell D. Hitchcock (1869)', note: 'O significado dos nomes próprios da Bíblia. Domínio público. Tradução automática.', builtin: true },
];
export const CREDITS = [
  'Comentários e dicionários: textos em domínio público reunidos pelo projeto Open Christian Data (CC0). Tradução automática para o português feita pelo Vivalo — pode ter imprecisões.',
  'Léxico Strong: Open Scriptures (CC BY-SA), a partir do dicionário de James Strong (1890).',
  'Interlinear: STEPBible.org — TAGNT e TAHOT (CC BY 4.0), com glosas traduzidas automaticamente.',
  'Referências cruzadas: Treasury of Scripture Knowledge via MetaV (domínio público).',
];

/* ───── cache (Cache Storage, com IndexedDB para os importados) ───── */
const CACHE = 'vivalo-study-v1';
const mem = new Map<string, Promise<unknown>>();
export function getJSON<T>(path: string): Promise<T> {
  if (mem.has(path)) return mem.get(path) as Promise<T>;
  const p = (async () => {
    const url = STUDY_URL + path;
    let c: Cache | null = null;
    try { c = await caches.open(CACHE); const hit = await c.match(url); if (hit) return (await hit.json()) as T; } catch { /* sem Cache Storage */ }
    const r = await fetch(url);
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    try { await c?.put(url, r.clone()); } catch { /* noop */ }
    return (await r.json()) as T;
  })();
  mem.set(path, p);
  p.catch(() => mem.delete(path));
  return p;
}
export async function isCached(path: string) {
  try { const c = await caches.open(CACHE); return !!(await c.match(STUDY_URL + path)); } catch { return false; }
}
/** Baixa uma lista de arquivos para uso offline. */
export async function prefetch(paths: string[], onProgress?: (done: number, total: number) => void) {
  let done = 0;
  const queue = [...paths];
  const worker = async () => {
    while (queue.length) {
      const p = queue.shift()!;
      try { if (!(await isCached(p))) await getJSON(p); } catch { /* segue */ }
      done += 1; onProgress?.(done, paths.length);
    }
  };
  await Promise.all([worker(), worker(), worker()]);
}
export async function clearDownloads() { try { await caches.delete(CACHE); mem.clear(); } catch { /* noop */ } }
export const allPaths = (what: 'cm' | 'il' | 'xref' | 'dict', id?: string) => {
  const books = Array.from({ length: 66 }, (_, i) => i + 1);
  if (what === 'cm') return books.map((b) => `cm/${id}/${b}.json`);
  if (what === 'il') return books.map((b) => `il/${b}.json`);
  if (what === 'xref') return books.map((b) => `xref/${b}.json`);
  return [`dict/${id}.json`];
};

/* ───── formatos ───── */
export type Xref = Record<string, string[]>; // "c:v" → ["b.c.v"]
export type IlWord = [string, string, string, string, string]; // original, transliteração, strong, glosa, morfologia
export type Il = Record<string, IlWord[]>;
export interface LexEntry { l: string; t?: string; p?: string; d?: string; v?: string; k?: string; g?: string }
export interface DictEntry { w: string; o?: string; d: string[] }

export const loadXref = (b: number) => getJSON<Xref>(`xref/${b}.json`);
export const loadIl = (b: number) => getJSON<Il>(`il/${b}.json`);
export const loadLex = (lang: 'g' | 'h') => getJSON<Record<string, LexEntry>>(`lex/${lang}.json`);
export async function lexEntry(strong: string): Promise<(LexEntry & { id: string }) | null> {
  const m = strong.match(/^([GH])0*(\d+)/); if (!m) return null;
  const id = `${m[1]}${m[2]}`;
  const lex = await loadLex(m[1] === 'G' ? 'g' : 'h');
  const e = lex[id]; return e ? { ...e, id } : null;
}

/* ───── módulos importados (IndexedDB) ───── */
const DB = 'vivalo-study';
function idb(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => { r.result.createObjectStore('meta'); r.result.createObjectStore('data'); };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
async function put(store: 'meta' | 'data', key: string, val: unknown) {
  const db = await idb();
  await new Promise<void>((res, rej) => { const tx = db.transaction(store, 'readwrite'); tx.objectStore(store).put(val, key); tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error); });
}
async function get<T>(store: 'meta' | 'data', key: string): Promise<T | null> {
  try { const db = await idb(); return await new Promise((res) => { const r = db.transaction(store).objectStore(store).get(key); r.onsuccess = () => res((r.result as T) ?? null); r.onerror = () => res(null); }); } catch { return null; }
}
export async function listMods(): Promise<ModMeta[]> {
  try {
    const db = await idb();
    return await new Promise((res) => { const r = db.transaction('meta').objectStore('meta').getAll(); r.onsuccess = () => res((r.result as ModMeta[]) ?? []); r.onerror = () => res([]); });
  } catch { return []; }
}
export async function deleteMod(id: string) {
  const db = await idb();
  const keys: IDBValidKey[] = await new Promise((res) => { const r = db.transaction('data').objectStore('data').getAllKeys(); r.onsuccess = () => res(r.result); r.onerror = () => res([]); });
  await new Promise<void>((res) => {
    const tx = db.transaction(['meta', 'data'], 'readwrite');
    tx.objectStore('meta').delete(id);
    keys.filter((k) => String(k).startsWith(`${id}:`) || k === id).forEach((k) => tx.objectStore('data').delete(k));
    tx.oncomplete = () => res(); tx.onerror = () => res();
  });
  bus.dispatchEvent(new Event('change'));
}
export const bus = typeof window !== 'undefined' ? new EventTarget() : (null as unknown as EventTarget);

/** Comentário de um livro: embutido (site) ou importado (aparelho). */
export async function loadCm(id: string, book: number): Promise<CmEntry[]> {
  if (BUILTIN_CM.some((m) => m.id === id)) return getJSON<CmEntry[]>(`cm/${id}/${book}.json`);
  return (await get<CmEntry[]>('data', `${id}:${book}`)) ?? [];
}
export async function loadDict(id: string): Promise<DictEntry[]> {
  if (BUILTIN_DICT.some((m) => m.id === id)) return getJSON<DictEntry[]>(`dict/${id}.json`);
  return (await get<DictEntry[]>('data', id)) ?? [];
}
export async function loadBibleMod(id: string, book: number): Promise<string[][]> {
  return (await get<string[][]>('data', `${id}:${book}`)) ?? [];
}

/* ───── importação ───── */
// MyBible numera os livros de 10 em 10, com Tiago logo depois de Atos.
const MYBIBLE = [10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 110, 120, 130, 140, 150, 160, 190, 220, 230, 240, 250, 260, 290, 300, 310, 330, 340, 350, 360, 370, 380, 390, 400, 410, 420, 430, 440, 450, 460, 470, 480, 490, 500, 510, 520, 530, 540, 550, 560, 570, 580, 590, 600, 610, 620, 630, 640, 650, 660, 670, 680, 690, 700, 710, 720, 730];
const fromMyBible = (n: number) => { const i = MYBIBLE.indexOf(n); return i >= 0 ? i + 1 : 0; };

function rtfToText(s: string) {
  if (!s.startsWith('{\\rtf') && !/\\par\b/.test(s)) return s;
  return s.replace(/\\par[d]?/g, '\n').replace(/\{\\\*[^{}]*\}/g, '').replace(/\\'([0-9a-f]{2})/gi, (_, h) => String.fromCharCode(parseInt(h, 16)))
    .replace(/\\u(-?\d+)\??/g, (_, n) => String.fromCharCode((Number(n) + 65536) % 65536)).replace(/\\[a-z]+-?\d* ?/gi, '').replace(/[{}]/g, '').trim();
}
const stripTags = (s: string) => s.replace(/<R[Ff]>[\s\S]*?<R[Ff]>/g, '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();

export interface ImportResult { meta: ModMeta; detail: string }
export async function importModule(file: File, onStep?: (s: string) => void): Promise<ImportResult> {
  const name = file.name.replace(/\.(cmt|dct|bbl)?\.?(mybible|sqlite3?|cmti|dcti|bblx|db)$/i, '').replace(/[._-]+/g, ' ').trim() || 'Módulo';
  const id = `imp-${Date.now().toString(36)}`;
  if (/\.(csv|tsv|txt)$/i.test(file.name)) return importCsv(file, id, name);
  onStep?.('Abrindo o arquivo…');
  const initSqlJs = (await import('sql.js')).default;
  const SQL = await initSqlJs({ locateFile: () => '/sqljs/sql-wasm.wasm' });
  const db = new SQL.Database(new Uint8Array(await file.arrayBuffer()));
  const tables = new Set<string>((db.exec("select name from sqlite_master where type='table'")[0]?.values ?? []).map((r) => String(r[0]).toLowerCase()));
  const q = (sql: string) => db.exec(sql)[0] ?? { columns: [], values: [] };
  const cols = (t: string) => q(`pragma table_info(${t})`).values.map((r) => String(r[1]).toLowerCase());
  let title = name;
  for (const t of ['details', 'info']) if (tables.has(t)) {
    try {
      const c = cols(t);
      if (c.includes('title')) title = String(q(`select title from ${t} limit 1`).values[0]?.[0] ?? title);
      else if (c.includes('name') && c.includes('value')) { const v = q(`select value from ${t} where name in ('description','title') limit 1`).values[0]?.[0]; if (v) title = String(v); }
    } catch { /* noop */ }
  }
  const done = async (meta: ModMeta, detail: string) => { await put('meta', meta.id, meta); db.close(); bus.dispatchEvent(new Event('change')); return { meta, detail }; };

  // ── Comentário ──
  const cmTable = tables.has('commentary') ? 'commentary' : tables.has('commentaries') ? 'commentaries' : tables.has('verses') && cols('verses').includes('comments') ? 'verses' : null;
  if (cmTable) {
    onStep?.('Lendo o comentário…');
    const c = cols(cmTable);
    const by = new Map<number, CmEntry[]>();
    let n = 0;
    const add = (b: number, ch: number, v: number, e: number, t: string) => { if (!b || !t) return; const arr = by.get(b) ?? []; arr.push({ c: ch, v, e: e || v, t, h: true }); by.set(b, arr); n++; };
    if (c.includes('book_number')) q(`select book_number, chapter_number_from, verse_number_from, verse_number_to, text from ${cmTable}`).values.forEach((r) => add(fromMyBible(Number(r[0])), Number(r[1]), Number(r[2]) || 0, Number(r[3]) || 0, String(r[4] ?? '')));
    else if (c.includes('chapterbegin')) q(`select book, chapterbegin, versebegin, verseend, comments from ${cmTable}`).values.forEach((r) => add(Number(r[0]), Number(r[1]), Number(r[2]) || 0, Number(r[3]) || 0, rtfToText(String(r[4] ?? ''))));
    else q(`select book, chapter, ${c.includes('fromverse') ? 'fromverse' : 'verse'}, ${c.includes('toverse') ? 'toverse' : c.includes('fromverse') ? 'fromverse' : 'verse'}, data from ${cmTable}`).values.forEach((r) => add(Number(r[0]), Number(r[1]), Number(r[2]) || 0, Number(r[3]) || 0, String(r[4] ?? '')));
    for (const [b, arr] of by) { arr.sort((x, y) => x.c - y.c || x.v - y.v); await put('data', `${id}:${b}`, arr); }
    return done({ id, name: title, kind: 'cm', count: n, html: true }, `${n} comentários em ${by.size} livros`);
  }
  // ── Bíblia ──
  const bTable = tables.has('bible') ? 'bible' : tables.has('verses') ? 'verses' : null;
  if (bTable) {
    onStep?.('Lendo a Bíblia…');
    const c = cols(bTable);
    const by = new Map<number, string[][]>();
    const rows = c.includes('book_number') ? q(`select book_number, chapter, verse, text from ${bTable}`).values.map((r) => [fromMyBible(Number(r[0])), r[1], r[2], r[3]]) : q(`select book, chapter, verse, scripture from ${bTable}`).values;
    let n = 0;
    rows.forEach(([b, ch, v, t]) => { const bk = Number(b); if (!bk) return; const arr = by.get(bk) ?? []; const ci = Number(ch) - 1; (arr[ci] ??= [])[Number(v) - 1] = stripTags(rtfToText(String(t ?? ''))); by.set(bk, arr); n++; });
    for (const [b, arr] of by) await put('data', `${id}:${b}`, arr.map((ch) => Array.from(ch ?? [], (x) => x ?? '')));
    return done({ id, name: title, kind: 'bible', count: n }, `${n} versículos`);
  }
  // ── Dicionário ──
  const dTable = tables.has('dictionary') ? 'dictionary' : tables.has('topics') ? 'topics' : null;
  if (dTable) {
    onStep?.('Lendo o dicionário…');
    const c = cols(dTable);
    const w = c.includes('topic') ? 'topic' : c.includes('word') ? 'word' : c[0];
    const d = c.includes('definition') ? 'definition' : c.includes('data') ? 'data' : c.includes('comments') ? 'comments' : c[1];
    const list: DictEntry[] = q(`select ${w}, ${d} from ${dTable}`).values.map((r) => ({ w: String(r[0] ?? '').trim(), d: [rtfToText(String(r[1] ?? ''))] })).filter((e) => e.w);
    list.sort((a, b) => a.w.localeCompare(b.w, 'pt'));
    await put('data', id, list);
    return done({ id, name: title, kind: 'dict', count: list.length, html: true }, `${list.length} verbetes`);
  }
  db.close();
  throw new Error('Não reconheci este arquivo. Use módulos MySword (.mybible), MyBible (.SQLite3), e-Sword (.cmti, .dcti, .bblx) ou uma planilha CSV.');
}

/** CSV: "livro;capítulo;versículo;texto" (comentário) ou "palavra;definição" (dicionário). */
async function importCsv(file: File, id: string, name: string): Promise<ImportResult> {
  const { BOOKS } = await import('@/lib/bible');
  const txt = await file.text();
  const sep = (txt.split('\n')[0].match(/[;\t]/) ?? [','])[0];
  const lines = txt.split(/\r?\n/).filter(Boolean).map((l) => l.split(sep).map((x) => x.replace(/^"|"$/g, '').trim()));
  const findBook = (s: string) => { const n = Number(s); if (n >= 1 && n <= 66) return n; const k = s.toLowerCase(); return BOOKS.find((b) => b.name.toLowerCase() === k || b.abbr.toLowerCase() === k)?.id ?? 0; };
  const body = lines.filter((l) => !/^(livro|book|palavra|word)$/i.test(l[0]));
  if (body[0] && body[0].length >= 4 && findBook(body[0][0])) {
    const by = new Map<number, CmEntry[]>();
    body.forEach((l) => { const b = findBook(l[0]); if (!b) return; const arr = by.get(b) ?? []; arr.push({ c: Number(l[1]) || 1, v: Number(l[2]) || 0, e: Number(l[2]) || 0, t: l.slice(3).join(sep) }); by.set(b, arr); });
    let n = 0; for (const [b, arr] of by) { n += arr.length; await put('data', `${id}:${b}`, arr); }
    const meta: ModMeta = { id, name, kind: 'cm', count: n };
    await put('meta', id, meta); bus.dispatchEvent(new Event('change'));
    return { meta, detail: `${n} comentários` };
  }
  const list: DictEntry[] = body.filter((l) => l.length >= 2).map((l) => ({ w: l[0], d: [l.slice(1).join(sep)] }));
  await put('data', id, list);
  const meta: ModMeta = { id, name, kind: 'dict', count: list.length };
  await put('meta', id, meta); bus.dispatchEvent(new Event('change'));
  return { meta, detail: `${list.length} verbetes` };
}

/* ───── HTML seguro dos módulos importados ───── */
const OK = new Set(['B', 'I', 'U', 'EM', 'STRONG', 'BR', 'P', 'DIV', 'SPAN', 'UL', 'OL', 'LI', 'SUP', 'SUB', 'H1', 'H2', 'H3', 'H4', 'BLOCKQUOTE', 'A', 'FONT', 'TABLE', 'TR', 'TD', 'TBODY', 'HR']);
export function safeHtml(html: string): string {
  if (typeof DOMParser === 'undefined') return html.replace(/<[^>]+>/g, '');
  const doc = new DOMParser().parseFromString(`<div>${html}</div>`, 'text/html');
  const walk = (el: Element) => {
    [...el.children].forEach((c) => {
      if (!OK.has(c.tagName)) { if (['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'IMG', 'LINK', 'META'].includes(c.tagName)) { c.remove(); return; } c.replaceWith(...c.childNodes); return; }
      [...c.attributes].forEach((a) => { if (!(c.tagName === 'A' && a.name === 'href' && /^#|^b|^r/i.test(a.value))) c.removeAttribute(a.name); });
      walk(c);
    });
  };
  const root = doc.body.firstElementChild as Element; walk(root);
  return root.innerHTML;
}
