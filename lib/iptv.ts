'use client';
/* IPTV: lê listas M3U/M3U8 do próprio usuário e o guia XMLTV (opcional). Nada vem embutido no app. */
import { AtlasNative, isNative } from './native';
import { uid } from './utils';

export interface Channel { id: string; name: string; url: string; logo?: string; group: string; tvg?: string; ua?: string; referrer?: string }
export interface TvList { id: string; name: string; url?: string; epg?: string; count: number; updatedAt: string }
export interface Program { start: number; stop: number; title: string; desc?: string }

const LISTS = 'my-atlas:tv-lists';
export const readLists = (): TvList[] => { try { return JSON.parse(localStorage.getItem(LISTS) || '[]'); } catch { return []; } };
export const writeLists = (l: TvList[]) => { try { localStorage.setItem(LISTS, JSON.stringify(l)); } catch { /* noop */ } };

/* ───── IndexedDB ───── */
function db(): Promise<IDBDatabase> {
  return new Promise((res, rej) => { const r = indexedDB.open('vivalo-tv', 1); r.onupgradeneeded = () => { r.result.createObjectStore('ch'); r.result.createObjectStore('epg'); }; r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
}
async function put(store: string, key: string, v: unknown) { const d = await db(); await new Promise<void>((res, rej) => { const t = d.transaction(store, 'readwrite'); t.objectStore(store).put(v, key); t.oncomplete = () => res(); t.onerror = () => rej(t.error); }); }
async function get<T>(store: string, key: string): Promise<T | null> { try { const d = await db(); return await new Promise((res) => { const r = d.transaction(store).objectStore(store).get(key); r.onsuccess = () => res((r.result as T) ?? null); r.onerror = () => res(null); }); } catch { return null; } }
async function del(store: string, key: string) { try { const d = await db(); d.transaction(store, 'readwrite').objectStore(store).delete(key); } catch { /* noop */ } }
export const loadChannels = (id: string) => get<Channel[]>('ch', id).then((x) => x ?? []);
export const loadEpg = (id: string) => get<Record<string, Program[]>>('epg', id).then((x) => x ?? {});

/* ───── baixar texto (no Android passa por fora do navegador, sem bloqueio de CORS) ───── */
export async function fetchText(url: string): Promise<string> {
  if (isNative()) { const r = await AtlasNative.httpText({ url }); if (r.status >= 400) throw new Error(`HTTP ${r.status}`); return r.text; }
  const r = await fetch(url);
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  if (url.endsWith('.gz') && 'DecompressionStream' in window) return await new Response(r.body!.pipeThrough(new DecompressionStream('gzip'))).text();
  return r.text();
}

/* ───── M3U ───── */
const attr = (s: string, k: string) => s.match(new RegExp(`${k}="([^"]*)"`, 'i'))?.[1]?.trim();
export function parseM3U(text: string): { channels: Channel[]; epg?: string } {
  const lines = text.replace(/\r/g, '').split('\n');
  const head = lines.find((l) => l.startsWith('#EXTM3U')) ?? '';
  const epg = attr(head, 'url-tvg') ?? attr(head, 'x-tvg-url');
  const out: Channel[] = [];
  let cur: Partial<Channel> | null = null;
  for (const raw of lines) {
    const l = raw.trim();
    if (!l) continue;
    if (l.startsWith('#EXTINF')) {
      const comma = l.lastIndexOf(',');
      const name = (comma >= 0 ? l.slice(comma + 1) : '').trim();
      cur = { name: name || attr(l, 'tvg-name') || 'Canal', logo: attr(l, 'tvg-logo'), group: attr(l, 'group-title') || 'Outros', tvg: attr(l, 'tvg-id') || attr(l, 'tvg-name') };
    } else if (l.startsWith('#EXTGRP:')) { if (cur) cur.group = l.slice(8).trim() || cur.group; }
    else if (l.startsWith('#EXTVLCOPT:')) {
      const v = l.slice(11);
      if (cur && /^http-user-agent=/i.test(v)) cur.ua = v.split('=').slice(1).join('=');
      if (cur && /^http-referr?er=/i.test(v)) cur.referrer = v.split('=').slice(1).join('=');
    } else if (!l.startsWith('#')) {
      // a URL pode trazer cabeçalhos no fim: url|User-Agent=...&Referer=...
      const [url, extra] = l.split('|');
      const c: Channel = { id: uid(), name: cur?.name ?? url.split('/').pop() ?? 'Canal', url: url.trim(), logo: cur?.logo, group: cur?.group ?? 'Outros', tvg: cur?.tvg, ua: cur?.ua, referrer: cur?.referrer };
      if (extra) extra.split('&').forEach((kv) => { const [k, v] = kv.split('='); if (/user-agent/i.test(k)) c.ua = decodeURIComponent(v ?? ''); if (/referr?er/i.test(k)) c.referrer = decodeURIComponent(v ?? ''); });
      if (/^(https?|rtmp|rtsp|udp):\/\//i.test(c.url)) out.push(c);
      cur = null;
    }
  }
  return { channels: out, epg };
}

export async function addList(name: string, source: { url?: string; text?: string }, epgUrl?: string): Promise<TvList> {
  const text = source.text ?? (await fetchText(source.url!));
  const { channels, epg } = parseM3U(text);
  if (!channels.length) throw new Error('Não encontrei canais nessa lista. Confira se é um arquivo M3U/M3U8.');
  const id = uid();
  await put('ch', id, channels);
  const l: TvList = { id, name: name || 'Minha lista', url: source.url, epg: epgUrl || epg, count: channels.length, updatedAt: new Date().toISOString() };
  writeLists([...readLists(), l]);
  return l;
}
export async function refreshList(l: TvList) {
  if (!l.url) return l;
  const { channels, epg } = parseM3U(await fetchText(l.url));
  if (!channels.length) throw new Error('A lista veio vazia.');
  const old = await loadChannels(l.id);
  const byUrl = new Map(old.map((c) => [c.url, c.id]));
  channels.forEach((c) => { c.id = byUrl.get(c.url) ?? c.id; }); // mantém favoritos
  await put('ch', l.id, channels);
  const n = { ...l, epg: l.epg || epg, count: channels.length, updatedAt: new Date().toISOString() };
  writeLists(readLists().map((x) => (x.id === l.id ? n : x)));
  return n;
}
export async function removeList(id: string) { writeLists(readLists().filter((x) => x.id !== id)); await del('ch', id); await del('epg', id); }

/* ───── guia (XMLTV): guarda só as próximas 24h dos canais da lista ───── */
const xmlDate = (s: string) => { const m = s.match(/(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})\s*([+-]\d{4})?/); if (!m) return 0; const tz = m[7] ?? '+0000'; return Date.parse(`${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}${tz.slice(0, 3)}:${tz.slice(3)}`); };
const unxml = (s: string) => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").trim();
export async function loadGuide(l: TvList, channels: Channel[]) {
  if (!l.epg) return {};
  const text = await fetchText(l.epg);
  const want = new Set(channels.map((c) => (c.tvg ?? '').toLowerCase()).filter(Boolean));
  const now = Date.now(), until = now + 24 * 3600_000;
  const out: Record<string, Program[]> = {};
  const re = /<programme\b([^>]*)>([\s\S]*?)<\/programme>/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    const ch = (attr(m[1], 'channel') ?? '').toLowerCase();
    if (!want.has(ch)) continue;
    const start = xmlDate(attr(m[1], 'start') ?? ''), stop = xmlDate(attr(m[1], 'stop') ?? '');
    if (stop < now || start > until) continue;
    const title = unxml(m[2].match(/<title[^>]*>([\s\S]*?)<\/title>/)?.[1] ?? '');
    const desc = unxml(m[2].match(/<desc[^>]*>([\s\S]*?)<\/desc>/)?.[1] ?? '').slice(0, 280);
    (out[ch] ??= []).push({ start, stop, title, desc: desc || undefined });
  }
  Object.values(out).forEach((v) => v.sort((a, b) => a.start - b.start));
  await put('epg', l.id, out);
  return out;
}
export const nowNext = (progs?: Program[]) => { if (!progs) return {}; const t = Date.now(); const i = progs.findIndex((p) => p.start <= t && p.stop > t); return i < 0 ? { next: progs.find((p) => p.start > t) } : { now: progs[i], next: progs[i + 1] }; };
