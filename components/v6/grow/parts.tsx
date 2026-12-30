'use client';
/* Peças do Crescer: cartões, leitor de lição com quiz, progresso. */
import { motion } from 'framer-motion';
import { Check, ChevronRight } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useAtlas } from '@/components/providers/AtlasProvider';
import { useEntries, useEntryActions } from '@/components/ui/Collection';
import { Button } from '@/components/ui/primitives';
import { celebrate, playSound, vibe } from '@/lib/fx';
import type { Lesson } from '@/lib/grow/lessons';
import { cn, ymd } from '@/lib/utils';
import { EMERALD } from '../kit';

export function Row({ emoji, title, sub, onClick, badge, done }: { emoji: string; title: string; sub?: string; onClick: () => void; badge?: string | number; done?: boolean }) {
  return (
    <motion.button whileTap={{ scale: 0.98 }} onClick={onClick} className="glass flex w-full items-center gap-3 p-3.5 text-left">
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-[15px] bg-black/[0.05] text-[22px] dark:bg-white/[0.07] vv-chip">{emoji}</span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-semibold">{title}</span>
        {sub && <span className="block truncate text-[12.5px] muted">{sub}</span>}
      </span>
      {done && <span className="grid h-6 w-6 place-items-center rounded-full text-white" style={{ background: EMERALD }}><Check size={14} /></span>}
      {badge !== undefined && badge !== 0 && badge !== '' && <span className="grid min-w-6 place-items-center rounded-full px-2 text-[12px] font-bold text-white" style={{ background: EMERALD }}>{badge}</span>}
      <ChevronRight size={17} className="muted" />
    </motion.button>
  );
}

export function Head({ emoji, title, hint }: { emoji: string; title: string; hint?: string }) {
  return (
    <div className="mb-5">
      <p className="text-[40px] leading-none">{emoji}</p>
      <h2 className="mt-2 text-[26px] font-bold leading-tight tracking-tight">{title}</h2>
      {hint && <p className="mt-1 text-[14px] leading-snug muted">{hint}</p>}
    </div>
  );
}

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('glass p-4', className)}>{children}</div>;
}

export function Label({ children }: { children: ReactNode }) {
  return <p className="mb-1.5 text-[12px] font-semibold uppercase tracking-wider muted">{children}</p>;
}

export function Area({ value, onChange, placeholder, rows = 3 }: { value: string; onChange: (v: string) => void; placeholder?: string; rows?: number }) {
  return <textarea rows={rows} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className="w-full resize-none rounded-2xl bg-black/[0.04] p-3.5 text-[15px] leading-snug outline-none placeholder:opacity-50 dark:bg-white/[0.06]" />;
}

/** Progresso das lições (sincronizado, por pessoa). */
export function useLessonDone() {
  const { me } = useAtlas();
  const done = useEntries('grow_done').filter((e) => e.createdBy === me?.id);
  const { put } = useEntryActions();
  const ids = new Set(done.map((e) => e.title));
  return { ids, mark: (id: string) => { if (!ids.has(id)) put('grow_done', { title: id, date: ymd(), private: true }); markDay(); } };
}

/** Dias com prática (sequência). */
export function markDay() {
  try {
    const k = 'my-atlas:grow-days';
    const s = new Set<string>(JSON.parse(localStorage.getItem(k) || '[]'));
    s.add(ymd());
    localStorage.setItem(k, JSON.stringify([...s].slice(-400)));
  } catch { /* noop */ }
}
export function streak(): number {
  try {
    const s = new Set<string>(JSON.parse(localStorage.getItem('my-atlas:grow-days') || '[]'));
    let n = 0; const d = new Date();
    if (!s.has(ymd(d))) d.setDate(d.getDate() - 1);
    while (s.has(ymd(d))) { n++; d.setDate(d.getDate() - 1); }
    return n;
  } catch { return 0; }
}

export function LessonView({ lesson, onDone }: { lesson: Lesson; onDone: () => void }) {
  const { ids, mark } = useLessonDone();
  const [ans, setAns] = useState<Record<number, number>>({});
  const allOk = lesson.quiz.every((_, i) => ans[i] === lesson.quiz[i].a);
  return (
    <div className="pb-8">
      <Head emoji={lesson.emoji} title={lesson.title} hint={`${lesson.min} min${lesson.source ? ` · ${lesson.source}` : ''}`} />
      <div className="space-y-3 text-[15.5px] leading-relaxed">{lesson.idea.map((p, i) => <p key={i}>{p}</p>)}</div>
      <Card className="mt-5"><Label>Exemplo</Label><p className="text-[14.5px] leading-relaxed">{lesson.example}</p></Card>
      <Card className="mt-3"><Label>Na prática</Label><p className="text-[14.5px] leading-relaxed">{lesson.practice}</p></Card>
      <p className="mb-2 mt-7 text-[17px] font-bold">Teste rápido</p>
      <div className="space-y-4">
        {lesson.quiz.map((q, i) => (
          <Card key={i}>
            <p className="text-[15px] font-semibold">{q.q}</p>
            <div className="mt-3 space-y-2">
              {q.options.map((o, k) => {
                const picked = ans[i] === k, answered = ans[i] !== undefined, right = k === q.a;
                return (
                  <button key={k} onClick={() => { setAns({ ...ans, [i]: k }); vibe('tick'); playSound(right ? 'done' : 'pop'); }} className={cn('w-full rounded-2xl px-3.5 py-2.5 text-left text-[14px] font-medium transition', answered && right ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' : picked ? 'bg-red-500/12 text-red-600 dark:text-red-400' : 'bg-black/[0.04] dark:bg-white/[0.06]')}>{o}</button>
                );
              })}
            </div>
            {ans[i] !== undefined && <p className="mt-2 text-[13px] muted">{ans[i] === q.a ? '✅ ' : '💡 '}{q.why}</p>}
          </Card>
        ))}
      </div>
      <Button variant="primary" className="mt-6 w-full" disabled={!allOk && !ids.has(lesson.id)} onClick={() => { mark(lesson.id); celebrate('Lição concluída 🌱'); onDone(); }}>
        {ids.has(lesson.id) ? 'Concluída ✓ · Voltar' : allOk ? 'Concluir lição' : 'Acerte o teste para concluir'}
      </Button>
    </div>
  );
}

/** Semana atual no formato 2026-W49 (para perguntas semanais). */
export function weekKey(d = new Date()) {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const y = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  const w = Math.ceil(((t.getTime() - y.getTime()) / 86400000 + 1) / 7);
  return `${t.getUTCFullYear()}-W${String(w).padStart(2, '0')}`;
}
export const dayIndex = (len: number, salt = 0) => { const d = new Date(); return (Math.floor((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())) / 86400000) + salt) % len; };
