'use client';
/* Ludo 2 a 4 jogadores: online, contra o computador ou no mesmo celular. */
import { motion } from 'framer-motion';
import { useEffect, useMemo, useState } from 'react';
import { useSubNav } from '@/components/providers/UIProvider';
import { playSound, vibe } from '@/lib/fx';
import { BASE_CELLS, botPick, cellOf, COLORS, finished, HEX, HOME_CELLS, type LudoColor, type LudoState, legal, move, newLudo, roll, SAFE, startCell, TRACK_CELLS } from '@/lib/games/ludo';
import type { Entry } from '@/lib/types';
import { cn } from '@/lib/utils';
import { EndCard, Lobby, type Seat, type Session, type Setup, TurnBar, useBotDriver, useCreateOnline, useSeatsFor, useSession } from './Match';

export function LudoGame() {
  const [view, setView] = useSubNav<string>('');
  const [cfg, setCfg] = useState<Session<LudoState> | null>(null);
  const seatsFor = useSeatsFor();
  const create = useCreateOnline();
  const start = (s: Setup) => {
    const n = s.seats;
    let seats: Seat[]; let mine: number[];
    if (s.mode === 'bot') { seats = [seatsFor.me, ...Array.from({ length: n - 1 }, (_, i) => seatsFor.bot(i))]; mine = [0]; }
    else if (s.mode === 'local') { seats = Array.from({ length: n }, (_, i) => (i === 0 ? seatsFor.me : i === 1 ? seatsFor.partner : seatsFor.local(i))); mine = seats.map((_, i) => i); }
    else { seats = n === 2 ? [seatsFor.me, seatsFor.partner] : [seatsFor.me, seatsFor.bot(0), seatsFor.partner, seatsFor.bot(1)].slice(0, n === 3 ? 3 : 4); mine = [0]; }
    const colors: LudoColor[] = n === 2 ? ['red', 'yellow'] : (COLORS.slice(0, n) as LudoColor[]);
    const st = newLudo(seats.map((x, i) => ({ id: x.id, name: x.name, color: colors[i], bot: x.bot })));
    const entry = s.mode === 'online' ? create('ludo', seats, st, s.prize, 0) : undefined;
    setCfg({ game: 'ludo', mode: s.mode, seats, state: st, level: s.level, prize: s.prize, mine, entry: entry ?? undefined });
    setView('play');
  };
  const resume = (e: Entry) => {
    const seats = e.data.seats as Seat[];
    setCfg({ game: 'ludo', mode: 'online', seats, state: e.data.state, level: 2, prize: e.data.prize ?? '', mine: [seats.findIndex((x) => x.id === seatsFor.me.id)], entry: e });
    setView('play');
  };
  if (view === 'play' && cfg) return <Board key={cfg.entry?.id ?? 'local'} init={cfg} onExit={() => setView('')} />;
  return <Lobby game="ludo" emoji="🎲" onStart={start} onResume={resume} options={{ seats: [2, 3, 4] }} />;
}

const DOTS: Record<number, [number, number][]> = { 1: [[50, 50]], 2: [[28, 28], [72, 72]], 3: [[25, 25], [50, 50], [75, 75]], 4: [[28, 28], [72, 28], [28, 72], [72, 72]], 5: [[26, 26], [74, 26], [50, 50], [26, 74], [74, 74]], 6: [[28, 24], [72, 24], [28, 50], [72, 50], [28, 76], [72, 76]] };
function Dice({ value, rolling, onRoll, enabled, color }: { value: number | null; rolling: boolean; onRoll: () => void; enabled: boolean; color: string }) {
  const v = value ?? 6;
  return (
    <motion.button disabled={!enabled} onClick={onRoll} whileTap={{ scale: 0.88 }} animate={rolling ? { rotate: [0, 90, 200, 300, 360], y: [0, -26, 0, -10, 0] } : { rotate: 0 }} transition={{ duration: 0.65 }}
      className={cn('relative h-[68px] w-[68px] rounded-[18px] bg-white shadow-[0_8px_0_rgba(0,0,0,.15),0_14px_30px_-8px_rgba(0,0,0,.45)]', enabled && 'ring-4')} style={{ ['--tw-ring-color' as string]: color + 'aa' }}>
      <svg viewBox="0 0 100 100" className="h-full w-full">{DOTS[v].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="9.5" fill={value == null ? '#cfcfcf' : '#111'} />)}</svg>
      {enabled && <motion.span className="absolute -bottom-7 left-1/2 -translate-x-1/2 whitespace-nowrap text-[12px] font-bold" animate={{ opacity: [0.4, 1, 0.4] }} transition={{ repeat: Infinity, duration: 1.4 }}>toque para jogar</motion.span>}
    </motion.button>
  );
}

function Board({ init, onExit }: { init: Session<LudoState>; onExit: () => void }) {
  const opts = useMemo(() => ({ turnOf: (s: LudoState) => s.turn, done: finished, winnerOf: (s: LudoState) => s.winner }), []);
  const { sess, update } = useSession(init, opts);
  const s = sess.state;
  const [rolling, setRolling] = useState(false);
  const color = HEX[s.players[s.turn].color];
  const canAct = sess.mine.includes(s.turn) && !s.players[s.turn].bot && !finished(s);
  const moves = legal(s);
  const doRoll = (by = s.turn) => {
    setRolling(true); playSound('pop'); vibe('tick');
    const d = 1 + Math.floor(Math.random() * 6);
    window.setTimeout(() => { setRolling(false); update(roll(s, d), by); if (d === 6) vibe('tick'); }, 650);
  };
  const doMove = (i: number, by = s.turn) => {
    const n = move(s, i);
    playSound(n.last?.cap ? 'done' : 'pop');
    if (n.last?.cap) vibe('celebrate');
    update(n, by);
  };
  // jogada automática: robô, ou só uma peça possível
  const driver = useBotDriver(sess as Session<object>, s.turn, finished(s));
  useEffect(() => {
    if (finished(s) || rolling) return;
    if (driver) {
      const t = window.setTimeout(() => { if (s.dice == null) doRoll(s.turn); else doMove(botPick(s), s.turn); }, s.dice == null ? 700 : 600);
      return () => window.clearTimeout(t);
    }
    if (canAct && s.dice != null && moves.length === 1) { const t = window.setTimeout(() => doMove(moves[0]), 450); return () => window.clearTimeout(t); }
  }, [s, driver, rolling]); // eslint-disable-line react-hooks/exhaustive-deps

  // peças por casa (para empilhar)
  const pieces = s.players.flatMap((pl, p) => s.pieces[p].map((pos, i) => ({ p, i, pos, color: pl.color, cell: cellOf(pl.color, pos, i) })));
  const stack = new Map<string, number>();
  const C = 100 / 15;
  const quad: [LudoColor, number, number][] = [['red', 0, 0], ['green', 0, 9], ['blue', 9, 0], ['yellow', 9, 9]];
  const used = new Set(s.players.map((p) => p.color));
  return (
    <div>
      <TurnBar seats={sess.seats} turn={s.turn} colors={s.players.map((p) => HEX[p.color])} mine={sess.mine} note={s.note ?? (s.dice != null && canAct && moves.length > 1 ? 'Escolha uma peça' : undefined)} prize={sess.prize} />
      <div className="relative mx-auto aspect-square w-full max-w-[460px] overflow-hidden rounded-[18px] bg-white shadow-[0_12px_40px_-12px_rgba(0,0,0,.5)]">
        <svg viewBox="0 0 100 100" className="absolute inset-0 h-full w-full">
          {quad.map(([c, r, col]) => (
            <g key={c} opacity={used.has(c) ? 1 : 0.35}>
              <rect x={col * C} y={r * C} width={6 * C} height={6 * C} fill={HEX[c]} />
              <rect x={col * C + C * 0.8} y={r * C + C * 0.8} width={C * 4.4} height={C * 4.4} rx="3" fill="#fff" />
              {BASE_CELLS[c].map(([y, x], k) => <circle key={k} cx={(x + 0.5) * C} cy={(y + 0.5) * C} r={C * 0.62} fill={HEX[c]} opacity=".25" />)}
            </g>
          ))}
          {TRACK_CELLS.map(([y, x], k) => <rect key={k} x={x * C + 0.15} y={y * C + 0.15} width={C - 0.3} height={C - 0.3} fill="#fff" stroke="#d6d6d6" strokeWidth=".25" />)}
          {(Object.keys(HOME_CELLS) as LudoColor[]).map((c) => HOME_CELLS[c].map(([y, x], k) => <rect key={c + k} x={x * C + 0.15} y={y * C + 0.15} width={C - 0.3} height={C - 0.3} fill={HEX[c]} opacity={used.has(c) ? 0.85 : 0.3} />))}
          {COLORS.map((c) => { const [y, x] = startCell(c); return <rect key={c} x={x * C + 0.15} y={y * C + 0.15} width={C - 0.3} height={C - 0.3} fill={HEX[c]} opacity={used.has(c) ? 0.9 : 0.3} />; })}
          {[...SAFE].filter((a) => ![0, 13, 26, 39].includes(a)).map((a) => { const [y, x] = TRACK_CELLS[a]; return <text key={a} x={(x + 0.5) * C} y={(y + 0.72) * C} textAnchor="middle" fontSize={C * 0.62} fill="#9a9a9a">★</text>; })}
          {/* centro */}
          <polygon points={`${6 * C},${6 * C} ${9 * C},${6 * C} ${7.5 * C},${7.5 * C}`} fill={HEX.green} />
          <polygon points={`${9 * C},${6 * C} ${9 * C},${9 * C} ${7.5 * C},${7.5 * C}`} fill={HEX.yellow} />
          <polygon points={`${9 * C},${9 * C} ${6 * C},${9 * C} ${7.5 * C},${7.5 * C}`} fill={HEX.blue} />
          <polygon points={`${6 * C},${9 * C} ${6 * C},${6 * C} ${7.5 * C},${7.5 * C}`} fill={HEX.red} />
        </svg>
        {pieces.map((pc) => {
          const key = pc.pos === -1 ? `b${pc.p}${pc.i}` : `${pc.cell[0]}-${pc.cell[1]}`;
          const k = stack.get(key) ?? 0; stack.set(key, k + 1);
          const movable = canAct && pc.p === s.turn && s.dice != null && moves.includes(pc.i);
          const off = pc.pos >= 0 && pc.pos !== 56 ? k * 1.2 : 0;
          return (
            <motion.button key={`${pc.p}-${pc.i}`} disabled={!movable} onClick={() => doMove(pc.i)} initial={false}
              animate={{ left: `${(pc.cell[1] + 0.5) * C + off}%`, top: `${(pc.cell[0] + 0.5) * C - off}%`, scale: movable ? [1, 1.18, 1] : pc.pos === 56 ? 0.7 : 1 }}
              transition={{ left: { type: 'spring', stiffness: 260, damping: 22 }, top: { type: 'spring', stiffness: 260, damping: 22 }, scale: movable ? { repeat: Infinity, duration: 0.9 } : { duration: 0.2 } }}
              className="absolute z-10 grid -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full" style={{ width: `${C * 0.86}%`, height: `${C * 0.86}%`, background: `radial-gradient(circle at 35% 30%, #fff8, ${HEX[pc.color]} 45%, ${HEX[pc.color]})`, boxShadow: movable ? `0 0 0 3px #fff, 0 0 0 5px ${HEX[pc.color]}, 0 4px 10px rgba(0,0,0,.4)` : '0 2px 0 rgba(0,0,0,.25), 0 3px 6px rgba(0,0,0,.3)', border: '2px solid #fff' }} />
          );
        })}
      </div>
      <div className="mt-6 flex flex-col items-center gap-2 pb-6">
        {!finished(s) && <Dice value={s.dice} rolling={rolling} enabled={canAct && s.dice == null && !rolling} onRoll={() => doRoll()} color={color} />}
      </div>
      {finished(s) && <EndCard title={`${s.players[s.winner ?? 0].name} venceu! 🎉`} sub={s.rank.length > 1 ? `Ordem: ${s.rank.map((r) => s.players[r].name).join(' → ')}` : undefined} onExit={onExit} />}
      {!finished(s) && <button onClick={onExit} className="mx-auto block text-[13px] muted">Voltar ao menu</button>}
    </div>
  );
}
