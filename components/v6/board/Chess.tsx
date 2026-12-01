'use client';
/* Xadrez: online entre o casal, contra o computador (4 níveis) ou no mesmo celular. Dica, desfazer, relógio. */
import { Chess, type Square } from 'chess.js';
import { AnimatePresence, motion } from 'framer-motion';
import { Lightbulb, RotateCcw, Undo2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useSubNav } from '@/components/providers/UIProvider';
import { playSound, vibe } from '@/lib/fx';
import type { Entry } from '@/lib/types';
import { cn } from '@/lib/utils';
import { EndCard, Lobby, type Seat, type Session, type Setup, TurnBar, useBotDriver, useCreateOnline, useSeatsFor, useSession } from './Match';

interface CS { fen: string; san: string[]; last?: [string, string]; clock?: { w: number; b: number; at: number; base: number }; resign?: 'w' | 'b' }
const GLYPH: Record<string, string> = { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' };
const BOARD = { light: '#EBD9B4', dark: '#B58863', sel: 'rgba(16,185,129,.55)', last: 'rgba(250,204,21,.45)' };
const LEVELS = ['Fácil', 'Médio', 'Difícil', 'Mestre'];
const CLOCKS = [0, 3, 5, 10, 30];

const outcome = (s: CS) => {
  if (s.resign) return { done: true, winner: s.resign === 'w' ? 1 : 0, why: 'desistência' };
  const c = new Chess(s.fen);
  if (s.clock && s.clock.base) { const t = c.turn(); const left = s.clock[t] - (Date.now() - s.clock.at); if (left <= 0) return { done: true, winner: t === 'w' ? 1 : 0, why: 'tempo' }; }
  if (c.isCheckmate()) return { done: true, winner: c.turn() === 'w' ? 1 : 0, why: 'xeque-mate' };
  if (c.isStalemate()) return { done: true, winner: null, why: 'afogamento' };
  if (c.isThreefoldRepetition()) return { done: true, winner: null, why: 'repetição' };
  if (c.isInsufficientMaterial()) return { done: true, winner: null, why: 'material insuficiente' };
  if (c.isDraw()) return { done: true, winner: null, why: 'regra dos 50 lances' };
  return { done: false, winner: null as number | null, why: '' };
};

export function ChessGame() {
  const [sess, setSess] = useSubNav<string>('');
  const [cfg, setCfg] = useState<Session<CS> | null>(null);
  const [clockMin, setClockMin] = useState(0);
  const seatsFor = useSeatsFor();
  const create = useCreateOnline();
  const start = (s: Setup) => {
    const c = new Chess();
    const clock = clockMin ? { w: clockMin * 60_000, b: clockMin * 60_000, at: Date.now(), base: clockMin } : undefined;
    const state: CS = { fen: c.fen(), san: [], clock };
    let seats: Seat[]; let mine: number[];
    if (s.mode === 'bot') { const meWhite = Math.random() < 0.5; seats = meWhite ? [seatsFor.me, seatsFor.bot(0)] : [seatsFor.bot(0), seatsFor.me]; mine = [meWhite ? 0 : 1]; }
    else if (s.mode === 'local') { seats = [{ ...seatsFor.me, name: `${seatsFor.me.name} (brancas)` }, { ...seatsFor.partner, name: `${seatsFor.partner.name} (pretas)` }]; mine = [0, 1]; }
    else { seats = Math.random() < 0.5 ? [seatsFor.me, seatsFor.partner] : [seatsFor.partner, seatsFor.me]; mine = [seats[0].id === seatsFor.me.id ? 0 : 1]; }
    const entry = s.mode === 'online' ? create('chess', seats, state, s.prize, 0) : undefined;
    setCfg({ game: 'chess', mode: s.mode, seats, state, level: s.level, prize: s.prize, mine, entry: entry ?? undefined });
    setSess('play');
  };
  const resume = (e: Entry) => {
    const seats = e.data.seats as Seat[];
    setCfg({ game: 'chess', mode: 'online', seats, state: e.data.state, level: 2, prize: e.data.prize ?? '', mine: [seats.findIndex((x) => x.id === seatsFor.me.id)], entry: e });
    setSess('play');
  };
  if (sess === 'play' && cfg) return <Board key={cfg.entry?.id ?? JSON.stringify(cfg.seats)} init={cfg} onExit={() => setSess('')} onAgain={cfg.mode !== 'online' ? () => { setSess(''); } : undefined} />;
  return (
    <>
      <Lobby game="chess" emoji="♟️" onStart={start} onResume={resume} options={{ levels: LEVELS }} />
      <div className="-mt-3 mb-4 flex items-center justify-between gap-3"><span className="text-[13.5px] font-medium muted">Relógio</span><div className="flex gap-1.5">{CLOCKS.map((m) => <button key={m} onClick={() => setClockMin(m)} className={cn('h-9 rounded-full px-3 text-[13px] font-semibold', clockMin === m ? 'bg-black text-white dark:bg-white dark:text-black' : 'glass-thin')}>{m ? `${m}′` : 'Sem'}</button>)}</div></div>
    </>
  );
}

function Board({ init, onExit, onAgain }: { init: Session<CS>; onExit: () => void; onAgain?: () => void }) {
  const opts = useMemo(() => ({ turnOf: (s: CS) => (new Chess(s.fen).turn() === 'w' ? 0 : 1), done: (s: CS) => outcome(s).done, winnerOf: (s: CS) => outcome(s).winner }), []);
  const { sess, update } = useSession(init, opts);
  const s = sess.state;
  const chess = useMemo(() => new Chess(s.fen), [s.fen]);
  const turn = chess.turn() === 'w' ? 0 : 1;
  const out = outcome(s);
  const [sel, setSel] = useState<Square | null>(null);
  const [promo, setPromo] = useState<{ from: Square; to: Square } | null>(null);
  const [hint, setHint] = useState<[string, string] | null>(null);
  const [thinking, setThinking] = useState(false);
  const canPlay = sess.mine.includes(turn) && !out.done && !sess.seats[turn].bot;
  const flip = sess.mode === 'local' ? turn === 1 : sess.mine[0] === 1;
  const targets = useMemo(() => (sel ? chess.moves({ square: sel, verbose: true }).map((m) => m.to) : []), [sel, chess]);
  const worker = useRef<Worker | null>(null);
  const reqId = useRef(0);
  useEffect(() => () => worker.current?.terminate(), []);
  const think = (fen: string, level: number) => new Promise<{ from: string; to: string; promotion?: string } | null>((res) => {
    if (!worker.current) worker.current = new Worker(new URL('../../../lib/games/chess.worker.ts', import.meta.url));
    const id = ++reqId.current;
    worker.current.onmessage = (e) => { if (e.data.id === id) res(e.data.move); };
    worker.current.postMessage({ id, fen, level });
  });

  const apply = (from: string, to: string, promotion?: string, by = turn) => {
    const c = new Chess(s.fen);
    let mv;
    try { mv = c.move({ from, to, promotion: promotion ?? 'q' }); } catch { return; }
    if (!mv) return;
    let clock = s.clock;
    if (clock?.base) { const spent = Date.now() - clock.at; clock = { ...clock, [mv.color]: Math.max(0, clock[mv.color as 'w' | 'b'] - spent), at: Date.now() }; }
    playSound(mv.captured ? 'done' : 'pop'); vibe('tick');
    if (c.isCheck()) vibe('sos');
    setSel(null); setHint(null);
    update({ fen: c.fen(), san: [...s.san, mv.san], last: [from, to], clock }, by);
  };

  // computador joga
  const driver = useBotDriver(sess as Session<object>, turn, out.done);
  useEffect(() => {
    if (!driver) return;
    let alive = true;
    setThinking(true);
    const t0 = Date.now();
    think(s.fen, sess.level).then((m) => {
      window.setTimeout(() => { if (!alive) return; setThinking(false); if (m) apply(m.from, m.to, m.promotion, turn); }, Math.max(0, 450 - (Date.now() - t0)));
    });
    return () => { alive = false; };
  }, [driver, s.fen]); // eslint-disable-line react-hooks/exhaustive-deps

  // relógio
  const [, tick] = useState(0);
  useEffect(() => { if (!s.clock?.base || out.done) return; const t = window.setInterval(() => tick((x) => x + 1), 250); return () => window.clearInterval(t); }, [s.clock, out.done]);

  const tap = (sq: Square) => {
    if (!canPlay) return;
    const p = chess.get(sq);
    if (sel && targets.includes(sq)) {
      const piece = chess.get(sel);
      if (piece?.type === 'p' && (sq[1] === '8' || sq[1] === '1')) { setPromo({ from: sel, to: sq }); return; }
      apply(sel, sq); return;
    }
    if (p && p.color === chess.turn()) { setSel(sq); vibe('tick'); } else setSel(null);
  };
  const undo = () => {
    if (sess.mode === 'online' || !s.san.length) return;
    const c = new Chess();
    const keep = sess.mode === 'bot' ? s.san.slice(0, Math.max(0, s.san.length - (sess.seats[turn].bot ? 1 : 2))) : s.san.slice(0, -1);
    keep.forEach((m) => c.move(m));
    update({ ...s, fen: c.fen(), san: keep, last: undefined });
  };
  const askHint = async () => { setThinking(true); const m = await think(s.fen, 3); setThinking(false); if (m) { setHint([m.from, m.to]); vibe('tick'); } };

  const files = flip ? 'hgfedcba' : 'abcdefgh';
  const ranks = flip ? '12345678' : '87654321';
  const kingSq = chess.isCheck() ? chess.board().flat().find((x) => x && x.type === 'k' && x.color === chess.turn())?.square : undefined;
  const clockOf = (c: 'w' | 'b') => { if (!s.clock?.base) return null; const left = s.clock[c] - (chess.turn() === c && !out.done ? Date.now() - s.clock.at : 0); const m = Math.max(0, left); return `${Math.floor(m / 60000)}:${String(Math.floor((m % 60000) / 1000)).padStart(2, '0')}`; };
  const caps = (color: 'w' | 'b') => { const start: Record<string, number> = { p: 8, n: 2, b: 2, r: 2, q: 1 }; const on: Record<string, number> = {}; chess.board().flat().forEach((x) => { if (x && x.color === color) on[x.type] = (on[x.type] ?? 0) + 1; }); return Object.entries(start).flatMap(([t, n]) => Array(Math.max(0, n - (on[t] ?? 0))).fill(GLYPH[t])).join(''); };
  const topColor = flip ? 'w' : 'b';
  const botColor = flip ? 'b' : 'w';
  const seatOf = (c: 'w' | 'b') => sess.seats[c === 'w' ? 0 : 1];

  return (
    <div>
      <TurnBar seats={sess.seats} turn={turn} mine={sess.mine} note={out.done ? undefined : thinking ? (sess.seats[turn].bot ? '🤖 pensando…' : '💡 procurando um bom lance…') : chess.isCheck() ? 'Xeque!' : undefined} prize={sess.prize} />
      <PlayerRow name={seatOf(topColor).name} clock={clockOf(topColor)} caps={caps(botColor)} active={chess.turn() === topColor && !out.done} />
      <div className="relative mx-auto aspect-square w-full max-w-[460px] overflow-hidden rounded-[14px] shadow-[0_12px_40px_-12px_rgba(0,0,0,.5)]">
        <div className="grid h-full w-full grid-cols-8 grid-rows-8">
          {ranks.split('').map((r, ri) => files.split('').map((f, fi) => {
            const sq = `${f}${r}` as Square;
            const p = chess.get(sq);
            const dark = (fi + ri) % 2 === 1;
            const isLast = s.last?.includes(sq);
            const isHint = hint?.includes(sq);
            const isTarget = targets.includes(sq);
            return (
              <button key={sq} onClick={() => tap(sq)} className="relative flex items-center justify-center" style={{ background: dark ? BOARD.dark : BOARD.light }}>
                {isLast && <span className="absolute inset-0" style={{ background: BOARD.last }} />}
                {sel === sq && <span className="absolute inset-0" style={{ background: BOARD.sel }} />}
                {isHint && <motion.span className="absolute inset-0" animate={{ opacity: [0.2, 0.7, 0.2] }} transition={{ repeat: Infinity, duration: 1.2 }} style={{ background: 'rgba(59,130,246,.55)' }} />}
                {kingSq === sq && <span className="absolute inset-0" style={{ background: 'radial-gradient(circle, rgba(239,68,68,.85), rgba(239,68,68,0) 70%)' }} />}
                {fi === 0 && <span className="absolute left-0.5 top-0 text-[9px] font-bold opacity-60" style={{ color: dark ? BOARD.light : BOARD.dark }}>{r}</span>}
                {ri === 7 && <span className="absolute bottom-0 right-1 text-[9px] font-bold opacity-60" style={{ color: dark ? BOARD.light : BOARD.dark }}>{f}</span>}
                {p && <motion.span key={p.color + p.type} initial={{ scale: 0.6 }} animate={{ scale: 1 }} className="relative select-none text-[min(9.4vw,46px)] leading-none" style={{ color: p.color === 'w' ? '#FFFDF5' : '#1B1B1B', textShadow: p.color === 'w' ? '0 0 1px #000, 0 1px 1px #000, 0 2px 4px rgba(0,0,0,.35)' : '0 1px 0 rgba(255,255,255,.25), 0 2px 4px rgba(0,0,0,.35)' }}>{GLYPH[p.type]}</motion.span>}
                {isTarget && <span className={cn('absolute rounded-full', p ? 'inset-1 border-[4px] border-black/25' : 'h-[28%] w-[28%] bg-black/25')} />}
              </button>
            );
          }))}
        </div>
        <AnimatePresence>
          {promo && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="absolute inset-0 grid place-items-center bg-black/55">
              <div className="flex gap-2 rounded-2xl bg-white p-3 shadow-xl">
                {['q', 'r', 'b', 'n'].map((t) => <button key={t} onClick={() => { apply(promo.from, promo.to, t); setPromo(null); }} className="grid h-16 w-16 place-items-center rounded-xl text-[42px] hover:bg-black/5" style={{ color: chess.turn() === 'w' ? '#FFFDF5' : '#111', textShadow: '0 0 1px #000, 0 1px 1px #000' }}>{GLYPH[t]}</button>)}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      <PlayerRow name={seatOf(botColor).name} clock={clockOf(botColor)} caps={caps(topColor)} active={chess.turn() === botColor && !out.done} />

      {!out.done && (
        <div className="mt-3 flex justify-center gap-2">
          {sess.mode !== 'online' && <Btn onClick={undo}><Undo2 size={16} /> Desfazer</Btn>}
          {canPlay && <Btn onClick={askHint}><Lightbulb size={16} /> Dica</Btn>}
          {sess.mine.length && <Btn onClick={() => { if (window.confirm('Desistir da partida?')) update({ ...s, resign: sess.mine.length === 1 ? (sess.mine[0] === 0 ? 'w' : 'b') : chess.turn() }); }}>🏳️ Desistir</Btn>}
        </div>
      )}
      {s.san.length > 0 && <p className="mt-3 line-clamp-2 text-center font-mono text-[11.5px] muted">{s.san.map((m, i) => (i % 2 === 0 ? `${i / 2 + 1}. ${m}` : m)).join(' ')}</p>}
      {out.done && <EndCard title={out.winner == null ? 'Empate 🤝' : `${sess.seats[out.winner].name} venceu!`} sub={`Por ${out.why}`} onExit={onExit} onAgain={onAgain} />}
      {!out.done && <button onClick={onExit} className="mx-auto mt-4 flex items-center gap-1.5 text-[13px] muted"><RotateCcw size={13} /> Voltar ao menu{sess.mode === 'online' ? ' (a partida continua salva)' : ''}</button>}
    </div>
  );
}
function PlayerRow({ name, clock, caps, active }: { name: string; clock: string | null; caps: string; active: boolean }) {
  return (
    <div className="mx-auto my-2 flex max-w-[460px] items-center justify-between gap-2 px-1">
      <span className={cn('flex items-center gap-2 text-[14px] font-semibold', !active && 'opacity-60')}>{active && <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" />}{name}<span className="text-[15px] tracking-tighter opacity-60">{caps}</span></span>
      {clock && <span className={cn('rounded-lg px-2.5 py-1 font-mono text-[15px] font-bold tabular-nums', active ? 'bg-black text-white dark:bg-white dark:text-black' : 'glass-thin')}>{clock}</span>}
    </div>
  );
}
const Btn = ({ onClick, children }: { onClick: () => void; children: React.ReactNode }) => <motion.button whileTap={{ scale: 0.94 }} onClick={onClick} className="glass-thin flex h-10 items-center gap-1.5 rounded-full px-4 text-[13.5px] font-semibold">{children}</motion.button>;
