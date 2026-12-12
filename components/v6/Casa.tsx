'use client';
/* Casa Segura: kit de sobrevivência do lar — guias de emergência, checklists, regras e quiz. */
import { useEffect, useState } from 'react';
import { useEntries, useEntryActions } from '@/components/ui/Collection';
import { Button, Chip, Glass, Section, Sheet } from '@/components/ui/primitives';
import { addQuizPoint, CASA_DEFAULT, CHECKS, EMERGENCY, GUIDES, QUIZ, quizScore, type CasaCfg, type Guide } from '@/lib/casa';
import { haptic, isNative } from '@/lib/native';
import { addMonths, cn, fmtDay, parseYmd, ymd } from '@/lib/utils';

function useCasa() {
  const cur = useEntries('setting').find((e) => e.title === 'casa_segura');
  const { put } = useEntryActions();
  const cfg: CasaCfg = { ...CASA_DEFAULT, ...(cur?.data ?? {}) } as CasaCfg;
  const set = (patch: Partial<CasaCfg>) => put('setting', { title: 'casa_segura', data: { ...cfg, ...patch } }, cur);
  return { cfg, set };
}

const tel = (n: string) => `tel:${n}`;
const fmtNum = (n: string) => (n.length > 6 ? n.replace(/^(\d{4})(\d{3})(\d{4})$/, '$1 $2 $3') : n);

/** Lembretes depois da troca do gás (ids fixos, fora da faixa reprogramada pelo app). */
async function gasReminders() {
  if (!isNative()) return false;
  try {
    const { LocalNotifications } = await import('@capacitor/local-notifications');
    const now = Date.now();
    await LocalNotifications.schedule({
      notifications: [
        { id: 950001, title: '🔥 Conferir o gás', body: 'Já faz 1 hora da troca. Sente algum cheiro? Passe espuma de sabão na mangueira e no regulador.', schedule: { at: new Date(now + 60 * 60_000), allowWhileIdle: true }, smallIcon: 'ic_stat_atlas' },
        { id: 950002, title: '🔥 Gás: última conferida do dia', body: 'Antes de dormir, confira se não há cheiro de gás e se o fogão está desligado.', schedule: { at: new Date(now + 5 * 3600_000), allowWhileIdle: true }, smallIcon: 'ic_stat_atlas' },
      ],
    });
    return true;
  } catch { return false; }
}

function GuideSheet({ g, onClose }: { g: Guide | null; onClose: () => void }) {
  return (
    <Sheet open={!!g} onClose={onClose} title={g ? `${g.emoji} ${g.title}` : ''}
      footer={g?.call ? <a href={tel(g.call)} className="flex h-12 w-full items-center justify-center rounded-full bg-red-600 text-[16px] font-bold text-white">Ligar {fmtNum(g.call)}</a> : undefined}>
      {g && (
        <>
          <div className="rounded-2xl bg-red-500/10 p-4"><p className="text-[12px] font-bold uppercase tracking-wider text-red-500">Primeiro</p><p className="mt-1 text-[18px] font-bold leading-snug">{g.first}</p></div>
          <p className="mt-5 text-[13px] font-bold uppercase tracking-wider text-emerald-500">Faça</p>
          <ul className="mt-2 space-y-2">{g.doIt.map((t) => <li key={t} className="flex gap-2.5 text-[15px] leading-snug"><span className="text-emerald-500">✓</span><span>{t}</span></li>)}</ul>
          <p className="mt-5 text-[13px] font-bold uppercase tracking-wider text-red-500">Não faça</p>
          <ul className="mt-2 space-y-2">{g.dont.map((t) => <li key={t} className="flex gap-2.5 text-[15px] leading-snug"><span className="text-red-500">✕</span><span>{t}</span></li>)}</ul>
        </>
      )}
    </Sheet>
  );
}

function Quiz() {
  const [i, setI] = useState(() => Math.floor(Math.random() * QUIZ.length));
  const [pick, setPick] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  useEffect(() => setScore(quizScore()), []);
  const q = QUIZ[i];
  return (
    <Glass className="p-5">
      <p className="text-[16px] font-bold leading-snug">{q.q}</p>
      <div className="mt-3 space-y-2">
        {q.options.map((o, k) => (
          <button key={o} disabled={pick != null} onClick={() => { setPick(k); if (k === q.answer) { addQuizPoint(); setScore((s) => s + 1); haptic('success'); } else haptic('warning'); }}
            className={cn('w-full rounded-2xl border px-4 py-3 text-left text-[14.5px] hairline', pick != null && k === q.answer && 'border-emerald-500 bg-emerald-500/10', pick === k && k !== q.answer && 'border-red-500 bg-red-500/10')}>{o}</button>
        ))}
      </div>
      {pick != null && <p className="mt-3 text-[13.5px]"><b>{pick === q.answer ? 'Isso! ' : 'Quase. '}</b>{q.why}</p>}
      <div className="mt-4 flex items-center justify-between">
        <span className="text-[12.5px] muted">✅ {score} acertos</span>
        <Button className="h-9 px-4" onClick={() => { setPick(null); setI((x) => (x + 1 + Math.floor(Math.random() * (QUIZ.length - 1))) % QUIZ.length); }}>Próxima</Button>
      </div>
    </Glass>
  );
}

export function CasaTool() {
  const { cfg, set } = useCasa();
  const [guide, setGuide] = useState<Guide | null>(null);
  const [rule, setRule] = useState('');
  const [gasMsg, setGasMsg] = useState('');
  const today = ymd();

  return (
    <>
      <div className="rounded-[28px] bg-gradient-to-br from-red-600 to-rose-800 p-5 text-white">
        <p className="text-[12px] font-bold uppercase tracking-wider opacity-80">Em emergência, ligue</p>
        <div className="mt-3 grid grid-cols-3 gap-2">
          {EMERGENCY.slice(0, 3).map((e) => (
            <a key={e.n} href={tel(e.n)} className="rounded-2xl bg-white/15 py-3 text-center active:scale-95">
              <p className="text-[22px]">{e.emoji}</p><p className="text-[20px] font-bold">{e.n}</p><p className="text-[11px] opacity-85">{e.label}</p>
            </a>
          ))}
        </div>
        <div className="mt-2 grid grid-cols-2 gap-2">
          {EMERGENCY.slice(3).map((e) => (
            <a key={e.n} href={tel(e.n)} className="rounded-2xl bg-white/10 px-3 py-2.5 active:scale-95">
              <p className="text-[14px] font-bold">{e.emoji} {fmtNum(e.n)}</p><p className="text-[11px] opacity-85">{e.label} · {e.hint}</p>
            </a>
          ))}
        </div>
      </div>

      <Glass className="mt-3 flex items-center gap-3 p-4">
        <span className="text-[26px]">🔥</span>
        <div className="min-w-0 flex-1"><p className="text-[15px] font-semibold">Trocaram o gás agora?</p><p className="text-[12.5px] muted">{gasMsg || 'Te lembro em 1 hora de conferir o cheiro e a mangueira.'}</p></div>
        <Button variant="primary" className="h-9 px-4" onClick={async () => {
          const ok = await gasReminders();
          set({ checks: { ...cfg.checks, gas_troca: today } });
          haptic('success');
          setGasMsg(ok ? 'Pronto! Aviso em 1 hora e à noite.' : 'Anotado. Os avisos funcionam no app do Android.');
        }}>Avisar</Button>
      </Glass>

      <Section title="O que fazer quando…" className="mt-6">
        <div className="grid grid-cols-2 gap-2">
          {GUIDES.map((g) => (
            <button key={g.id} onClick={() => setGuide(g)} className="glass flex items-center gap-2.5 p-3.5 text-left active:scale-[0.98]">
              <span className="text-[24px]">{g.emoji}</span><span className="text-[14px] font-semibold leading-tight">{g.title}</span>
            </button>
          ))}
        </div>
      </Section>

      <Section title="Checklist da casa">
        <div className="glass overflow-hidden">
          {CHECKS.map((c) => {
            const last = cfg.checks[c.id];
            const due = last ? addMonths(parseYmd(last), c.months) : null;
            const ok = !!due && ymd(due) > today;
            return (
              <div key={c.id} className="flex items-center gap-3 border-b px-4 py-3 last:border-0 hairline">
                <span className="text-[20px]">{c.emoji}</span>
                <div className="min-w-0 flex-1">
                  <p className="text-[14.5px] font-semibold">{c.title}</p>
                  <p className={cn('text-[12px]', ok ? 'muted' : 'text-amber-500')}>{ok ? `Em dia até ${fmtDay(due!, { day: '2-digit', month: 'short', year: 'numeric' })}` : last ? 'Hora de conferir de novo' : c.hint}</p>
                </div>
                <Button className={cn('h-8 px-3 text-[12.5px]', ok && 'opacity-60')} onClick={() => { set({ checks: { ...cfg.checks, [c.id]: today } }); haptic('success'); }}>{ok ? '✓' : 'Feito'}</Button>
              </div>
            );
          })}
        </div>
      </Section>

      <Section title="Combinados de quem fica em casa">
        <Glass className="p-4">
          <ul className="space-y-2">
            {cfg.rules.map((r, i) => (
              <li key={r + i} className="flex items-start gap-2.5 text-[14.5px] leading-snug">
                <span>🤝</span><span className="flex-1">{r}</span>
                <button aria-label="Remover" className="muted" onClick={() => set({ rules: cfg.rules.filter((_, k) => k !== i) })}>✕</button>
              </li>
            ))}
          </ul>
          <div className="mt-3 flex gap-2">
            <input value={rule} onChange={(e) => setRule(e.target.value)} placeholder="Novo combinado…" className="input flex-1 !py-2" />
            <Button className="h-10 px-4" onClick={() => { if (rule.trim()) { set({ rules: [...cfg.rules, rule.trim()] }); setRule(''); } }}>Adicionar</Button>
          </div>
          <p className="mt-2 text-[12px] muted">Vocês dois veem e editam a mesma lista.</p>
        </Glass>
      </Section>

      <Section title="Teste rápido">
        <Quiz />
      </Section>

      <Section title="Dicas de segurança no celular">
        <Glass className="p-4">
          <p className="text-[14px]">Dicas curtas na barra de notificações, em dias e horários aleatórios (entre 9h e 20h).</p>
          <div className="mt-3 flex flex-wrap gap-2">{[0, 1, 2, 3, 5].map((n) => <Chip key={n} active={cfg.tipsPerWeek === n} onClick={() => set({ tipsPerWeek: n })}>{n === 0 ? 'Desligado' : `${n}x por semana`}</Chip>)}</div>
        </Glass>
      </Section>
      <p className="px-1 pb-4 text-[11.5px] leading-snug muted">Orientações gerais de segurança doméstica. Elas não substituem os Bombeiros, o SAMU ou um curso de primeiros socorros: em caso de dúvida, ligue.</p>

      <GuideSheet g={guide} onClose={() => setGuide(null)} />
    </>
  );
}
