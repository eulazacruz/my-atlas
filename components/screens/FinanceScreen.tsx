'use client';
import { useSticky } from '@/lib/sticky';

import { ArrowDownLeft, ArrowUpRight, Check, ChevronLeft, ChevronRight, Plus, Repeat, Trash2, FileDown } from 'lucide-react';
import { useEffect } from 'react';
import type { Transaction } from '@/lib/types';
import { openImport } from '@/components/v6/KeepImport';
import { useTheme } from 'next-themes';
import { useState } from 'react';
import { Bar, BarChart, Cell, ReferenceLine, ResponsiveContainer, XAxis } from 'recharts';
import { useAtlas } from '@/components/providers/AtlasProvider';
import { useUI } from '@/components/providers/UIProvider';
import { Avatar, Glass, IconButton, PageHeader, Progress, Section, Segmented } from '@/components/ui/primitives';
import { ACCENT } from '@/lib/constants';
import { Vault } from './Vault';
import { FinancePlan } from '@/components/v6/FinancePlan';
import { addDays, cn, firstName, fmtDay, money, MONTHS, WEEK_LETTERS, ymd } from '@/lib/utils';

export function FinanceScreen() {
  const { rows, me, couple, remove, save, patch } = useAtlas();
  const [ym, setYm] = useState(() => ymd().slice(0, 7));
  const [open, setOpen] = useState<string | null>(null);
  const curYm = ymd().slice(0, 7);
  const all = rows('transactions');
  // contas fixas: cria a do mês atual (pendente) se ainda não existir
  useEffect(() => {
    if (!me || !couple) return;
    const series = new Map<string, Transaction>();
    all.filter((t) => t.recurring).forEach((t) => { const k = t.series || t.id; const cur = series.get(k); if (!cur || t.occurredOn > cur.occurredOn) series.set(k, t); });
    series.forEach((last, k) => {
      if (last.occurredOn.slice(0, 7) >= curYm) return;
      const day = Math.min(last.dueDay || Number(last.occurredOn.slice(8, 10)) || 1, 28);
      const id = seriesId(k, curYm);
      if (all.some((t) => t.id === id)) return;
      save('transactions', { ...last, id, series: k, paid: false, occurredOn: `${curYm}-${String(day).padStart(2, '0')}`, createdAt: new Date().toISOString() });
    });
  }, [all.length, curYm]); // eslint-disable-line react-hooks/exhaustive-deps
  const { openSheet } = useUI();
  const { resolvedTheme } = useTheme();
  const [tab, setTab] = useState<'all' | 'shared' | 'individual'>('all');
  const [showAll, setShowAll] = useState(false);
  const [area, setArea] = useSticky<'wallet' | 'plan' | 'vault'>('fin-area', 'wallet');
  if (!me || !couple) return null;

  const now = new Date();
  const month = ym;
  const [yy, mm] = ym.split('-').map(Number);
  const shift = (n: number) => { const d = new Date(yy, mm - 1 + n, 1); setYm(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`); setShowAll(false); };
  const prevYm = (() => { const d = new Date(yy, mm - 2, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; })();
  const tx = all;
  const isPaid = (t: Transaction) => t.paid !== false;
  const mtx = tx.filter((t) => t.occurredOn.startsWith(month));
  const income = mtx.filter((t) => t.type === 'income' && isPaid(t)).reduce((s, t) => s + t.amount, 0);
  const out = mtx.filter((t) => t.type === 'expense' && isPaid(t)).reduce((s, t) => s + t.amount, 0);
  const pending = mtx.filter((t) => !isPaid(t)).sort((a, b) => a.occurredOn.localeCompare(b.occurredOn));
  const pendingOut = pending.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0);
  const balance = income - out;
  const acc = tx.filter((t) => isPaid(t) && t.occurredOn.slice(0, 7) <= month).reduce((s, t) => s + (t.type === 'income' ? t.amount : -t.amount), 0);
  const prevOut = tx.filter((t) => t.type === 'expense' && isPaid(t) && t.occurredOn.startsWith(prevYm)).reduce((s, t) => s + t.amount, 0);
  const diff = prevOut > 0 ? Math.round(((out - prevOut) / prevOut) * 100) : null;
  const months = new Set(tx.map((t) => t.occurredOn.slice(0, 7)));
  const daysInMonth = new Date(yy, mm, 0).getDate();
  const daily = couple.monthlyBudget / daysInMonth;
  const fg = resolvedTheme === 'light' ? '#0a0a0a' : '#ffffff';
  const sub = resolvedTheme === 'light' ? '#c4c4c8' : '#3a3a3d';

  const week = Array.from({ length: 7 }, (_, i) => {
    const d = addDays(now, i - 6);
    return { day: WEEK_LETTERS[d.getDay()], total: tx.filter((t) => t.type === 'expense' && t.occurredOn === ymd(d)).reduce((s, t) => s + t.amount, 0) };
  });
  const shared = mtx.filter((t) => t.type === 'expense' && t.scope === 'shared' && isPaid(t));
  const sharedTotal = shared.reduce((s, t) => s + t.amount, 0) || 1;
  const people = rows('profiles').map((p) => ({ p, total: shared.filter((t) => t.createdBy === p.id).reduce((s, t) => s + t.amount, 0) }));
  const cats = new Map<string, number>();
  mtx.filter((t) => t.type === 'expense' && isPaid(t)).forEach((t) => cats.set(t.category, (cats.get(t.category) ?? 0) + t.amount));
  const topCats = [...cats.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);
  const list = mtx.filter((t) => isPaid(t) && (tab === 'all' ? true : t.scope === tab)).sort((a, b) => b.occurredOn.localeCompare(a.occurredOn) || b.createdAt.localeCompare(a.createdAt));

  return (
    <div>
      <PageHeader
        title="Finanças"
        subtitle={`${MONTHS[mm - 1]}${yy !== now.getFullYear() ? ` ${yy}` : ''}`}
        back
        actions={
          <div className="flex gap-2">
            {area !== 'vault' && <IconButton label="Importar do Keep" onClick={() => openImport()}><FileDown size={19} /></IconButton>}
            <IconButton label={area === 'vault' ? 'Novo item' : 'Novo lançamento'} onClick={() => openSheet(area === 'vault' ? 'vaultItem' : 'expense')}>
              <Plus size={20} />
            </IconButton>
          </div>
        }
      />
      <div className="mb-6">
        <Segmented id="fin-area" value={area} onChange={setArea} options={[{ value: 'wallet', label: 'Carteira' }, { value: 'plan', label: 'Planejar' }, { value: 'vault', label: 'Cofre 🔒' }]} />
      </div>
      {area === 'vault' ? <Vault /> : area === 'plan' ? <FinancePlan /> : <>
      <div className="mb-4 flex items-center justify-between">
        <button onClick={() => shift(-1)} className="glass-thin grid h-10 w-10 place-items-center rounded-full" aria-label="Mês anterior"><ChevronLeft size={18} /></button>
        <div className="text-center">
          <p className="text-[17px] font-bold">{MONTHS[mm - 1]} {yy}</p>
          {ym !== curYm ? <button onClick={() => setYm(curYm)} className="text-[12px] font-semibold muted underline">voltar para este mês</button> : <p className="text-[12px] muted">mês atual</p>}
        </div>
        <button onClick={() => shift(1)} disabled={ym >= curYm && !months.has(`${new Date(yy, mm, 1).getFullYear()}-${String(new Date(yy, mm, 1).getMonth() + 1).padStart(2, '0')}`)} className="glass-thin grid h-10 w-10 place-items-center rounded-full disabled:opacity-30" aria-label="Próximo mês"><ChevronRight size={18} /></button>
      </div>
      <Section>
        <Glass className="p-5">
          <p className="label">Saldo do mês</p>
          <p className={cn('mt-1 text-[38px] font-bold tabular-nums tracking-[-0.03em]', balance < 0 && 'text-red-500')}>{money(balance)}</p>
          <div className="mt-4 grid grid-cols-2 gap-3">
            <div className="glass-thin p-3">
              <p className="flex items-center gap-1 text-[12px] muted"><ArrowDownLeft size={13} style={{ color: ACCENT.positive }} /> Entradas</p>
              <p className="text-[16px] font-bold tabular-nums">{money(income)}</p>
            </div>
            <div className="glass-thin p-3">
              <p className="flex items-center gap-1 text-[12px] muted"><ArrowUpRight size={13} style={{ color: ACCENT.negative }} /> Saídas</p>
              <p className="text-[16px] font-bold tabular-nums">{money(out)}</p>
            </div>
          </div>
          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[12.5px]">
            <span className="muted">Acumulado: <b className={cn('tabular-nums', acc < 0 ? 'text-red-500' : 'text-[var(--fg)]')}>{money(acc)}</b></span>
            {pendingOut > 0 && <span className="muted">A pagar: <b className="tabular-nums text-amber-500">{money(pendingOut)}</b></span>}
            {diff != null && <span className="muted">Gastos vs mês anterior: <b className={diff > 0 ? 'text-red-500' : 'text-emerald-500'}>{diff > 0 ? '+' : ''}{diff}%</b></span>}
          </div>
          <div className="mt-4">
            <div className="mb-1.5 flex justify-between text-[12px] muted">
              <span>Orçamento usado</span>
              <span>{money(out)} / {money(couple.monthlyBudget)}</span>
            </div>
            <Progress value={(out / couple.monthlyBudget) * 100} color={out > couple.monthlyBudget ? ACCENT.negative : undefined} />
          </div>
        </Glass>
      </Section>

      {pending.length > 0 && (
        <Section title={`Contas a pagar · ${pending.length}`}>
          <div className="glass overflow-hidden">
            {pending.map((t) => (
              <div key={t.id} className="flex items-center gap-3 border-b px-4 py-3 last:border-0 hairline">
                <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-amber-500/15 text-[11px] font-bold text-amber-600 dark:text-amber-400">{t.occurredOn.slice(8, 10)}</div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[15px] font-medium">{t.description}</p>
                  <p className="text-[12px] muted">{t.recurring ? 'Conta fixa · ' : ''}{t.occurredOn < ymd() ? 'venceu' : 'vence'} {fmtDay(t.occurredOn)}</p>
                </div>
                <p className="shrink-0 text-[15px] font-semibold tabular-nums">{money(t.amount)}</p>
                <button onClick={() => patch('transactions', t.id, { paid: true })} className="flex h-8 shrink-0 items-center gap-1 rounded-full bg-black px-3 text-[12px] font-bold text-white dark:bg-white dark:text-black"><Check size={13} />Pagar</button>
              </div>
            ))}
          </div>
        </Section>
      )}

      {ym === curYm && <Section title="Gastos da semana">
        <Glass className="p-4">
          <div className="h-32">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={week} margin={{ top: 8, right: 0, left: 0, bottom: 0 }}>
                <XAxis dataKey="day" tickLine={false} axisLine={false} tick={{ fill: resolvedTheme === 'light' ? '#888' : '#8a8a8a', fontSize: 11 }} />
                <ReferenceLine y={daily} stroke={resolvedTheme === 'light' ? '#999' : '#666'} strokeDasharray="4 4" />
                <Bar dataKey="total" radius={[8, 8, 8, 8]} maxBarSize={22}>
                  {week.map((w, i) => (
                    <Cell key={i} fill={w.total > daily ? fg : sub} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <p className="mt-2 text-[11px] muted">Linha tracejada = limite diário ({money(daily)}). Barras escuras passaram do limite.</p>
        </Glass>
      </Section>}

      <Section title="Quem pagou as despesas da casa">
        <Glass className="p-4">
          <div className="flex h-2.5 overflow-hidden rounded-full bg-black/[0.07] dark:bg-white/[0.08]">
            {people.map(({ p, total }, i) => (
              <div key={p.id} className={i === 0 ? 'bg-black dark:bg-white' : 'bg-neutral-400 dark:bg-neutral-600'} style={{ width: `${(total / sharedTotal) * 100}%` }} />
            ))}
          </div>
          <div className="mt-3 space-y-2">
            {people.map(({ p, total }) => (
              <div key={p.id} className="flex items-center gap-2">
                <Avatar profile={p} size={22} />
                <span className="flex-1 text-[14px]">{p.id === me.id ? 'Você' : firstName(p.displayName)}</span>
                <span className="text-[14px] font-semibold tabular-nums">{money(total)}</span>
                <span className="w-10 text-right text-[12px] muted">{Math.round((total / sharedTotal) * 100)}%</span>
              </div>
            ))}
          </div>
        </Glass>
      </Section>

      {topCats.length > 0 && (
        <Section title="Por categoria">
          <Glass className="space-y-2.5 p-4">
            {topCats.map(([c, v]) => (
              <div key={c} className="flex items-center gap-3">
                <span className="w-24 shrink-0 truncate text-[13px]">{c}</span>
                <Progress value={(v / topCats[0][1]) * 100} className="flex-1" />
                <span className="w-24 text-right text-[13px] tabular-nums">{money(v)}</span>
              </div>
            ))}
          </Glass>
        </Section>
      )}

      <Section title="Lançamentos">
        <div className="mb-3">
          <Segmented id="fin-tab" value={tab} onChange={setTab} options={[{ value: 'all', label: 'Todas' }, { value: 'shared', label: 'Nossas' }, { value: 'individual', label: 'Individuais' }]} />
        </div>
        <div className="glass overflow-hidden">
          {list.length === 0 && <p className="px-4 py-5 text-[14px] muted">{ym === curYm ? 'Nada lançado neste mês ainda.' : 'Nada lançado neste mês.'}{ym === curYm && months.size > 1 ? ' Os meses anteriores estão nas setas lá em cima.' : ''}</p>}
          {(showAll ? list : list.slice(0, 8)).map((t) => {
            const by = rows('profiles').find((p) => p.id === t.createdBy);
            return (
              <div key={t.id} className="border-b last:border-0 hairline">
                <button onClick={() => setOpen(open === t.id ? null : t.id)} className="flex w-full items-center gap-3 px-4 py-3 text-left">
                  <Avatar profile={by} size={32} />
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-1 truncate text-[15px] font-medium">{t.recurring && <Repeat size={12} className="shrink-0 muted" />}{t.description}</p>
                    <p className="text-[12px] muted">
                      {t.category} · {fmtDay(t.occurredOn)} · {t.scope === 'shared' ? 'Nossa' : 'Individual'}
                    </p>
                  </div>
                  <p className={cn('shrink-0 text-right text-[15px] font-semibold tabular-nums', t.type === 'income' && 'text-emerald-600 dark:text-emerald-400')}>
                    {t.type === 'income' ? '+' : '−'}
                    {money(t.amount)}
                  </p>
                </button>
                {open === t.id && (
                  <div className="flex flex-wrap gap-2 px-4 pb-3">
                    {t.type === 'expense' && <button onClick={() => { patch('transactions', t.id, { paid: false }); setOpen(null); }} className="glass-thin rounded-full px-3 py-1.5 text-[12.5px] font-semibold">Marcar como não paga</button>}
                    <button onClick={() => { patch('transactions', t.id, t.recurring ? { recurring: false } : { recurring: true, series: t.series || t.id, dueDay: Number(t.occurredOn.slice(8, 10)) }); setOpen(null); }} className="glass-thin flex items-center gap-1 rounded-full px-3 py-1.5 text-[12.5px] font-semibold"><Repeat size={12} />{t.recurring ? 'Parar de repetir' : 'Repetir todo mês'}</button>
                    {t.createdBy === me.id && <button onClick={() => window.confirm('Excluir este lançamento?') && remove('transactions', t.id)} className="flex items-center gap-1 rounded-full px-3 py-1.5 text-[12.5px] font-semibold text-red-500"><Trash2 size={12} />Excluir</button>}
                  </div>
                )}
              </div>
            );
          })}
        </div>
        {list.length > 8 && (
          <button onClick={() => setShowAll((s) => !s)} className="mt-2 w-full py-2 text-center text-[13px] font-medium muted">
            {showAll ? 'Mostrar menos' : `Ver todos (${list.length})`}
          </button>
        )}
      </Section>
      </>}
    </div>
  );
}
/** id fixo para a conta fixa de um mês (os dois celulares geram o mesmo, sem duplicar) */
function seriesId(series: string, ym: string) {
  const str = `${series}|${ym}`;
  let h = '';
  for (let k = 0; k < 4; k++) {
    let x = 0x811c9dc5 ^ (k * 0x9e3779b9);
    for (let i = 0; i < str.length; i++) { x ^= str.charCodeAt(i); x = Math.imul(x, 0x01000193) >>> 0; }
    h += x.toString(16).padStart(8, '0');
  }
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
}
