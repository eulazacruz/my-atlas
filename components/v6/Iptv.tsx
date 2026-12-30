'use client';
/* TV (IPTV): o usuário adiciona a própria lista M3U. Categorias, busca, favoritos, recentes, guia e cadeado com PIN. */
import { AnimatePresence, motion } from 'framer-motion';
import { Heart, Lock, Plus, RefreshCw, Search, Trash2, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Glass } from '@/components/ui/primitives';
import { celebrate } from '@/lib/fx';
import { addList, type Channel, loadChannels, loadEpg, loadGuide, nowNext, type Program, readLists, refreshList, removeList, type TvList } from '@/lib/iptv';
import { AtlasNative, isNative } from '@/lib/native';
import { cn } from '@/lib/utils';
import { EMERALD } from './kit';

const FAV = 'my-atlas:tv-fav', REC = 'my-atlas:tv-recent', LOCK = 'my-atlas:tv-lock', CUR = 'my-atlas:tv-current';
const rd = <T,>(k: string, d: T): T => { try { return JSON.parse(localStorage.getItem(k) || '') as T; } catch { return d; } };
const wr = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* noop */ } };

export function IptvTool() {
  const [lists, setLists] = useState<TvList[]>([]);
  const [cur, setCur] = useState<string>('');
  const [chs, setChs] = useState<Channel[]>([]);
  const [epg, setEpg] = useState<Record<string, Program[]>>({});
  const [group, setGroup] = useState<string>('★');
  const [q, setQ] = useState('');
  const [fav, setFav] = useState<string[]>([]);
  const [rec, setRec] = useState<string[]>([]);
  const [lock, setLock] = useState<{ pin?: string; groups: string[] }>({ groups: [] });
  const [unlocked, setUnlocked] = useState(false);
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState('');
  const [web, setWeb] = useState<Channel | null>(null);
  const [limit, setLimit] = useState(120);

  useEffect(() => { const l = readLists(); setLists(l); setCur(rd(CUR, l[0]?.id ?? '')); setFav(rd(FAV, [])); setRec(rd(REC, [])); setLock(rd(LOCK, { groups: [] })); if (!l.length) setAdding(true); }, []);
  useEffect(() => { if (!cur) { setChs([]); return; } wr(CUR, cur); loadChannels(cur).then(setChs); loadEpg(cur).then(setEpg); setLimit(120); }, [cur]);
  const list = lists.find((l) => l.id === cur);
  const groups = useMemo(() => { const m = new Map<string, number>(); chs.forEach((c) => m.set(c.group, (m.get(c.group) ?? 0) + 1)); return [...m.entries()]; }, [chs]);
  const locked = (g: string) => lock.groups.includes(g) && !unlocked;
  const shown = useMemo(() => {
    let l = chs;
    if (q.trim()) { const k = q.trim().toLowerCase(); l = l.filter((c) => c.name.toLowerCase().includes(k)); }
    else if (group === '★') l = l.filter((c) => fav.includes(c.id));
    else if (group === '⏱') l = rec.map((id) => chs.find((c) => c.id === id)).filter(Boolean) as Channel[];
    else if (group !== '*') l = l.filter((c) => c.group === group);
    return l.filter((c) => !locked(c.group));
  }, [chs, q, group, fav, rec, lock, unlocked]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (group === '★' && chs.length && !fav.some((f) => chs.find((c) => c.id === f))) setGroup(groups[0]?.[0] ?? '*'); }, [chs]); // eslint-disable-line react-hooks/exhaustive-deps

  const play = (c: Channel) => {
    const r = [c.id, ...rec.filter((x) => x !== c.id)].slice(0, 30); setRec(r); wr(REC, r);
    if (isNative()) {
      // manda só o grupo do canal (lista grande não cabe na troca de telas)
      const pool = (group === '★' || group === '⏱' || q ? shown : chs.filter((x) => x.group === c.group)).filter((x) => !locked(x.group));
      const start = Math.max(0, pool.findIndex((x) => x.id === c.id));
      const win = pool.slice(Math.max(0, start - 250), start + 250);
      AtlasNative.playTv({ channels: JSON.stringify(win.map((x) => ({ name: x.name, url: x.url, ua: x.ua, referrer: x.referrer }))), index: win.findIndex((x) => x.id === c.id) }).catch(() => setWeb(c));
    } else setWeb(c);
  };
  const toggleFav = (id: string) => { const f = fav.includes(id) ? fav.filter((x) => x !== id) : [...fav, id]; setFav(f); wr(FAV, f); };
  const refresh = async () => { if (!list) return; setBusy('Atualizando a lista…'); try { const n = await refreshList(list); setLists(readLists()); setChs(await loadChannels(n.id)); if (n.epg) { setBusy('Baixando o guia…'); setEpg(await loadGuide(n, await loadChannels(n.id))); } celebrate('Lista atualizada 📺'); } catch (e) { celebrate(e instanceof Error ? e.message : 'Não deu para atualizar'); } setBusy(''); };
  const toggleLock = (g: string) => {
    let pin = lock.pin;
    if (!pin) { pin = window.prompt('Crie um PIN de 4 números para o cadeado') ?? ''; if (!/^\d{4}$/.test(pin)) return; }
    const n = { pin, groups: lock.groups.includes(g) ? lock.groups.filter((x) => x !== g) : [...lock.groups, g] };
    setLock(n); wr(LOCK, n);
  };
  const unlock = () => { const p = window.prompt('PIN'); if (p && p === lock.pin) setUnlocked(true); else if (p) celebrate('PIN errado'); };

  return (
    <div>
      {/* listas */}
      <div className="no-scrollbar -mx-4 mb-3 flex gap-2 overflow-x-auto px-4">
        {lists.map((l) => <button key={l.id} onClick={() => setCur(l.id)} className={cn('h-9 shrink-0 rounded-full px-4 text-[13.5px] font-semibold', cur === l.id ? 'bg-black text-white dark:bg-white dark:text-black' : 'glass-thin')}>{l.name} <span className="opacity-50">{l.count}</span></button>)}
        <button onClick={() => setAdding(true)} className="flex h-9 shrink-0 items-center gap-1 rounded-full px-4 text-[13.5px] font-semibold glass-thin"><Plus size={15} /> Lista</button>
      </div>

      {list && (
        <>
          <div className="mb-3 flex items-center gap-2">
            <label className="glass-thin flex h-11 flex-1 items-center gap-2 rounded-full px-4"><Search size={16} className="muted" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Buscar em ${list.count} canais`} className="w-full bg-transparent text-[14.5px] outline-none" />{q && <button onClick={() => setQ('')}><X size={15} className="muted" /></button>}</label>
            {list.url && <button onClick={refresh} aria-label="Atualizar lista" className="glass-thin grid h-11 w-11 place-items-center rounded-full"><RefreshCw size={17} className={busy ? 'animate-spin' : ''} /></button>}
            <button onClick={() => { if (window.confirm(`Apagar a lista “${list.name}”?`)) { removeList(list.id); const l = readLists(); setLists(l); setCur(l[0]?.id ?? ''); } }} aria-label="Apagar lista" className="glass-thin grid h-11 w-11 place-items-center rounded-full"><Trash2 size={16} /></button>
          </div>
          {busy && <p className="mb-2 text-center text-[12.5px] muted">{busy}</p>}
          {!q && (
            <div className="no-scrollbar -mx-4 mb-3 flex gap-1.5 overflow-x-auto px-4">
              {[['★', `★ Favoritos`], ['⏱', 'Recentes'], ['*', 'Todos'], ...groups.map(([g, n]) => [g, `${g} · ${n}`])].map(([g, l]) => (
                <button key={g} onClick={() => setGroup(g)} onContextMenu={(e) => { e.preventDefault(); if (g.length > 1) toggleLock(g); }} className={cn('flex h-8 shrink-0 items-center gap-1 rounded-full px-3 text-[12.5px] font-semibold', group === g ? 'bg-black text-white dark:bg-white dark:text-black' : 'glass-thin')}>
                  {lock.groups.includes(g) && <Lock size={11} />}{l}
                </button>
              ))}
            </div>
          )}
          {lock.groups.length > 0 && !unlocked && <button onClick={unlock} className="mb-2 flex items-center gap-1.5 text-[12px] muted"><Lock size={12} /> {lock.groups.length} categoria(s) com cadeado · desbloquear</button>}

          <div className="grid grid-cols-2 gap-2.5">
            {shown.slice(0, limit).map((c, i) => {
              const nn = nowNext(epg[(c.tvg ?? '').toLowerCase()]);
              const pr = nn.now ? (Date.now() - nn.now.start) / (nn.now.stop - nn.now.start) : 0;
              return (
                <motion.div key={c.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i * 0.015, 0.3) }} className="glass relative overflow-hidden p-0">
                  <button onClick={() => play(c)} className="block w-full p-3 text-left">
                    <div className="mb-2 grid h-16 place-items-center rounded-[14px] bg-black/[0.04] dark:bg-white/[0.06] vv-chip">
                      {c.logo ? <img src={c.logo} alt="" loading="lazy" className="max-h-12 max-w-[85%] object-contain" onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }} /> : <span className="text-[22px] font-black opacity-40">{c.name.slice(0, 2).toUpperCase()}</span>}
                    </div>
                    <p className="truncate text-[13.5px] font-semibold">{c.name}</p>
                    <p className="truncate text-[11.5px] muted">{nn.now?.title ?? c.group}</p>
                    {nn.now && <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-black/[0.07] dark:bg-white/[0.1]"><div className="h-full rounded-full" style={{ width: `${pr * 100}%`, background: EMERALD }} /></div>}
                  </button>
                  <button onClick={() => toggleFav(c.id)} aria-label="Favorito" className="absolute right-2 top-2 grid h-8 w-8 place-items-center rounded-full bg-black/30 text-white"><Heart size={14} className={fav.includes(c.id) ? 'fill-rose-500 text-rose-500' : ''} /></button>
                </motion.div>
              );
            })}
          </div>
          {shown.length > limit && <button onClick={() => setLimit(limit + 200)} className="glass-thin mt-3 h-11 w-full rounded-full text-[14px] font-semibold">Mostrar mais ({shown.length - limit})</button>}
          {!shown.length && <p className="py-10 text-center text-[13.5px] muted">{group === '★' ? 'Toque no ♥ de um canal para ele aparecer aqui.' : group === '⏱' ? 'Os canais que você assistir aparecem aqui.' : 'Nenhum canal encontrado.'}</p>}
          <p className="mt-4 text-center text-[11.5px] muted">Deslize no vídeo para trocar de canal · segure uma categoria para pôr cadeado</p>
        </>
      )}

      <AnimatePresence>{adding && <AddList first={!lists.length} onClose={() => setAdding(false)} onAdded={(l) => { setLists(readLists()); setCur(l.id); setAdding(false); }} />}</AnimatePresence>
      <AnimatePresence>{web && <WebPlayer c={web} onClose={() => setWeb(null)} />}</AnimatePresence>
    </div>
  );
}

function AddList({ first, onClose, onAdded }: { first: boolean; onClose: () => void; onAdded: (l: TvList) => void }) {
  const [name, setName] = useState('Minha lista');
  const [url, setUrl] = useState('');
  const [epg, setEpg] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const go = async (text?: string) => {
    setBusy(true); setErr('');
    try {
      const l = await addList(name.trim(), text ? { text } : { url: url.trim() }, epg.trim() || undefined);
      celebrate(`${l.count} canais adicionados 📺`);
      onAdded(l);
      if (l.epg) loadChannels(l.id).then((c) => loadGuide(l, c)).catch(() => {});
    } catch (e) { setErr(e instanceof Error ? e.message : 'Não foi possível ler a lista'); }
    setBusy(false);
  };
  return createPortal(
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[80] flex items-end bg-black/45 backdrop-blur-sm" onClick={onClose}>
      <motion.div initial={{ y: 400 }} animate={{ y: 0 }} exit={{ y: 400 }} transition={{ type: 'spring', stiffness: 380, damping: 36 }} onClick={(e) => e.stopPropagation()} className="glass-strong w-full rounded-t-[32px] p-5 pb-[calc(env(safe-area-inset-bottom)+20px)]">
        <div className="mb-3 flex items-center justify-between"><p className="text-[19px] font-bold tracking-tight">{first ? '📺 Adicione sua lista' : 'Nova lista'}</p><button onClick={onClose} className="muted"><X size={20} /></button></div>
        <p className="mb-3 text-[12.5px] muted">Cole o link M3U/M3U8 da sua operadora ou serviço, ou escolha o arquivo. O Vivalo não vem com canais: ele só reproduz a lista que você tem direito de usar.</p>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Nome da lista" className="input mb-2" />
        <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://…/lista.m3u" inputMode="url" className="input mb-2" />
        <input value={epg} onChange={(e) => setEpg(e.target.value)} placeholder="Guia XMLTV (opcional)" inputMode="url" className="input mb-3" />
        {err && <p className="mb-2 text-[12.5px] text-rose-500">{err}</p>}
        <div className="flex gap-2">
          <button onClick={() => file.current?.click()} disabled={busy} className="glass-thin h-12 flex-1 rounded-full text-[14px] font-semibold">Escolher arquivo</button>
          <button onClick={() => go()} disabled={busy || !/^https?:\/\//i.test(url.trim())} className="h-12 flex-1 rounded-full bg-black text-[14px] font-semibold text-white disabled:opacity-30 dark:bg-white dark:text-black">{busy ? 'Lendo…' : 'Adicionar'}</button>
        </div>
        <input ref={file} type="file" accept=".m3u,.m3u8,audio/x-mpegurl,application/x-mpegurl,application/vnd.apple.mpegurl,text/plain" className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; if (f) { if (name === 'Minha lista') setName(f.name.replace(/\.(m3u8?|txt)$/i, '')); go(await f.text()); } e.target.value = ''; }} />
      </motion.div>
    </motion.div>,
    document.body,
  );
}

/** No navegador (iPhone/web): tenta tocar com hls.js. Muitos servidores bloqueiam o navegador; no app Android funciona melhor. */
function WebPlayer({ c, onClose }: { c: Channel; onClose: () => void }) {
  const v = useRef<HTMLVideoElement>(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    let hls: { destroy(): void } | null = null;
    (async () => {
      const el = v.current!;
      if (/\.m3u8/i.test(c.url) && !el.canPlayType('application/vnd.apple.mpegurl')) {
        const Hls = (await import('hls.js')).default;
        if (Hls.isSupported()) { const h = new Hls(); hls = h; h.loadSource(c.url); h.attachMedia(el); h.on(Hls.Events.ERROR, (_: unknown, d: { fatal: boolean }) => { if (d.fatal) setErr('O servidor deste canal não deixou tocar aqui. Tente pelo app Android.'); }); }
      } else el.src = c.url;
      el.play().catch(() => {});
    })();
    return () => hls?.destroy();
  }, [c]);
  return createPortal(
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[90] flex flex-col bg-black">
      <div className="flex items-center justify-between p-4 pt-[calc(var(--sat,env(safe-area-inset-top))+12px)] text-white"><p className="truncate text-[16px] font-semibold">{c.name}</p><button onClick={onClose}><X size={24} /></button></div>
      <video ref={v} controls playsInline autoPlay className="w-full flex-1 bg-black" onError={() => setErr('Este canal não abriu no navegador.')} />
      {err && <p className="p-4 text-center text-[13px] text-white/70">{err}</p>}
    </motion.div>,
    document.body,
  );
}

export const IptvGlass = Glass;
