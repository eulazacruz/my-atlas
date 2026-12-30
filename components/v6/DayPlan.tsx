'use client';
/* "Seu dia": tudo o que vale registrar todo dia, num lugar só. Abre sozinho na primeira vez que o app é aberto
   depois da virada do dia; dá para fazer uma parte e deixar o resto — ele volta pedindo só o que falta. */
import { AnimatePresence, motion } from 'framer-motion';
import { Check, ChevronRight, Settings2, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useAtlas } from '@/components/providers/AtlasProvider';
import { useUI } from '@/components/providers/UIProvider';
import { useEntries, useEntriesStable, useEntryActions } from '@/components/ui/Collection';
import { CONTEXT_STATUS, MOOD_ORDER, MOODS, WATER_GOAL } from '@/lib/constants';
import { DEFAULT_RESET_HOUR, lastReset, periodKey } from '@/lib/daily';
import { celebrate, playSound } from '@/lib/fx';
import { haptic } from '@/lib/native';
import type { Mood } from '@/lib/types';
import { cn, uid, ymd } from '@/lib/utils';

export type DayItemId = 'humor' | 'status' | 'agua' | 'biblia' | 'oracao' | 'treino' | 'alimentacao' | 'leitura' | 'sono' | 'gastos' | 'casal' | 'tarefas' | 'gratidao';
export const DAY_ITEMS: { id: DayItemId; label: string; emoji: string; hint: string }[] = [
  { id: 'humor', label: 'Humor e bateria', emoji: '🙂', hint: 'Como você está hoje' },
  { id: 'status', label: 'Status', emoji: '📍', hint: 'Onde você está agora' },
  { id: 'agua', label: 'Água', emoji: '💧', hint: `Meta de ${WATER_GOAL / 1000}L` },
  { id: 'biblia', label: 'Leitura bíblica', emoji: '📖', hint: 'O capítulo do dia' },
  { id: 'oracao', label: 'Oração / devocional', emoji: '🙏', hint: 'Tempo com Deus' },
  { id: 'treino', label: 'Treino', emoji: '🏋️', hint: 'Mexeu o corpo hoje?' },
  { id: 'alimentacao', label: 'Alimentação limpa', emoji: '🥗', hint: 'Comeu bem hoje?' },
  { id: 'leitura', label: 'Leitura de livro', emoji: '📚', hint: 'Algumas páginas' },
  { id: 'sono', label: 'Sono', emoji: '😴', hint: 'Que horas dormiu e acordou' },
  { id: 'gastos', label: 'Gastos do dia', emoji: '💸', hint: 'Registre ou confirme que não gastou' },
  { id: 'casal', label: 'Check-in do casal', emoji: '💞', hint: '5 minutos a dois' },
  { id: 'tarefas', label: 'Tarefas de hoje', emoji: '✅', hint: 'O que vence hoje' },
  { id: 'gratidao', label: 'Gratidão', emoji: '✨', hint: 'Uma coisa boa de hoje' },
];
const DEFAULT_ON: DayItemId[] = ['humor', 'agua', 'biblia', 'oracao', 'treino', 'sono', 'gastos', 'casal', 'tarefas'];
const CFG_KEY = 'my-atlas:dayplan';
interface DayCfg { on: boolean; items: DayItemId[]; auto: boolean }
export const readDayCfg = (): DayCfg => { try { return { on: true, items: DEFAULT_ON, auto: true, ...JSON.parse(localStorage.getItem(CFG_KEY) || '{}') }; } catch { return { on: true, items: DEFAULT_ON, auto: true }; } };
const writeDayCfg = (c: DayCfg) => { try { localStorage.setItem(CFG_KEY, JSON.stringify(c)); } catch { /* noop */ } window.dispatchEvent(new Event('atlas:dayplan')); };

/** Situação de cada item hoje (respeitando a hora de virada do casal). */
export function useDayStatus() {
  const { me, rows, couple, todayHabit } = useAtlas();
  const hour = couple?.dayResetHour ?? DEFAULT_RESET_HOUR;
  const since = lastReset(hour);
  const dayEntries = useEntriesStable('day_item');
  const qchecks = useEntriesStable('qcheck');
  const gratitude = useEntriesStable('gratitude');
  const [cfg, setCfg] = useState<DayCfg>(readDayCfg);
  useEffect(() => { const on = () => setCfg(readDayCfg()); window.addEventListener('atlas:dayplan', on); return () => window.removeEventListener('atlas:dayplan', on); }, []);
  const status = useMemo(() => {
    const s: Partial<Record<DayItemId, boolean>> = {};
    if (!me) return s;
    const after = (iso?: string | null) => !!iso && new Date(iso) >= since;
    const h = todayHabit(me.id);
    const marked = (id: string) => dayEntries.some((e) => e.createdBy === me.id && e.title === id && e.date === periodKey(hour));
    s.humor = !me.moodStale;
    s.status = !!me.contextStatus;
    s.agua = h.waterMl >= WATER_GOAL;
    s.biblia = rows('bible_reads').some((r) => r.profileId === me.id && after(r.readAt)) || marked('biblia');
    s.oracao = h.devotional;
    s.treino = h.workout || marked('treino');
    s.alimentacao = h.cleanDiet;
    s.leitura = h.reading;
    s.sono = rows('sleep_logs').some((l) => l.profileId === me.id && after(l.wokeAt)) || marked('sono');
    s.gastos = rows('transactions').some((t) => t.createdBy === me.id && after(t.createdAt)) || marked('gastos');
    s.casal = qchecks.some((e) => e.createdBy === me.id && after(e.createdAt)) || marked('casal');
    s.tarefas = !rows('tasks').some((t) => !t.done && (t.assignee === me.id || (t.assignee === null && t.createdBy === me.id)) && t.dueDate && t.dueDate <= ymd()) || marked('tarefas');
    s.gratidao = gratitude.some((e) => e.createdBy === me.id && after(e.createdAt)) || marked('gratidao');
    return s;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [me, rows, todayHabit, dayEntries, qchecks, gratitude, since.getTime(), hour]);
  const items = DAY_ITEMS.filter((i) => cfg.items.includes(i.id));
  const done = items.filter((i) => status[i.id]).length;
  return { cfg, setCfg: (c: DayCfg) => { writeDayCfg(c); setCfg(c); }, items, status, done, total: items.length, hour };
}

/* ───── abre sozinho uma vez por dia ───── */
export function DayPlanHost() {
  const { me } = useAtlas();
  const st = useDayStatus();
  const [open, setOpen] = useState(false);
  const check = useCallback(() => {
    if (!me || !st.cfg.on || !st.cfg.auto || st.done >= st.total) return;
    const k = `my-atlas:dayplan-shown:${periodKey(st.hour)}`;
    // depois da primeira vez, volta a abrir quando o app é reaberto e ainda falta algo (no máx. a cada 3 h)
    const last = Number(localStorage.getItem(k) || 0);
    if (last && Date.now() - last < 3 * 3600_000) return;
    localStorage.setItem(k, String(Date.now()));
    setOpen(true);
  }, [me, st.cfg.on, st.cfg.auto, st.done, st.total, st.hour]);
  useEffect(() => {
    const t = setTimeout(check, 3500);
    const vis = () => document.visibilityState === 'visible' && setTimeout(check, 1500);
    document.addEventListener('visibilitychange', vis);
    const ev = () => setOpen(true);
    window.addEventListener('atlas:open-day', ev);
    return () => { clearTimeout(t); document.removeEventListener('visibilitychange', vis); window.removeEventListener('atlas:open-day', ev); };
  }, [check]);
  if (typeof document === 'undefined') return null;
  return createPortal(<AnimatePresence>{open && <DaySheet onClose={() => setOpen(false)} />}</AnimatePresence>, document.body);
}
export const openDayPlan = () => window.dispatchEvent(new Event('atlas:open-day'));

/* ───── cartão para a tela inicial ───── */
export function DayPlanCard() {
  const st = useDayStatus();
  if (!st.cfg.on || st.total === 0) return null;
  const pct = st.done / st.total;
  return (
    <motion.button whileTap={{ scale: 0.98 }} onClick={openDayPlan} className="glass flex w-full items-center gap-3 p-3.5 text-left">
      <div className="relative grid h-12 w-12 shrink-0 place-items-center">
        <svg viewBox="0 0 36 36" className="absolute inset-0 -rotate-90"><circle cx="18" cy="18" r="15.5" fill="none" stroke="currentColor" strokeOpacity={0.12} strokeWidth="3.5" /><circle cx="18" cy="18" r="15.5" fill="none" stroke="#10B981" strokeWidth="3.5" strokeLinecap="round" strokeDasharray={`${pct * 97.4} 97.4`} /></svg>
        <span className="text-[13px] font-bold tabular-nums">{st.done}/{st.total}</span>
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-[15.5px] font-bold">Seu dia</p>
        <p className="truncate text-[12.5px] muted">{st.done >= st.total ? 'Tudo registrado hoje 🎉' : `Falta: ${st.items.filter((i) => !st.status[i.id]).map((i) => i.label.split(' ')[0].toLowerCase()).slice(0, 4).join(', ')}`}</p>
      </div>
      <ChevronRight size={18} className="opacity-40" />
    </motion.button>
  );
}

/* ───── a folha com os itens ───── */
function DaySheet({ onClose }: { onClose: () => void }) {
  const st = useDayStatus();
  const [cfgOpen, setCfgOpen] = useState(false);
  const [openId, setOpenId] = useState<DayItemId | null>(null);
  const pending = st.items.filter((i) => !st.status[i.id]);
  const doneItems = st.items.filter((i) => st.status[i.id]);
  useEffect(() => { if (!openId && pending[0]) setOpenId(pending[0].id); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (openId && st.status[openId]) { const nxt = pending.find((p) => p.id !== openId); setOpenId(nxt?.id ?? null); } }, [st.status]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[95] flex items-end justify-center bg-black/45 backdrop-blur-sm sm:items-center" onClick={onClose}>
      <motion.div initial={{ y: 80 }} animate={{ y: 0 }} exit={{ y: 80 }} transition={{ type: 'spring', damping: 28, stiffness: 300 }} onClick={(e) => e.stopPropagation()} className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-t-[28px] bg-[var(--bg,white)] p-5 pb-8 sm:rounded-[28px]">
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <p className="text-[12px] font-bold uppercase tracking-widest opacity-50">{new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })}</p>
            <p className="text-[26px] font-bold leading-tight tracking-tight">Seu dia</p>
            <p className="text-[13px] muted">{st.done >= st.total ? 'Tudo registrado. Orgulho! 🎉' : `${st.done} de ${st.total} feitos · faça o que der agora, o resto fica para depois`}</p>
          </div>
          <button onClick={() => setCfgOpen(!cfgOpen)} className="grid h-10 w-10 place-items-center rounded-full bg-black/[0.05] dark:bg-white/[0.08] vv-chip" aria-label="Escolher itens"><Settings2 size={17} /></button>
          <button onClick={onClose} className="grid h-10 w-10 place-items-center rounded-full bg-black/[0.05] dark:bg-white/[0.08] vv-chip" aria-label="Fechar"><X size={17} /></button>
        </div>
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-black/[0.06] dark:bg-white/[0.08]"><motion.div className="h-full rounded-full bg-emerald-500" animate={{ width: `${(st.done / Math.max(1, st.total)) * 100}%` }} /></div>
        {cfgOpen ? <DayConfig onDone={() => setCfgOpen(false)} /> : (
          <div className="mt-4 space-y-2">
            {pending.map((i) => <Item key={i.id} id={i.id} open={openId === i.id} onToggle={() => setOpenId(openId === i.id ? null : i.id)} done={false} onClose={onClose} />)}
            {doneItems.length > 0 && <p className="pt-2 text-[11.5px] font-bold uppercase tracking-wider opacity-45">Feito hoje</p>}
            {doneItems.map((i) => <Item key={i.id} id={i.id} open={false} onToggle={() => undefined} done onClose={onClose} />)}
            <button onClick={onClose} className="mt-3 w-full rounded-full bg-black py-3 text-[15px] font-bold text-white dark:bg-white dark:text-black">{st.done >= st.total ? 'Fechar' : 'Deixar o resto para depois'}</button>
          </div>
        )}
      </motion.div>
    </motion.div>
  );
}

function DayConfig({ onDone }: { onDone: () => void }) {
  const st = useDayStatus();
  const c = st.cfg;
  const toggle = (id: DayItemId) => st.setCfg({ ...c, items: c.items.includes(id) ? c.items.filter((x) => x !== id) : [...c.items, id] });
  return (
    <div className="mt-4 space-y-1.5">
      <p className="text-[13px] muted">Escolha o que entra no seu dia. A lista zera às {st.hour}h (muda em Ajustes › Virada do dia).</p>
      {DAY_ITEMS.map((i) => (
        <button key={i.id} onClick={() => toggle(i.id)} className="flex w-full items-center gap-3 rounded-2xl bg-black/[0.035] px-3 py-2.5 text-left dark:bg-white/[0.05]">
          <span className="text-[20px]">{i.emoji}</span><span className="min-w-0 flex-1"><span className="block text-[14.5px] font-semibold">{i.label}</span><span className="block text-[12px] muted">{i.hint}</span></span>
          <span className={cn('grid h-6 w-6 place-items-center rounded-full', c.items.includes(i.id) ? 'bg-emerald-500 text-white' : 'ring-1 ring-black/20 dark:ring-white/25')}>{c.items.includes(i.id) && <Check size={14} />}</span>
        </button>
      ))}
      <button onClick={() => st.setCfg({ ...c, auto: !c.auto })} className="flex w-full items-center justify-between rounded-2xl bg-black/[0.035] px-3 py-3 text-left text-[14px] font-semibold dark:bg-white/[0.05]">Abrir sozinho ao entrar no app<span className={cn('rounded-full px-2.5 py-0.5 text-[12px] font-bold', c.auto ? 'bg-emerald-500 text-white' : 'bg-black/10 dark:bg-white/15')}>{c.auto ? 'Sim' : 'Não'}</span></button>
      <button onClick={onDone} className="mt-2 w-full rounded-full bg-black py-3 text-[15px] font-bold text-white dark:bg-white dark:text-black">Pronto</button>
    </div>
  );
}

function Item({ id, open, onToggle, done, onClose }: { id: DayItemId; open: boolean; onToggle: () => void; done: boolean; onClose: () => void }) {
  const it = DAY_ITEMS.find((i) => i.id === id)!;
  return (
    <div className={cn('overflow-hidden rounded-[20px] transition', done ? 'bg-emerald-500/10' : open ? 'bg-black/[0.05] ring-1 ring-black/10 dark:bg-white/[0.07] dark:ring-white/10' : 'bg-black/[0.035] dark:bg-white/[0.05]')}>
      <button onClick={onToggle} className="flex w-full items-center gap-3 px-3.5 py-3 text-left">
        <span className="text-[22px]">{it.emoji}</span>
        <span className="min-w-0 flex-1"><span className={cn('block text-[15px] font-semibold', done && 'opacity-70')}>{it.label}</span>{!done && <span className="block text-[12px] muted">{it.hint}</span>}</span>
        {done ? <span className="grid h-7 w-7 place-items-center rounded-full bg-emerald-500 text-white"><Check size={15} /></span> : <ChevronRight size={17} className={cn('opacity-40 transition', open && 'rotate-90')} />}
      </button>
      <AnimatePresence initial={false}>
        {open && !done && (
          <motion.div initial={{ height: 0 }} animate={{ height: 'auto' }} exit={{ height: 0 }} className="overflow-hidden">
            <div className="px-3.5 pb-3.5"><Action id={id} onClose={onClose} /></div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

const Btn = ({ children, onClick, primary }: { children: React.ReactNode; onClick: () => void; primary?: boolean }) => (
  <button onClick={onClick} className={cn('rounded-full px-4 py-2 text-[13.5px] font-bold', primary ? 'bg-emerald-500 text-white' : 'bg-black/[0.06] dark:bg-white/[0.1]')}>{children}</button>
);

function Action({ id, onClose }: { id: DayItemId; onClose: () => void }) {
  const { me, save, todayHabit, toggleHabit, addWater, setContextStatus, couple } = useAtlas();
  const { navigate, openSheet } = useUI();
  const { put } = useEntryActions();
  const hour = couple?.dayResetHour ?? DEFAULT_RESET_HOUR;
  const [mood, setMood] = useState<Mood | null>(null);
  const [batt, setBatt] = useState(me?.mentalBattery ?? 60);
  const [txt, setTxt] = useState('');
  const [sleepAt, setSleepAt] = useState('23:00');
  const [wakeAt, setWakeAt] = useState('06:30');
  if (!me) return null;
  const ok = (msg: string) => { haptic('success'); playSound('done'); celebrate(msg); };
  const mark = (k: string, extra?: Record<string, unknown>) => { put('day_item', { title: k, date: periodKey(hour), private: true, data: extra ?? {} }); ok('Feito ✅'); };
  const go = (fn: () => void) => { onClose(); setTimeout(fn, 250); };
  switch (id) {
    case 'humor':
      return (
        <div>
          <div className="grid grid-cols-5 gap-1.5">{MOOD_ORDER.map((m) => <button key={m} onClick={() => setMood(m)} className={cn('flex flex-col items-center rounded-2xl py-2', mood === m ? 'bg-emerald-500 text-white' : 'bg-black/[0.05] dark:bg-white/[0.08]')}><span className="text-[24px]">{MOODS[m].emoji}</span><span className="text-[10.5px] font-semibold">{MOODS[m].label}</span></button>)}</div>
          <p className="mt-3 text-[12.5px] font-semibold">Bateria mental: {batt}%</p>
          <input type="range" min={0} max={100} step={5} value={batt} onChange={(e) => setBatt(Number(e.target.value))} className="w-full" />
          <div className="mt-2"><Btn primary onClick={() => { if (!mood) return; const at = new Date().toISOString(); save('profiles', { ...me, mood, mentalBattery: batt, updatedAt: at }); save('mood_logs', { id: uid(), profileId: me.id, mood, mentalBattery: batt, createdAt: at }); ok('Humor registrado 💚'); }}>Salvar</Btn></div>
        </div>
      );
    case 'status':
      return <div className="flex flex-wrap gap-1.5">{CONTEXT_STATUS.map((s) => <Btn key={s.value} onClick={() => setContextStatus(s.value)}>{s.emoji} {s.short}</Btn>)}</div>;
    case 'agua': {
      const ml = todayHabit(me.id).waterMl;
      return (
        <div>
          <div className="h-2.5 overflow-hidden rounded-full bg-sky-500/15"><div className="h-full rounded-full bg-sky-500" style={{ width: `${Math.min(100, (ml / WATER_GOAL) * 100)}%` }} /></div>
          <p className="mt-1 text-[12.5px] muted">{(ml / 1000).toFixed(2).replace('.', ',')}L de {WATER_GOAL / 1000}L</p>
          <div className="mt-2 flex flex-wrap gap-1.5"><Btn primary onClick={() => addWater(250)}>+ 1 copo (250ml)</Btn><Btn onClick={() => addWater(500)}>+ 500ml</Btn><Btn onClick={() => addWater(-250)}>− 250ml</Btn></div>
        </div>
      );
    }
    case 'biblia':
      return <div className="flex flex-wrap gap-1.5"><Btn primary onClick={() => go(() => navigate('bible'))}>Abrir a leitura de hoje</Btn><Btn onClick={() => mark('biblia')}>Já li hoje (fora do app)</Btn></div>;
    case 'oracao':
      return <div className="flex flex-wrap gap-1.5"><Btn primary onClick={() => { toggleHabit('devotional'); ok('Tempo com Deus ✨'); }}>Orei / fiz o devocional</Btn><Btn onClick={() => go(() => navigate('tool', 'acts'))}>Orar agora (guia)</Btn></div>;
    case 'treino':
      return <div className="flex flex-wrap gap-1.5"><Btn primary onClick={() => { toggleHabit('workout'); ok('Treino feito 💪'); }}>Treinei hoje</Btn><Btn onClick={() => mark('treino', { rest: true })}>Hoje é descanso</Btn></div>;
    case 'alimentacao':
      return <div className="flex flex-wrap gap-1.5"><Btn primary onClick={() => { toggleHabit('cleanDiet'); ok('Boa! 🥗'); }}>Comi bem hoje</Btn><Btn onClick={() => go(() => navigate('tool', 'nutrition'))}>Registrar refeições</Btn></div>;
    case 'leitura':
      return <div className="flex flex-wrap gap-1.5"><Btn primary onClick={() => { toggleHabit('reading'); ok('Leitura feita 📚'); }}>Li hoje</Btn><Btn onClick={() => go(() => navigate('tool', 'livros'))}>Abrir meus livros</Btn></div>;
    case 'sono':
      return (
        <div>
          <div className="flex items-center gap-2 text-[13.5px]"><label className="flex items-center gap-1.5">Dormi <input type="time" value={sleepAt} onChange={(e) => setSleepAt(e.target.value)} className="rounded-lg bg-black/[0.06] px-2 py-1 dark:bg-white/[0.1]" /></label><label className="flex items-center gap-1.5">Acordei <input type="time" value={wakeAt} onChange={(e) => setWakeAt(e.target.value)} className="rounded-lg bg-black/[0.06] px-2 py-1 dark:bg-white/[0.1]" /></label></div>
          <div className="mt-2"><Btn primary onClick={() => {
            const w = new Date(); const [wh, wm] = wakeAt.split(':').map(Number); w.setHours(wh, wm, 0, 0);
            const s = new Date(w); const [sh, sm] = sleepAt.split(':').map(Number); s.setHours(sh, sm, 0, 0); if (s >= w) s.setDate(s.getDate() - 1);
            save('sleep_logs', { id: uid(), profileId: me.id, sleptAt: s.toISOString(), wokeAt: w.toISOString(), durationMin: Math.round((w.getTime() - s.getTime()) / 60000), confirmed: true });
            ok('Sono registrado 😴');
          }}>Salvar sono</Btn></div>
        </div>
      );
    case 'gastos':
      return <div className="flex flex-wrap gap-1.5"><Btn primary onClick={() => go(() => openSheet('expense'))}>Registrar um gasto</Btn><Btn onClick={() => mark('gastos', { none: true })}>Não gastei hoje</Btn><Btn onClick={() => mark('gastos')}>Já registrei tudo</Btn></div>;
    case 'casal':
      return <div className="flex flex-wrap gap-1.5"><Btn primary onClick={() => go(() => navigate('tool', 'crescer'))}>Fazer o check-in (Crescer › Casal)</Btn><Btn onClick={() => mark('casal')}>Já conversamos hoje</Btn></div>;
    case 'tarefas':
      return <div className="flex flex-wrap gap-1.5"><Btn primary onClick={() => go(() => navigate('agenda'))}>Ver tarefas de hoje</Btn><Btn onClick={() => mark('tarefas')}>Já vi, deixo para depois</Btn></div>;
    case 'gratidao':
      return (
        <div>
          <input value={txt} onChange={(e) => setTxt(e.target.value)} placeholder="Hoje sou grato por…" className="w-full rounded-2xl bg-black/[0.05] px-3.5 py-3 text-[15px] outline-none dark:bg-white/[0.08]" />
          <div className="mt-2"><Btn primary onClick={() => { if (!txt.trim()) return; put('gratitude', { title: txt.trim(), date: ymd() }); ok('Guardado ✨'); }}>Salvar</Btn></div>
        </div>
      );
  }
}
