'use client';
/* Caminho de conquistas estilo mapa de mundos: cada fase concluída leva para a próxima. */
import { motion } from 'framer-motion';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useAtlas } from '@/components/providers/AtlasProvider';
import { Avatar, Glass, Section } from '@/components/ui/primitives';
import { celebrate } from '@/lib/fx';
import { PHASES_PER_WORLD, pausaReadsLocal, questFor, TOTAL_PHASES, WORLDS, XP_RULES, type Quest } from '@/lib/quest';
import { cn, firstName } from '@/lib/utils';
import { quizScore } from '@/lib/casa';

export function useQuest() {
  const { me, partner, rows } = useAtlas();
  const [pz, setPz] = useState(0);
  const [qz, setQz] = useState(0);
  useEffect(() => {
    const on = () => { setPz(pausaReadsLocal()); setQz(quizScore()); };
    on();
    window.addEventListener('vivalo:pausa', on); window.addEventListener('vivalo:casa', on);
    return () => { window.removeEventListener('vivalo:pausa', on); window.removeEventListener('vivalo:casa', on); };
  }, []);
  return useMemo(() => {
    // vários componentes usam isto ao mesmo tempo: calcula uma vez por mudança de dados
    const key = [rows, me?.id, partner?.id, partner?.pending, pz, qz];
    if (questCache && questCache.key.every((v, i) => v === key[i])) return questCache.val;
    const val = {
      mine: me ? questFor(rows, me.id, pz, qz) : null,
      theirs: partner && !partner.pending ? questFor(rows, partner.id, 0) : null,
    };
    questCache = { key, val };
    return val;
  }, [me, partner, rows, pz, qz]);
}
let questCache: { key: unknown[]; val: { mine: Quest | null; theirs: Quest | null } } | null = null;

/* Comemora quando sobe de fase ou ganha medalha (montado no AppShell). */
export function QuestHost() {
  const { mine } = useQuest();
  useEffect(() => {
    if (!mine) return;
    try {
      const prev = JSON.parse(localStorage.getItem('vivalo:quest-seen') || 'null') as { phase: number; badges: number } | null;
      const badges = mine.badges.filter((b) => b.done).length;
      if (prev && mine.phase > prev.phase) celebrate(`Fase concluída! Agora: ${WORLDS[mine.world].name} ${mine.world + 1}-${mine.inWorld} 🍄`);
      else if (prev && badges > prev.badges) celebrate('Nova medalha desbloqueada ⭐');
      localStorage.setItem('vivalo:quest-seen', JSON.stringify({ phase: mine.phase, badges }));
    } catch { /* noop */ }
  }, [mine]);
  return null;
}

/* Cartão compacto (Início / pilha de widgets). */
export function QuestMini({ q, onOpen }: { q: Quest; onOpen?: () => void }) {
  const w = WORLDS[q.world];
  return (
    <button onClick={onOpen} className="block w-full overflow-hidden rounded-[26px] p-4 text-left text-white" style={{ background: `linear-gradient(135deg, ${w.from}, ${w.to})` }}>
      <p className="text-[11px] font-bold uppercase tracking-wider opacity-80">Caminho de conquistas</p>
      <p className="mt-1 text-[19px] font-bold">{w.emoji} Mundo {q.world + 1}-{q.inWorld}</p>
      <p className="text-[12.5px] opacity-85">{w.name}</p>
      <div className="mt-3 h-2 overflow-hidden rounded-full bg-white/25"><div className="h-full rounded-full bg-white" style={{ width: `${Math.min(100, (q.into / q.need) * 100)}%` }} /></div>
      <p className="mt-1.5 text-[11.5px] opacity-85">{q.need - q.into} XP para a próxima fase · {q.xp} XP no total</p>
    </button>
  );
}

const XS = [18, 64, 30, 76, 46]; // posição (%) de cada fase dentro do mundo: caminho em zigue-zague

function WorldMap({ q, avatar }: { q: Quest; avatar: React.ReactNode }) {
  const cur = useRef<HTMLDivElement>(null);
  useEffect(() => { setTimeout(() => cur.current?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 400); }, []);
  const H = 92; // altura de cada fase
  return (
    <div className="space-y-4">
      {WORLDS.map((w, wi) => {
        const nodes = Array.from({ length: PHASES_PER_WORLD }, (_, i) => wi * PHASES_PER_WORLD + i + 1);
        const locked = wi > q.world;
        const h = H * PHASES_PER_WORLD + 40;
        // pontos do caminho (de baixo para cima, como um mapa que se sobe)
        const pts = nodes.map((_, i) => ({ x: XS[i], y: h - 40 - i * H }));
        const d = pts.map((p, i) => (i === 0 ? `M ${p.x} ${p.y}` : `C ${pts[i - 1].x} ${pts[i - 1].y - H / 2}, ${p.x} ${p.y + H / 2}, ${p.x} ${p.y}`)).join(' ');
        return (
          <div key={w.name} className={cn('relative overflow-hidden rounded-[28px] text-white', locked && 'opacity-55 saturate-50')} style={{ background: `linear-gradient(180deg, ${w.to}, ${w.from})` }}>
            <div className="flex items-center justify-between px-5 pt-4">
              <p className="text-[17px] font-bold">{w.emoji} Mundo {wi + 1}</p>
              <p className="text-[12.5px] font-semibold opacity-85">{w.name}</p>
            </div>
            <div className="relative" style={{ height: h }}>
              <svg className="absolute inset-0 h-full w-full" viewBox={`0 0 100 ${h}`} preserveAspectRatio="none">
                <path d={d} fill="none" stroke="rgba(255,255,255,0.55)" strokeWidth={1.4} strokeDasharray="2 2.5" vectorEffect="non-scaling-stroke" style={{ strokeWidth: 4 }} />
              </svg>
              {nodes.map((n, i) => {
                const done = n <= q.phase;
                const here = n === Math.min(q.phase + 1, TOTAL_PHASES);
                const castle = i === PHASES_PER_WORLD - 1;
                return (
                  <div key={n} ref={here ? cur : undefined} className="absolute -translate-x-1/2 -translate-y-1/2" style={{ left: `${pts[i].x}%`, top: pts[i].y }}>
                    {here && (
                      <motion.div animate={{ y: [0, -6, 0] }} transition={{ repeat: Infinity, duration: 1.4 }} className="absolute -top-12 left-1/2 -translate-x-1/2">{avatar}</motion.div>
                    )}
                    <div className={cn('grid h-14 w-14 place-items-center rounded-full border-4 text-[22px] font-bold shadow-lg',
                      done ? 'border-white bg-yellow-300 text-yellow-900' : here ? 'border-white bg-white/90 text-black' : 'border-white/40 bg-black/25 text-white/70')}>
                      {done ? (castle ? '🏰' : '⭐') : here ? (castle ? '🏰' : `${wi + 1}-${i + 1}`) : castle ? '🏰' : '🔒'}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        );
      }).reverse()}
    </div>
  );
}

export function QuestTool() {
  const { me, partner } = useAtlas();
  const { mine, theirs } = useQuest();
  if (!me || !mine) return null;
  const w = WORLDS[mine.world];
  const rank = [{ p: me, q: mine }, ...(partner && theirs ? [{ p: partner, q: theirs }] : [])].sort((a, b) => b.q.weekXp - a.q.weekXp);
  const maxWeek = Math.max(1, ...rank.map((r) => r.q.weekXp));
  return (
    <>
      <QuestMini q={mine} />
      <div className="mt-3 grid grid-cols-3 gap-2">
        <Glass className="p-3 text-center"><p className="text-[20px] font-bold">{mine.xp}</p><p className="text-[11.5px] muted">XP total</p></Glass>
        <Glass className="p-3 text-center"><p className="text-[20px] font-bold">{mine.phase}/{TOTAL_PHASES}</p><p className="text-[11.5px] muted">fases</p></Glass>
        <Glass className="p-3 text-center"><p className="text-[20px] font-bold">{mine.badges.filter((b) => b.done).length}</p><p className="text-[11.5px] muted">medalhas</p></Glass>
      </div>

      <Section title="Ranking da semana" className="mt-6">
        <Glass className="space-y-3 p-4">
          {rank.map(({ p, q }, i) => (
            <div key={p.id} className="flex items-center gap-3">
              <span className="w-5 text-center text-[16px]">{i === 0 ? '👑' : '🥈'}</span>
              <Avatar profile={p} size={34} />
              <div className="min-w-0 flex-1">
                <div className="flex justify-between text-[13.5px]"><span className="font-semibold">{firstName(p.displayName)}</span><span className="muted">{q.weekXp} XP · {WORLDS[q.world].emoji} {q.world + 1}-{q.inWorld}</span></div>
                <div className="mt-1 h-2 overflow-hidden rounded-full bg-black/[0.07] dark:bg-white/[0.1]"><div className="h-full rounded-full" style={{ width: `${(q.weekXp / maxWeek) * 100}%`, background: WORLDS[q.world].to }} /></div>
              </div>
            </div>
          ))}
          {!theirs && <p className="text-[12.5px] muted">Quando seu amor entrar no app, vocês disputam aqui.</p>}
        </Glass>
      </Section>

      <Section title={`Mapa · você está em ${w.name}`}>
        <WorldMap q={mine} avatar={<div className="rounded-full border-[3px] border-white shadow-lg"><Avatar profile={me} size={38} /></div>} />
      </Section>

      <Section title="Medalhas">
        <div className="grid grid-cols-2 gap-2">
          {mine.badges.map(({ b, v, done }) => (
            <Glass key={b.id} className={cn('p-3.5', !done && 'opacity-70')}>
              <p className={cn('text-[26px]', !done && 'grayscale')}>{b.emoji}</p>
              <p className="mt-1 text-[14px] font-bold leading-tight">{b.title}</p>
              <p className="text-[11.5px] muted">{b.hint}</p>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-black/[0.07] dark:bg-white/[0.1]"><div className={cn('h-full rounded-full', done ? 'bg-yellow-400' : 'bg-emerald-500')} style={{ width: `${(v / b.goal) * 100}%` }} /></div>
              <p className="mt-1 text-[11px] muted">{done ? 'Conquistada ⭐' : `${v}/${b.goal}`}</p>
            </Glass>
          ))}
        </div>
      </Section>

      <Section title="Como ganhar XP">
        <div className="glass overflow-hidden">
          {XP_RULES.map(([e, t, xp]) => (
            <div key={t} className="flex items-center gap-3 border-b px-4 py-2.5 last:border-0 hairline">
              <span className="text-[18px]">{e}</span><span className="flex-1 text-[14px]">{t}</span><span className="text-[13px] font-bold text-emerald-500">+{xp}</span>
            </div>
          ))}
        </div>
        <p className="mt-2 px-1 text-[12px] muted">Os pontos vêm do que você já registra no Vivalo. Cada mundo tem 5 fases e termina num castelo 🏰.</p>
      </Section>
    </>
  );
}
