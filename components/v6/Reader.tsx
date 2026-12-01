'use client';
/* Leitor de livros (EPUB e PDF): design original do livro, botões de volume, ouvir, páginas automáticas,
   modo frase, leitura dinâmica, grifos, marcadores, sumário, cartão de citação e tempo de leitura. */
import { AnimatePresence, motion } from 'framer-motion';
import { Bookmark, ChevronLeft, Headphones, List, Pause, Play, Sparkles, Type, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useAtlas } from '@/components/providers/AtlasProvider';
import { useEntries, useEntryActions } from '@/components/ui/Collection';
import { guessLang, loadBook, loadPdfjs, sentences, words } from '@/lib/books';
import { usePhotoUrl } from '@/lib/files';
import { celebrate, playSound } from '@/lib/fx';
import { AtlasNative, isNative } from '@/lib/native';
import { shareFile } from '@/lib/share';
import { speak, stopSpeak } from '@/lib/tts';
import type { Entry } from '@/lib/types';
import { cn, uid, ymd } from '@/lib/utils';

/* ───── aparência ───── */
export const THEMES = {
  claro: { bg: '#FFFFFF', fg: '#1A1A1A', ui: 'light', label: 'Claro' },
  sepia: { bg: '#F4ECD8', fg: '#5B4636', ui: 'light', label: 'Sépia' },
  noite: { bg: '#1C1C1E', fg: '#D8D8D8', ui: 'dark', label: 'Noite' },
  preto: { bg: '#000000', fg: '#BDBDBD', ui: 'dark', label: 'Preto' },
} as const;
type ThemeId = keyof typeof THEMES;
const FONTS = [['original', 'Original'], ['serif', 'Serifa'], ['sans', 'Sem serifa']] as const;
type Flip = 'folhear' | 'deslizar' | 'nenhum';
interface Prefs { theme: ThemeId; size: number; font: (typeof FONTS)[number][0]; line: number; wpm: number; rate: number; invertKeys: boolean; flip: Flip; crop: boolean; margin: number }
const PREF_KEY = 'my-atlas:reader';
const readPrefs = (): Prefs => { try { return { theme: 'sepia', size: 100, font: 'original', line: 1.55, wpm: 220, rate: 1, invertKeys: false, flip: 'folhear', crop: true, margin: 1, ...JSON.parse(localStorage.getItem(PREF_KEY) || '{}') }; } catch { return { theme: 'sepia', size: 100, font: 'original', line: 1.55, wpm: 220, rate: 1, invertKeys: false, flip: 'folhear', crop: true, margin: 1 }; } };
const HL = { amarelo: '#FDE047', verde: '#86EFAC', azul: '#93C5FD', rosa: '#F9A8D4' } as const;

/* ───── motor de página (EPUB ou PDF) ───── */
interface Loc { key: string; pct: number; label: string; chapter?: string; page?: number; pages?: number }
interface Engine {
  next(): Promise<void>; prev(): Promise<void>; goTo(loc: string | number): Promise<void>; goPct(p: number): Promise<void>;
  pageText(): Promise<string>; toc(): Promise<{ label: string; href: string }[]>; destroy(): void;
  applyPrefs(p: Prefs): void; highlight?(cfi: string, color: string): void;
}

type Mode = 'none' | 'listen' | 'auto' | 'focus' | 'rsvp';

export function Reader({ book, onClose }: { book: Entry; onClose: () => void }) {
  const { me, partner } = useAtlas();
  const { put } = useEntryActions();
  const host = useRef<HTMLDivElement>(null);
  const pdfCanvas = useRef<HTMLCanvasElement>(null);
  const engine = useRef<Engine | null>(null);
  const [prefs, setPrefsState] = useState<Prefs>(readPrefs);
  const [loc, setLoc] = useState<Loc | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [dl, setDl] = useState(0);
  const [err, setErr] = useState('');
  const [chrome, setChrome] = useState(true);
  const [panel, setPanel] = useState<'' | 'aa' | 'modes' | 'nav' | 'sleep'>('');
  const [mode, setMode] = useState<Mode>('none');
  const [sel, setSel] = useState<{ cfi?: string; text: string } | null>(null);
  const [lang, setLang] = useState('pt-BR');
  const [turn, setTurn] = useState(0);
  const d = book.data as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
  const fmt: 'epub' | 'pdf' = d.format;
  const th = THEMES[prefs.theme];
  const setPrefs = (p: Partial<Prefs>) => setPrefsState((o) => { const n = { ...o, ...p }; try { localStorage.setItem(PREF_KEY, JSON.stringify(n)); } catch { /* noop */ } engine.current?.applyPrefs(n); return n; });

  /* salvar progresso (com intervalo) */
  const saveT = useRef(0);
  const latest = useRef(book);
  latest.current = book;
  const saveProgress = useCallback((l: Loc, force = false) => {
    const now = Date.now();
    if (!force && now - saveT.current < 4000) return;
    saveT.current = now;
    const fin = l.pct >= 0.985 && !latest.current.data.finishedAt;
    put('book', { data: { progress: { loc: l.key, pct: l.pct, label: l.label, chapter: l.chapter }, lastReadAt: new Date().toISOString(), ...(fin ? { finishedAt: new Date().toISOString() } : {}) } }, latest.current);
    if (fin) { celebrate('Livro terminado! 🎉📚'); playSound('celebrate'); }
  }, [put]);

  /* tempo de leitura (sessão) */
  const activity = useRef(Date.now());
  const acc = useRef(0);
  const reading = useEntries('reading');
  const readingRef = useRef(reading);
  readingRef.current = reading;
  const flush = useCallback(() => {
    const secs = Math.round(acc.current);
    if (secs < 20 || !me) return;
    acc.current = 0;
    const today = ymd();
    const ex = readingRef.current.find((e) => e.date === today && e.data.bookId === book.id && e.createdBy === me.id);
    const add = { seconds: (ex?.data.seconds ?? 0) + secs, pages: (ex?.data.pages ?? 0) + turnsRef.current };
    turnsRef.current = 0;
    put('reading', { title: book.title, date: today, data: { bookId: book.id, ...add } }, ex);
  }, [me, book.id, book.title, put]);
  const turnsRef = useRef(0);
  useEffect(() => {
    const t = window.setInterval(() => { if (Date.now() - activity.current < 150_000 || modeRef.current !== 'none') acc.current += 5; }, 5000);
    const f = window.setInterval(flush, 60_000);
    return () => { window.clearInterval(t); window.clearInterval(f); flush(); };
  }, [flush]);
  const modeRef = useRef<Mode>('none');
  modeRef.current = mode;

  const onRelocated = useCallback((l: Loc) => {
    setLoc(l); activity.current = Date.now(); turnsRef.current++; setTurn((x) => x + 1); saveProgress(l);
  }, [saveProgress]);

  /* abrir o livro */
  useEffect(() => {
    let dead = false;
    (async () => {
      try {
        const blob = await loadBook(d.file, setDl);
        if (dead) return;
        const p = readPrefs();
        engine.current = fmt === 'pdf' ? await openPdf(blob, pdfCanvas.current!, host.current!, d.progress?.loc, p, onRelocated) : await openEpub(blob, host.current!, book.id, d.progress?.loc, p, onRelocated, (cfi, text) => setSel({ cfi, text }), tapZone, swipe);
        (d.highlights ?? []).forEach((h: { cfi?: string; color: keyof typeof HL }) => h.cfi && engine.current?.highlight?.(h.cfi, HL[h.color] ?? HL.amarelo));
        setStatus('ready');
        const t = await engine.current.pageText().catch(() => '');
        setLang(d.lang ?? guessLang(t));
      } catch (e) { if (!dead) { setErr(e instanceof Error ? e.message : 'Não foi possível abrir'); setStatus('error'); } }
    })();
    return () => { dead = true; engine.current?.destroy(); stopSpeak(); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  /* tela acesa + botões de volume */
  useEffect(() => {
    if (!isNative()) return;
    AtlasNative.keepAwake({ on: true }).catch(() => {});
    AtlasNative.setVolumeKeys({ on: true }).catch(() => {});
    let h: { remove: () => void } | undefined;
    AtlasNative.addListener('volumeKey', (e) => { const dir = readPrefs().invertKeys ? -e.dir : e.dir; window.dispatchEvent(new CustomEvent('atlas:vol', { detail: dir })); }).then((x) => { h = x; });
    return () => { AtlasNative.keepAwake({ on: false }).catch(() => {}); AtlasNative.setVolumeKeys({ on: false }).catch(() => {}); h?.remove(); };
  }, []);
  useEffect(() => {
    const on = (e: Event) => { const dir = (e as CustomEvent<number>).detail; if (modeRef.current === 'focus' || modeRef.current === 'rsvp') return; dir > 0 ? next() : prev(); };
    window.addEventListener('atlas:vol', on);
    const key = (e: KeyboardEvent) => { if (e.key === 'ArrowRight' || e.key === 'PageDown' || e.key === ' ') next(); if (e.key === 'ArrowLeft' || e.key === 'PageUp') prev(); };
    window.addEventListener('keydown', key);
    return () => { window.removeEventListener('atlas:vol', on); window.removeEventListener('keydown', key); };
  });

  useEffect(() => { if (status !== 'ready') return; const t = window.setTimeout(() => setChrome(false), 2600); return () => window.clearTimeout(t); }, [status]);

  const next = () => { activity.current = Date.now(); setSel(null); return engine.current?.next(); };
  const prev = () => { activity.current = Date.now(); setSel(null); return engine.current?.prev(); };
  function tapZone(x: number, w: number) {
    if (x < w * 0.28) prev(); else if (x > w * 0.72) next(); else setChrome((c) => !c);
  }
  function swipe(dx: number) { if (dx < -40) next(); else if (dx > 40) prev(); }

  const close = () => { if (loc) saveProgress(loc, true); flush(); stopSpeak(); onClose(); };

  /* marcadores e grifos */
  const marks: { loc: string; label: string; pct: number; at: string }[] = d.bookmarks ?? [];
  const marked = !!loc && marks.some((m) => m.loc === loc.key);
  const toggleMark = () => {
    if (!loc) return;
    const list = marked ? marks.filter((m) => m.loc !== loc.key) : [...marks, { loc: loc.key, label: loc.chapter ? `${loc.chapter} · ${loc.label}` : loc.label, pct: loc.pct, at: new Date().toISOString() }];
    put('book', { data: { bookmarks: list } }, book);
    playSound('pop');
  };
  const addHighlight = (text: string, color: keyof typeof HL, cfi?: string, note?: string) => {
    const h = { id: uid(), text: text.trim(), color, cfi, loc: loc?.key, label: loc?.label, chapter: loc?.chapter, note, at: new Date().toISOString() };
    put('book', { data: { highlights: [...(latest.current.data.highlights ?? []), h] } }, latest.current);
    if (cfi) engine.current?.highlight?.(cfi, HL[color]);
    celebrate('Trecho grifado ✨');
  };
  const sendToPartner = (text: string) => {
    put('post', { body: `“${text.trim()}”\n— ${book.title}${d.author ? `, ${d.author}` : ''}`, data: { quote: true, bookId: book.id } });
    celebrate(`Enviado para ${partner?.displayName?.split(' ')[0] ?? 'seu amor'} 💌`);
  };

  const cover = usePhotoUrl(d.cover);
  const ui = th.ui === 'dark';

  return createPortal(
    <motion.div initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }}
      className="fixed inset-0 z-[95] flex flex-col overflow-hidden" style={{ background: th.bg, color: th.fg }}>
      {/* página */}
      <div className="relative min-h-0 flex-1">
        {fmt === 'epub' ? (
          <div ref={host} className="absolute inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+26px)] top-[calc(var(--sat,env(safe-area-inset-top))+14px)]" style={{ background: th.bg }} />
        ) : (
          <div ref={host} className="absolute inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+24px)] top-0 flex items-center justify-center pt-[var(--sat,env(safe-area-inset-top))]" style={{ background: '#fff', filter: prefs.theme === 'noite' || prefs.theme === 'preto' ? `invert(${prefs.theme === 'preto' ? 1 : 0.88}) hue-rotate(180deg)` : prefs.theme === 'sepia' ? 'sepia(0.32) brightness(0.97)' : undefined }} onPointerDown={(e) => { (host.current as HTMLDivElement & { _x?: number })._x = e.clientX; }} onPointerUp={(e) => {
            const s = (host.current as HTMLDivElement & { _x?: number })._x ?? e.clientX; const dx = e.clientX - s;
            if (Math.abs(dx) > 40) swipe(dx); else tapZone(e.clientX, window.innerWidth);
          }}>
            <canvas ref={pdfCanvas} className="max-h-full max-w-full" />
          </div>
        )}
        {status === 'loading' && (
          <div className="absolute inset-0 grid place-items-center">
            <div className="flex flex-col items-center gap-4">
              {cover ? <motion.img src={cover} alt="" animate={{ rotateY: [0, -12, 0] }} transition={{ repeat: Infinity, duration: 2.4 }} className="h-48 rounded-lg shadow-2xl" /> : <span className="text-[48px]">📖</span>}
              <p className="text-[13px] opacity-60">{dl > 0 && dl < 1 ? `Baixando… ${Math.round(dl * 100)}%` : 'Abrindo o livro…'}</p>
            </div>
          </div>
        )}
        {status === 'error' && <div className="absolute inset-0 grid place-items-center p-8 text-center"><div><p className="text-[40px]">😕</p><p className="mt-2 font-semibold">{err}</p><button onClick={close} className="mt-5 rounded-full border px-5 py-2 text-[14px] font-semibold">Voltar</button></div></div>}
      </div>

      {/* barra de cima */}
      <AnimatePresence>
        {chrome && status === 'ready' && (
          <motion.div initial={{ y: -80, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -80, opacity: 0 }} className="absolute inset-x-0 top-0 z-10 px-3 pb-3 pt-[calc(var(--sat,env(safe-area-inset-top))+8px)]" style={{ background: `linear-gradient(${th.bg} 70%, ${th.bg}00)` }}>
            <div className="flex items-center gap-1">
              <button onClick={close} aria-label="Fechar livro" className="grid h-10 w-10 place-items-center rounded-full"><ChevronLeft size={24} /></button>
              <div className="min-w-0 flex-1 px-1"><p className="truncate text-[14.5px] font-semibold">{book.title}</p><p className="truncate text-[11.5px] opacity-55">{loc?.chapter || d.author}</p></div>
              <Ico label="Aparência" onClick={() => setPanel(panel === 'aa' ? '' : 'aa')}><Type size={19} /></Ico>
              <Ico label="Ouvir" onClick={() => setMode(mode === 'listen' ? 'none' : 'listen')} on={mode === 'listen'}><Headphones size={19} /></Ico>
              <Ico label="Modos" onClick={() => setPanel(panel === 'modes' ? '' : 'modes')} on={mode === 'auto' || mode === 'focus' || mode === 'rsvp'}><Sparkles size={19} /></Ico>
              <Ico label="Marcador" onClick={toggleMark} on={marked}><Bookmark size={19} className={marked ? 'fill-current' : ''} /></Ico>
              <Ico label="Sumário" onClick={() => setPanel(panel === 'nav' ? '' : 'nav')}><List size={19} /></Ico>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* barra de baixo */}
      <AnimatePresence>
        {chrome && status === 'ready' && loc && mode !== 'focus' && mode !== 'rsvp' && (
          <motion.div initial={{ y: 80, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 80, opacity: 0 }} className="absolute inset-x-0 bottom-0 z-10 px-5 pb-[calc(env(safe-area-inset-bottom)+14px)] pt-6" style={{ background: `linear-gradient(${th.bg}00, ${th.bg} 35%)` }}>
            <input type="range" min={0} max={1000} value={Math.round(loc.pct * 1000)} onChange={(e) => engine.current?.goPct(Number(e.target.value) / 1000)} className="w-full" style={{ accentColor: th.fg }} />
            <div className="mt-1 flex justify-between text-[11.5px] opacity-60"><span>{loc.label}</span><span>{Math.round(loc.pct * 100)}%{isNative() ? ' · volume passa a página' : ''}</span></div>
          </motion.div>
        )}
      </AnimatePresence>
      {!chrome && loc && mode === 'none' && <div className="pointer-events-none absolute inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+5px)] flex justify-between px-5 text-[10.5px] opacity-45"><span className="truncate">{loc.chapter ?? book.title}</span><span className="shrink-0 pl-3 tabular-nums">{loc.page ? `${loc.page}/${loc.pages}` : ''} {Math.round(loc.pct * 100)}%</span></div>}

      {/* seleção (grifar) */}
      <AnimatePresence>
        {sel && <SelBar text={sel.text} ui={ui} onClose={() => setSel(null)} onColor={(c) => { addHighlight(sel.text, c, sel.cfi); setSel(null); }} onCard={() => { quoteCard(sel.text, book, cover); setSel(null); }} onSend={() => { sendToPartner(sel.text); setSel(null); }} hasPartner={!!partner && !partner.pending} />}
      </AnimatePresence>

      {/* painéis */}
      <AnimatePresence>
        {panel === 'aa' && <Panel ui={ui} bg={th.bg} onClose={() => setPanel('')} title="Aparência">
          <div className="grid grid-cols-4 gap-2">
            {(Object.keys(THEMES) as ThemeId[]).map((k) => (
              <button key={k} onClick={() => setPrefs({ theme: k })} className={cn('flex h-16 flex-col items-center justify-center gap-1 rounded-2xl border-2 text-[12px] font-semibold', prefs.theme === k ? 'border-current' : 'border-transparent')} style={{ background: THEMES[k].bg, color: THEMES[k].fg }}>
                <span className="text-[18px] font-serif">Aa</span>{THEMES[k].label}
              </button>
            ))}
          </div>
          {fmt === 'epub' ? <>
            <Row label="Tamanho"><Step v={`${prefs.size}%`} dec={() => setPrefs({ size: Math.max(70, prefs.size - 10) })} inc={() => setPrefs({ size: Math.min(220, prefs.size + 10) })} /></Row>
            <Row label="Espaço entre linhas"><Step v={prefs.line.toFixed(2)} dec={() => setPrefs({ line: Math.max(1.1, +(prefs.line - 0.15).toFixed(2)) })} inc={() => setPrefs({ line: Math.min(2.4, +(prefs.line + 0.15).toFixed(2)) })} /></Row>
            <div className="mt-3 flex gap-2">{FONTS.map(([k, l]) => <button key={k} onClick={() => setPrefs({ font: k })} className={cn('h-10 flex-1 rounded-full text-[13px] font-semibold', prefs.font === k ? (ui ? 'bg-white text-black' : 'bg-black text-white') : 'opacity-60 ring-1 ring-current/20')} style={{ fontFamily: k === 'serif' ? 'Georgia, serif' : k === 'sans' ? 'Inter, system-ui' : undefined }}>{l}</button>)}</div>
          </> : <p className="mt-3 text-[12.5px] opacity-60">PDF mostra a página original, então tamanho e fonte não mudam. Use o tema para ler à noite.</p>}
          <p className="mb-2 mt-5 text-[12px] font-semibold uppercase tracking-wider opacity-50">Virar página</p>
          <div className="flex gap-2">{([['folhear', '📖 Folhear'], ['deslizar', '↔️ Deslizar'], ['nenhum', 'Sem efeito']] as const).map(([k, l]) => <button key={k} onClick={() => setPrefs({ flip: k })} className={cn('h-10 flex-1 rounded-full text-[13px] font-semibold', prefs.flip === k ? (ui ? 'bg-white text-black' : 'bg-black text-white') : 'opacity-60 ring-1 ring-current/20')}>{l}</button>)}</div>
          {fmt === 'pdf' && <Row label="Preencher a tela (cortar margens)"><Toggle on={prefs.crop} set={(v) => setPrefs({ crop: v })} /></Row>}
          {isNative() && <Row label="Volume + volta a página"><Toggle on={prefs.invertKeys} set={(v) => setPrefs({ invertKeys: v })} /></Row>}
        </Panel>}
        {panel === 'modes' && <Panel ui={ui} bg={th.bg} onClose={() => setPanel('')} title="Modos de leitura">
          <ModeBtn emoji="🎧" title="Ouvir o livro" hint="Narração frase a frase, vira a página sozinho" on={mode === 'listen'} onClick={() => { setMode('listen'); setPanel(''); setChrome(false); }} />
          <ModeBtn emoji="📄" title="Páginas automáticas" hint={`Vira no seu ritmo (${prefs.wpm} palavras/min)`} on={mode === 'auto'} onClick={() => { setMode('auto'); setPanel(''); setChrome(false); }} />
          <ModeBtn emoji="🎯" title="Modo frase" hint="Uma frase por vez, grande e sem distração" on={mode === 'focus'} onClick={() => { setMode('focus'); setPanel(''); }} />
          <ModeBtn emoji="⚡" title="Leitura dinâmica" hint="Palavra por palavra, até 3× mais rápido" on={mode === 'rsvp'} onClick={() => { setMode('rsvp'); setPanel(''); }} />
          <Row label="Ritmo (palavras/min)"><Step v={String(prefs.wpm)} dec={() => setPrefs({ wpm: Math.max(100, prefs.wpm - 20) })} inc={() => setPrefs({ wpm: Math.min(900, prefs.wpm + 20) })} /></Row>
          <Row label="Velocidade da voz"><Step v={`${prefs.rate.toFixed(1)}×`} dec={() => setPrefs({ rate: Math.max(0.6, +(prefs.rate - 0.1).toFixed(1)) })} inc={() => setPrefs({ rate: Math.min(2.5, +(prefs.rate + 0.1).toFixed(1)) })} /></Row>
          {mode !== 'none' && <button onClick={() => { setMode('none'); stopSpeak(); setPanel(''); }} className="mt-3 h-11 w-full rounded-full text-[14px] font-semibold ring-1 ring-current/25">Parar modo atual</button>}
        </Panel>}
        {panel === 'nav' && <NavPanel ui={ui} bg={th.bg} book={book} engine={engine.current} onClose={() => setPanel('')} onCard={(t) => quoteCard(t, book, cover)} />}
      </AnimatePresence>

      {/* modos */}
      {status === 'ready' && engine.current && mode === 'listen' && <Listen engine={engine.current} turn={turn} lang={lang} rate={prefs.rate} th={th} onStop={() => setMode('none')} onSave={(t) => addHighlight(t, 'amarelo')} />}
      {status === 'ready' && engine.current && mode === 'auto' && <AutoPages engine={engine.current} turn={turn} wpm={prefs.wpm} th={th} onStop={() => setMode('none')} />}
      {status === 'ready' && engine.current && (mode === 'focus' || mode === 'rsvp') && <Focus rsvp={mode === 'rsvp'} engine={engine.current} turn={turn} wpm={prefs.wpm} th={th} lang={lang} rate={prefs.rate} onStop={() => setMode('none')} onSave={(t) => addHighlight(t, 'amarelo')} onCard={(t) => quoteCard(t, book, cover)} onWpm={(w) => setPrefs({ wpm: w })} />}
    </motion.div>,
    document.body,
  );
}

/* ───── efeito de virar página ───── */
const EASE = 'cubic-bezier(.33,.05,.25,1)';
/** PDF: um "retrato" da página atual se dobra sobre a lombada e revela a próxima por baixo. */
function sheetFromCanvas(cv: HTMLCanvasElement, stage: HTMLElement) {
  const r = cv.getBoundingClientRect(), sr = stage.getBoundingClientRect();
  const wrap = document.createElement('div');
  Object.assign(wrap.style, { position: 'absolute', left: `${r.left - sr.left}px`, top: `${r.top - sr.top}px`, width: `${r.width}px`, height: `${r.height}px`, zIndex: '5', pointerEvents: 'none', transformStyle: 'preserve-3d' });
  const copy = document.createElement('canvas');
  copy.width = cv.width; copy.height = cv.height;
  copy.getContext('2d')!.drawImage(cv, 0, 0);
  Object.assign(copy.style, { width: '100%', height: '100%', display: 'block', backfaceVisibility: 'hidden', background: '#fff', boxShadow: '0 0 40px rgba(0,0,0,.25)' });
  const back = document.createElement('div'); // verso do papel
  Object.assign(back.style, { position: 'absolute', inset: '0', background: 'linear-gradient(90deg, #e6e6e6, #fafafa)', transform: 'rotateY(180deg)', backfaceVisibility: 'hidden' });
  const sheen = document.createElement('div'); // luz e sombra da dobra
  Object.assign(sheen.style, { position: 'absolute', inset: '0', opacity: '0', backfaceVisibility: 'hidden' });
  wrap.append(copy, back, sheen);
  stage.appendChild(wrap);
  return { wrap, sheen };
}
async function playSheet(s: { wrap: HTMLDivElement; sheen: HTMLDivElement }, dir: number, flip: Flip, stage: HTMLElement) {
  const { wrap, sheen } = s;
  const ms = 620;
  if (flip === 'folhear') {
    wrap.style.transformOrigin = dir > 0 ? 'left center' : 'right center';
    sheen.style.background = `linear-gradient(${dir > 0 ? 270 : 90}deg, rgba(0,0,0,.45), rgba(0,0,0,.05) 45%, rgba(255,255,255,.25) 70%, rgba(0,0,0,0))`;
    const shadow = document.createElement('div');
    Object.assign(shadow.style, { position: 'absolute', top: wrap.style.top, height: wrap.style.height, left: wrap.style.left, width: wrap.style.width, zIndex: '4', pointerEvents: 'none', background: `linear-gradient(${dir > 0 ? 90 : 270}deg, rgba(0,0,0,.35), rgba(0,0,0,0) 60%)`, opacity: '0' });
    stage.appendChild(shadow);
    const a = wrap.animate([
      { transform: 'perspective(2000px) rotateY(0deg)' },
      { transform: `perspective(2000px) rotateY(${dir > 0 ? -60 : 60}deg) skewY(${dir > 0 ? -2 : 2}deg)`, offset: 0.45 },
      { transform: `perspective(2000px) rotateY(${dir > 0 ? -180 : 180}deg)` },
    ], { duration: ms, easing: EASE, fill: 'forwards' });
    sheen.animate([{ opacity: 0 }, { opacity: 1, offset: 0.5 }, { opacity: 0.2 }], { duration: ms, easing: EASE, fill: 'forwards' });
    shadow.animate([{ opacity: 0.9 }, { opacity: 0 }], { duration: ms, easing: 'ease-out', fill: 'forwards' });
    await a.finished.catch(() => {});
    shadow.remove();
  } else if (flip === 'deslizar') {
    await wrap.animate([{ transform: 'translateX(0)', opacity: 1 }, { transform: `translateX(${dir > 0 ? -105 : 105}%)`, opacity: 0.6 }], { duration: 320, easing: EASE, fill: 'forwards' }).finished.catch(() => {});
  }
  wrap.remove();
}
/** EPUB: o próprio conteúdo vira como uma folha (sai pela lombada e a nova página assenta). */
async function flipBox(el: HTMLElement, dir: number, flip: Flip, swap: () => Promise<void>) {
  if (flip === 'nenhum') return swap();
  if (flip === 'deslizar') {
    await el.animate([{ transform: 'translateX(0)', opacity: 1 }, { transform: `translateX(${dir > 0 ? -18 : 18}%)`, opacity: 0 }], { duration: 170, easing: 'ease-in', fill: 'forwards' }).finished.catch(() => {});
    await swap();
    await el.animate([{ transform: `translateX(${dir > 0 ? 18 : -18}%)`, opacity: 0 }, { transform: 'translateX(0)', opacity: 1 }], { duration: 220, easing: 'ease-out', fill: 'forwards' }).finished.catch(() => {});
    return;
  }
  const o1 = dir > 0 ? 'left center' : 'right center';
  el.style.transformOrigin = o1;
  await el.animate([
    { transform: 'perspective(1800px) rotateY(0deg)', filter: 'brightness(1)' },
    { transform: `perspective(1800px) rotateY(${dir > 0 ? -88 : 88}deg) skewY(${dir > 0 ? -1.5 : 1.5}deg)`, filter: 'brightness(.72)' },
  ], { duration: 260, easing: 'cubic-bezier(.5,0,.75,0)', fill: 'forwards' }).finished.catch(() => {});
  await swap();
  el.style.transformOrigin = dir > 0 ? 'right center' : 'left center';
  await el.animate([
    { transform: `perspective(1800px) rotateY(${dir > 0 ? 88 : -88}deg)`, filter: 'brightness(.72)' },
    { transform: 'perspective(1800px) rotateY(0deg)', filter: 'brightness(1)' },
  ], { duration: 300, easing: 'cubic-bezier(.25,1,.5,1)', fill: 'forwards' }).finished.catch(() => {});
}

/* ───── EPUB ───── */
async function openEpub(blob: Blob, el: HTMLElement, id: string, start: string | undefined, p: Prefs, onLoc: (l: Loc) => void, onSel: (cfi: string, text: string) => void, onTap: (x: number, w: number) => void, onSwipe: (dx: number) => void): Promise<Engine> {
  const ePub = (await import('epubjs')).default;
  const book = ePub(await blob.arrayBuffer());
  const rendition = book.renderTo(el, { width: '100%', height: '100%', flow: 'paginated', spread: 'none', allowScriptedContent: false, gap: Math.round(24 + 16 * p.margin) } as never);
  const apply = (q: Prefs) => {
    const t = THEMES[q.theme];
    rendition.themes.override('color', t.fg, true);
    rendition.themes.override('background', t.bg, true);
    rendition.themes.override('line-height', String(q.line), true);
    rendition.themes.fontSize(`${q.size}%`);
    if (q.font === 'serif') rendition.themes.font('Georgia, "Times New Roman", serif');
    else if (q.font === 'sans') rendition.themes.font('Inter, system-ui, sans-serif');
    else rendition.themes.override('font-family', '', false);
  };
  rendition.themes.default({ body: { 'padding-top': '0 !important', 'padding-bottom': '0 !important', margin: '0 !important' }, 'img, svg': { 'max-width': '100% !important', 'max-height': '92vh !important', 'object-fit': 'contain' }, '::selection': { background: 'rgba(253,224,71,.55)' }, a: { color: 'inherit !important' }, p: { 'text-align': 'justify', hyphens: 'auto' } });
  apply(p);
  await book.ready;
  const toc = (await book.loaded.navigation).toc;
  const chapterOf = (href: string) => {
    const flat: { label: string; href: string }[] = [];
    const walk = (l: { label: string; href: string; subitems?: unknown[] }[]) => l.forEach((x) => { flat.push({ label: x.label.trim(), href: x.href }); if (x.subitems) walk(x.subitems as never); });
    walk(toc as never);
    const h = href.split('#')[0];
    return flat.find((x) => x.href.split('#')[0].endsWith(h) || h.endsWith(x.href.split('#')[0]))?.label;
  };
  // porcentagem: posições salvas por livro (gerar é lento na primeira vez)
  const LKEY = `my-atlas:book-loc:${id}`;
  const saved = localStorage.getItem(LKEY);
  let ready = false;
  if (saved) { book.locations.load(saved); ready = true; }
  else book.locations.generate(1200).then(() => { ready = true; try { localStorage.setItem(LKEY, book.locations.save()); } catch { /* noop */ } }).catch(() => {});

  rendition.on('relocated', (l: { start: { cfi: string; href: string; percentage: number; displayed: { page: number; total: number } } }) => {
    const pct = ready ? book.locations.percentageFromCfi(l.start.cfi) : l.start.percentage || 0;
    onLoc({ key: l.start.cfi, pct, label: `pág. ${l.start.displayed.page} de ${l.start.displayed.total} do capítulo`, chapter: chapterOf(l.start.href) });
  });
  rendition.on('selected', (cfi: string, contents: { window: Window }) => {
    book.getRange(cfi).then((r: Range) => { const t = r?.toString() ?? ''; if (t.trim().length > 1) onSel(cfi, t); }).catch(() => {});
    void contents;
  });
  rendition.hooks.content.register((contents: { document: Document; window: Window }) => {
    let sx = 0, sy = 0, st = 0;
    contents.document.addEventListener('touchstart', (e) => { sx = e.touches[0].screenX; sy = e.touches[0].screenY; st = Date.now(); }, { passive: true });
    contents.document.addEventListener('touchend', (e) => {
      const dx = e.changedTouches[0].screenX - sx, dy = e.changedTouches[0].screenY - sy;
      if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) && Date.now() - st < 700) onSwipe(dx);
    }, { passive: true });
    contents.document.addEventListener('click', (e) => {
      const s = contents.window.getSelection();
      if (s && !s.isCollapsed) return;
      if ((e.target as HTMLElement).closest('a')) return;
      const w = el.clientWidth;
      const x = ((e.screenX / (window.screen.width / window.innerWidth)) || e.clientX) % (w || 1);
      onTap(x, w);
    });
  });
  await rendition.display(start || undefined);

  const pageRange = () => {
    const l = rendition.currentLocation() as unknown as { start: { cfi: string }; end: { cfi: string } };
    const c = (rendition.getContents() as unknown as { range(cfi: string): Range; document: Document }[])[0];
    if (!l?.start || !c) return null;
    try {
      const a = c.range(l.start.cfi), b = c.range(l.end.cfi);
      const r = c.document.createRange();
      r.setStart(a.startContainer, a.startOffset); r.setEnd(b.endContainer, b.endOffset);
      return r;
    } catch { return null; }
  };
  return {
    next: () => flipBox(el, 1, readPrefs().flip, () => rendition.next()), prev: () => flipBox(el, -1, readPrefs().flip, () => rendition.prev()),
    goTo: (x) => rendition.display(String(x)),
    goPct: async (pct) => { if (ready) await rendition.display(book.locations.cfiFromPercentage(pct)); },
    pageText: async () => pageRange()?.toString() ?? '',
    toc: async () => { const out: { label: string; href: string }[] = []; const walk = (l: { label: string; href: string; subitems?: unknown[] }[], dep = 0) => l.forEach((x) => { out.push({ label: `${dep ? '   ' : ''}${x.label.trim()}`, href: x.href }); if (x.subitems) walk(x.subitems as never, dep + 1); }); walk(toc as never); return out; },
    destroy: () => { try { book.destroy(); } catch { /* noop */ } },
    applyPrefs: apply,
    highlight: (cfi, color) => { try { rendition.annotations.highlight(cfi, {}, () => {}, 'hl', { fill: color, 'fill-opacity': '0.45', 'mix-blend-mode': 'multiply' }); } catch { /* noop */ } },
  };
}

/* ───── PDF ───── */
async function openPdf(blob: Blob, canvas: HTMLCanvasElement, box: HTMLElement, start: string | undefined, _p: Prefs, onLoc: (l: Loc) => void): Promise<Engine> {
  const pdfjs = await loadPdfjs();
  const doc = await pdfjs.getDocument({ data: await blob.arrayBuffer() }).promise;
  let page = Math.min(doc.numPages, Math.max(1, Number(start) || 1));
  let task: { cancel(): void; promise: Promise<void> } | null = null;
  const outline = await doc.getOutline().catch(() => null);
  const boxes = new Map<number, [number, number, number, number]>(); // margens cortadas (fração da página)
  const contentBox = async (n: number) => {
    if (boxes.has(n)) return boxes.get(n)!;
    const pg = await doc.getPage(n);
    const v = pg.getViewport({ scale: 1 });
    const k = 260 / v.width;
    const vp = pg.getViewport({ scale: k });
    const c = document.createElement('canvas'); c.width = Math.ceil(vp.width); c.height = Math.ceil(vp.height);
    const g = c.getContext('2d', { willReadFrequently: true })!;
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
    await (pg.render({ canvasContext: g, viewport: vp }) as unknown as { promise: Promise<void> }).promise;
    const d = g.getImageData(0, 0, c.width, c.height).data;
    let x0 = c.width, y0 = c.height, x1 = 0, y1 = 0;
    for (let y = 0; y < c.height; y += 1) for (let x = 0; x < c.width; x += 1) {
      const i = (y * c.width + x) * 4;
      if (d[i] + d[i + 1] + d[i + 2] < 705) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    }
    let box: [number, number, number, number] = [0, 0, 1, 1];
    if (x1 > x0 && y1 > y0) {
      const pad = 0.025;
      box = [Math.max(0, x0 / c.width - pad), Math.max(0, y0 / c.height - pad), Math.min(1, x1 / c.width + pad), Math.min(1, y1 / c.height + pad)];
      if ((box[2] - box[0]) * (box[3] - box[1]) < 0.15) box = [0, 0, 1, 1]; // página quase vazia: mostra inteira
    }
    boxes.set(n, box);
    return box;
  };
  const render = async () => {
    const pg = await doc.getPage(page);
    const vp1 = pg.getViewport({ scale: 1 });
    const W = box.clientWidth, H = box.clientHeight - (parseFloat(getComputedStyle(box).paddingTop) || 0);
    const crop = readPrefs().crop ? await contentBox(page) : [0, 0, 1, 1] as [number, number, number, number];
    const cw = (crop[2] - crop[0]) * vp1.width, ch = (crop[3] - crop[1]) * vp1.height;
    const scale = Math.min(W / cw, H / ch);
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    const vp = pg.getViewport({ scale: scale * dpr });
    const cv = box.querySelector('canvas') ?? canvas;
    const off = document.createElement('canvas');
    off.width = Math.ceil(vp.width); off.height = Math.ceil(vp.height);
    task?.cancel();
    const t = pg.render({ canvasContext: off.getContext('2d')!, viewport: vp }) as unknown as { cancel(): void; promise: Promise<void> };
    task = t;
    await t.promise.catch(() => {});
    const sx = crop[0] * off.width, sy = crop[1] * off.height, sw = (crop[2] - crop[0]) * off.width, sh = (crop[3] - crop[1]) * off.height;
    cv.width = Math.round(sw); cv.height = Math.round(sh);
    cv.style.width = `${sw / dpr}px`; cv.style.height = `${sh / dpr}px`;
    const g = cv.getContext('2d')!;
    g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height);
    g.drawImage(off, sx, sy, sw, sh, 0, 0, cv.width, cv.height);
    onLoc({ key: String(page), pct: doc.numPages > 1 ? (page - 1) / (doc.numPages - 1) : 1, label: `pág. ${page} de ${doc.numPages}`, page, pages: doc.numPages });
  };
  const stage = box;
  const turnTo = async (n: number, dir: number) => {
    if (n < 1 || n > doc.numPages || n === page) return;
    const flip = readPrefs().flip;
    const cv = box.querySelector('canvas') ?? canvas;
    const sheet = flip !== 'nenhum' && cv.width ? sheetFromCanvas(cv, stage) : null;
    page = n;
    await render();
    if (sheet) await playSheet(sheet, dir, flip, stage);
  };
  await render();
  const ro = new ResizeObserver(() => render());
  ro.observe(box);
  return {
    next: () => turnTo(page + 1, 1),
    prev: () => turnTo(page - 1, -1),
    goTo: async (x) => { page = Math.min(doc.numPages, Math.max(1, Number(x) || 1)); await render(); },
    goPct: async (p) => { page = Math.max(1, Math.round(p * (doc.numPages - 1)) + 1); await render(); },
    pageText: async () => { const pg = await doc.getPage(page); const tc = await pg.getTextContent(); return (tc.items as { str?: string; hasEOL?: boolean }[]).map((i) => (i.str ?? '') + (i.hasEOL ? '\n' : '')).join(' ').replace(/-\n\s*/g, ''); },
    toc: async () => {
      const out: { label: string; href: string }[] = [];
      for (const it of (outline ?? []) as { title: string; dest: unknown }[]) {
        try { const dest = typeof it.dest === 'string' ? await doc.getDestination(it.dest) : it.dest as unknown[]; const idx = await doc.getPageIndex(dest![0] as never); out.push({ label: it.title, href: String(idx + 1) }); } catch { /* noop */ }
      }
      return out;
    },
    destroy: () => { ro.disconnect(); doc.destroy(); },
    applyPrefs: () => { boxes.clear(); render(); },
  };
}

/* ───── modo ouvir ───── */
function Listen({ engine, turn, lang, rate, th, onStop, onSave }: { engine: Engine; turn: number; lang: string; rate: number; th: (typeof THEMES)[ThemeId]; onStop: () => void; onSave: (t: string) => void }) {
  const [list, setList] = useState<string[]>([]);
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const [sleep, setSleep] = useState<number | null>(null);
  const [sleepPick, setSleepPick] = useState(false);
  const empty = useRef(0);
  useEffect(() => {
    if (paused) return;
    let alive = true;
    engine.pageText().then((t) => {
      if (!alive) return;
      const s = sentences(t);
      setList(s); setI(0);
      if (!s.length) { if (++empty.current > 3) { onStop(); return; } engine.next(); return; }
      empty.current = 0;
      speak(s, (k) => alive && setI(k), () => { if (alive) engine.next(); }, { lang, rate });
    });
    return () => { alive = false; };
  }, [turn, paused, rate]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { stopSpeak(); }, []);
  useEffect(() => { if (!sleep) return; const t = window.setTimeout(() => { stopSpeak(); onStop(); celebrate('Boa noite 🌙'); }, sleep * 60_000); return () => window.clearTimeout(t); }, [sleep]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <motion.div initial={{ y: 120 }} animate={{ y: 0 }} className="absolute inset-x-3 bottom-[calc(env(safe-area-inset-bottom)+12px)] z-20 rounded-[26px] p-4 shadow-2xl" style={{ background: th.ui === 'dark' ? 'rgba(40,40,42,.96)' : 'rgba(255,255,255,.97)', color: th.ui === 'dark' ? '#fff' : '#111' }}>
      <AnimatePresence mode="wait"><motion.p key={i + list[0]} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="line-clamp-3 min-h-[3.6em] text-[15.5px] font-medium leading-snug">{list[i] ?? '…'}</motion.p></AnimatePresence>
      <div className="mt-3 flex items-center gap-2">
        <button onClick={() => { if (paused) setPaused(false); else { stopSpeak(); setPaused(true); } }} className="grid h-11 w-11 place-items-center rounded-full bg-current/10" aria-label={paused ? 'Continuar' : 'Pausar'}>{paused ? <Play size={18} /> : <Pause size={18} />}</button>
        <button onClick={() => list[i] && onSave(list[i])} className="h-11 rounded-full px-3 text-[13px] font-semibold ring-1 ring-current/20">✨ Grifar</button>
        <button onClick={() => setSleepPick(!sleepPick)} className="h-11 rounded-full px-3 text-[13px] font-semibold ring-1 ring-current/20">🌙 {sleep ? `${sleep} min` : 'Timer'}</button>
        <span className="flex-1" />
        <button onClick={() => { stopSpeak(); onStop(); }} aria-label="Parar" className="grid h-11 w-11 place-items-center rounded-full ring-1 ring-current/20"><X size={18} /></button>
      </div>
      {sleepPick && <div className="mt-2 flex gap-1.5">{[10, 20, 30, 45, 60].map((m) => <button key={m} onClick={() => { setSleep(m); setSleepPick(false); }} className="h-9 flex-1 rounded-full text-[12.5px] font-semibold ring-1 ring-current/20">{m}</button>)}</div>}
    </motion.div>
  );
}

/* ───── páginas automáticas ───── */
function AutoPages({ engine, turn, wpm, th, onStop }: { engine: Engine; turn: number; wpm: number; th: (typeof THEMES)[ThemeId]; onStop: () => void }) {
  const [dur, setDur] = useState(0);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    if (paused) return;
    let t = 0;
    engine.pageText().then((txt) => {
      const ms = Math.max(4000, (words(txt).length / wpm) * 60_000 + 1200);
      setDur(ms);
      t = window.setTimeout(() => engine.next(), ms);
    });
    return () => window.clearTimeout(t);
  }, [turn, paused, wpm]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      <div className="absolute inset-x-0 top-0 z-20 h-[3px] pt-[var(--sat,env(safe-area-inset-top))]">
        {!paused && dur > 0 && <motion.div key={turn + '-' + dur} initial={{ width: '0%' }} animate={{ width: '100%' }} transition={{ duration: dur / 1000, ease: 'linear' }} className="h-[3px]" style={{ background: th.fg, opacity: 0.5 }} />}
      </div>
      <div className="absolute bottom-[calc(env(safe-area-inset-bottom)+14px)] left-1/2 z-20 flex -translate-x-1/2 items-center gap-1 rounded-full p-1 shadow-xl" style={{ background: th.ui === 'dark' ? '#2a2a2c' : '#fff', color: th.ui === 'dark' ? '#fff' : '#111' }}>
        <button onClick={() => setPaused(!paused)} className="flex h-10 items-center gap-2 rounded-full px-4 text-[13px] font-semibold">{paused ? <Play size={15} /> : <Pause size={15} />} {paused ? 'Continuar' : `Auto · ${wpm} ppm`}</button>
        <button onClick={onStop} aria-label="Parar" className="grid h-10 w-10 place-items-center rounded-full"><X size={16} /></button>
      </div>
    </>
  );
}

/* ───── modo frase / leitura dinâmica ───── */
function Focus({ rsvp, engine, turn, wpm, th, lang, rate, onStop, onSave, onCard, onWpm }: { rsvp: boolean; engine: Engine; turn: number; wpm: number; th: (typeof THEMES)[ThemeId]; lang: string; rate: number; onStop: () => void; onSave: (t: string) => void; onCard: (t: string) => void; onWpm: (w: number) => void }) {
  const [list, setList] = useState<string[]>([]);
  const [i, setI] = useState(0);
  const [play, setPlay] = useState(rsvp);
  const [voice, setVoice] = useState(false);
  const back = useRef(false);
  useEffect(() => {
    let alive = true;
    engine.pageText().then((t) => {
      if (!alive) return;
      const l = rsvp ? words(t) : sentences(t);
      if (!l.length) { engine.next(); return; }
      setList(l); setI(back.current ? l.length - 1 : 0); back.current = false;
    });
    return () => { alive = false; };
  }, [turn, rsvp]); // eslint-disable-line react-hooks/exhaustive-deps
  const step = useCallback((dir: number) => {
    setI((k) => {
      const n = k + dir;
      if (n >= list.length) { engine.next(); return k; }
      if (n < 0) { back.current = true; engine.prev(); return k; }
      return n;
    });
  }, [list.length, engine]);
  // tempo automático
  useEffect(() => {
    if (!play || !list[i] || voice) return;
    const w = list[i];
    const ms = rsvp ? (60_000 / wpm) * (/[.!?…]$/.test(w) ? 2.2 : /[,;:]$/.test(w) ? 1.5 : w.length > 9 ? 1.25 : 1) : Math.max(1400, (words(w).length / wpm) * 60_000 + 500);
    const t = window.setTimeout(() => step(1), ms);
    return () => window.clearTimeout(t);
  }, [play, i, list, wpm, rsvp, step, voice]);
  // narração junto com o modo frase
  useEffect(() => {
    if (!voice || rsvp || !list[i]) return;
    let alive = true;
    speak([list[i]], undefined, () => { if (alive) step(1); }, { lang, rate });
    return () => { alive = false; };
  }, [voice, i, list]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { stopSpeak(); }, []);
  useEffect(() => {
    const on = (e: Event) => { const dir = (e as CustomEvent<number>).detail; if (rsvp) onWpm(Math.max(100, Math.min(900, wpm + dir * 25))); else { stopSpeak(); step(dir); } };
    window.addEventListener('atlas:vol', on);
    return () => window.removeEventListener('atlas:vol', on);
  }, [rsvp, wpm, step, onWpm]);
  const cur = list[i] ?? '';
  const orp = Math.max(0, Math.min(cur.length - 1, Math.round(cur.length * 0.35) - (cur.length > 1 ? 1 : 0)));
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="absolute inset-0 z-30 flex flex-col" style={{ background: th.bg, color: th.fg }}>
      <div className="flex items-center justify-between px-4 pt-[calc(var(--sat,env(safe-area-inset-top))+12px)]">
        <p className="text-[12px] font-semibold uppercase tracking-widest opacity-50">{rsvp ? `Leitura dinâmica · ${wpm} ppm` : 'Modo frase'}</p>
        <button onClick={() => { stopSpeak(); onStop(); }} aria-label="Sair" className="grid h-10 w-10 place-items-center rounded-full"><X size={20} /></button>
      </div>
      <div className="flex flex-1 select-none items-center justify-center px-7" onClick={(e) => { const x = e.clientX / window.innerWidth; if (x < 0.3) step(-1); else if (x > 0.7) step(1); else setPlay(!play); }}>
        {rsvp ? (
          <div className="relative w-full text-center">
            <div className="mx-auto mb-3 h-5 w-px opacity-30" style={{ background: th.fg }} />
            <p className="whitespace-nowrap font-serif text-[44px] font-medium tracking-tight">
              <span className="inline-block w-1/2 text-right">{cur.slice(0, orp)}</span><span className="text-red-500">{cur[orp]}</span><span className="inline-block w-1/2 text-left">{cur.slice(orp + 1)}</span>
            </p>
            <div className="mx-auto mt-3 h-5 w-px opacity-30" style={{ background: th.fg }} />
          </div>
        ) : (
          <div className="w-full max-w-xl">
            <p className="mb-5 line-clamp-2 text-[15px] leading-snug opacity-25">{list[i - 1]}</p>
            <AnimatePresence mode="wait">
              <motion.p key={i + cur} initial={{ opacity: 0, y: 14, filter: 'blur(6px)' }} animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }} exit={{ opacity: 0, y: -14, filter: 'blur(6px)' }} transition={{ duration: 0.35 }} className="font-serif text-[clamp(24px,6.6vw,34px)] font-medium leading-[1.3]">{cur}</motion.p>
            </AnimatePresence>
            <p className="mt-5 line-clamp-2 text-[15px] leading-snug opacity-25">{list[i + 1]}</p>
          </div>
        )}
      </div>
      <div className="px-4 pb-[calc(env(safe-area-inset-bottom)+16px)]">
        <div className="mb-3 h-1 overflow-hidden rounded-full bg-current/10"><div className="h-full rounded-full bg-current/50 transition-all" style={{ width: `${list.length ? ((i + 1) / list.length) * 100 : 0}%` }} /></div>
        <div className="flex items-center justify-center gap-2">
          {!rsvp && <button onClick={() => { setVoice(!voice); if (voice) stopSpeak(); }} className={cn('h-11 rounded-full px-4 text-[13px] font-semibold ring-1 ring-current/20', voice && 'bg-current/15')}>🎧 {voice ? 'Narrando' : 'Narrar'}</button>}
          <button onClick={() => setPlay(!play)} className="grid h-14 w-14 place-items-center rounded-full" style={{ background: th.fg, color: th.bg }}>{play ? <Pause size={22} /> : <Play size={22} />}</button>
          {!rsvp && <button onClick={() => cur && onSave(cur)} className="h-11 rounded-full px-4 text-[13px] font-semibold ring-1 ring-current/20">✨ Grifar</button>}
          {!rsvp && <button onClick={() => cur && onCard(cur)} className="h-11 rounded-full px-4 text-[13px] font-semibold ring-1 ring-current/20">🖼️</button>}
          {rsvp && <><button onClick={() => onWpm(Math.max(100, wpm - 25))} className="h-11 w-14 rounded-full text-[15px] font-bold ring-1 ring-current/20">−</button><button onClick={() => onWpm(Math.min(900, wpm + 25))} className="h-11 w-14 rounded-full text-[15px] font-bold ring-1 ring-current/20">+</button></>}
        </div>
        <p className="mt-2 text-center text-[11px] opacity-40">Toque nas laterais para voltar/avançar · {isNative() ? (rsvp ? 'volume ajusta a velocidade' : 'volume troca a frase') : 'centro pausa'}</p>
      </div>
    </motion.div>
  );
}

/* ───── barra de seleção ───── */
function SelBar({ text, ui, onClose, onColor, onCard, onSend, hasPartner }: { text: string; ui: boolean; onClose: () => void; onColor: (c: keyof typeof HL) => void; onCard: () => void; onSend: () => void; hasPartner: boolean }) {
  return (
    <motion.div initial={{ y: 100, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 100, opacity: 0 }} className="absolute inset-x-3 bottom-[calc(env(safe-area-inset-bottom)+12px)] z-40 rounded-[24px] p-3 shadow-2xl" style={{ background: ui ? '#2a2a2c' : '#fff', color: ui ? '#fff' : '#111' }}>
      <p className="line-clamp-2 px-1 text-[13px] italic opacity-70">“{text.trim()}”</p>
      <div className="mt-2.5 flex items-center gap-2">
        {(Object.keys(HL) as (keyof typeof HL)[]).map((c) => <button key={c} onClick={() => onColor(c)} aria-label={`Grifar ${c}`} className="h-9 w-9 rounded-full ring-2 ring-black/10" style={{ background: HL[c] }} />)}
        <span className="flex-1" />
        <button onClick={onCard} className="h-9 rounded-full px-3 text-[12.5px] font-semibold ring-1 ring-current/20">🖼️ Cartão</button>
        {hasPartner && <button onClick={onSend} className="h-9 rounded-full px-3 text-[12.5px] font-semibold ring-1 ring-current/20">💌</button>}
        <button onClick={() => { navigator.clipboard?.writeText(text.trim()).catch(() => {}); onClose(); }} className="h-9 rounded-full px-3 text-[12.5px] font-semibold ring-1 ring-current/20">Copiar</button>
      </div>
    </motion.div>
  );
}

/* ───── sumário, marcadores e grifos ───── */
function NavPanel({ ui, bg, book, engine, onClose, onCard }: { ui: boolean; bg: string; book: Entry; engine: Engine | null; onClose: () => void; onCard: (t: string) => void }) {
  const [tab, setTab] = useState<'toc' | 'marks' | 'hl'>('toc');
  const [toc, setToc] = useState<{ label: string; href: string }[] | null>(null);
  useEffect(() => { engine?.toc().then(setToc).catch(() => setToc([])); }, [engine]);
  const go = (x: string) => { engine?.goTo(x); onClose(); };
  const marks: { loc: string; label: string; pct: number }[] = book.data.bookmarks ?? [];
  const hls: { id: string; text: string; color: keyof typeof HL; cfi?: string; loc?: string; note?: string; label?: string }[] = book.data.highlights ?? [];
  return (
    <Panel ui={ui} bg={bg} onClose={onClose} title={book.title} tall>
      <div className="mb-3 flex rounded-full bg-current/[0.07] p-1">
        {([['toc', 'Sumário'], ['marks', `Marcadores${marks.length ? ` ${marks.length}` : ''}`], ['hl', `Grifos${hls.length ? ` ${hls.length}` : ''}`]] as const).map(([k, l]) => <button key={k} onClick={() => setTab(k)} className={cn('h-9 flex-1 rounded-full text-[13px] font-semibold', tab === k && (ui ? 'bg-white text-black' : 'bg-black text-white'))}>{l}</button>)}
      </div>
      <div className="max-h-[55vh] space-y-1 overflow-y-auto">
        {tab === 'toc' && (toc === null ? <p className="py-6 text-center text-[13px] opacity-50">Carregando…</p> : toc.length ? toc.map((t, k) => <button key={k} onClick={() => go(t.href)} className="block w-full truncate whitespace-pre rounded-xl px-3 py-2.5 text-left text-[14.5px] hover:bg-current/5">{t.label}</button>) : <p className="py-6 text-center text-[13px] opacity-50">Este livro não tem sumário.</p>)}
        {tab === 'marks' && (marks.length ? marks.map((m, k) => <button key={k} onClick={() => go(m.loc)} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[14px]"><Bookmark size={15} className="fill-current opacity-60" /><span className="flex-1 truncate">{m.label}</span><span className="text-[12px] opacity-50">{Math.round(m.pct * 100)}%</span></button>) : <p className="py-6 text-center text-[13px] opacity-50">Toque no 🔖 no topo para marcar a página.</p>)}
        {tab === 'hl' && (hls.length ? hls.slice().reverse().map((h) => (
          <div key={h.id} className="rounded-2xl p-3" style={{ background: HL[h.color] + '33' }}>
            <p className="text-[14px] leading-snug">“{h.text}”</p>
            <div className="mt-2 flex gap-2 text-[12px] font-semibold">
              {(h.cfi || h.loc) && <button onClick={() => go(h.cfi ?? h.loc!)} className="opacity-70">Ir para o trecho</button>}
              <button onClick={() => onCard(h.text)} className="opacity-70">🖼️ Cartão</button>
            </div>
          </div>
        )) : <p className="py-6 text-center text-[13px] opacity-50">Selecione um trecho (ou use ✨ no modo frase) para grifar.</p>)}
      </div>
    </Panel>
  );
}

/* ───── peças de interface ───── */
function Ico({ label, onClick, on, children }: { label: string; onClick: () => void; on?: boolean; children: React.ReactNode }) {
  return <button aria-label={label} title={label} onClick={onClick} className={cn('grid h-10 w-10 place-items-center rounded-full transition', on && 'bg-current/15')}>{children}</button>;
}
function Panel({ ui, bg, title, children, onClose, tall }: { ui: boolean; bg: string; title: string; children: React.ReactNode; onClose: () => void; tall?: boolean }) {
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="absolute inset-0 z-[45] flex items-end bg-black/30" onClick={onClose}>
      <motion.div initial={{ y: 300 }} animate={{ y: 0 }} exit={{ y: 300 }} transition={{ type: 'spring', stiffness: 400, damping: 38 }} onClick={(e) => e.stopPropagation()} className={cn('w-full rounded-t-[30px] p-5 pb-[calc(env(safe-area-inset-bottom)+18px)] shadow-[0_-10px_40px_rgba(0,0,0,.25)]', tall && 'min-h-[60vh]')} style={{ background: ui ? '#1f1f21' : bg === '#FFFFFF' ? '#F6F6F7' : '#FFFDF8', color: ui ? '#f2f2f2' : '#1a1a1a' }}>
        <div className="mb-4 flex items-center justify-between"><p className="truncate text-[17px] font-bold tracking-tight">{title}</p><button onClick={onClose} aria-label="Fechar" className="opacity-50"><X size={20} /></button></div>
        {children}
      </motion.div>
    </motion.div>
  );
}
const Row = ({ label, children }: { label: string; children: React.ReactNode }) => <div className="mt-3 flex items-center justify-between gap-3"><span className="text-[14px] font-medium">{label}</span>{children}</div>;
const Step = ({ v, dec, inc }: { v: string; dec: () => void; inc: () => void }) => <div className="flex items-center gap-1"><button onClick={dec} className="grid h-9 w-11 place-items-center rounded-full text-[18px] ring-1 ring-current/20">−</button><span className="w-14 text-center text-[14px] font-semibold tabular-nums">{v}</span><button onClick={inc} className="grid h-9 w-11 place-items-center rounded-full text-[18px] ring-1 ring-current/20">+</button></div>;
const Toggle = ({ on, set }: { on: boolean; set: (v: boolean) => void }) => <button onClick={() => set(!on)} role="switch" aria-checked={on} className={cn('relative h-7 w-12 rounded-full transition', on ? 'bg-emerald-500' : 'bg-current/20')}><span className={cn('absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-all', on ? 'left-[22px]' : 'left-0.5')} /></button>;
function ModeBtn({ emoji, title, hint, on, onClick }: { emoji: string; title: string; hint: string; on: boolean; onClick: () => void }) {
  return <button onClick={onClick} className={cn('mb-2 flex w-full items-center gap-3 rounded-2xl p-3 text-left ring-1', on ? 'ring-current' : 'ring-current/15')}><span className="text-[24px]">{emoji}</span><span className="flex-1"><span className="block text-[15px] font-semibold">{title}</span><span className="text-[12px] opacity-60">{hint}</span></span>{on && <span className="text-[12px] font-bold">ATIVO</span>}</button>;
}

/* ───── cartão de citação (1080×1350) ───── */
export async function quoteCard(text: string, book: Entry, coverUrl: string | null) {
  const W = 1080, H = 1350;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d')!;
  g.fillStyle = '#0b0b0b'; g.fillRect(0, 0, W, H);
  const grad = g.createRadialGradient(W * 0.2, 0, 50, W * 0.2, 0, 900); grad.addColorStop(0, 'rgba(255,255,255,.10)'); grad.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = grad; g.fillRect(0, 0, W, H);
  g.fillStyle = 'rgba(255,255,255,.18)'; g.font = '700 260px Georgia, serif'; g.fillText('“', 70, 330);
  const q = text.trim().replace(/\s+/g, ' ');
  let size = q.length > 320 ? 40 : q.length > 200 ? 48 : q.length > 110 ? 58 : 68;
  const wrap = (s: number) => { g.font = `500 ${s}px Georgia, serif`; const out: string[] = []; let line = ''; for (const w of q.split(' ')) { const t = line ? line + ' ' + w : w; if (g.measureText(t).width > W - 200) { out.push(line); line = w; } else line = t; } if (line) out.push(line); return out; };
  let lines = wrap(size);
  while (lines.length * size * 1.35 > 760 && size > 30) { size -= 4; lines = wrap(size); }
  g.fillStyle = '#f5f5f5';
  const top = 330 + (760 - lines.length * size * 1.35) / 2;
  lines.forEach((l, k) => g.fillText(l, 100, top + k * size * 1.35));
  let x = 100;
  if (coverUrl) {
    try { const img = await new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => res(i); i.onerror = rej; i.src = coverUrl; }); const h = 150, w = (img.width / img.height) * h; g.drawImage(img, 100, H - 120 - h, w, h); x = 100 + w + 32; } catch { /* sem capa */ }
  }
  g.fillStyle = '#fff'; g.font = '700 40px Inter, system-ui, sans-serif'; g.fillText(book.title.slice(0, 40), x, H - 205);
  g.fillStyle = 'rgba(255,255,255,.6)'; g.font = '400 34px Inter, system-ui, sans-serif'; g.fillText(String(book.data.author ?? '').slice(0, 44), x, H - 155);
  g.fillStyle = 'rgba(255,255,255,.35)'; g.font = '600 26px Inter, system-ui, sans-serif'; g.fillText('lido no Vivalo', W - 280, H - 60);
  const blob = await new Promise<Blob>((r) => c.toBlob((b) => r(b!), 'image/png'));
  await shareFile(`citacao-${Date.now()}.png`, blob, 'image/png', book.title);
}

export const useReaderPrefs = () => useMemo(readPrefs, []);
