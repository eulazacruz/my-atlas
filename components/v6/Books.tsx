'use client';
/* Estante de livros: capas, continuar lendo, metas, sequência, o que seu par está lendo e seus trechos. */
import { AnimatePresence, motion } from 'framer-motion';
import { BookOpen, Plus, Trash2, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useAtlas } from '@/components/providers/AtlasProvider';
import { useSubNav, useUI } from '@/components/providers/UIProvider';
import { useEntries, useEntryActions } from '@/components/ui/Collection';
import { Glass, Section } from '@/components/ui/primitives';
import { cacheDel, fmtMin, inspectBook, uploadBook } from '@/lib/books';
import { uploadPhoto, usePhotoUrl } from '@/lib/files';
import { celebrate, playSound } from '@/lib/fx';
import type { Entry } from '@/lib/types';
import { cn, firstName, ymd } from '@/lib/utils';
import { EMERALD } from './kit';
import { quoteCard, Reader } from './Reader';

const GOAL_KEY = 'my-atlas:read-goal';
const readGoal = () => { try { return Number(localStorage.getItem(GOAL_KEY)) || 15; } catch { return 15; } };

export function useReadingStats() {
  const { me } = useAtlas();
  const reading = useEntries('reading');
  return useMemo(() => {
    const mine = reading.filter((e) => e.createdBy === me?.id);
    const byDay = new Map<string, number>();
    mine.forEach((e) => byDay.set(e.date ?? '', (byDay.get(e.date ?? '') ?? 0) + (e.data.seconds ?? 0) / 60));
    const today = byDay.get(ymd()) ?? 0;
    let streak = 0;
    const d = new Date();
    if (!(byDay.get(ymd(d)) ?? 0)) d.setDate(d.getDate() - 1); // hoje ainda pode ler
    while ((byDay.get(ymd(d)) ?? 0) >= 1) { streak++; d.setDate(d.getDate() - 1); }
    const week = Array.from({ length: 7 }, (_, k) => { const x = new Date(); x.setDate(x.getDate() - (6 - k)); return { d: x, m: byDay.get(ymd(x)) ?? 0 }; });
    const total = [...byDay.values()].reduce((a, b) => a + b, 0);
    return { today, streak, week, total };
  }, [reading, me]);
}

function Cover({ book, className, big }: { book: Entry; className?: string; big?: boolean }) {
  const url = usePhotoUrl(book.data.cover);
  const hue = [...book.title].reduce((a, c) => a + c.charCodeAt(0), 0) % 360;
  return (
    <div className={cn('relative overflow-hidden rounded-[6px_12px_12px_6px] shadow-[0_10px_24px_-8px_rgba(0,0,0,.45),inset_3px_0_0_rgba(255,255,255,.15)]', className)} style={{ aspectRatio: '2 / 3' }}>
      {url ? <img src={url} alt={book.title} className="h-full w-full object-cover" /> : (
        <div className="flex h-full w-full flex-col justify-between p-3 text-white" style={{ background: `linear-gradient(160deg, hsl(${hue} 45% 32%), hsl(${(hue + 40) % 360} 50% 16%))` }}>
          <p className={cn('font-serif font-semibold leading-tight', big ? 'text-[20px]' : 'text-[13px]')}>{book.title}</p>
          <p className="text-[10px] opacity-70">{book.data.author}</p>
        </div>
      )}
      <span className="pointer-events-none absolute inset-y-0 left-0 w-[6px] bg-gradient-to-r from-black/30 to-transparent" />
    </div>
  );
}

export function BooksTool() {
  const { me, partner, state, mode } = useAtlas();
  const all = useEntries('book');
  const { put, del } = useEntryActions();
  const [page, setPage] = useSubNav<string>('');
  const [tab, setTab] = useState<'lendo' | 'fila' | 'lidos'>('lendo');
  const [busy, setBusy] = useState('');
  const [menu, setMenu] = useState<Entry | null>(null);
  const [goal, setGoal] = useState(15);
  const input = useRef<HTMLInputElement>(null);
  const stats = useReadingStats();
  useEffect(() => setGoal(readGoal()), []);

  const mine = all.filter((b) => b.createdBy === me?.id).sort((a, b) => (b.data.lastReadAt ?? b.createdAt ?? '').localeCompare(a.data.lastReadAt ?? a.createdAt ?? ''));
  const theirs = all.filter((b) => b.createdBy !== me?.id);
  const pct = (b: Entry) => b.data.progress?.pct ?? (b.data.pages && b.data.page ? Math.min(1, b.data.page / b.data.pages) : 0);
  const done = (b: Entry) => !!b.data.finishedAt || b.data.status === 'Lido';
  const lists = { lendo: mine.filter((b) => !done(b) && pct(b) > 0.001), fila: mine.filter((b) => !done(b) && pct(b) <= 0.001), lidos: mine.filter(done) };
  const [attach, setAttach] = useState<Entry | null>(null);
  const openBook = (b: Entry) => { if (b.data.file) setPage(b.id); else if (b.createdBy === me?.id) { setAttach(b); input.current?.click(); } };
  const current = lists.lendo[0] ?? lists.fila[0];
  const partnerNow = theirs.filter((b) => b.data.file && !b.data.finishedAt && pct(b) > 0).sort((a, b) => (b.data.lastReadAt ?? '').localeCompare(a.data.lastReadAt ?? ''))[0];
  const hls = mine.flatMap((b) => (b.data.highlights ?? []).map((h: { id: string; text: string }) => ({ ...h, book: b }))).reverse();
  const yearDone = mine.filter((b) => b.data.finishedAt?.startsWith(String(new Date().getFullYear()))).length;

  const add = async (f?: File, target: Entry | null = attach) => {
    if (!f || !state || !me) return;
    if (!/\.(epub|pdf)$/i.test(f.name)) { celebrate('Use um arquivo EPUB ou PDF 📚'); return; }
    try {
      setBusy('Lendo a capa…');
      const info = await inspectBook(f);
      setBusy('Guardando o livro…');
      const demo = mode === 'demo';
      const cover = info.cover ? await uploadPhoto(new File([info.cover], 'capa.jpg', { type: 'image/jpeg' }), state.couple.id, demo).catch(() => null) : null;
      const file = await uploadBook(f, f.name, state.couple.id, demo);
      if (target) put('book', { data: { author: target.data.author || info.author, format: info.format, file, cover, pages: info.pages ?? target.data.pages, size: f.size, progress: target.data.progress ?? { pct: pct(target) }, bookmarks: target.data.bookmarks ?? [], highlights: target.data.highlights ?? [] } }, target);
      else put('book', { title: info.title, data: { author: info.author, format: info.format, file, cover, pages: info.pages, size: f.size, progress: { pct: 0 }, bookmarks: [], highlights: [], addedAt: new Date().toISOString() } });
      setAttach(null);
      playSound('celebrate'); celebrate('Livro na estante 📚');
      setTab('fila');
    } catch { celebrate('Não consegui abrir esse arquivo 😕'); }
    setBusy('');
  };

  const open = all.find((b) => b.id === page);
  return (
    <>
      <input ref={input} type="file" accept=".epub,.pdf,application/epub+zip,application/pdf" className="hidden" onChange={(e) => { add(e.target.files?.[0]); e.target.value = ''; }}  />

      {/* continuar lendo */}
      {current ? (
        <Glass className="relative mb-4 overflow-hidden p-5">
          <ContinueBg book={current} />
          <div className="relative flex gap-4">
            <motion.button whileTap={{ scale: 0.96 }} onClick={() => openBook(current)} className="w-[108px] shrink-0" style={{ perspective: 600 }}>
              <motion.div initial={{ rotateY: -18 }} animate={{ rotateY: -8 }} transition={{ type: 'spring', stiffness: 60 }}><Cover book={current} big /></motion.div>
            </motion.button>
            <div className="flex min-w-0 flex-1 flex-col">
              <p className="text-[11.5px] font-semibold uppercase tracking-wider muted">{pct(current) > 0 ? 'Continue lendo' : 'Comece agora'}</p>
              <p className="mt-1 line-clamp-2 font-serif text-[19px] font-semibold leading-tight">{current.title}</p>
              <p className="truncate text-[13px] muted">{current.data.author}</p>
              <div className="mt-auto">
                <div className="mb-1.5 flex justify-between text-[11.5px] muted"><span className="truncate">{current.data.progress?.chapter ?? (pct(current) ? current.data.progress?.label : 'Ainda não começou')}</span><span className="tabular-nums">{Math.round(pct(current) * 100)}%</span></div>
                <div className="h-1.5 overflow-hidden rounded-full bg-black/[0.07] dark:bg-white/[0.1]"><motion.div initial={{ width: 0 }} animate={{ width: `${pct(current) * 100}%` }} className="h-full rounded-full" style={{ background: EMERALD }} /></div>
                <button onClick={() => openBook(current)} className="mt-3 flex h-10 w-full items-center justify-center gap-2 rounded-full bg-black text-[14px] font-semibold text-white dark:bg-white dark:text-black"><BookOpen size={16} /> {!current.data.file ? 'Adicionar arquivo' : pct(current) > 0 ? 'Continuar' : 'Abrir'}</button>
              </div>
            </div>
          </div>
        </Glass>
      ) : (
        <Glass className="mb-4 p-6 text-center">
          <p className="text-[46px]">📚</p>
          <p className="mt-1 text-[18px] font-bold tracking-tight">Sua estante está vazia</p>
          <p className="mx-auto mt-1 max-w-[280px] text-[13.5px] muted">Adicione um livro em EPUB ou PDF. Ele fica salvo no seu Google Drive e abre em qualquer celular seu.</p>
        </Glass>
      )}

      {/* meta e sequência */}
      <div className="mb-4 grid grid-cols-3 gap-2">
        <button onClick={() => { const g = goal >= 60 ? 5 : goal + 5; setGoal(g); localStorage.setItem(GOAL_KEY, String(g)); }} className="glass flex flex-col items-center p-3">
          <Ring v={Math.min(1, stats.today / goal)} />
          <p className="mt-1 text-[11.5px] muted">{Math.round(stats.today)}/{goal} min hoje</p>
        </button>
        <div className="glass flex flex-col items-center justify-center p-3"><p className="text-[26px] font-bold tabular-nums">🔥{stats.streak}</p><p className="text-[11.5px] muted">dias seguidos</p></div>
        <div className="glass flex flex-col items-center justify-center p-3"><p className="text-[26px] font-bold tabular-nums">{yearDone}</p><p className="text-[11.5px] muted">lidos em {new Date().getFullYear()}</p></div>
      </div>
      <Week week={stats.week} goal={goal} />

      {partnerNow && partner && (
        <div className="glass mb-4 flex w-full items-center gap-3 p-3 text-left">
          <div className="w-11 shrink-0"><Cover book={partnerNow} /></div>
          <div className="min-w-0 flex-1"><p className="text-[12px] muted">{firstName(partner.displayName)} está lendo</p><p className="truncate text-[15px] font-semibold">{partnerNow.title}</p><p className="text-[12px] muted">{Math.round(pct(partnerNow) * 100)}% · {partnerNow.data.progress?.chapter ?? ''}</p></div>
        </div>
      )}

      {/* estante */}
      <div className="mb-3 flex items-center gap-2">
        <div className="no-scrollbar flex flex-1 gap-2 overflow-x-auto">
          {([['lendo', 'Lendo'], ['fila', 'Quero ler'], ['lidos', 'Lidos']] as const).map(([k, l]) => <button key={k} onClick={() => setTab(k)} className={cn('h-9 shrink-0 rounded-full px-4 text-[13.5px] font-semibold transition', tab === k ? 'bg-black text-white dark:bg-white dark:text-black' : 'glass-thin')}>{l} {lists[k].length ? <span className="opacity-50">{lists[k].length}</span> : null}</button>)}
        </div>
        <button onClick={() => { setAttach(null); input.current?.click(); }} disabled={!!busy} className="flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-black px-4 text-[13.5px] font-semibold text-white disabled:opacity-50 dark:bg-white dark:text-black"><Plus size={15} /> Livro</button>
      </div>
      {busy && <p className="mb-3 text-center text-[13px] muted">{busy}</p>}
      <div className="mb-7 grid grid-cols-3 gap-x-3 gap-y-5">
        {lists[tab].map((b, i) => (
          <motion.button key={b.id} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i * 0.04, 0.4) }} whileTap={{ scale: 0.95 }} onClick={() => openBook(b)} onContextMenu={(e) => { e.preventDefault(); setMenu(b); }}
            onPointerDown={(e) => { const t = window.setTimeout(() => setMenu(b), 550); const up = () => { window.clearTimeout(t); e.target.removeEventListener('pointerup', up); }; e.target.addEventListener('pointerup', up); }} className="text-left">
            <Cover book={b} />
            <p className="mt-2 line-clamp-2 text-[12.5px] font-semibold leading-tight">{b.title}</p>
            {done(b) ? <p className="text-[11px] muted">✓ lido</p> : pct(b) > 0 ? <div className="mt-1 h-1 overflow-hidden rounded-full bg-black/[0.07] dark:bg-white/[0.1]"><div className="h-full rounded-full" style={{ width: `${pct(b) * 100}%`, background: EMERALD }} /></div> : <p className="text-[11px] muted">{b.data.file ? b.data.format?.toUpperCase() : '＋ adicionar arquivo'}</p>}
          </motion.button>
        ))}
        {!lists[tab].length && <p className="col-span-3 py-6 text-center text-[13.5px] muted">{tab === 'lidos' ? 'Os livros que você terminar aparecem aqui 🏆' : tab === 'fila' ? 'Adicione livros que você quer ler.' : 'Abra um livro para começar.'}</p>}
      </div>

      {hls.length > 0 && (
        <Section title="Seus trechos">
          <div className="no-scrollbar -mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-1">
            {hls.slice(0, 12).map((h) => <QuoteChip key={h.id} text={h.text} book={h.book} />)}
          </div>
        </Section>
      )}
      <p className="pb-4 text-center text-[11.5px] muted">Segure um livro para mais opções · Dica: no Android, os botões de volume passam a página.</p>

      <AnimatePresence>{menu && <BookMenu book={menu} onClose={() => setMenu(null)} onDone={(b) => { put('book', { data: { finishedAt: b.data.finishedAt ? null : new Date().toISOString() } }, b); setMenu(null); }} onDelete={(b) => { if (window.confirm(`Tirar “${b.title}” da estante?`)) { del(b.id); cacheDel(b.data.file); } setMenu(null); }} />}</AnimatePresence>
      <AnimatePresence>{open && <Reader key={open.id} book={open} onClose={() => setPage('')} />}</AnimatePresence>
    </>
  );
}

function ContinueBg({ book }: { book: Entry }) {
  const url = usePhotoUrl(book.data.cover);
  if (!url) return null;
  return <img src={url} alt="" aria-hidden className="pointer-events-none absolute inset-0 h-full w-full scale-125 object-cover opacity-[0.18] blur-2xl" />;
}
function Ring({ v }: { v: number }) {
  const r = 18, c = 2 * Math.PI * r;
  return (
    <svg width="44" height="44" viewBox="0 0 44 44" className="-rotate-90">
      <circle cx="22" cy="22" r={r} fill="none" strokeWidth="5" className="stroke-black/[0.08] dark:stroke-white/[0.1]" />
      <motion.circle cx="22" cy="22" r={r} fill="none" strokeWidth="5" strokeLinecap="round" stroke={EMERALD} strokeDasharray={c} initial={{ strokeDashoffset: c }} animate={{ strokeDashoffset: c * (1 - v) }} transition={{ duration: 0.8 }} />
    </svg>
  );
}
function Week({ week, goal }: { week: { d: Date; m: number }[]; goal: number }) {
  const max = Math.max(goal, ...week.map((w) => w.m));
  return (
    <Glass className="mb-4 flex items-end justify-between gap-2 p-4">
      {week.map((w, k) => (
        <div key={k} className="flex flex-1 flex-col items-center gap-1.5">
          <div className="relative flex h-16 w-full items-end justify-center">
            <motion.div initial={{ height: 0 }} animate={{ height: `${Math.max(4, (w.m / max) * 100)}%` }} transition={{ delay: k * 0.04 }} className="w-full max-w-[22px] rounded-full" style={{ background: w.m >= goal ? EMERALD : 'currentColor', opacity: w.m >= goal ? 1 : w.m ? 0.35 : 0.1 }} />
          </div>
          <span className="text-[10.5px] muted">{'DSTQQSS'[w.d.getDay()]}</span>
        </div>
      ))}
    </Glass>
  );
}
function QuoteChip({ text, book }: { text: string; book: Entry }) {
  const url = usePhotoUrl(book.data.cover);
  return (
    <button onClick={() => quoteCard(text, book, url)} className="glass w-[250px] shrink-0 snap-start p-4 text-left">
      <p className="line-clamp-4 font-serif text-[15px] leading-snug">“{text}”</p>
      <p className="mt-2 truncate text-[11.5px] muted">{book.title} · toque para criar cartão</p>
    </button>
  );
}
function BookMenu({ book, onClose, onDone, onDelete }: { book: Entry; onClose: () => void; onDone: (b: Entry) => void; onDelete: (b: Entry) => void }) {
  return createPortal(
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[80] flex items-end bg-black/40 backdrop-blur-sm" onClick={onClose}>
      <motion.div initial={{ y: 300 }} animate={{ y: 0 }} exit={{ y: 300 }} transition={{ type: 'spring', stiffness: 400, damping: 38 }} onClick={(e) => e.stopPropagation()} className="glass-strong w-full rounded-t-[30px] p-5 pb-[calc(env(safe-area-inset-bottom)+18px)]">
        <div className="mb-4 flex items-center gap-3"><div className="w-12"><Cover book={book} /></div><div className="min-w-0 flex-1"><p className="truncate text-[16px] font-bold">{book.title}</p><p className="truncate text-[12.5px] muted">{book.data.author} · {book.data.format?.toUpperCase()}{book.data.size ? ` · ${(book.data.size / 1048576).toFixed(1)} MB` : ''}</p></div><button onClick={onClose} className="muted"><X size={20} /></button></div>
        <button onClick={() => onDone(book)} className="glass-thin mb-2 flex h-12 w-full items-center gap-3 rounded-2xl px-4 text-[15px] font-medium">{book.data.finishedAt ? '↩️ Marcar como não lido' : '🏆 Marcar como lido'}</button>
        <button onClick={() => onDelete(book)} className="glass-thin flex h-12 w-full items-center gap-3 rounded-2xl px-4 text-[15px] font-medium text-red-500"><Trash2 size={17} /> Tirar da estante</button>
      </motion.div>
    </motion.div>,
    document.body,
  );
}

/** Card da tela inicial: livro atual + trecho do dia. */
export function ReadingHomeCard() {
  const { me } = useAtlas();
  const { navigate } = useUI();
  const all = useEntries('book');
  const stats = useReadingStats();
  const mine = all.filter((b) => b.createdBy === me?.id && !b.data.finishedAt).sort((a, b) => (b.data.lastReadAt ?? '').localeCompare(a.data.lastReadAt ?? ''));
  const book = mine.find((b) => (b.data.progress?.pct ?? 0) > 0) ?? mine[0];
  const hls = all.filter((b) => b.createdBy === me?.id).flatMap((b) => (b.data.highlights ?? []).map((h: { text: string }) => ({ ...h, book: b })));
  const day = Math.floor(Date.now() / 864e5);
  const quote = hls.length ? hls[day % hls.length] : null;
  if (!book && !quote) return null;
  const goal = typeof window === 'undefined' ? 15 : readGoal();
  return (
    <div className="space-y-2.5">
      {book && (
        <motion.button whileTap={{ scale: 0.98 }} onClick={() => navigate('tool', 'livros')} className="glass flex w-full items-center gap-3 p-3 text-left">
          <div className="w-12 shrink-0"><Cover book={book} /></div>
          <div className="min-w-0 flex-1">
            <p className="text-[11.5px] font-semibold uppercase tracking-wider muted">Lendo agora</p>
            <p className="truncate text-[15.5px] font-semibold">{book.title}</p>
            <div className="mt-1.5 flex items-center gap-2"><div className="h-1.5 flex-1 overflow-hidden rounded-full bg-black/[0.07] dark:bg-white/[0.1]"><div className="h-full rounded-full" style={{ width: `${(book.data.progress?.pct ?? 0) * 100}%`, background: EMERALD }} /></div><span className="text-[11.5px] tabular-nums muted">{Math.round((book.data.progress?.pct ?? 0) * 100)}%</span></div>
          </div>
          <div className="text-center"><p className="text-[15px] font-bold tabular-nums">{fmtMin(stats.today)}</p><p className="text-[10.5px] muted">de {goal} min</p></div>
        </motion.button>
      )}
      {quote && (
        <Glass className="p-4">
          <p className="text-[11.5px] font-semibold uppercase tracking-wider muted">Trecho do dia</p>
          <p className="mt-1.5 font-serif text-[16px] leading-snug">“{quote.text}”</p>
          <p className="mt-1.5 truncate text-[12px] muted">— {quote.book.title}</p>
        </Glass>
      )}
    </div>
  );
}
