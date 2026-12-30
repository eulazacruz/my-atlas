'use client';
/* Finanças › Planejar: previsão do mês, orçamento por categoria, dívidas (bola de neve/avalanche), cartões, caixinhas e divisão justa. */
import { motion } from 'framer-motion';
import { Plus, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useAtlas } from '@/components/providers/AtlasProvider';
import { useEntries, useEntryActions } from '@/components/ui/Collection';
import { Button, Progress, Section } from '@/components/ui/primitives';
import { TX_CATEGORIES } from '@/lib/constants';
import { celebrate } from '@/lib/fx';
import type { Entry, Transaction } from '@/lib/types';
import { cn, firstName, money, MONTHS, parseMoney, ymd } from '@/lib/utils';
import { EMERALD } from './kit';
import { FinanceTools } from './FinanceTools';

const inputCls = 'w-full rounded-2xl bg-black/[0.04] p-3 text-[15px] outline-none dark:bg-white/[0.06]';
const isPaid = (t: Transaction) => t.paid !== false;

export function FinancePlan() {
  return (
    <div>
      <Forecast />
      <Budgets />
      <Debts />
      <Jars />
      <Cards />
      <FairSplit />
      <FinanceTools />
    </div>
  );
}

/* ───── Previsão do mês ───── */
function Forecast() {
  const { rows } = useAtlas();
  const tx = rows('transactions');
  const ym = ymd().slice(0, 7);
  const now = new Date();
  const day = now.getDate(), days = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const m = tx.filter((t) => t.occurredOn.startsWith(ym));
  const inc = m.filter((t) => t.type === 'income').reduce((s, t) => s + t.amount, 0);
  const paid = m.filter((t) => t.type === 'expense' && isPaid(t));
  const fixedPaid = paid.filter((t) => t.recurring).reduce((s, t) => s + t.amount, 0);
  const variable = paid.filter((t) => !t.recurring).reduce((s, t) => s + t.amount, 0);
  const pend = m.filter((t) => t.type === 'expense' && !isPaid(t)).reduce((s, t) => s + t.amount, 0);
  // ritmo: no começo do mês usa os últimos 30 dias (mais estável); depois, o mês atual
  const since = new Date(now.getTime() - 30 * 86400000).toISOString().slice(0, 10);
  const last30 = tx.filter((t) => t.type === 'expense' && isPaid(t) && !t.recurring && t.occurredOn >= since && t.occurredOn <= ymd()).reduce((s, t) => s + t.amount, 0);
  const pace = day < 10 ? last30 / 30 : variable / Math.max(1, day);
  const projected = fixedPaid + variable + pend + pace * (days - day);
  const end = inc - projected;
  return (
    <Section title={`Previsão de ${MONTHS[now.getMonth()]}`}>
      <div className="glass p-4">
        <p className={cn('text-[32px] font-bold tabular-nums tracking-tight', end < 0 ? 'text-red-500' : '')}>{money(end)}</p>
        <p className="text-[12.5px] muted">saldo previsto no fim do mês, no ritmo atual</p>
        <div className="mt-3 grid grid-cols-2 gap-2 text-[13px]">
          <div className="glass-thin p-2.5"><p className="muted">Gasto por dia</p><p className="font-bold tabular-nums">{money(pace)}</p></div>
          <div className="glass-thin p-2.5"><p className="muted">Ainda vai sair</p><p className="font-bold tabular-nums">{money(pend + pace * (days - day))}</p></div>
        </div>
        {end < 0 && <p className="mt-3 text-[13px] font-semibold text-red-500">No ritmo atual, faltam {money(-end)}. Para fechar no zero, o limite diário seria {money(Math.max(0, (inc - fixedPaid - variable - pend) / Math.max(1, days - day)))}.</p>}
      </div>
    </Section>
  );
}

/* ───── Orçamento por categoria ───── */
function Budgets() {
  const { rows } = useAtlas();
  const budgets = useEntries('budget');
  const { put, del } = useEntryActions();
  const [cat, setCat] = useState(TX_CATEGORIES[0]);
  const [lim, setLim] = useState('');
  const ym = ymd().slice(0, 7);
  const spent = (c: string) => rows('transactions').filter((t) => t.type === 'expense' && isPaid(t) && t.category === c && t.occurredOn.startsWith(ym)).reduce((s, t) => s + t.amount, 0);
  const [adding, setAdding] = useState(false);
  return (
    <Section title="Orçamento por categoria" action={<button onClick={() => setAdding(!adding)} className="text-[13px] font-semibold muted">{adding ? 'Fechar' : '+ Limite'}</button>}>
      {adding && (
        <div className="glass mb-2 space-y-2 p-3">
          <div className="flex flex-wrap gap-1.5">{TX_CATEGORIES.map((c) => <button key={c} onClick={() => setCat(c)} className={cn('rounded-full px-3 py-1.5 text-[12.5px] font-semibold', cat === c ? 'bg-black text-white dark:bg-white dark:text-black' : 'bg-black/[0.05] dark:bg-white/[0.07]')}>{c}</button>)}</div>
          <input value={lim} onChange={(e) => setLim(e.target.value.replace(/[^\d.,]/g, ''))} inputMode="decimal" placeholder="Limite por mês (R$)" className={inputCls} />
          <Button variant="primary" className="w-full" disabled={!(parseMoney(lim) > 0)} onClick={() => { const cur = budgets.find((b) => b.title === cat); put('budget', { title: cat, data: { limit: parseMoney(lim) } }, cur); setLim(''); setAdding(false); }}>Salvar limite</Button>
        </div>
      )}
      {!budgets.length && !adding && <p className="glass p-4 text-[13.5px] muted">Defina um limite mensal por categoria (mercado, lazer…) e acompanhe quanto já foi.</p>}
      <div className="space-y-2">
        {budgets.map((b) => {
          const s = spent(b.title), l = b.data.limit || 1, pct = (s / l) * 100;
          return (
            <div key={b.id} className="glass p-3.5">
              <div className="mb-1.5 flex items-center gap-2 text-[13.5px]"><span className="flex-1 font-semibold">{b.title}</span><span className="tabular-nums">{money(s)} / {money(l)}</span><button onClick={() => del(b.id)} className="muted"><Trash2 size={13} /></button></div>
              <Progress value={Math.min(100, pct)} color={pct >= 100 ? '#EF4444' : pct >= 80 ? '#F59E0B' : undefined} />
              {pct >= 80 && <p className={cn('mt-1 text-[12px] font-semibold', pct >= 100 ? 'text-red-500' : 'text-amber-500')}>{pct >= 100 ? `Estourou em ${money(s - l)}` : `Atenção: ${Math.round(pct)}% usado`}</p>}
            </div>
          );
        })}
      </div>
    </Section>
  );
}

/* ───── Dívidas ───── */
interface Debt { id: string; name: string; balance: number; rate: number; min: number }
function simulate(debts: Debt[], extra: number, mode: 'snow' | 'aval') {
  const ds = debts.map((d) => ({ ...d }));
  const order: string[] = [];
  let month = 0, interest = 0;
  while (ds.some((d) => d.balance > 0.01) && month < 600) {
    month++;
    ds.forEach((d) => { if (d.balance > 0) { const j = d.balance * (d.rate / 100); interest += j; d.balance += j; } });
    let pool = extra + debts.filter((d) => ds.find((x) => x.id === d.id)!.balance <= 0.01).reduce((s, d) => s + d.min, 0);
    ds.forEach((d) => { if (d.balance > 0) { const p = Math.min(d.balance, d.min); d.balance -= p; } });
    const live = ds.filter((d) => d.balance > 0.01).sort((a, b) => (mode === 'snow' ? a.balance - b.balance : b.rate - a.rate));
    for (const d of live) { if (pool <= 0) break; const p = Math.min(pool, d.balance); d.balance -= p; pool -= p; }
    ds.forEach((d) => { if (d.balance <= 0.01 && !order.includes(d.id)) order.push(d.id); });
    const minSum = ds.filter((d) => d.balance > 0.01).reduce((s, d) => s + d.min, 0);
    if (month > 1 && extra <= 0 && minSum === 0) break;
  }
  return { months: month, interest, order, ok: month < 600 };
}
function Debts() {
  const list = useEntries('debt');
  const { put, del } = useEntryActions();
  const [extra, setExtra] = useState('');
  const [mode, setMode] = useState<'snow' | 'aval'>('snow');
  const [f, setF] = useState({ name: '', balance: '', rate: '', min: '' });
  const [adding, setAdding] = useState(false);
  const debts: Debt[] = list.map((e) => ({ id: e.id, name: e.title, balance: Number(e.data.balance) || 0, rate: Number(e.data.rate) || 0, min: Number(e.data.min) || 0 }));
  const total = debts.reduce((s, d) => s + d.balance, 0);
  const sim = useMemo(() => (debts.length ? simulate(debts, parseMoney(extra) || 0, mode) : null), [list, extra, mode]); // eslint-disable-line react-hooks/exhaustive-deps
  const other = useMemo(() => (debts.length ? simulate(debts, parseMoney(extra) || 0, mode === 'snow' ? 'aval' : 'snow') : null), [list, extra, mode]); // eslint-disable-line react-hooks/exhaustive-deps
  const free = sim?.ok ? (() => { const d = new Date(); d.setMonth(d.getMonth() + sim.months); return `${MONTHS[d.getMonth()]} de ${d.getFullYear()}`; })() : null;
  const pay = (e: Entry, v: number) => put('debt', { data: { ...e.data, balance: Math.max(0, (Number(e.data.balance) || 0) - v) } }, e);
  return (
    <Section title="Plano para quitar dívidas" action={<button onClick={() => setAdding(!adding)} className="text-[13px] font-semibold muted">{adding ? 'Fechar' : '+ Dívida'}</button>}>
      {adding && (
        <div className="glass mb-2 space-y-2 p-3">
          <input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="Nome (ex.: Cartão Nubank, Empréstimo)" className={inputCls} />
          <div className="grid grid-cols-3 gap-2">
            <input value={f.balance} onChange={(e) => setF({ ...f, balance: e.target.value.replace(/[^\d.,]/g, '') })} inputMode="decimal" placeholder="Saldo R$" className={inputCls} />
            <input value={f.rate} onChange={(e) => setF({ ...f, rate: e.target.value.replace(/[^\d.,]/g, '') })} inputMode="decimal" placeholder="Juros % mês" className={inputCls} />
            <input value={f.min} onChange={(e) => setF({ ...f, min: e.target.value.replace(/[^\d.,]/g, '') })} inputMode="decimal" placeholder="Parcela R$" className={inputCls} />
          </div>
          <Button variant="primary" className="w-full" disabled={!f.name.trim() || !(parseMoney(f.balance) > 0)} onClick={() => { put('debt', { title: f.name.trim(), data: { balance: parseMoney(f.balance), rate: parseMoney(f.rate) || 0, min: parseMoney(f.min) || 0 } }); setF({ name: '', balance: '', rate: '', min: '' }); setAdding(false); }}>Adicionar</Button>
        </div>
      )}
      {!debts.length && !adding && <p className="glass p-4 text-[13.5px] muted">Cadastre as dívidas (saldo, juros e parcela) e veja a ordem de pagamento e a data em que vocês ficam livres.</p>}
      {debts.length > 0 && sim && (
        <div className="glass p-4">
          <p className="text-[13px] muted">Total devido</p>
          <p className="text-[28px] font-bold tabular-nums">{money(total)}</p>
          <div className="mt-3 flex gap-2">
            <button onClick={() => setMode('snow')} className={cn('h-10 flex-1 rounded-full text-[13px] font-bold', mode === 'snow' ? 'bg-black text-white dark:bg-white dark:text-black' : 'bg-black/[0.05] dark:bg-white/[0.07]')}>⛄ Bola de neve</button>
            <button onClick={() => setMode('aval')} className={cn('h-10 flex-1 rounded-full text-[13px] font-bold', mode === 'aval' ? 'bg-black text-white dark:bg-white dark:text-black' : 'bg-black/[0.05] dark:bg-white/[0.07]')}>🏔️ Avalanche</button>
          </div>
          <input value={extra} onChange={(e) => setExtra(e.target.value.replace(/[^\d.,]/g, ''))} inputMode="decimal" placeholder="Valor extra por mês além das parcelas (R$)" className={cn(inputCls, 'mt-2')} />
          {sim.ok ? (
            <div className="mt-3 rounded-2xl p-3" style={{ background: EMERALD + '1a' }}>
              <p className="text-[15px] font-bold">Livres em {free} 🎉</p>
              <p className="text-[12.5px] muted">{sim.months} meses · {money(sim.interest)} em juros</p>
              {other?.ok && Math.abs(other.interest - sim.interest) > 1 && <p className="mt-1 text-[12px] muted">Na {mode === 'snow' ? 'avalanche' : 'bola de neve'}: {other.months} meses e {money(other.interest)} em juros.</p>}
            </div>
          ) : <p className="mt-3 text-[13px] font-semibold text-red-500">Com essas parcelas os juros crescem mais rápido que o pagamento. Aumente o valor extra ou renegocie as dívidas de juros mais altos.</p>}
          <p className="mb-1 mt-4 text-[12px] font-semibold uppercase tracking-wider muted">Ordem de ataque</p>
          {[...debts].sort((a, b) => (mode === 'snow' ? a.balance - b.balance : b.rate - a.rate)).map((d, i) => {
            const e = list.find((x) => x.id === d.id)!;
            return (
              <div key={d.id} className="flex items-center gap-2 border-b py-2 last:border-0 hairline">
                <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-black/[0.06] text-[12px] font-bold dark:bg-white/[0.08] vv-chip">{i + 1}</span>
                <div className="min-w-0 flex-1"><p className="truncate text-[14px] font-semibold">{d.name}</p><p className="text-[11.5px] muted">{money(d.balance)} · {d.rate}% a.m. · parcela {money(d.min)}</p></div>
                <button onClick={() => { const v = parseMoney(window.prompt(`Quanto você pagou em "${d.name}"?`) ?? ''); if (v > 0) { pay(e, v); if (v >= d.balance) celebrate(`${d.name} quitada! 🎉`); } }} className="rounded-full bg-black px-2.5 py-1 text-[11.5px] font-bold text-white dark:bg-white dark:text-black">Paguei</button>
                <button onClick={() => window.confirm('Remover esta dívida?') && del(d.id)} className="muted"><Trash2 size={13} /></button>
              </div>
            );
          })}
        </div>
      )}
    </Section>
  );
}

/* ───── Caixinhas ───── */
function Jars() {
  const list = useEntries('jar');
  const { put, del } = useEntryActions();
  const [f, setF] = useState({ name: '', target: '', emoji: '🎯' });
  const [adding, setAdding] = useState(false);
  return (
    <Section title="Caixinhas de metas" action={<button onClick={() => setAdding(!adding)} className="text-[13px] font-semibold muted">{adding ? 'Fechar' : '+ Caixinha'}</button>}>
      {adding && (
        <div className="glass mb-2 space-y-2 p-3">
          <div className="flex gap-1.5">{['🎯', '✈️', '🏠', '🚗', '🛟', '💍', '🎓', '👶'].map((e) => <button key={e} onClick={() => setF({ ...f, emoji: e })} className={cn('grid h-10 w-10 place-items-center rounded-full text-[20px]', f.emoji === e ? 'bg-black/15 dark:bg-white/20' : '')}>{e}</button>)}</div>
          <input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="Para quê? (ex.: Reserva de emergência)" className={inputCls} />
          <input value={f.target} onChange={(e) => setF({ ...f, target: e.target.value.replace(/[^\d.,]/g, '') })} inputMode="decimal" placeholder="Meta (R$)" className={inputCls} />
          <Button variant="primary" className="w-full" disabled={!f.name.trim() || !(parseMoney(f.target) > 0)} onClick={() => { put('jar', { title: f.name.trim(), data: { target: parseMoney(f.target), saved: 0, emoji: f.emoji } }); setF({ name: '', target: '', emoji: '🎯' }); setAdding(false); }}>Criar caixinha</Button>
        </div>
      )}
      {!list.length && !adding && <p className="glass p-4 text-[13.5px] muted">Separe o dinheiro por objetivo: reserva, viagem, casa… e acompanhe juntos.</p>}
      <div className="grid grid-cols-2 gap-2">
        {list.map((j) => {
          const pct = Math.min(100, ((Number(j.data.saved) || 0) / (Number(j.data.target) || 1)) * 100);
          return (
            <motion.div key={j.id} className="glass p-3.5">
              <div className="flex items-start"><span className="flex-1 text-[24px]">{j.data.emoji}</span><button onClick={() => window.confirm('Remover caixinha?') && del(j.id)} className="muted"><Trash2 size={12} /></button></div>
              <p className="mt-1 truncate text-[14px] font-semibold">{j.title}</p>
              <p className="text-[12px] tabular-nums muted">{money(j.data.saved || 0)} de {money(j.data.target)}</p>
              <Progress value={pct} className="mt-2" />
              <div className="mt-2 flex gap-1.5">
                <button onClick={() => { const v = parseMoney(window.prompt('Quanto guardar?') ?? ''); if (v > 0) { const saved = (Number(j.data.saved) || 0) + v; put('jar', { data: { ...j.data, saved } }, j); if (saved >= j.data.target) celebrate(`Meta "${j.title}" batida! 🎉`); } }} className="flex h-8 flex-1 items-center justify-center rounded-full bg-black text-[12px] font-bold text-white dark:bg-white dark:text-black"><Plus size={13} /> Guardar</button>
                <button onClick={() => { const v = parseMoney(window.prompt('Quanto tirar?') ?? ''); if (v > 0) put('jar', { data: { ...j.data, saved: Math.max(0, (Number(j.data.saved) || 0) - v) } }, j); }} className="h-8 rounded-full px-2.5 text-[12px] font-semibold muted">Tirar</button>
              </div>
            </motion.div>
          );
        })}
      </div>
    </Section>
  );
}

/* ───── Cartões ───── */
function Cards() {
  const list = useEntries('card');
  const { put, del } = useEntryActions();
  const [f, setF] = useState({ name: '', close: '', due: '', limit: '' });
  const [adding, setAdding] = useState(false);
  const next = (day: number) => { const n = new Date(); const d = new Date(n.getFullYear(), n.getMonth(), day); if (d < new Date(n.getFullYear(), n.getMonth(), n.getDate())) d.setMonth(d.getMonth() + 1); return d; };
  const fmt = (d: Date) => d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' });
  return (
    <Section title="Cartões" action={<button onClick={() => setAdding(!adding)} className="text-[13px] font-semibold muted">{adding ? 'Fechar' : '+ Cartão'}</button>}>
      {adding && (
        <div className="glass mb-2 space-y-2 p-3">
          <input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="Nome do cartão" className={inputCls} />
          <div className="grid grid-cols-3 gap-2">
            <input value={f.close} onChange={(e) => setF({ ...f, close: e.target.value.replace(/\D/g, '').slice(0, 2) })} inputMode="numeric" placeholder="Fecha dia" className={inputCls} />
            <input value={f.due} onChange={(e) => setF({ ...f, due: e.target.value.replace(/\D/g, '').slice(0, 2) })} inputMode="numeric" placeholder="Vence dia" className={inputCls} />
            <input value={f.limit} onChange={(e) => setF({ ...f, limit: e.target.value.replace(/[^\d.,]/g, '') })} inputMode="decimal" placeholder="Limite R$" className={inputCls} />
          </div>
          <Button variant="primary" className="w-full" disabled={!f.name.trim() || !Number(f.close) || !Number(f.due)} onClick={() => { put('card', { title: f.name.trim(), data: { close: Math.min(31, Number(f.close)), due: Math.min(31, Number(f.due)), limit: parseMoney(f.limit) || 0 } }); setF({ name: '', close: '', due: '', limit: '' }); setAdding(false); }}>Adicionar cartão</Button>
        </div>
      )}
      {!list.length && !adding && <p className="glass p-4 text-[13.5px] muted">Cadastre fechamento e vencimento e o app mostra o melhor dia para comprar e quando a fatura vence.</p>}
      <div className="space-y-2">
        {list.map((c) => {
          const best = next((c.data.close % 31) + 1), due = next(c.data.due);
          const days = Math.ceil((due.getTime() - Date.now()) / 86400000);
          return (
            <div key={c.id} className="glass flex items-center gap-3 p-3.5">
              <span className="text-[24px]">💳</span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[14.5px] font-semibold">{c.title}</p>
                <p className="text-[12px] muted">Fecha dia {c.data.close} · vence dia {c.data.due}{c.data.limit ? ` · limite ${money(c.data.limit)}` : ''}</p>
                <p className="text-[12px] font-semibold" style={{ color: EMERALD }}>Melhor dia de compra: {fmt(best)}</p>
              </div>
              <div className="text-right"><p className={cn('text-[13px] font-bold', days <= 3 ? 'text-red-500' : '')}>{days <= 0 ? 'hoje' : `${days}d`}</p><p className="text-[10.5px] muted">p/ vencer</p></div>
              <button onClick={() => window.confirm('Remover cartão?') && del(c.id)} className="muted"><Trash2 size={13} /></button>
            </div>
          );
        })}
      </div>
    </Section>
  );
}

/* ───── Divisão justa ───── */
function FairSplit() {
  const { rows, me, partner } = useAtlas();
  const cfgE = useEntries('fairsplit')[0];
  const { put } = useEntryActions();
  const [edit, setEdit] = useState(false);
  const [inc, setInc] = useState<Record<string, string>>({});
  if (!me || !partner || partner.pending) return null;
  const incomes: Record<string, number> = cfgE?.data.incomes ?? {};
  const a = incomes[me.id] || 0, b = incomes[partner.id] || 0;
  const ym = ymd().slice(0, 7);
  const shared = rows('transactions').filter((t) => t.type === 'expense' && t.scope === 'shared' && isPaid(t) && t.occurredOn.startsWith(ym));
  const total = shared.reduce((s, t) => s + t.amount, 0);
  const paidA = shared.filter((t) => t.createdBy === me.id).reduce((s, t) => s + t.amount, 0);
  const shareA = a + b > 0 ? a / (a + b) : 0.5;
  const dueA = total * shareA;
  const diff = paidA - dueA;
  const pn = firstName(partner.displayName);
  return (
    <Section title="Divisão justa das contas da casa" action={<button onClick={() => { setInc({ [me.id]: a ? String(a) : '', [partner.id]: b ? String(b) : '' }); setEdit(!edit); }} className="text-[13px] font-semibold muted">{edit ? 'Fechar' : 'Rendas'}</button>}>
      {edit ? (
        <div className="glass space-y-2 p-3">
          <p className="text-[12.5px] muted">Renda mensal de cada um. Cada pessoa contribui na proporção do que ganha.</p>
          <input value={inc[me.id] ?? ''} onChange={(e) => setInc({ ...inc, [me.id]: e.target.value.replace(/[^\d.,]/g, '') })} inputMode="decimal" placeholder="Sua renda (R$)" className={inputCls} />
          <input value={inc[partner.id] ?? ''} onChange={(e) => setInc({ ...inc, [partner.id]: e.target.value.replace(/[^\d.,]/g, '') })} inputMode="decimal" placeholder={`Renda de ${pn} (R$)`} className={inputCls} />
          <Button variant="primary" className="w-full" onClick={() => { put('fairsplit', { title: 'Rendas', data: { incomes: { [me.id]: parseMoney(inc[me.id] ?? '') || 0, [partner.id]: parseMoney(inc[partner.id] ?? '') || 0 } } }, cfgE); setEdit(false); }}>Salvar</Button>
        </div>
      ) : (
        <div className="glass p-4">
          {a + b === 0 ? <p className="text-[13.5px] muted">Informe as rendas para calcular quanto cada um deveria pagar das contas da casa. Sem rendas, a divisão é meio a meio.</p> : <p className="text-[13px] muted">Você {Math.round(shareA * 100)}% · {pn} {Math.round((1 - shareA) * 100)}%</p>}
          <p className="mt-2 text-[13.5px]">Contas da casa no mês: <b className="tabular-nums">{money(total)}</b></p>
          <p className="text-[13.5px]">Sua parte justa: <b className="tabular-nums">{money(dueA)}</b> · você pagou <b className="tabular-nums">{money(paidA)}</b></p>
          {total > 0 && <p className="mt-2 text-[14.5px] font-bold" style={{ color: Math.abs(diff) < 1 ? EMERALD : undefined }}>{Math.abs(diff) < 1 ? 'Tudo equilibrado ✅' : diff > 0 ? `${pn} te deve ${money(diff)}` : `Você deve ${money(-diff)} para ${pn}`}</p>}
        </div>
      )}
    </Section>
  );
}
