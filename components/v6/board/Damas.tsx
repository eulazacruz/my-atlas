'use client';
/* Damas (regras brasileiras): online entre o casal, contra o computador (4 níveis) ou no mesmo celular. */
import { motion } from 'framer-motion';
import { RotateCcw, Undo2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useSubNav } from '@/components/providers/UIProvider';
import { botMove, count, dark, done, type DS, legal, type Move, newDamas, play, winnerOf } from '@/lib/games/checkers';
import { playSound, vibe } from '@/lib/fx';
import type { Entry } from '@/lib/types';
import { cn } from '@/lib/utils';
import { EndCard, Lobby, type Seat, type Session, type Setup, TurnBar, useBotDriver, useCreateOnline, useSeatsFor, useSession } from './Match';

const LEVELS = ['Fácil', 'Médio', 'Difícil', 'Mestre'];
const BOARD = { light: '#F0D9B5', dark: '#7B4A2A' };

export function DamasGame() {
  const [sess, setSess] = useSubNav<string>('');
  const [cfg, setCfg] = useState<Session<DS> | null>(null);
  const seatsFor = useSeatsFor();
  const create = useCreateOnline();
  const start = (s: Setup) => {
    const state = newDamas();
    let seats: Seat[]; let mine: number[];
    if (s.mode === 'bot') { const meWhite = Math.random() < 0.5; seats = meWhite ? [seatsFor.me, seatsFor.bot(0)] : [seatsFor.bot(0), seatsFor.me]; mine = [meWhite ? 0 : 1]; }
    else if (s.mode === 'local') { seats = [{ ...seatsFor.me, name: `${seatsFor.me.name} (claras)` }, { ...seatsFor.partner, name: `${seatsFor.partner.name} (escuras)` }]; mine = [0, 1]; }
    else { seats = Math.random() < 0.5 ? [seatsFor.me, seatsFor.partner] : [seatsFor.partner, seatsFor.me]; mine = [seats[0].id === seatsFor.me.id ? 0 : 1]; }
    const entry = s.mode === 'online' ? create('damas', seats, state, s.prize, 0) : undefined;
    setCfg({ game: 'damas', mode: s.mode, seats, state, level: s.level, prize: s.prize, mine, entry: entry ?? undefined });
    setSess('play');
  };
  const resume = (e: Entry) => {
    const seats = e.data.seats as Seat[];
    setCfg({ game: 'damas', mode: 'online', seats, state: e.data.state, level: 2, prize: e.data.prize ?? '', mine: [seats.findIndex((x) => x.id === seatsFor.me.id)], entry: e });
    setSess('play');
  };
  if (sess === 'play' && cfg) return <DBoard key={cfg.entry?.id ?? JSON.stringify(cfg.seats)} init={cfg} onExit={() => setSess('')} onAgain={cfg.mode !== 'online' ? () => setSess('') : undefined} />;
  return <Lobby game="damas" emoji="⛀" onStart={start} onResume={resume} options={{ levels: LEVELS }} />;
}

function DBoard({ init, onExit, onAgain }: { init: Session<DS>; onExit: () => void; onAgain?: () => void }) {
  const opts = useMemo(() => ({ turnOf: (s: DS) => s.turn, done, winnerOf }), []);
  const { sess, update } = useSession(init, opts);
  const s = sess.state;
  const isDone = done(s);
  const [sel, setSel] = useState<number | null>(null);
  const [hist, setHist] = useState<DS[]>([]);
  const moves = useMemo(() => (isDone ? [] : legal(s)), [s, isDone]);
  const canPlay = sess.mine.includes(s.turn) && !isDone && !sess.seats[s.turn].bot;
  const flip = sess.mode === 'local' ? false : sess.mine[0] === 1;
  const from = new Set(moves.map((m) => m.path[0]));
  const targets = sel != null ? moves.filter((m) => m.path[0] === sel) : [];
  const apply = (m: Move, by?: number) => {
    setHist((h) => [...h, s]);
    playSound(m.caps.length ? 'done' : 'pop'); vibe('tick');
    setSel(null);
    update(play(s, m), by);
  };
  const tap = (i: number) => {
    if (!canPlay) return;
    if (from.has(i)) { setSel(i); return; }
    const m = targets.find((t) => t.path[t.path.length - 1] === i);
    if (m) apply(m);
  };
  const driver = useBotDriver(sess as Session<object>, s.turn, isDone);
  useEffect(() => {
    if (!driver) return;
    const t = window.setTimeout(() => { const m = botMove(s, sess.level); if (m) apply(m, s.turn); }, 550);
    return () => window.clearTimeout(t);
  }, [driver, s]); // eslint-disable-line react-hooks/exhaustive-deps
  const undo = () => {
    if (!hist.length) return;
    let h = [...hist]; let prev = h.pop()!;
    if (sess.mode === 'bot' && sess.seats[prev.turn]?.bot && h.length) prev = h.pop()!;
    setHist(h); setSel(null); update(prev);
  };
  const order = Array.from({ length: 64 }, (_, i) => (flip ? 63 - i : i));
  const w = winnerOf(s);
  const mustCap = moves.some((m) => m.caps.length);
  return (
    <div>
      <TurnBar seats={sess.seats} turn={s.turn} mine={sess.mine} colors={['#F5EBDD', '#2A1A12']} note={isDone ? undefined : mustCap && canPlay ? `Captura obrigatória${moves[0]?.caps.length > 1 ? ` (${moves[0].caps.length} peças)` : ''}` : undefined} prize={sess.prize} />
      <p className="mb-2 text-center text-[12.5px] muted">Claras {count(s, 0)} · Escuras {count(s, 1)}</p>
      <div className="relative mx-auto aspect-square w-full max-w-[460px] overflow-hidden rounded-[14px] shadow-[0_12px_40px_-12px_rgba(0,0,0,.5)]">
        <div className="grid h-full w-full grid-cols-8 grid-rows-8">
          {order.map((i) => {
            const p = s.b[i], isDark = dark(i);
            const tgt = targets.some((t) => t.path[t.path.length - 1] === i);
            const last = s.last?.includes(i);
            return (
              <button key={i} onClick={() => tap(i)} className="relative flex items-center justify-center" style={{ background: isDark ? BOARD.dark : BOARD.light }}>
                {last && <span className="absolute inset-0 bg-yellow-300/25" />}
                {sel === i && <span className="absolute inset-0 bg-emerald-400/45" />}
                {canPlay && from.has(i) && sel !== i && <span className="absolute inset-0 ring-2 ring-inset ring-emerald-400/70" />}
                {p !== 0 && (
                  <motion.span layout initial={{ scale: 0.6 }} animate={{ scale: 1 }} className="relative grid h-[78%] w-[78%] place-items-center rounded-full"
                    style={{ background: p > 0 ? 'radial-gradient(circle at 35% 30%, #FFFFFF, #E8DCC8 60%, #C9B79C)' : 'radial-gradient(circle at 35% 30%, #5A3A28, #2A1A12 65%, #140C08)', boxShadow: '0 3px 0 rgba(0,0,0,.35), inset 0 -3px 6px rgba(0,0,0,.25)' }}>
                    <span className="absolute inset-[18%] rounded-full border-2" style={{ borderColor: p > 0 ? 'rgba(0,0,0,.12)' : 'rgba(255,255,255,.12)' }} />
                    {Math.abs(p) === 2 && <span className="relative text-[min(5vw,22px)]" style={{ color: p > 0 ? '#B8860B' : '#FFD54F' }}>♛</span>}
                  </motion.span>
                )}
                {tgt && <span className="absolute h-[30%] w-[30%] rounded-full bg-emerald-400/80" />}
              </button>
            );
          })}
        </div>
      </div>
      {!isDone && (
        <div className="mt-3 flex justify-center gap-2">
          {sess.mode !== 'online' && <button onClick={undo} className="glass-thin flex h-10 items-center gap-1.5 rounded-full px-4 text-[13px] font-semibold"><Undo2 size={15} /> Desfazer</button>}
          <button onClick={() => { if (window.confirm('Desistir da partida?')) update({ ...s, resign: sess.mine.length === 1 ? sess.mine[0] : s.turn }); }} className="glass-thin flex h-10 items-center gap-1.5 rounded-full px-4 text-[13px] font-semibold">🏳️ Desistir</button>
        </div>
      )}
      <p className="mt-3 text-center text-[11.5px] muted">Regras brasileiras: peças comem para trás, damas andam várias casas e a captura que leva mais peças é obrigatória.</p>
      {isDone && <EndCard title={w == null ? 'Empate 🤝' : `${sess.seats[w].name} venceu!`} sub={s.resign != null ? 'Por desistência' : w == null ? '20 lances de dama sem captura' : 'Sem jogadas para o adversário'} onExit={onExit} onAgain={onAgain} />}
      {!isDone && <button onClick={onExit} className={cn('mx-auto mt-4 flex items-center gap-1.5 text-[13px] muted')}><RotateCcw size={13} /> Voltar ao menu{sess.mode === 'online' ? ' (a partida continua salva)' : ''}</button>}
    </div>
  );
}
