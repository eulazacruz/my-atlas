'use client';
/* Dominó: 2 jogadores (com monte) ou 4 em duplas. Online, contra o computador ou no mesmo celular. */
import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useSubNav } from '@/components/providers/UIProvider';
import { playSound, vibe } from '@/lib/fx';
import { botMove, type DomState, drawOrPass, newDomino, nextRound, play, playable, teamOf, type Tile } from '@/lib/games/domino';
import type { Entry } from '@/lib/types';
import { cn } from '@/lib/utils';
import { EMERALD } from '../kit';
import { EndCard, Lobby, type Seat, type Session, type Setup, TurnBar, useBotDriver, useCreateOnline, useSeatsFor, useSession } from './Match';

export function DominoGame() {
  const [view, setView] = useSubNav<string>('');
  const [cfg, setCfg] = useState<Session<DomState> | null>(null);
  const seatsFor = useSeatsFor();
  const create = useCreateOnline();
  const start = (s: Setup) => {
    let seats: Seat[]; let mine: number[];
    if (s.mode === 'bot') { seats = s.seats === 4 ? [seatsFor.me, seatsFor.bot(0), seatsFor.bot(1), seatsFor.bot(2)] : [seatsFor.me, seatsFor.bot(0)]; mine = [0]; }
    else if (s.mode === 'local') { seats = s.seats === 4 ? [seatsFor.me, seatsFor.local(1), seatsFor.partner, seatsFor.local(3)] : [seatsFor.me, seatsFor.partner]; mine = seats.map((_, i) => i); }
    else if (s.seats === 4) {
      // duplas: 0 e 2 jogam juntos
      seats = s.teams === 'casal' ? [seatsFor.me, seatsFor.bot(0), seatsFor.partner, seatsFor.bot(1)] : [seatsFor.me, seatsFor.partner, seatsFor.bot(0), seatsFor.bot(1)];
      mine = [0];
    } else { seats = [seatsFor.me, seatsFor.partner]; mine = [0]; }
    const st = newDomino(seats.map((x) => ({ id: x.id, name: x.name, bot: x.bot })));
    const entry = s.mode === 'online' ? create('domino', seats, st, s.prize, st.turn) : undefined;
    setCfg({ game: 'domino', mode: s.mode, seats, state: st, level: s.level, prize: s.prize, mine, entry: entry ?? undefined });
    setView('play');
  };
  const resume = (e: Entry) => {
    const seats = e.data.seats as Seat[];
    setCfg({ game: 'domino', mode: 'online', seats, state: e.data.state, level: 2, prize: e.data.prize ?? '', mine: [seats.findIndex((x) => x.id === seatsFor.me.id)], entry: e });
    setView('play');
  };
  if (view === 'play' && cfg) return <Table key={cfg.entry?.id ?? 'local'} init={cfg} onExit={() => setView('')} />;
  return <Lobby game="domino" emoji="🁫" onStart={start} onResume={resume} options={{ seats: [2, 4], teams: true }} />;
}

/* ───── layout em cobra ───── */
interface SnakeItem { key: string; x: number; y: number; t: Tile; v: boolean }
function layoutSnake(chain: { t: Tile; side: string }[], W: number, u: number) {
  if (!chain.length) return { items: [] as SnakeItem[], w: 0, h: 0 };
  const items: (SnakeItem & { w: number; h: number })[] = [];
  const si = Math.max(0, chain.findIndex((c) => c.side === 'S'));
  const c0 = chain[si].t, d0 = c0[0] === c0[1];
  const cw = d0 ? u : 2 * u, ch = d0 ? 2 * u : u;
  items.push({ key: `c${si}`, x: -cw / 2, y: -ch / 2, w: cw, h: ch, t: c0, v: d0 });
  const half = W / 2 - 14;
  const arm = (list: { near: number; far: number; k: number }[], dir0: 1 | -1, vdir: 1 | -1) => {
    let x = dir0 * cw / 2, y = 0, dir = dir0, turned = false;
    for (const { near, far, k } of list) {
      // carroça logo depois da curva fica deitada, para não encostar na pedra da curva
      const dbl = near === far && !turned, len = dbl ? u : 2 * u;
      turned = false;
      const out = dir > 0 ? x + len + u > half : x - len - u < -half;
      if (out) {
        const tx = dir > 0 ? x : x - u, ty = vdir > 0 ? y - u / 2 : y + u / 2 - 2 * u;
        items.push({ key: `c${k}`, x: tx, y: ty, w: u, h: 2 * u, t: vdir > 0 ? [near, far] : [far, near], v: true });
        y += vdir * 2 * u; x = dir > 0 ? x + u : x - u; dir = -dir as 1 | -1; turned = true;
        continue;
      }
      const tw = dbl ? u : 2 * u, th = dbl ? 2 * u : u;
      items.push({ key: `c${k}`, x: dir > 0 ? x : x - len, y: y - th / 2, w: tw, h: th, t: dir > 0 ? [near, far] : [far, near], v: dbl });
      x += dir * len;
    }
  };
  arm(chain.slice(si + 1).map((c, i) => ({ near: c.t[0], far: c.t[1], k: si + 1 + i })), 1, 1);
  arm(chain.slice(0, si).map((c, i) => ({ near: c.t[1], far: c.t[0], k: i })).reverse(), -1, -1);
  const minX = Math.min(...items.map((i) => i.x)), maxX = Math.max(...items.map((i) => i.x + i.w));
  const minY = Math.min(...items.map((i) => i.y)), maxY = Math.max(...items.map((i) => i.y + i.h));
  return { items: items.map((i) => ({ ...i, x: i.x - minX, y: i.y - minY })), w: maxX - minX, h: maxY - minY };
}

/* ───── peça ───── */
const PIP: Record<number, [number, number][]> = { 0: [], 1: [[50, 50]], 2: [[27, 27], [73, 73]], 3: [[25, 25], [50, 50], [75, 75]], 4: [[27, 27], [73, 27], [27, 73], [73, 73]], 5: [[25, 25], [75, 25], [50, 50], [25, 75], [75, 75]], 6: [[27, 22], [73, 22], [27, 50], [73, 50], [27, 78], [73, 78]] };
function Half({ n }: { n: number }) {
  return <svg viewBox="0 0 100 100" className="h-full w-full">{PIP[n].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="10.5" fill="#1a1a1a" />)}</svg>;
}
export function Bone({ t, vertical, size = 30, hidden, glow, onClick, dim }: { t: Tile; vertical?: boolean; size?: number; hidden?: boolean; glow?: boolean; onClick?: () => void; dim?: boolean }) {
  const w = vertical ? size : size * 2, h = vertical ? size * 2 : size;
  return (
    <motion.button type="button" onClick={onClick} disabled={!onClick} whileTap={onClick ? { scale: 0.9 } : undefined} animate={glow ? { y: [0, -5, 0] } : { y: 0 }} transition={glow ? { repeat: Infinity, duration: 1.1 } : undefined}
      className={cn('relative flex shrink-0 overflow-hidden rounded-[6px]', vertical ? 'flex-col' : 'flex-row', dim && 'brightness-[.72] saturate-50')}
      style={{ width: w, height: h, background: hidden ? 'linear-gradient(135deg,#1f2937,#111827)' : 'linear-gradient(160deg,#fffef8,#efe9d8)', boxShadow: glow ? `0 0 0 2px ${EMERALD}, 0 6px 14px rgba(0,0,0,.35)` : '0 2px 0 rgba(0,0,0,.25), 0 4px 10px rgba(0,0,0,.22)', border: '1px solid rgba(0,0,0,.12)' }}>
      {!hidden && <>
        <span className="flex-1"><Half n={t[0]} /></span>
        <span className={cn('bg-black/25', vertical ? 'mx-1 h-px' : 'my-1 w-px')} />
        <span className="flex-1"><Half n={t[1]} /></span>
      </>}
    </motion.button>
  );
}

function Table({ init, onExit }: { init: Session<DomState>; onExit: () => void }) {
  const opts = useMemo(() => ({ turnOf: (s: DomState) => s.turn, done: (s: DomState) => s.champion != null, winnerOf: (s: DomState) => (s.champion == null ? null : s.players.length === 4 ? s.champion : s.champion) }), []);
  const { sess, update } = useSession(init, opts);
  const s = sess.state;
  const [pick, setPick] = useState<number | null>(null);
  const viewer = sess.mode === 'local' ? s.turn : sess.mine[0];
  const canAct = sess.mine.includes(s.turn) && !s.players[s.turn].bot && !s.result;
  const opts2 = canAct ? playable(s) : [];
  const can = new Map(opts2.map((o) => [o.i, o.sides]));
  const driver = useBotDriver(sess as Session<object>, s.turn, !!s.result);
  const tableRef = useRef<HTMLDivElement>(null);

  const doPlay = (i: number, side: 'L' | 'R', by = s.turn) => { playSound('pop'); vibe('tick'); setPick(null); update(play(s, i, side), by); };
  const doDraw = (by = s.turn) => { playSound('pop'); update(drawOrPass(s), by); };

  useEffect(() => {
    if (s.result) return;
    if (driver) {
      const t = window.setTimeout(() => { const m = botMove(s); if (m) doPlay(m.i, m.side, s.turn); else doDraw(s.turn); }, 800);
      return () => window.clearTimeout(t);
    }
    if (canAct && !opts2.length) { const t = window.setTimeout(() => doDraw(), 900); return () => window.clearTimeout(t); }
  }, [s, driver]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (s.result) { playSound(s.champion != null ? 'celebrate' : 'done'); vibe('celebrate'); } }, [s.result]);

  const tap = (i: number) => {
    const sides = can.get(i);
    if (!sides) return;
    if (sides.length === 1 || (s.ends && s.ends[0] === s.ends[1])) doPlay(i, sides[0]);
    else setPick(i);
  };

  // mesa: corrente em cobra, saindo do centro para os dois lados e dobrando nas bordas (como numa mesa de verdade)
  const [w, setW] = useState(360);
  useEffect(() => { const ro = new ResizeObserver(() => setW(tableRef.current?.clientWidth ?? 360)); if (tableRef.current) ro.observe(tableRef.current); return () => ro.disconnect(); }, []);
  const u = Math.max(16, Math.min(26, Math.floor(w / 15)));
  const snake = useMemo(() => layoutSnake(s.chain, w, u), [s.chain, w, u]);

  const teamNames = s.players.length === 4 ? [`${s.players[0].name} & ${s.players[2].name}`, `${s.players[1].name} & ${s.players[3].name}`] : s.players.map((p) => p.name);
  const others = s.players.map((_, i) => i).filter((i) => i !== viewer);
  return (
    <div>
      <TurnBar seats={sess.seats} turn={s.turn} mine={sess.mine} note={s.log} prize={sess.prize} />
      <div className="mb-2 flex justify-center gap-2 text-[12.5px] font-semibold">
        {teamNames.map((n, k) => <span key={k} className={cn('rounded-full px-3 py-1', teamOf(s, viewer) === k ? 'bg-black text-white dark:bg-white dark:text-black' : 'glass-thin')}>{n}: {s.score[k]}</span>)}
        <span className="rounded-full px-2 py-1 muted">até {s.target}</span>
      </div>
      {/* mãos dos outros (de costas) */}
      <div className="mb-2 flex justify-center gap-4">
        {others.map((o) => (
          <div key={o} className="flex flex-col items-center gap-1">
            <div className="flex -space-x-3">{s.hands[o].map((_, k) => <div key={k} className="h-7 w-4 rounded-[3px] border border-white/20 bg-gradient-to-br from-slate-700 to-slate-900 shadow" />)}</div>
            <span className={cn('text-[11px] font-semibold', s.turn === o ? 'text-emerald-500' : 'muted')}>{s.players[o].name} · {s.hands[o].length}</span>
          </div>
        ))}
      </div>
      {/* mesa */}
      <div ref={tableRef} className="relative flex min-h-[300px] flex-col items-center justify-center overflow-hidden rounded-[22px] p-3" style={{ background: 'radial-gradient(ellipse at center, #1f7a4d, #0f4a2e)', boxShadow: 'inset 0 0 0 6px #6b4423, inset 0 0 0 8px #3d2612, inset 0 10px 40px rgba(0,0,0,.45)' }}>
        {!s.chain.length && <p className="text-[13px] font-medium text-white/70">{s.round === 1 ? 'Começa quem tem a maior carroça' : 'Quem bateu começa'}</p>}
        <div className="relative" style={{ width: snake.w, height: snake.h }}>
          {snake.items.map((x) => (
            <motion.div key={x.key} className="absolute" style={{ left: x.x, top: x.y }} initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 320, damping: 22 }}>
              <Bone t={x.t} vertical={x.v} size={u} />
            </motion.div>
          ))}
        </div>
        {s.players.length === 2 && <span className="absolute bottom-2 right-3 text-[11px] font-semibold text-white/70">Monte: {s.pile.length}</span>}
        <AnimatePresence>
          {pick != null && s.ends && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="absolute inset-0 flex items-center justify-between bg-black/40 px-3">
              <button onClick={() => doPlay(pick, 'L')} className="rounded-2xl bg-white px-4 py-3 text-[14px] font-bold text-black shadow-xl">← na ponta {s.ends[0]}</button>
              <button onClick={() => doPlay(pick, 'R')} className="rounded-2xl bg-white px-4 py-3 text-[14px] font-bold text-black shadow-xl">na ponta {s.ends[1]} →</button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      {/* minha mão */}
      <div className="mt-4 flex flex-wrap justify-center gap-2 pb-2">
        {s.hands[viewer]?.map((t, i) => <Bone key={`${t.join()}`} t={t} vertical size={30} glow={can.has(i)} dim={canAct && !can.has(i)} onClick={can.has(i) ? () => tap(i) : undefined} />)}
      </div>
      {canAct && !opts2.length && <p className="text-center text-[13px] font-semibold muted">{s.players.length === 2 && s.pile.length ? 'Sem pedra… comprando do monte' : 'Sem pedra, passando a vez'}</p>}
      {sess.mode === 'local' && !s.result && <p className="text-center text-[12px] muted">Passe o celular para {s.players[s.turn].name} 👀</p>}

      {s.result && s.champion == null && (
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="glass mt-4 p-5 text-center">
          <p className="text-[34px]">{s.result.kind === 'Trancado' ? '🔒' : '💥'}</p>
          <p className="text-[18px] font-bold">{s.result.kind}! {s.players[s.result.winner].name} {s.result.kind === 'Trancado' ? 'tinha menos pontos' : 'bateu'}</p>
          <p className="text-[13px] muted">+{s.result.points} ponto{s.result.points > 1 ? 's' : ''} para {teamNames[s.result.team]}</p>
          {(sess.mine.length > 1 || sess.mine.includes(s.result.winner) || sess.mode === 'bot' || s.players[s.result.winner].bot) && <button onClick={() => update(nextRound(s))} className="mt-4 h-12 w-full rounded-full text-[15px] font-bold text-black" style={{ background: EMERALD }}>Próxima rodada</button>}
        </motion.div>
      )}
      {s.champion != null && <EndCard title={`${teamNames[s.champion]} ${s.players.length === 4 ? 'venceram' : 'venceu'}! 🏆`} sub={`${s.score.join(' × ')} · ${s.result?.kind ?? ''}`} onExit={onExit} />}
      {s.champion == null && <button onClick={onExit} className="mx-auto mt-3 block text-[13px] muted">Voltar ao menu</button>}
    </div>
  );
}
