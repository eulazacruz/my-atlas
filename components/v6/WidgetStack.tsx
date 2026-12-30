'use client';
/* Pilha de widgets no Início (estilo HyperOS): cartões de vidro empilhados; deslize para cima/baixo para trocar. */
import { AnimatePresence, motion } from 'framer-motion';
import { useMemo, useRef, useState } from 'react';
import { useAtlas } from '@/components/providers/AtlasProvider';
import { useUI } from '@/components/providers/UIProvider';
import { HABITS, MOODS, WATER_GOAL } from '@/lib/constants';
import { WORLDS } from '@/lib/quest';
import { cn, hhmm, vibrate, ymd } from '@/lib/utils';
import { useQuest } from './Quest';

const brl = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });

type Card = { id: string; tint: [string, string]; body: React.ReactNode; open: () => void };

function Glassy({ tint, children }: { tint: [string, string]; children: React.ReactNode }) {
  return (
    <div className="relative h-full overflow-hidden rounded-[28px] border border-white/40 p-4 text-white shadow-[0_10px_30px_rgba(0,0,0,0.18),inset_0_1px_0_rgba(255,255,255,0.55)] backdrop-blur-xl dark:border-white/15"
      style={{ background: `linear-gradient(140deg, ${tint[0]}cc, ${tint[1]}b3)` }}>
      <div className="pointer-events-none absolute -left-16 -top-24 h-56 w-72 rotate-[-18deg] rounded-full" style={{ background: 'radial-gradient(closest-side, rgba(255,255,255,0.3), rgba(255,255,255,0))' }} />
      <div className="relative h-full">{children}</div>
    </div>
  );
}

export function WidgetStack() {
  const { me, rows, todayHabit } = useAtlas();
  const { navigate } = useUI();
  const { mine } = useQuest();
  const [top, setTop] = useState(0);
  const dragging = useRef(false);

  const cards = useMemo<Card[]>(() => {
    if (!me) return [];
    const h = todayHabit(me.id);
    const done = HABITS.filter((x) => h[x.key]).length;
    const moodToday = rows('mood_logs').some((m) => m.profileId === me.id && ymd(new Date(m.createdAt)) === ymd());
    const now = new Date().toISOString();
    const next = rows('events').filter((e) => e.startsAt >= now).sort((a, b) => a.startsAt.localeCompare(b.startsAt))[0];
    const tasks = rows('tasks').filter((t) => !t.done && t.dueDate && t.dueDate <= ymd() && (!t.assignee || t.assignee === me.id)).length;
    const month = ymd().slice(0, 7);
    const tx = rows('transactions').filter((t) => t.occurredOn.startsWith(month));
    const bal = tx.reduce((s, t) => s + (t.type === 'income' ? t.amount : -t.amount), 0);
    const spent = tx.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0);
    const out: Card[] = [
      {
        id: 'mood', tint: ['#34d399', '#0f766e'], open: () => navigate('couple'),
        body: (
          <>
            <p className="text-[11px] font-bold uppercase tracking-wider opacity-80">Humor e hábitos</p>
            <div className="mt-2 flex items-center gap-3">
              <span className="text-[40px] leading-none">{MOODS[me.mood]?.emoji ?? '🙂'}</span>
              <div><p className="text-[18px] font-bold">{moodToday ? MOODS[me.mood]?.label : 'Como você está?'}</p><p className="text-[12.5px] opacity-85">{moodToday ? 'Humor registrado hoje ✓' : 'Toque para registrar'}</p></div>
            </div>
            <div className="mt-3 flex gap-1.5">{HABITS.map((x) => <span key={x.key} className={cn('grid h-8 flex-1 place-items-center rounded-xl text-[16px]', h[x.key] ? 'bg-white/35' : 'bg-black/15 opacity-60')}>{x.emoji}</span>)}</div>
            <p className="mt-2 text-[12px] opacity-85">{done}/{HABITS.length} hábitos · 💧 {(h.waterMl / 1000).toFixed(1)}L de {(WATER_GOAL / 1000).toFixed(1)}L</p>
          </>
        ),
      },
      ...(mine ? [{
        id: 'quest', tint: [WORLDS[mine.world].from, WORLDS[mine.world].to] as [string, string], open: () => navigate('tool', 'conquistas'),
        body: (
          <>
            <p className="text-[11px] font-bold uppercase tracking-wider opacity-80">Conquistas</p>
            <p className="mt-1.5 text-[22px] font-bold">{WORLDS[mine.world].emoji} Mundo {mine.world + 1}-{mine.inWorld}</p>
            <p className="text-[12.5px] opacity-85">{WORLDS[mine.world].name}</p>
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-white/25"><div className="h-full rounded-full bg-white" style={{ width: `${Math.min(100, (mine.into / mine.need) * 100)}%` }} /></div>
            <p className="mt-1.5 text-[12px] opacity-85">Faltam {mine.need - mine.into} XP · ⭐ {mine.badges.filter((b) => b.done).length} medalhas</p>
          </>
        ),
      }] : []),
      {
        id: 'agenda', tint: ['#60a5fa', '#4338ca'], open: () => navigate('agenda'),
        body: (
          <>
            <p className="text-[11px] font-bold uppercase tracking-wider opacity-80">Agenda</p>
            {next ? (
              <>
                <p className="mt-2 text-[12.5px] opacity-85">{ymd(new Date(next.startsAt)) === ymd() ? 'Hoje' : new Date(next.startsAt).toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: 'short' })}{next.allDay ? '' : ` · ${hhmm(next.startsAt)}`}</p>
                <p className="line-clamp-2 text-[19px] font-bold leading-tight">{next.title}</p>
              </>
            ) : <p className="mt-2 text-[18px] font-bold">Nada marcado por enquanto</p>}
            <p className="mt-3 text-[12.5px] opacity-85">{tasks ? `✅ ${tasks} ${tasks === 1 ? 'tarefa' : 'tarefas'} para hoje` : '✅ Nenhuma tarefa pendente'}</p>
          </>
        ),
      },
      {
        id: 'money', tint: ['#fbbf24', '#c2410c'], open: () => navigate('finance'),
        body: (
          <>
            <p className="text-[11px] font-bold uppercase tracking-wider opacity-80">Finanças do mês</p>
            <p className="mt-2 text-[12.5px] opacity-85">Saldo</p>
            <p className="text-[26px] font-bold leading-tight">{brl(bal)}</p>
            <p className="mt-2 text-[12.5px] opacity-85">Gasto até agora: {brl(spent)}</p>
          </>
        ),
      },
    ];
    return out;
  }, [me, rows, todayHabit, mine, navigate]);

  if (!cards.length) return null;
  const n = cards.length;
  const go = (d: number) => { vibrate(6); setTop((t) => (t + d + n) % n); };
  /* arrasto com eventos de ponteiro simples (o "drag" do framer media a página a cada atualização) */
  const drag = useRef<{ y0: number; t0: number; id: number; dy: number } | null>(null);
  const card = useRef<HTMLDivElement | null>(null);
  const setY = (dy: number, anim = false) => {
    const el = card.current;
    if (!el) return;
    el.style.transition = anim ? 'transform 0.35s cubic-bezier(0.32,1.2,0.5,1)' : 'none';
    el.style.transform = dy ? `translate3d(0, ${dy}px, 0)` : '';
  };
  const onDown = (e: React.PointerEvent) => {
    drag.current = { y0: e.clientY, t0: performance.now(), id: e.pointerId, dy: 0 };
    try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); } catch { /* noop */ }
  };
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const raw = e.clientY - d.y0;
    d.dy = raw;
    if (Math.abs(raw) > 6) dragging.current = true;
    setY(raw * 0.5); // mesma "elasticidade" de antes
  };
  const onUp = (e: React.PointerEvent, open: () => void) => {
    const d = drag.current;
    drag.current = null;
    if (!d || d.id !== e.pointerId) return;
    const v = (d.dy / Math.max(1, performance.now() - d.t0)) * 1000;
    setY(0, true);
    if (!dragging.current) { open(); return; }
    setTimeout(() => { dragging.current = false; }, 80);
    if (d.dy < -40 || v < -400) go(1);
    else if (d.dy > 40 || v > 400) go(-1);
  };

  return (
    <div className="relative mb-7 flex items-stretch gap-2">
      <div className="relative h-[196px] flex-1">
        <AnimatePresence initial={false}>
          {[2, 1, 0].map((depth) => {
            const c = cards[(top + depth) % n];
            if (depth >= n) return null;
            return (
              <motion.div
                key={c.id}
                className="absolute inset-x-0 top-0 h-[178px]"
                style={{ zIndex: 10 - depth, touchAction: depth === 0 ? 'none' : undefined }}
                initial={{ opacity: 0, y: 30, scale: 0.9 }}
                animate={{ opacity: depth === 0 ? 1 : 0.75 - depth * 0.2, y: depth * 9, scale: 1 - depth * 0.05 }}
                exit={{ opacity: 0, y: -40, scale: 1.02 }}
                transition={{ type: 'spring', stiffness: 420, damping: 34 }}
              >
                <div
                  ref={depth === 0 ? card : undefined}
                  className="h-full"
                  onPointerDown={depth === 0 ? onDown : undefined}
                  onPointerMove={depth === 0 ? onMove : undefined}
                  onPointerUp={depth === 0 ? (e) => onUp(e, c.open) : undefined}
                  onPointerCancel={depth === 0 ? () => { drag.current = null; dragging.current = false; setY(0, true); } : undefined}
                >
                  <Glassy tint={c.tint}>{c.body}</Glassy>
                </div>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
      <div className="flex flex-col items-center justify-center gap-1.5 pb-4">
        {cards.map((c, i) => <button key={c.id} aria-label={`Widget ${i + 1}`} onClick={() => setTop(i)} className={cn('w-1.5 rounded-full transition-all', i === top ? 'h-4 bg-black/60 dark:bg-white/80' : 'h-1.5 bg-black/20 dark:bg-white/25')} />)}
      </div>
    </div>
  );
}
