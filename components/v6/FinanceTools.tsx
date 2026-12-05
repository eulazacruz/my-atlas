'use client';
/* Finanças › Planejar (parte 2): importar extrato, assinaturas, a receber, dízimo, calculadoras e relatório anual. */
import { AnimatePresence, motion } from 'framer-motion';
import { Check, FileUp, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useAtlas } from '@/components/providers/AtlasProvider';
import { useEntries, useEntryActions } from '@/components/ui/Collection';
import { Button, Section } from '@/components/ui/primitives';
import { TX_CATEGORIES } from '@/lib/constants';
import { celebrate } from '@/lib/fx';
import type { Transaction } from '@/lib/types';
import { cn, money, MONTHS, parseMoney, uid, ymd } from '@/lib/utils';
import { EMERALD } from './kit';

const inputCls = 'w-full rounded-2xl bg-black/[0.04] p-3 text-[15px] outline-none dark:bg-white/[0.06]';
const isPaid = (t: Transaction) => t.paid !== false;
const num = (s: string) => parseMoney(s) || 0;

export function FinanceTools() {
  return (
    <div>
      <ImportStatement />
      <Subscriptions />
      <Receivables />
      <Tithe />
      <Calculators />
      <YearReport />
    </div>
  );
}

/* ───── Importar extrato (CSV/OFX) ───── */
interface Row { id: string; date: string; desc: string; amount: number; type: 'income' | 'expense'; cat: string; on: boolean; dup: boolean }
const CAT_RULES: [RegExp, string][] = [
  [/mercad|supermerc|atacad|assai|carrefour|extra|p[aã]o de a[cç]ucar|hortifruti|padaria/i, 'Mercado'],
  [/uber|\b99\b|posto|combust|ipva|estacion|ped[aá]gio|onibus|metr[oô]/i, 'Transporte'],
  [/farm[aá]c|drogar|hospital|cl[ií]nica|m[eé]dic|odonto|exame|unimed|hapvida/i, 'Saúde'],
  [/ifood|rappi|restaurante|lanchonete|bar |cinema|netflix|spotify|disney|prime video|steam/i, 'Lazer'],
  [/energia|enel|energisa|[aá]gua|cagepa|internet|claro|vivo|tim|oi |condom[ií]nio|aluguel|g[aá]s/i, 'Contas'],
  [/pet|ra[cç][aã]o|veterin/i, 'Pet'],
  [/d[ií]zimo/i, 'Dízimo'], [/oferta/i, 'Oferta'], [/igreja/i, 'Igreja'],
  [/leroy|casa|m[oó]veis|magazine|americanas|amazon|mercado livre|shopee/i, 'Casa'],
];
const guessCat = (d: string) => CAT_RULES.find(([re]) => re.test(d))?.[1] ?? 'Outros';
function toISO(s: string) {
  const t = s.trim();
  let m = t.match(/^(\d{4})-(\d{2})-(\d{2})/); if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = t.match(/^(\d{2})\/(\d{2})\/(\d{2,4})/); if (m) return `${m[3].length === 2 ? `20${m[3]}` : m[3]}-${m[2]}-${m[1]}`;
  m = t.match(/^(\d{4})(\d{2})(\d{2})/); if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  return null;
}
function parseAmount(s: string) {
  const t = s.replace(/[R$\s]/g, '');
  if (/,\d{1,2}$/.test(t)) return Number(t.replace(/\./g, '').replace(',', '.'));
  return Number(t.replace(/,/g, ''));
}
function splitCsv(line: string, d: string) {
  const out: string[] = []; let cur = '', q = false;
  for (const ch of line) { if (ch === '"') q = !q; else if (ch === d && !q) { out.push(cur); cur = ''; } else cur += ch; }
  out.push(cur); return out.map((x) => x.trim());
}
export function parseStatement(text: string, positiveIsExpense: boolean): Omit<Row, 'id' | 'on' | 'dup'>[] {
  if (/<STMTTRN>/i.test(text)) {
    return [...text.matchAll(/<STMTTRN>([\s\S]*?)<\/STMTTRN>/gi)].map((m) => {
      const b = m[1];
      const amt = Number((b.match(/<TRNAMT>\s*([-\d.,]+)/i)?.[1] ?? '0').replace(',', '.'));
      const date = toISO(b.match(/<DTPOSTED>\s*(\d{8})/i)?.[1] ?? '') ?? ymd();
      const desc = (b.match(/<MEMO>\s*([^<\r\n]+)/i)?.[1] ?? b.match(/<NAME>\s*([^<\r\n]+)/i)?.[1] ?? 'Lançamento').trim();
      return { date, desc, amount: Math.abs(amt), type: amt < 0 ? 'expense' as const : 'income' as const, cat: guessCat(desc) };
    }).filter((r) => r.amount > 0);
  }
  const lines = text.replace(/\r/g, '').split('\n').filter((l) => l.trim());
  if (lines.length < 2) return [];
  const d = (lines[0].match(/;/g)?.length ?? 0) > (lines[0].match(/,/g)?.length ?? 0) ? ';' : ',';
  const head = splitCsv(lines[0], d).map((h) => h.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''));
  const iDate = head.findIndex((h) => /^(data|date)/.test(h));
  const iAmt = head.findIndex((h) => /(valor|amount|quantia)/.test(h));
  const iDesc = head.findIndex((h) => /(descri|title|historico|lancamento|estabelecimento|memo)/.test(h));
  if (iDate < 0 || iAmt < 0) return [];
  return lines.slice(1).map((l) => {
    const c = splitCsv(l, d);
    const date = toISO(c[iDate] ?? ''); const raw = parseAmount(c[iAmt] ?? '');
    if (!date || !Number.isFinite(raw) || raw === 0) return null;
    const desc = (iDesc >= 0 ? c[iDesc] : c.find((x, k) => k !== iDate && k !== iAmt)) || 'Lançamento';
    const expense = positiveIsExpense ? raw > 0 : raw < 0;
    return { date, desc, amount: Math.abs(raw), type: expense ? 'expense' as const : 'income' as const, cat: guessCat(desc) };
  }).filter(Boolean) as Omit<Row, 'id' | 'on' | 'dup'>[];
}
function ImportStatement() {
  const { me, rows, save } = useAtlas();
  const [open, setOpen] = useState(false);
  const [card, setCard] = useState(false);
  const [raw, setRaw] = useState('');
  const [items, setItems] = useState<Row[]>([]);
  const [msg, setMsg] = useState('');
  const load = (text: string, isCard = card) => {
    setRaw(text);
    const tx = rows('transactions');
    const parsed = parseStatement(text, isCard).map((r) => {
      const dup = tx.some((t) => t.occurredOn === r.date && Math.abs(t.amount - r.amount) < 0.01);
      return { ...r, id: uid(), on: !dup, dup };
    });
    setItems(parsed);
    setMsg(parsed.length ? '' : 'Não reconheci o arquivo. Use o CSV ou OFX exportado pelo app do banco.');
  };
  const chosen = items.filter((i) => i.on);
  return (
    <Section title="Importar extrato">
      {!open ? (
        <button onClick={() => setOpen(true)} className="glass flex w-full items-center gap-3 p-4 text-left"><FileUp size={22} /><span className="flex-1"><span className="block text-[15px] font-semibold">Importar CSV ou OFX do banco</span><span className="block text-[12.5px] muted">Nubank, Inter, C6, Itaú… os lançamentos entram categorizados</span></span></button>
      ) : (
        <div className="glass space-y-2 p-3">
          <label className="flex cursor-pointer items-center justify-center gap-2 rounded-2xl border border-dashed border-black/25 py-4 text-[14px] font-semibold dark:border-white/25"><FileUp size={18} /> Escolher arquivo
            <input type="file" accept=".csv,.ofx,.txt,text/csv,application/x-ofx" className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; if (f) load(await f.text()); e.target.value = ''; }} />
          </label>
          <button onClick={() => { const v = !card; setCard(v); if (raw) load(raw, v); }} className={cn('w-full rounded-full py-2 text-[12.5px] font-semibold', card ? 'bg-black text-white dark:bg-white dark:text-black' : 'bg-black/[0.05] dark:bg-white/[0.07]')}>💳 É fatura de cartão (valores positivos são gastos)</button>
          {msg && <p className="text-[13px] text-red-500">{msg}</p>}
          {items.length > 0 && (
            <>
              <p className="text-[12.5px] muted">{items.length} lançamentos · {items.filter((i) => i.dup).length} parecem já cadastrados (desmarcados)</p>
              <div className="max-h-[50vh] space-y-1 overflow-y-auto">
                {items.map((it) => (
                  <div key={it.id} className={cn('flex items-center gap-2 rounded-xl p-2', it.on ? 'bg-black/[0.04] dark:bg-white/[0.06]' : 'opacity-45')}>
                    <button onClick={() => setItems(items.map((x) => (x.id === it.id ? { ...x, on: !x.on } : x)))} className={cn('grid h-5 w-5 shrink-0 place-items-center rounded-md border', it.on ? 'border-emerald-500 bg-emerald-500 text-white' : 'border-black/25 dark:border-white/30')}>{it.on && <Check size={12} />}</button>
                    <div className="min-w-0 flex-1"><p className="truncate text-[13px] font-medium">{it.desc}</p><p className="text-[11px] muted">{it.date.split('-').reverse().join('/')} · <select value={it.cat} onChange={(e) => setItems(items.map((x) => (x.id === it.id ? { ...x, cat: e.target.value } : x)))} className="bg-transparent outline-none">{TX_CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select></p></div>
                    <p className={cn('text-[13px] font-semibold tabular-nums', it.type === 'income' && 'text-emerald-600')}>{it.type === 'income' ? '+' : '−'}{money(it.amount)}</p>
                  </div>
                ))}
              </div>
              <Button variant="primary" className="w-full" disabled={!chosen.length || !me} onClick={() => { const now = new Date().toISOString(); chosen.forEach((r) => save('transactions', { id: uid(), createdBy: me!.id, type: r.type, scope: 'individual', amount: r.amount, description: r.desc.slice(0, 80), category: r.type === 'income' ? 'Renda' : r.cat, occurredOn: r.date, createdAt: now, paid: true, recurring: false, series: null, dueDay: null })); celebrate(`${chosen.length} lançamentos importados 📥`); setItems([]); setRaw(''); setOpen(false); }}>Importar {chosen.length}</Button>
            </>
          )}
          <button onClick={() => { setOpen(false); setItems([]); }} className="w-full py-1 text-[12.5px] muted">Fechar</button>
        </div>
      )}
    </Section>
  );
}

/* ───── Assinaturas ───── */
function Subscriptions() {
  const list = useEntries('sub');
  const { put, del } = useEntryActions();
  const [f, setF] = useState({ name: '', price: '', cycle: 'm', day: '' });
  const [adding, setAdding] = useState(false);
  const monthly = list.reduce((s, e) => s + (e.data.cycle === 'y' ? e.data.price / 12 : e.data.price), 0);
  const nextDate = (day: number) => { const n = new Date(); const d = new Date(n.getFullYear(), n.getMonth(), day); if (d < new Date(n.getFullYear(), n.getMonth(), n.getDate())) d.setMonth(d.getMonth() + 1); return d; };
  return (
    <Section title="Assinaturas" action={<button onClick={() => setAdding(!adding)} className="text-[13px] font-semibold muted">{adding ? 'Fechar' : '+ Assinatura'}</button>}>
      {adding && (
        <div className="glass mb-2 space-y-2 p-3">
          <input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="Nome (Netflix, Spotify, academia…)" className={inputCls} />
          <div className="grid grid-cols-3 gap-2">
            <input value={f.price} onChange={(e) => setF({ ...f, price: e.target.value.replace(/[^\d.,]/g, '') })} inputMode="decimal" placeholder="Valor" className={inputCls} />
            <select value={f.cycle} onChange={(e) => setF({ ...f, cycle: e.target.value })} className={inputCls}><option value="m">Mensal</option><option value="y">Anual</option></select>
            <input value={f.day} onChange={(e) => setF({ ...f, day: e.target.value.replace(/\D/g, '').slice(0, 2) })} inputMode="numeric" placeholder="Dia" className={inputCls} />
          </div>
          <Button variant="primary" className="w-full" disabled={!f.name.trim() || !(num(f.price) > 0)} onClick={() => { put('sub', { title: f.name.trim(), data: { price: num(f.price), cycle: f.cycle, day: Math.min(28, Number(f.day) || 1) } }); setF({ name: '', price: '', cycle: 'm', day: '' }); setAdding(false); }}>Adicionar</Button>
        </div>
      )}
      {list.length > 0 ? (
        <div className="glass p-3">
          <p className="text-[13px] muted">Total por mês</p><p className="text-[24px] font-bold tabular-nums">{money(monthly)}</p><p className="text-[12px] muted">{money(monthly * 12)} por ano</p>
          <div className="mt-2">
            {list.sort((a, b) => nextDate(a.data.day).getTime() - nextDate(b.data.day).getTime()).map((e) => { const nd = nextDate(e.data.day); const days = Math.ceil((nd.getTime() - Date.now()) / 86400000); return (
              <div key={e.id} className="flex items-center gap-2 border-b py-2 last:border-0 hairline">
                <div className="min-w-0 flex-1"><p className="truncate text-[14px] font-semibold">{e.title}</p><p className="text-[11.5px] muted">{e.data.cycle === 'y' ? 'anual' : 'mensal'} · dia {e.data.day}</p></div>
                <span className={cn('text-[11.5px] font-bold', days <= 3 ? 'text-red-500' : 'muted')}>{days <= 0 ? 'hoje' : `em ${days}d`}</span>
                <p className="text-[14px] font-semibold tabular-nums">{money(e.data.price)}</p>
                <button onClick={() => window.confirm('Remover assinatura?') && del(e.id)} className="muted"><Trash2 size={13} /></button>
              </div>
            ); })}
          </div>
          <p className="mt-2 text-[12px] muted">💡 Cancelar uma de {money(Math.max(...list.map((e) => e.data.price)))} libera {money(Math.max(...list.map((e) => e.data.price)) * 12)} por ano.</p>
        </div>
      ) : !adding && <p className="glass p-4 text-[13.5px] muted">Liste as assinaturas e veja quanto elas somam por mês e por ano.</p>}
    </Section>
  );
}

/* ───── A receber ───── */
function Receivables() {
  const list = useEntries('loan').filter((e) => !e.done);
  const { put, del } = useEntryActions();
  const [f, setF] = useState({ who: '', amount: '', due: '' });
  const [adding, setAdding] = useState(false);
  const total = list.reduce((s, e) => s + (e.data.amount - (e.data.got || 0)), 0);
  return (
    <Section title="Dinheiro a receber" action={<button onClick={() => setAdding(!adding)} className="text-[13px] font-semibold muted">{adding ? 'Fechar' : '+ Empréstimo'}</button>}>
      {adding && (
        <div className="glass mb-2 space-y-2 p-3">
          <input value={f.who} onChange={(e) => setF({ ...f, who: e.target.value })} placeholder="Quem te deve?" className={inputCls} />
          <div className="grid grid-cols-2 gap-2"><input value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value.replace(/[^\d.,]/g, '') })} inputMode="decimal" placeholder="Valor" className={inputCls} /><input type="date" value={f.due} onChange={(e) => setF({ ...f, due: e.target.value })} className={inputCls} /></div>
          <Button variant="primary" className="w-full" disabled={!f.who.trim() || !(num(f.amount) > 0)} onClick={() => { put('loan', { title: f.who.trim(), date: f.due || null, data: { amount: num(f.amount), got: 0, lent: ymd() } }); setF({ who: '', amount: '', due: '' }); setAdding(false); }}>Salvar</Button>
        </div>
      )}
      {list.length > 0 ? (
        <div className="glass p-3">
          <p className="text-[13px] muted">Total a receber</p><p className="text-[24px] font-bold tabular-nums" style={{ color: EMERALD }}>{money(total)}</p>
          {list.map((e) => { const left = e.data.amount - (e.data.got || 0); const late = e.date && e.date < ymd(); return (
            <div key={e.id} className="flex items-center gap-2 border-b py-2 last:border-0 hairline">
              <div className="min-w-0 flex-1"><p className="truncate text-[14px] font-semibold">{e.title}</p><p className={cn('text-[11.5px]', late ? 'font-bold text-red-500' : 'muted')}>{e.date ? `${late ? 'venceu' : 'vence'} ${e.date.split('-').reverse().join('/')}` : 'sem prazo'}{e.data.got ? ` · recebido ${money(e.data.got)}` : ''}</p></div>
              <p className="text-[14px] font-semibold tabular-nums">{money(left)}</p>
              <button onClick={() => { const v = num(window.prompt('Quanto recebeu?', String(left)) ?? ''); if (v > 0) { const got = (e.data.got || 0) + v; put('loan', { done: got >= e.data.amount - 0.01, data: { ...e.data, got } }, e); if (got >= e.data.amount - 0.01) celebrate('Recebido por completo ✅'); } }} className="rounded-full bg-black px-2.5 py-1 text-[11.5px] font-bold text-white dark:bg-white dark:text-black">Recebi</button>
              <button onClick={() => window.confirm('Remover?') && del(e.id)} className="muted"><Trash2 size={13} /></button>
            </div>
          ); })}
        </div>
      ) : !adding && <p className="glass p-4 text-[13.5px] muted">Anote quem te deve, quanto e até quando. Sem constrangimento de esquecer.</p>}
    </Section>
  );
}

/* ───── Dízimo e ofertas ───── */
function Tithe() {
  const { rows } = useAtlas();
  const [pct, setPct] = useState(() => { try { return Number(localStorage.getItem('my-atlas:tithe-pct')) || 10; } catch { return 10; } });
  const ym = ymd().slice(0, 7);
  const tx = rows('transactions').filter((t) => t.occurredOn.startsWith(ym) && isPaid(t));
  const inc = tx.filter((t) => t.type === 'income').reduce((s, t) => s + t.amount, 0);
  const dizimo = tx.filter((t) => t.type === 'expense' && t.category === 'Dízimo').reduce((s, t) => s + t.amount, 0);
  const oferta = tx.filter((t) => t.type === 'expense' && (t.category === 'Oferta' || t.category === 'Igreja')).reduce((s, t) => s + t.amount, 0);
  const due = inc * (pct / 100);
  return (
    <Section title="Dízimo e ofertas">
      <div className="glass p-4">
        <div className="flex items-center justify-between"><p className="text-[13px] muted">Entradas do mês: <b className="tabular-nums">{money(inc)}</b></p><select value={pct} onChange={(e) => { setPct(Number(e.target.value)); try { localStorage.setItem('my-atlas:tithe-pct', e.target.value); } catch { /* noop */ } }} className="rounded-full bg-black/[0.05] px-2 py-1 text-[12.5px] font-semibold outline-none dark:bg-white/[0.07]">{[5, 10, 12, 15, 20].map((p) => <option key={p} value={p}>{p}%</option>)}</select></div>
        <div className="mt-2 grid grid-cols-3 gap-2 text-center">
          <div className="glass-thin p-2"><p className="text-[11px] muted">Dízimo ({pct}%)</p><p className="font-bold tabular-nums">{money(due)}</p></div>
          <div className="glass-thin p-2"><p className="text-[11px] muted">Já entregue</p><p className="font-bold tabular-nums" style={{ color: EMERALD }}>{money(dizimo)}</p></div>
          <div className="glass-thin p-2"><p className="text-[11px] muted">Ofertas</p><p className="font-bold tabular-nums">{money(oferta)}</p></div>
        </div>
        <p className="mt-2 text-[12.5px] muted">{inc === 0 ? 'Lance as entradas do mês para calcular.' : due - dizimo > 0.5 ? `Falta ${money(due - dizimo)} para completar ${pct}% das entradas.` : 'Dízimo do mês completo 🙌'} Lance como despesa nas categorias Dízimo ou Oferta.</p>
      </div>
    </Section>
  );
}

/* ───── Calculadoras ───── */
function Calculators() {
  const [tab, setTab] = useState<'juros' | 'fin' | 'vista'>('juros');
  return (
    <Section title="Calculadoras">
      <div className="glass p-3">
        <div className="mb-3 flex gap-1.5">{([['juros', 'Juros compostos'], ['fin', 'Financiamento'], ['vista', 'À vista ou parcelado?']] as const).map(([k, l]) => <button key={k} onClick={() => setTab(k)} className={cn('h-9 flex-1 rounded-full text-[12px] font-bold', tab === k ? 'bg-black text-white dark:bg-white dark:text-black' : 'bg-black/[0.05] dark:bg-white/[0.07]')}>{l}</button>)}</div>
        <AnimatePresence mode="wait"><motion.div key={tab} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>{tab === 'juros' ? <Compound /> : tab === 'fin' ? <Financing /> : <CashVsInstall />}</motion.div></AnimatePresence>
      </div>
    </Section>
  );
}
const F = ({ label, v, set, suf }: { label: string; v: string; set: (s: string) => void; suf?: string }) => (
  <label className="block"><span className="text-[11.5px] font-semibold muted">{label}</span><div className="flex items-center gap-1"><input value={v} onChange={(e) => set(e.target.value.replace(/[^\d.,]/g, ''))} inputMode="decimal" className={cn(inputCls, '!py-2')} />{suf && <span className="text-[12px] muted">{suf}</span>}</div></label>
);
function Compound() {
  const [p, setP] = useState('1000'); const [m, setM] = useState('300'); const [r, setR] = useState('0,9'); const [n, setN] = useState('60');
  const res = useMemo(() => { const i = num(r) / 100, N = Math.round(num(n)); let v = num(p); for (let k = 0; k < N; k++) v = v * (1 + i) + num(m); const inv = num(p) + num(m) * N; return { v, inv, j: v - inv }; }, [p, m, r, n]);
  return (
    <div>
      <div className="grid grid-cols-2 gap-2"><F label="Valor inicial" v={p} set={setP} /><F label="Aporte por mês" v={m} set={setM} /><F label="Rendimento" v={r} set={setR} suf="% a.m." /><F label="Meses" v={n} set={setN} /></div>
      <div className="mt-3 rounded-2xl p-3" style={{ background: `${EMERALD}1a` }}><p className="text-[12.5px] muted">Você terá</p><p className="text-[26px] font-bold tabular-nums">{money(res.v)}</p><p className="text-[12.5px] muted">Investiu {money(res.inv)} · juros ganhos <b style={{ color: EMERALD }}>{money(res.j)}</b></p></div>
      <p className="mt-2 text-[11.5px] muted">Referência: 0,9% a.m. ≈ 11,4% ao ano. Simulação sem impostos nem inflação.</p>
    </div>
  );
}
function Financing() {
  const [v, setV] = useState('200000'); const [r, setR] = useState('0,8'); const [n, setN] = useState('360');
  const res = useMemo(() => {
    const P = num(v), i = num(r) / 100, N = Math.max(1, Math.round(num(n)));
    const price = i ? (P * i) / (1 - Math.pow(1 + i, -N)) : P / N;
    const amort = P / N, sac1 = amort + P * i, sacN = amort + amort * i;
    const sacTotal = amort * N + i * (P * (N + 1)) / 2;
    return { price, priceTotal: price * N, sac1, sacN, sacTotal };
  }, [v, r, n]);
  return (
    <div>
      <div className="grid grid-cols-3 gap-2"><F label="Valor" v={v} set={setV} /><F label="Juros" v={r} set={setR} suf="% a.m." /><F label="Parcelas" v={n} set={setN} /></div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <div className="rounded-2xl bg-black/[0.04] p-3 dark:bg-white/[0.06]"><p className="text-[12px] font-bold">Price (parcela fixa)</p><p className="text-[18px] font-bold tabular-nums">{money(res.price)}</p><p className="text-[11.5px] muted">Total {money(res.priceTotal)}</p></div>
        <div className="rounded-2xl bg-black/[0.04] p-3 dark:bg-white/[0.06]"><p className="text-[12px] font-bold">SAC (parcela cai)</p><p className="text-[18px] font-bold tabular-nums">{money(res.sac1)}</p><p className="text-[11.5px] muted">até {money(res.sacN)} · total {money(res.sacTotal)}</p></div>
      </div>
      <p className="mt-2 text-[12px] muted">No SAC você paga {money(res.priceTotal - res.sacTotal)} a menos de juros, mas começa com parcela maior.</p>
    </div>
  );
}
function CashVsInstall() {
  const [cash, setCash] = useState('900'); const [n, setN] = useState('10'); const [p, setP] = useState('100'); const [r, setR] = useState('0,9');
  const res = useMemo(() => { const i = num(r) / 100, N = Math.round(num(n)); const pv = i ? num(p) * (1 - Math.pow(1 + i, -N)) / i : num(p) * N; return { pv, total: num(p) * N }; }, [n, p, r]);
  const better = num(cash) <= res.pv ? 'vista' : 'parcelado';
  return (
    <div>
      <div className="grid grid-cols-2 gap-2"><F label="Preço à vista" v={cash} set={setCash} /><F label="Rendimento do seu dinheiro" v={r} set={setR} suf="% a.m." /><F label="Nº de parcelas" v={n} set={setN} /><F label="Valor da parcela" v={p} set={setP} /></div>
      <div className="mt-3 rounded-2xl p-3" style={{ background: `${EMERALD}1a` }}>
        <p className="text-[16px] font-bold">{better === 'vista' ? '💵 Compensa pagar à vista' : '💳 Compensa parcelar (e deixar o dinheiro rendendo)'}</p>
        <p className="mt-1 text-[12.5px] muted">Parcelado custa {money(res.total)}; trazido a valor de hoje equivale a {money(res.pv)} contra {money(num(cash))} à vista.</p>
      </div>
      <p className="mt-2 text-[11.5px] muted">Só vale parcelar se o dinheiro realmente ficar investido e as parcelas couberem no orçamento.</p>
    </div>
  );
}

/* ───── Relatório anual ───── */
function YearReport() {
  const { rows } = useAtlas();
  const y = new Date().getFullYear();
  const tx = rows('transactions').filter((t) => t.occurredOn.startsWith(String(y)) && isPaid(t));
  const months = Array.from({ length: 12 }, (_, m) => {
    const k = `${y}-${String(m + 1).padStart(2, '0')}`;
    const mt = tx.filter((t) => t.occurredOn.startsWith(k));
    return { inc: mt.filter((t) => t.type === 'income').reduce((s, t) => s + t.amount, 0), out: mt.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0) };
  });
  const inc = months.reduce((s, m) => s + m.inc, 0), out = months.reduce((s, m) => s + m.out, 0);
  const max = Math.max(1, ...months.flatMap((m) => [m.inc, m.out]));
  const cats = new Map<string, number>(); tx.filter((t) => t.type === 'expense').forEach((t) => cats.set(t.category, (cats.get(t.category) ?? 0) + t.amount));
  const top = [...cats.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
  if (!tx.length) return null;
  return (
    <Section title={`Relatório de ${y}`}>
      <div className="glass p-4">
        <div className="grid grid-cols-3 gap-2 text-center">
          <div><p className="text-[11px] muted">Entradas</p><p className="text-[15px] font-bold tabular-nums" style={{ color: EMERALD }}>{money(inc)}</p></div>
          <div><p className="text-[11px] muted">Saídas</p><p className="text-[15px] font-bold tabular-nums">{money(out)}</p></div>
          <div><p className="text-[11px] muted">Poupado</p><p className={cn('text-[15px] font-bold tabular-nums', inc - out < 0 && 'text-red-500')}>{inc ? `${Math.round(((inc - out) / inc) * 100)}%` : '—'}</p></div>
        </div>
        <div className="mt-4 flex h-28 items-end gap-1">
          {months.map((m, k) => (
            <div key={k} className="flex flex-1 flex-col items-center gap-0.5">
              <div className="flex h-24 w-full items-end justify-center gap-[2px]">
                <div className="w-1/2 rounded-t-sm" style={{ height: `${(m.inc / max) * 100}%`, background: EMERALD }} />
                <div className="w-1/2 rounded-t-sm bg-black/40 dark:bg-white/40" style={{ height: `${(m.out / max) * 100}%` }} />
              </div>
              <span className="text-[9px] muted">{MONTHS[k].slice(0, 1).toUpperCase()}</span>
            </div>
          ))}
        </div>
        <p className="mb-1 mt-4 text-[12px] font-semibold uppercase tracking-wider muted">Onde mais gastaram</p>
        {top.map(([c, v]) => <div key={c} className="flex justify-between py-0.5 text-[13.5px]"><span>{c}</span><span className="tabular-nums">{money(v)} <span className="muted">· {out ? Math.round((v / out) * 100) : 0}%</span></span></div>)}
      </div>
    </Section>
  );
}
