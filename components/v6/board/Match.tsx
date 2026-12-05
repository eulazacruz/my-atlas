'use client';
/* Estrutura comum dos jogos de tabuleiro: escolher modo, partidas online do casal, placar e prêmio. */
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronRight, Trophy } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAtlas } from '@/components/providers/AtlasProvider';
import { useEntries, useEntryActions } from '@/components/ui/Collection';
import { Glass, Section } from '@/components/ui/primitives';
import { celebrate, playSound } from '@/lib/fx';
import type { Entry } from '@/lib/types';
import { cn, firstName, ymd } from '@/lib/utils';
import { EMERALD } from '../kit';

export type GameId = 'ludo' | 'domino' | 'chess' | 'damas';
export type Mode = 'bot' | 'local' | 'online';
export interface Seat { id: string; name: string; bot?: boolean }
export const GAME_NAME: Record<GameId, string> = { ludo: 'Ludo', domino: 'Dominó', chess: 'Xadrez', damas: 'Damas' };

export interface Setup { mode: Mode; level: number; seats: number; prize: string; teams?: 'casal' | 'contra' }
export interface Session<S> {
  game: GameId; mode: Mode; seats: Seat[]; state: S; level: number; prize: string;
  /** índices que este aparelho pode jogar */
  mine: number[];
  entry?: Entry;
}

/** Sincroniza a partida: local fica só na memória; online grava na nuvem e recebe os lances do par. */
export function useSession<S extends object>(init: Session<S>, opts: { turnOf: (s: S) => number; done: (s: S) => boolean; winnerOf: (s: S) => number | null }) {
  const { me } = useAtlas();
  const { put } = useEntryActions();
  const matches = useEntries('match');
  const [sess, setSess] = useState(init);
  const ver = useRef<number>(init.entry?.data.ver ?? 0);
  const saved = useRef(false);
  const live = init.entry ? matches.find((m) => m.id === init.entry!.id) : undefined;
  // lance do par chegou
  useEffect(() => {
    if (!live) return;
    const v = live.data.ver ?? 0;
    if (v > ver.current) { ver.current = v; setSess((x) => ({ ...x, state: live.data.state as S, entry: live })); playSound('pop'); }
  }, [live]);
  const update = useCallback((state: S, by?: number) => {
    setSess((x) => {
      const next = { ...x, state };
      if (x.mode === 'online' && x.entry) {
        ver.current += 1;
        const t = opts.turnOf(state);
        const seat = x.seats[t];
        const done = opts.done(state);
        const w = opts.winnerOf(state);
        put('match', { done, data: { state, ver: ver.current, turnId: done ? null : seat?.bot ? 'bot' : seat?.id, lastBy: by != null ? x.seats[by]?.id ?? me?.id : me?.id, status: done ? 'done' : 'playing', winnerId: w != null ? x.seats[w]?.id ?? null : null, updatedAt: new Date().toISOString() } }, x.entry);
      }
      return next;
    });
  }, [put, me, opts]);
  // fim de jogo: placar
  useEffect(() => {
    if (saved.current || !opts.done(sess.state)) return;
    saved.current = true;
    const w = opts.winnerOf(sess.state);
    const seat = w != null ? sess.seats[w] : undefined;
    const iWon = w != null && sess.mine.includes(w) && sess.mode !== 'local';
    if (seat && !seat.bot && (sess.mode !== 'online' || seat.id === me?.id)) put('game', { title: sess.game, date: ymd(), data: { game: sess.game, score: 1, win: true, mode: sess.mode, prize: sess.prize || undefined } });
    if (iWon || (sess.mode === 'local' && seat && !seat.bot)) { playSound('celebrate'); celebrate(`${seat?.name ?? 'Você'} venceu! 🏆`); }
    else if (seat?.bot) playSound('pop');
  }, [sess]); // eslint-disable-line react-hooks/exhaustive-deps
  return { sess, update };
}

/** Quem roda as jogadas do computador: no online, quem fez o último lance humano. */
export function useBotDriver(sess: Session<object>, turn: number, isDone: boolean) {
  const { me } = useAtlas();
  const seat = sess.seats[turn];
  if (!seat?.bot || isDone) return false;
  if (sess.mode !== 'online') return true;
  return (sess.entry?.data.lastBy ?? sess.entry?.createdBy) === me?.id;
}

/* ───── tela inicial de cada jogo ───── */
export function Lobby({ game, emoji, onStart, onResume, options }: { game: GameId; emoji: string; onStart: (s: Setup) => void; onResume: (e: Entry) => void; options: { seats?: number[]; levels?: string[]; teams?: boolean } }) {
  const { me, partner } = useAtlas();
  const { put } = useEntryActions();
  const all = useEntries('match').filter((m) => m.data.game === game);
  const games = useEntries('game').filter((g) => g.data.game === game && g.data.win);
  const hasPartner = !!partner && !partner.pending;
  const [mode, setMode] = useState<Mode>(hasPartner ? 'online' : 'bot');
  const [level, setLevel] = useState(2);
  const [seats, setSeats] = useState(options.seats?.[0] ?? 2);
  const [teams, setTeams] = useState<'casal' | 'contra'>('casal');
  const [prize, setPrize] = useState('');
  const open = all.filter((m) => m.data.status !== 'done').sort((a, b) => (b.data.updatedAt ?? '').localeCompare(a.data.updatedAt ?? ''));
  const myWins = games.filter((g) => g.createdBy === me?.id).length;
  const theirWins = games.filter((g) => g.createdBy === partner?.id).length;
  return (
    <div>
      <Glass className="relative mb-4 overflow-hidden p-5 text-center">
        <motion.p initial={{ scale: 0.6, rotate: -10 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 260, damping: 14 }} className="text-[56px]">{emoji}</motion.p>
        <p className="text-[22px] font-bold tracking-tight">{GAME_NAME[game]}</p>
        {hasPartner && <p className="mt-1 flex items-center justify-center gap-2 text-[13px] muted"><Trophy size={14} /> Você {myWins} × {theirWins} {firstName(partner!.displayName)}</p>}
      </Glass>

      {open.length > 0 && (
        <Section title="Partidas em andamento">
          <div className="space-y-2">
            {open.map((m) => {
              const mine = m.data.turnId === me?.id;
              return (
                <button key={m.id} onClick={() => onResume(m)} className="glass flex w-full items-center gap-3 p-3.5 text-left">
                  <span className="text-[24px]">{emoji}</span>
                  <span className="min-w-0 flex-1"><span className="block text-[15px] font-semibold">{mine ? 'Sua vez! 🎯' : `Vez de ${firstName(partner?.displayName ?? '')}`}</span><span className="block truncate text-[12px] muted">{m.data.prize ? `Valendo: ${m.data.prize}` : 'Online'} · {new Date(m.data.updatedAt ?? m.createdAt ?? '').toLocaleString('pt-BR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}</span></span>
                  {mine && <span className="h-2.5 w-2.5 rounded-full" style={{ background: EMERALD }} />}
                  <ChevronRight size={17} className="muted" />
                </button>
              );
            })}
          </div>
        </Section>
      )}

      <Section title="Nova partida">
        <div className="mb-3 grid grid-cols-3 gap-2">
          {([['online', '💞', 'Online', hasPartner], ['bot', '🤖', 'Computador', true], ['local', '📱', 'Mesmo celular', true]] as const).filter((x) => x[3]).map(([k, e, l]) => (
            <button key={k} onClick={() => setMode(k)} className={cn('flex flex-col items-center gap-1 rounded-[18px] py-3 text-[12.5px] font-semibold transition', mode === k ? 'bg-black text-white dark:bg-white dark:text-black' : 'glass-thin')}><span className="text-[22px]">{e}</span>{l}</button>
          ))}
        </div>
        {options.seats && options.seats.length > 1 && (
          <Opt label="Jogadores">{options.seats.map((n) => <Pill key={n} on={seats === n} onClick={() => setSeats(n)}>{n}</Pill>)}</Opt>
        )}
        {options.teams && seats === 4 && mode !== 'bot' && (
          <Opt label="Duplas">{([['casal', 'Nós dois juntos'], ['contra', 'Um contra o outro']] as const).map(([k, l]) => <Pill key={k} on={teams === k} onClick={() => setTeams(k)}>{l}</Pill>)}</Opt>
        )}
        {options.levels && (mode === 'bot' || seats > 2) && (
          <Opt label="Computador">{options.levels.map((l, i) => <Pill key={l} on={level === i + 1} onClick={() => setLevel(i + 1)}>{l}</Pill>)}</Opt>
        )}
        {mode !== 'bot' && <input value={prize} onChange={(e) => setPrize(e.target.value)} placeholder="Valendo… (opcional, ex.: quem perder lava a louça)" className="input mb-3 text-[14px]" />}
        <motion.button whileTap={{ scale: 0.97 }} onClick={() => onStart({ mode, level, seats, prize: prize.trim(), teams })} className="h-14 w-full rounded-full text-[16px] font-bold text-black" style={{ background: EMERALD }}>Jogar</motion.button>
      </Section>
      {all.filter((m) => m.data.status === 'done').length > 0 && <p className="text-center text-[12px] muted">{all.filter((m) => m.data.status === 'done').length} partidas online jogadas</p>}
      <span className="hidden">{String(!!put)}</span>
    </div>
  );
}
const Opt = ({ label, children }: { label: string; children: React.ReactNode }) => <div className="mb-3 flex items-center justify-between gap-3"><span className="text-[13.5px] font-medium muted">{label}</span><div className="flex flex-wrap justify-end gap-1.5">{children}</div></div>;
const Pill = ({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) => <button onClick={onClick} className={cn('h-9 rounded-full px-3.5 text-[13px] font-semibold transition', on ? 'bg-black text-white dark:bg-white dark:text-black' : 'glass-thin')}>{children}</button>;

/** Cria a partida online no banco (o par recebe o desafio). */
export function useCreateOnline() {
  const { put } = useEntryActions();
  const { partner } = useAtlas();
  return useCallback((game: GameId, seats: Seat[], state: object, prize: string, turn: number) => {
    const seat = seats[turn];
    return put('match', { title: GAME_NAME[game], data: { game, seats, state, prize: prize || null, ver: 1, turnId: seat?.bot ? 'bot' : seat?.id, status: 'playing', opponent: partner?.id, updatedAt: new Date().toISOString() } });
  }, [put, partner]);
}

/* ───── pedaços visuais em comum ───── */
export function TurnBar({ seats, turn, colors, mine, note, prize }: { seats: Seat[]; turn: number; colors?: string[]; mine: number[]; note?: string; prize?: string }) {
  return (
    <div className="mb-3">
      <div className="flex items-center justify-center gap-1.5">
        {seats.map((s, i) => (
          <motion.div key={i} animate={{ scale: i === turn ? 1.06 : 1, opacity: i === turn ? 1 : 0.5 }} className={cn('flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1.5 text-[12px] font-semibold', i === turn ? 'glass' : '')}>
            {colors && <span className="h-2.5 w-2.5 rounded-full" style={{ background: colors[i] }} />}
            {s.bot ? '🤖 ' : ''}{mine.includes(i) && !s.bot && seats.filter((x) => !x.bot).length > 1 && mine.length === 1 ? 'Você' : s.name}
          </motion.div>
        ))}
      </div>
      <AnimatePresence mode="wait">{note && <motion.p key={note} initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="mt-1.5 text-center text-[12.5px] muted">{note}</motion.p>}</AnimatePresence>
      {prize && <p className="mt-1 text-center text-[12px] font-medium" style={{ color: EMERALD }}>🎁 Valendo: {prize}</p>}
    </div>
  );
}

export function EndCard({ title, sub, onAgain, onExit }: { title: string; sub?: string; onAgain?: () => void; onExit: () => void }) {
  return (
    <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} className="glass mt-4 p-5 text-center">
      <p className="text-[44px]">🏆</p>
      <p className="text-[20px] font-bold tracking-tight">{title}</p>
      {sub && <p className="mt-1 text-[13.5px] muted">{sub}</p>}
      <div className="mt-4 flex gap-2">
        <button onClick={onExit} className="glass-thin h-12 flex-1 rounded-full text-[14px] font-semibold">Sair</button>
        {onAgain && <button onClick={onAgain} className="h-12 flex-1 rounded-full text-[14px] font-bold text-black" style={{ background: EMERALD }}>Jogar de novo</button>}
      </div>
    </motion.div>
  );
}

export const useSeatsFor = () => {
  const { me, partner } = useAtlas();
  return useMemo(() => ({
    me: { id: me?.id ?? 'me', name: firstName(me?.displayName ?? 'Você') },
    partner: { id: partner?.id ?? 'p2', name: firstName(partner?.displayName ?? 'Jogador 2') },
    bot: (n: number) => ({ id: `bot${n}`, name: ['Robô', 'Robô 2', 'Robô 3'][n] ?? 'Robô', bot: true }),
    local: (n: number) => ({ id: `local${n}`, name: `Jogador ${n + 1}` }),
  }), [me, partner]);
};
