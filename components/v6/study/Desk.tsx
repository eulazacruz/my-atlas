'use client';
/* Mesa de estudo bíblico: até dois painéis lado a lado (tablet) ou empilhados (celular).
   Painéis: Bíblia, Estudo (notas do capítulo + panorama), Caderno (caneta), Anotações, Pregação e Ferramentas. */
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeftRight, Check, ChevronLeft, ChevronRight, Columns2, Copy, Link2, Link2Off, Minus, Plus, Square, X } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useAtlas } from '@/components/providers/AtlasProvider';
import { BOOKS, bookOf, loadBook, MARK_COLORS, parseRef, refLabel } from '@/lib/bible';
import { haptic } from '@/lib/native';
import { cn, uid } from '@/lib/utils';
import { InkPane } from './Ink';
import { CommentaryPane, DictPane, InterlinearPane, LibraryManager, RefsPane } from './library';
import { NotesPane, SermonPane, StudyPane, ToolsPane } from './panes';
import { listMods, loadBibleMod, bus, type ModMeta } from '@/lib/study/library';

export type Ref = { book: number; chapter: number; verse?: number };
export type PaneId = 'biblia' | 'comentario' | 'interlinear' | 'referencias' | 'dicionario' | 'estudo' | 'caderno' | 'notas' | 'pregacao' | 'ferramentas';
export const PANES: { id: PaneId; label: string; emoji: string }[] = [
  { id: 'biblia', label: 'Bíblia', emoji: '📖' },
  { id: 'comentario', label: 'Comentários', emoji: '💬' },
  { id: 'interlinear', label: 'Interlinear', emoji: 'α' },
  { id: 'referencias', label: 'Referências', emoji: '🔗' },
  { id: 'dicionario', label: 'Dicionário', emoji: '📚' },
  { id: 'estudo', label: 'Estudo', emoji: '🔎' },
  { id: 'caderno', label: 'Caderno', emoji: '✍️' },
  { id: 'notas', label: 'Anotações', emoji: '🗒️' },
  { id: 'pregacao', label: 'Pregação', emoji: '🎤' },
  { id: 'ferramentas', label: 'Ferramentas', emoji: '🧰' },
];
const KEY = 'my-atlas:study-desk';
interface Layout { panes: [PaneId, PaneId]; split: boolean; ratio: number; ref: Ref; link: boolean; size: number }
const DEF: Layout = { panes: ['biblia', 'estudo'], split: true, ratio: 0.5, ref: { book: 43, chapter: 1 }, link: true, size: 18 };

/** Converte "Gn 37–50", "1Co 7:3-5", "Ne 1–2; Ne 4" numa referência abrível. */
export function refFrom(s: string): Ref | null {
  const first = s.split(';')[0].trim().replace(/[–-]\s*\d+.*$/, '');
  return parseRef(first);
}

export function StudyDesk({ onClose, start }: { onClose: () => void; start?: Ref }) {
  const [L, setL] = useState<Layout>(() => { try { return { ...DEF, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return DEF; } });
  const [wide, setWide] = useState(true);
  const box = useRef<HTMLDivElement>(null);
  const [addVerse, setAddVerse] = useState<{ ref: string; text: string } | null>(null);
  const [focus, setFocus] = useState<number | undefined>(undefined);
  const [lib, setLib] = useState(false);
  useEffect(() => { if (start) setL((l) => ({ ...l, ref: start })); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify(L)); } catch { /* noop */ } }, [L]);
  useEffect(() => {
    const on = () => setWide(window.innerWidth >= 720 || window.innerWidth > window.innerHeight);
    on(); window.addEventListener('resize', on);
    document.body.dataset.reading = '1';
    return () => { window.removeEventListener('resize', on); delete document.body.dataset.reading; };
  }, []);
  const set = (o: Partial<Layout>) => setL((l) => ({ ...l, ...o }));
  const setRef = (r: Ref) => { set({ ref: r }); setFocus(r.verse); };
  const openRef = (s: string) => {
    const r = refFrom(s); if (!r) return;
    setRef(r);
    if (!L.panes.includes('biblia')) set({ panes: [L.panes[0], 'biblia'], split: true });
    else if (!L.split && L.panes[0] !== 'biblia') set({ split: true });
  };

  const drag = (e: React.PointerEvent) => {
    const el = box.current; if (!el) return;
    (e.target as Element).setPointerCapture(e.pointerId);
    const r = el.getBoundingClientRect();
    const move = (ev: PointerEvent) => {
      const v = wide ? (ev.clientX - r.left) / r.width : (ev.clientY - r.top) / r.height;
      set({ ratio: Math.min(0.8, Math.max(0.2, v)) });
    };
    const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
  };

  const pane = (id: PaneId, slot: 0 | 1) => {
    const body: ReactNode =
      id === 'biblia' ? <BiblePane r={L.ref} setRef={setRef} size={L.size} setSize={(n) => set({ size: n })} onToSermon={(ref, text) => setAddVerse({ ref, text })} onFocus={setFocus} />
      : id === 'comentario' ? <CommentaryPane r={L.ref} focus={focus} openRef={openRef} />
      : id === 'interlinear' ? <InterlinearPane r={L.ref} focus={focus} />
      : id === 'referencias' ? <RefsPane r={L.ref} focus={focus} openRef={openRef} />
      : id === 'dicionario' ? <DictPane openRef={openRef} />
      : id === 'estudo' ? <StudyPane r={L.link ? L.ref : undefined} openRef={openRef} />
      : id === 'caderno' ? <InkPane title={refLabel(L.ref.book, L.ref.chapter)} />
      : id === 'notas' ? <NotesPane r={L.ref} openRef={openRef} />
      : id === 'pregacao' ? <SermonPane r={L.ref} openRef={openRef} incoming={addVerse} clearIncoming={() => setAddVerse(null)} />
      : <ToolsPane openRef={openRef} onLibrary={() => setLib(true)} />;
    return (
      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-[22px] bg-[var(--card,rgba(127,127,127,0.06))] ring-1 ring-black/5 dark:ring-white/10">
        <div className="flex items-center gap-1 overflow-x-auto border-b px-2 py-1.5 hairline no-scrollbar">
          {PANES.map((p) => (
            <button key={p.id} onClick={() => { const ps = [...L.panes] as [PaneId, PaneId]; const other = ps[slot === 0 ? 1 : 0]; ps[slot] = p.id; if (other === p.id) ps[slot === 0 ? 1 : 0] = id; set({ panes: ps }); haptic('light'); }}
              className={cn('flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[12px] font-semibold', id === p.id ? 'bg-black text-white dark:bg-white dark:text-black' : 'opacity-70')}>
              <span>{p.emoji}</span>{p.label}
            </button>
          ))}
        </div>
        <div className="relative min-h-0 flex-1 overflow-hidden">{body}</div>
      </div>
    );
  };

  const ui = (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="fixed inset-0 z-[150] flex flex-col bg-[var(--bg)]" style={{ paddingTop: 'env(safe-area-inset-top)', paddingBottom: 'env(safe-area-inset-bottom)' }}>
      <div className="flex items-center gap-2 px-3 py-2">
        <button onClick={onClose} className="grid h-10 w-10 place-items-center rounded-full bg-black/[0.05] dark:bg-white/[0.07] vv-chip" aria-label="Fechar"><X size={18} /></button>
        <div className="min-w-0 flex-1"><p className="truncate text-[16px] font-bold">Mesa de estudo</p><p className="truncate text-[12px] muted">{refLabel(L.ref.book, L.ref.chapter, L.ref.verse)}</p></div>
        <button onClick={() => setLib(true)} className="grid h-10 w-10 place-items-center rounded-full bg-black/[0.05] text-[17px] dark:bg-white/[0.07] vv-chip" aria-label="Biblioteca" title="Biblioteca: baixar e importar">📚</button>
        <button onClick={() => set({ link: !L.link })} className={cn('grid h-10 w-10 place-items-center rounded-full', L.link ? 'bg-emerald-500/15 text-emerald-600' : 'bg-black/[0.05] dark:bg-white/[0.07]')} aria-label="Acompanhar leitura" title="Estudo acompanha a leitura">{L.link ? <Link2 size={17} /> : <Link2Off size={17} />}</button>
        {L.split && <button onClick={() => set({ panes: [L.panes[1], L.panes[0]] })} className="grid h-10 w-10 place-items-center rounded-full bg-black/[0.05] dark:bg-white/[0.07] vv-chip" aria-label="Trocar lados"><ArrowLeftRight size={17} /></button>}
        <button onClick={() => set({ split: !L.split })} className="flex h-10 items-center gap-1.5 rounded-full bg-black px-3 text-[13px] font-bold text-white dark:bg-white dark:text-black" aria-label="Dividir tela">{L.split ? <Square size={15} /> : <Columns2 size={15} />}{L.split ? '1 painel' : 'Dividir'}</button>
      </div>
      <div ref={box} className={cn('flex min-h-0 flex-1 gap-0 px-2 pb-2', wide ? 'flex-row' : 'flex-col')}>
        <div className="flex min-h-0 min-w-0" style={{ flex: L.split ? `${L.ratio} 1 0` : '1 1 0' }}>{pane(L.panes[0], 0)}</div>
        {L.split && (
          <>
            <div onPointerDown={drag} onDoubleClick={() => set({ ratio: 0.5 })} className={cn('flex shrink-0 items-center justify-center', wide ? 'w-4 cursor-col-resize' : 'h-4 cursor-row-resize')} style={{ touchAction: 'none' }}>
              <span className={cn('rounded-full bg-black/20 dark:bg-white/25', wide ? 'h-10 w-1' : 'h-1 w-10')} />
            </div>
            <div className="flex min-h-0 min-w-0" style={{ flex: `${1 - L.ratio} 1 0` }}>{pane(L.panes[1], 1)}</div>
          </>
        )}
      </div>
      {lib && <LibraryManager onClose={() => setLib(false)} />}
    </motion.div>
  );
  return createPortal(ui, document.body);
}

/* ───── Painel da Bíblia ───── */
const VER_KEY = 'my-atlas:study-version';
function BiblePane({ r, setRef, size, setSize, onToSermon, onFocus }: { r: Ref; setRef: (r: Ref) => void; size: number; setSize: (n: number) => void; onToSermon: (ref: string, text: string) => void; onFocus: (v: number | undefined) => void }) {
  const [vers, setVers] = useState<ModMeta[]>([]);
  const [ver, setVer] = useState<string>(() => { try { return localStorage.getItem(VER_KEY) || 'blivre'; } catch { return 'blivre'; } });
  useEffect(() => { const on = () => listMods().then((m) => setVers(m.filter((x) => x.kind === 'bible'))); on(); bus?.addEventListener('change', on); return () => bus?.removeEventListener('change', on); }, []);
  useEffect(() => { try { localStorage.setItem(VER_KEY, ver); } catch { /* noop */ } }, [ver]);
  const { rows, me, save, remove } = useAtlas();
  const [verses, setVerses] = useState<string[] | null>(null);
  const [sel, setSel] = useState<number[]>([]);
  const [pick, setPick] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  const book = bookOf(r.book);
  useEffect(() => {
    let on = true; setVerses(null); setSel([]);
    (ver === 'blivre' ? loadBook(r.book) : loadBibleMod(ver, r.book).then((b) => (b.length ? b : loadBook(r.book)))).then((b) => {
      if (!on) return;
      setVerses(b[r.chapter - 1] ?? []);
      window.setTimeout(() => { if (r.verse) document.getElementById(`sv-${r.verse}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' }); else scroller.current?.scrollTo({ top: 0 }); }, 60);
    }).catch(() => setVerses([]));
    return () => { on = false; };
  }, [r.book, r.chapter, r.verse, ver]);
  useEffect(() => { onFocus(sel.length ? sel[sel.length - 1] : undefined); }, [sel]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!me) return null;
  const marks = rows('bible_marks').filter((m) => m.book === r.book && m.chapter === r.chapter);
  const mine = (v: number) => marks.find((m) => m.verse === v && m.createdBy === me.id);
  const theirs = (v: number) => marks.find((m) => m.verse === v && m.createdBy !== me.id);
  const go = (d: number) => {
    let b = r.book, c = r.chapter + d;
    if (c < 1) { b = Math.max(1, b - 1); c = bookOf(b).chapters; }
    if (c > bookOf(b).chapters) { if (b === 66) return; b += 1; c = 1; }
    setRef({ book: b, chapter: c });
  };
  const sorted = [...sel].sort((a, b) => a - b);
  const selRef = () => `${book.abbr} ${r.chapter}:${sorted.length > 1 && sorted[sorted.length - 1] - sorted[0] === sorted.length - 1 ? `${sorted[0]}-${sorted[sorted.length - 1]}` : sorted.join(',')}`;
  const selText = () => sorted.map((v) => (verses?.[v - 1] ?? '').replace(/[[\]]/g, '')).join(' ');
  const mark = (color: string) => { sel.forEach((v) => { const m = mine(v); save('bible_marks', { id: m?.id ?? uid(), createdBy: me.id, book: r.book, chapter: r.chapter, verse: v, color, note: m?.note ?? null, createdAt: m?.createdAt ?? new Date().toISOString() }); }); setSel([]); haptic('success'); };
  const unmark = () => { sel.forEach((v) => { const m = mine(v); if (m) remove('bible_marks', m.id); }); setSel([]); };
  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-1 px-2 py-1.5">
        <button onClick={() => go(-1)} className="grid h-8 w-8 place-items-center rounded-full bg-black/[0.05] dark:bg-white/[0.07] vv-chip" aria-label="Anterior"><ChevronLeft size={16} /></button>
        <button onClick={() => setPick(!pick)} className="min-w-0 flex-1 truncate rounded-full px-2 py-1 text-[15px] font-bold">{book.name} {r.chapter}</button>
        <button onClick={() => go(1)} className="grid h-8 w-8 place-items-center rounded-full bg-black/[0.05] dark:bg-white/[0.07] vv-chip" aria-label="Próximo"><ChevronRight size={16} /></button>
        {vers.length > 0 && <select value={ver} onChange={(e) => setVer(e.target.value)} className="max-w-[88px] rounded-full bg-black/[0.05] px-2 py-1 text-[12px] font-semibold dark:bg-white/[0.07]" aria-label="Versão"><option value="blivre">BLIVRE</option>{vers.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}</select>}
        <button onClick={() => setSize(Math.max(14, size - 2))} className="grid h-8 w-8 place-items-center rounded-full" aria-label="Diminuir letra"><Minus size={14} /></button>
        <button onClick={() => setSize(Math.min(34, size + 2))} className="grid h-8 w-8 place-items-center rounded-full" aria-label="Aumentar letra"><Plus size={14} /></button>
      </div>
      <AnimatePresence>
        {pick && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden border-b hairline">
            <div className="max-h-[42vh] overflow-y-auto p-2">
              <div className="grid grid-cols-5 gap-1 sm:grid-cols-8">{BOOKS.map((b) => <button key={b.id} onClick={() => setRef({ book: b.id, chapter: 1 })} className={cn('rounded-lg py-1.5 text-[12px] font-semibold', b.id === r.book ? 'bg-black text-white dark:bg-white dark:text-black' : b.nt ? 'bg-sky-500/10' : 'bg-amber-500/10')}>{b.abbr}</button>)}</div>
              <div className="mt-2 grid grid-cols-8 gap-1 sm:grid-cols-12">{Array.from({ length: book.chapters }, (_, i) => <button key={i} onClick={() => { setRef({ book: r.book, chapter: i + 1 }); setPick(false); }} className={cn('rounded-lg py-1.5 text-[12px] font-bold tabular-nums', i + 1 === r.chapter ? 'bg-emerald-500 text-white' : 'bg-black/[0.05] dark:bg-white/[0.07]')}>{i + 1}</button>)}</div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto px-4 pb-24 pt-2" style={{ fontSize: size, lineHeight: 1.65, fontFamily: 'Georgia, "Times New Roman", serif' }}>
        {!verses ? <p className="text-[14px] muted">Carregando…</p> : verses.map((t, i) => {
          const v = i + 1, m = mine(v), o = theirs(v), on = sel.includes(v);
          return (
            <span key={v} id={`sv-${v}`} onClick={() => setSel(on ? sel.filter((x) => x !== v) : [...sel, v])}
              className={cn('cursor-pointer rounded-[4px] transition', on && 'underline decoration-emerald-500 decoration-2 underline-offset-4')}
              style={{ background: m ? MARK_COLORS[m.color]?.bg : o ? 'rgba(127,127,127,0.12)' : undefined }}>
              <sup className="mr-0.5 font-sans text-[0.55em] font-bold opacity-50">{v}</sup>{t.replace(/\[([^\]]+)\]/g, '$1')}{' '}
            </span>
          );
        })}
      </div>
      <AnimatePresence>
        {sel.length > 0 && (
          <motion.div initial={{ y: 60, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 60, opacity: 0 }} className="absolute inset-x-2 bottom-2 flex items-center gap-1.5 overflow-x-auto rounded-2xl bg-black/85 p-2 text-white backdrop-blur no-scrollbar">
            {Object.entries(MARK_COLORS).map(([k, c]) => <button key={k} onClick={() => mark(k)} className="h-8 w-8 shrink-0 rounded-full" style={{ background: c.dot }} aria-label={c.label} />)}
            <button onClick={unmark} className="shrink-0 rounded-full px-2 text-[12px] font-semibold opacity-80">Limpar</button>
            <button onClick={async () => { try { await navigator.clipboard.writeText(`“${selText()}” — ${selRef()}`); } catch { /* noop */ } setSel([]); }} className="flex shrink-0 items-center gap-1 rounded-full bg-white/15 px-2.5 py-1.5 text-[12px] font-semibold"><Copy size={13} />Copiar</button>
            <button onClick={() => { onToSermon(selRef(), selText()); setSel([]); }} className="flex shrink-0 items-center gap-1 rounded-full bg-white/15 px-2.5 py-1.5 text-[12px] font-semibold">🎤 Pregação</button>
            <button onClick={() => setSel([])} className="ml-auto grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white/15" aria-label="Fechar"><Check size={14} /></button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
