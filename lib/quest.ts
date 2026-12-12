/* Caminho de conquistas: pontos (XP) calculados a partir do que a pessoa já registra no app.
   Nada novo é salvo no banco — por isso funciona igual em todos os aparelhos do casal. */
import { WATER_GOAL } from './constants';
import type { Tables } from './types';
import { addDays, ymd } from './utils';

type Rows = <K extends keyof Tables>(t: K) => Tables[K][];

export interface World { name: string; emoji: string; from: string; to: string }
export const WORLDS: World[] = [
  { name: 'Campo Verde', emoji: '🌱', from: '#4ade80', to: '#16a34a' },
  { name: 'Deserto da Paciência', emoji: '🏜️', from: '#fbbf24', to: '#d97706' },
  { name: 'Mar da Confiança', emoji: '🌊', from: '#38bdf8', to: '#0369a1' },
  { name: 'Floresta da Disciplina', emoji: '🌲', from: '#34d399', to: '#065f46' },
  { name: 'Montanha da Fé', emoji: '⛰️', from: '#a8a29e', to: '#57534e' },
  { name: 'Reino das Nuvens', emoji: '☁️', from: '#c4b5fd', to: '#7c3aed' },
  { name: 'Vulcão da Coragem', emoji: '🌋', from: '#fb7185', to: '#be123c' },
  { name: 'Castelo da Vitória', emoji: '🏰', from: '#fde047', to: '#ca8a04' },
];
export const PHASES_PER_WORLD = 5;
export const TOTAL_PHASES = WORLDS.length * PHASES_PER_WORLD;

/** XP necessário para concluir a fase n (1..40): cada fase pede um pouco mais que a anterior. */
export const phaseCost = (n: number) => 50 + 15 * n;
export const xpToReach = (n: number) => { let t = 0; for (let k = 1; k <= n; k++) t += phaseCost(k); return t; };

/** Como se ganha XP (mostrado na tela). */
export const XP_RULES: [string, string, number][] = [
  ['💭', 'Registrar o humor (até 2 por dia)', 5],
  ['🙏', 'Dia com devocional / oração', 10],
  ['📖', 'Capítulo da Bíblia lido', 8],
  ['🕊️', 'Pausa com Deus concluída', 10],
  ['🏋️', 'Dia com treino', 10],
  ['💧', 'Meta de água batida', 5],
  ['✅', 'Tarefa concluída', 6],
  ['🏠', 'Tarefa da casa feita', 4],
  ['🐶', 'Passeio com o pet', 4],
  ['😴', 'Sono registrado', 3],
  ['✍️', 'Gratidão, testemunho, conquista ou aprendizado', 5],
  ['⭐', 'Cada medalha desbloqueada', 50],
];

export interface Stats {
  moods: number; moodStreak: number; devotional: number; workout: number; water: number; waterStreak: number;
  chapters: number; pausa: number; quiz: number; tasks: number; house: number; walks: number; sleep: number; notes: number;
}

function streak(days: Set<string>) {
  let d = days.has(ymd()) ? new Date() : addDays(new Date(), -1);
  let n = 0;
  while (days.has(ymd(d))) { n++; d = addDays(d, -1); }
  return n;
}

export function statsFor(rows: Rows, id: string, pausaReads = 0, quiz = 0): { stats: Stats; weekXp: number } {
  const weekAgo = Date.now() - 7 * 864e5;
  let weekXp = 0;
  const wk = (iso: string | null | undefined, xp: number) => { if (iso && new Date(iso).getTime() >= weekAgo) weekXp += xp; };

  const moodDays = new Map<string, number>();
  rows('mood_logs').filter((m) => m.profileId === id).forEach((m) => {
    const d = ymd(new Date(m.createdAt));
    const n = moodDays.get(d) ?? 0;
    if (n < 2) { moodDays.set(d, n + 1); wk(m.createdAt, 5); }
  });
  const habits = rows('habit_logs').filter((h) => h.profileId === id);
  habits.forEach((h) => { const at = `${h.logDate}T12:00:00`; if (h.devotional) wk(at, 10); if (h.workout) wk(at, 10); if (h.waterMl >= WATER_GOAL) wk(at, 5); });
  const reads = rows('bible_reads').filter((r) => r.profileId === id);
  reads.forEach((r) => wk(r.readAt, 8));
  const tasks = rows('tasks').filter((t) => t.done && (t.doneBy ? t.doneBy === id : t.createdBy === id));
  tasks.forEach((t) => wk(t.doneAt ?? t.createdAt, 6));
  const house = rows('household_tasks').filter((h) => h.createdBy === id);
  house.forEach((h) => wk(h.doneAt, 4));
  const walks = rows('pet_walks').filter((w) => w.walkedBy === id);
  walks.forEach((w) => wk(w.walkedAt, 4));
  const sleep = rows('sleep_logs').filter((s) => s.profileId === id);
  sleep.forEach((s) => wk(s.sleptAt, 3));
  const notes = rows('entries').filter((e) => e.createdBy === id && ['gratitude', 'testimony', 'win', 'learning', 'devotional'].includes(e.kind));
  notes.forEach((e) => wk(e.createdAt, 5));

  const stats: Stats = {
    moods: [...moodDays.values()].reduce((a, b) => a + b, 0),
    moodStreak: streak(new Set(moodDays.keys())),
    devotional: habits.filter((h) => h.devotional).length,
    workout: habits.filter((h) => h.workout).length,
    water: habits.filter((h) => h.waterMl >= WATER_GOAL).length,
    waterStreak: streak(new Set(habits.filter((h) => h.waterMl >= WATER_GOAL).map((h) => h.logDate))),
    chapters: reads.length, pausa: pausaReads, quiz, tasks: tasks.length, house: house.length, walks: walks.length, sleep: sleep.length, notes: notes.length,
  };
  return { stats, weekXp };
}

export interface Badge { id: string; emoji: string; title: string; hint: string; value: (s: Stats) => number; goal: number }
export const BADGES: Badge[] = [
  { id: 'mood1', emoji: '💭', title: 'Primeiro passo', hint: 'Registre seu humor', value: (s) => s.moods, goal: 1 },
  { id: 'mood7', emoji: '🔥', title: 'Semana sincera', hint: '7 dias seguidos de humor', value: (s) => s.moodStreak, goal: 7 },
  { id: 'mood30', emoji: '🌈', title: 'Coração aberto', hint: '30 registros de humor', value: (s) => s.moods, goal: 30 },
  { id: 'dev10', emoji: '🙏', title: 'Tempo com Deus', hint: '10 dias de devocional', value: (s) => s.devotional, goal: 10 },
  { id: 'dev50', emoji: '🕯️', title: 'Altar diário', hint: '50 dias de devocional', value: (s) => s.devotional, goal: 50 },
  { id: 'bible20', emoji: '📖', title: 'Leitor da Palavra', hint: '20 capítulos lidos', value: (s) => s.chapters, goal: 20 },
  { id: 'bible100', emoji: '📜', title: 'Cem capítulos', hint: '100 capítulos lidos', value: (s) => s.chapters, goal: 100 },
  { id: 'pausa14', emoji: '🕊️', title: 'Pausas fiéis', hint: '14 Pausas com Deus', value: (s) => s.pausa, goal: 14 },
  { id: 'fit10', emoji: '🏋️', title: 'Corpo em movimento', hint: '10 dias de treino', value: (s) => s.workout, goal: 10 },
  { id: 'fit50', emoji: '🥇', title: 'Atleta', hint: '50 dias de treino', value: (s) => s.workout, goal: 50 },
  { id: 'water7', emoji: '💧', title: 'Fonte viva', hint: '7 dias seguidos de água', value: (s) => s.waterStreak, goal: 7 },
  { id: 'task25', emoji: '✅', title: 'Faz acontecer', hint: '25 tarefas concluídas', value: (s) => s.tasks, goal: 25 },
  { id: 'task100', emoji: '🚀', title: 'Imparável', hint: '100 tarefas concluídas', value: (s) => s.tasks, goal: 100 },
  { id: 'house20', emoji: '🏠', title: 'Lar em ordem', hint: '20 tarefas da casa', value: (s) => s.house, goal: 20 },
  { id: 'walk20', emoji: '🐶', title: 'Melhor amigo', hint: '20 passeios com o pet', value: (s) => s.walks, goal: 20 },
  { id: 'casa5', emoji: '🛟', title: 'Casa Segura', hint: '5 acertos no teste da Casa Segura', value: (s) => s.quiz, goal: 5 },
  { id: 'notes20', emoji: '✍️', title: 'Memória grata', hint: '20 gratidões ou testemunhos', value: (s) => s.notes, goal: 20 },
];

export interface Quest {
  xp: number; weekXp: number; phase: number; world: number; inWorld: number;
  into: number; need: number; stats: Stats; badges: { b: Badge; v: number; done: boolean }[];
}

export function questFor(rows: Rows, id: string, pausaReads = 0, quiz = 0): Quest {
  const { stats: s, weekXp } = statsFor(rows, id, pausaReads, quiz);
  const badges = BADGES.map((b) => ({ b, v: Math.min(b.goal, b.value(s)), done: b.value(s) >= b.goal }));
  const xp = s.moods * 5 + s.devotional * 10 + s.chapters * 8 + s.pausa * 10 + s.workout * 10 + s.water * 5 + s.tasks * 6 + s.house * 4 + s.walks * 4 + s.sleep * 3 + s.notes * 5 + badges.filter((x) => x.done).length * 50;
  let phase = 0; // fases concluídas
  while (phase < TOTAL_PHASES && xp >= xpToReach(phase + 1)) phase++;
  const cur = Math.min(phase + 1, TOTAL_PHASES); // fase em que a pessoa está
  return {
    xp, weekXp, phase,
    world: Math.floor((cur - 1) / PHASES_PER_WORLD), inWorld: ((cur - 1) % PHASES_PER_WORLD) + 1,
    into: phase >= TOTAL_PHASES ? 1 : xp - xpToReach(phase), need: phase >= TOTAL_PHASES ? 1 : phaseCost(phase + 1),
    stats: s, badges,
  };
}

/** Pausas com Deus lidas (ficam no aparelho). */
export const pausaReadsLocal = () => {
  try { return (JSON.parse(localStorage.getItem('vivalo:pausa-log') || '[]') as { status: string; slot: number }[]).filter((x) => x.status === 'lida' && x.slot !== 9).length; } catch { return 0; }
};
