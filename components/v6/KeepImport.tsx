'use client';
/* Importar gastos escritos do seu jeito (Google Keep, bloco de notas, WhatsApp…): cola ou compartilha a nota e o app organiza. */
import { AnimatePresence, motion } from 'framer-motion';
import { ClipboardPaste, Sparkles, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useAtlas } from '@/components/providers/AtlasProvider';
import { TX_CATEGORIES } from '@/lib/constants';
import { parseExpenses, type ParsedTx } from '@/lib/expenseParse';
import { celebrate, playSound } from '@/lib/fx';
import { AtlasNative, isNative } from '@/lib/native';
import { cn, uid } from '@/lib/utils';

const money = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const KEEP_HINT = 'No Keep: abra a nota → ⋮ → Enviar → Vivalo. Ou copie o texto e toque em Colar.';

export const openImport = (text = '') => window.dispatchEvent(new CustomEvent('atlas:import-text', { detail: text }));

/** Recebe textos compartilhados pelo Android (Keep → Enviar → Vivalo). */
export function KeepImportHost() {
  const [open, setOpen] = useState<string | null>(null);
  useEffect(() => {
    const on = (e: Event) => setOpen((e as CustomEvent<string>).detail ?? '');
    window.addEventListener('atlas:import-text', on);
    const pull = () => { if (isNative()) AtlasNative.getSharedText().then((r) => { if (r?.text) setOpen(r.text); }).catch(() => {}); };
    pull();
    window.addEventListener('atlas:share', pull);
    const vis = () => document.visibilityState === 'visible' && pull();
    document.addEventListener('visibilitychange', vis);
    return () => { window.removeEventListener('atlas:import-text', on); window.removeEventListener('atlas:share', pull); document.removeEventListener('visibilitychange', vis); };
  }, []);
  return <AnimatePresence>{open !== null && <Importer initial={open} onClose={() => setOpen(null)} />}</AnimatePresence>;
}

type Row = ParsedTx & { id: string; dup: boolean };

function Importer({ initial, onClose }: { initial: string; onClose: () => void }) {
  const { me, save, rows, partner } = useAtlas();
  const [text, setText] = useState(initial);
  const [step, setStep] = useState<'text' | 'review'>(initial.trim() ? 'review' : 'text');
  const [scope, setScope] = useState<'individual' | 'shared'>('individual');
  const [edit, setEdit] = useState<string | null>(null);
  const [asBills, setAsBills] = useState(false);
  const [fixed, setFixed] = useState(false);
  const existing = rows('transactions');
  const parsed = useMemo(() => parseExpenses(text), [text]);
  const [list, setList] = useState<Row[]>([]);
  useEffect(() => {
    setList(parsed.map((p) => {
      const dup = existing.some((t) => t.occurredOn === p.date && Math.abs(t.amount - p.amount) < 0.005 && t.description.toLowerCase() === p.description.toLowerCase());
      return { ...p, id: uid(), dup, ok: !dup };
    }));
  }, [parsed]); // eslint-disable-line react-hooks/exhaustive-deps

  const chosen = list.filter((r) => r.ok);
  const outTotal = chosen.filter((r) => r.type === 'expense').reduce((s, r) => s + r.amount, 0);
  const inTotal = chosen.filter((r) => r.type === 'income').reduce((s, r) => s + r.amount, 0);
  const upd = (id: string, p: Partial<Row>) => setList((l) => l.map((r) => (r.id === id ? { ...r, ...p } : r)));

  const paste = async () => {
    try {
      const t = isNative() ? (await AtlasNative.readClipboard()).text : await navigator.clipboard.readText();
      if (t) { setText(t); setStep('review'); }
    } catch { /* o usuário cola manualmente */ }
  };
  const importAll = () => {
    if (!me) return;
    const now = new Date().toISOString();
    chosen.forEach((r) => { const id = uid(); const fx = fixed && r.type === 'expense'; save('transactions', { id, createdBy: me.id, type: r.type, scope, amount: r.amount, description: r.description, category: r.category, occurredOn: r.date, createdAt: now, paid: !(asBills && r.type === 'expense'), recurring: fx, series: fx ? id : null, dueDay: fx ? Number(r.date.slice(8, 10)) : null }); });
    playSound('celebrate');
    celebrate(`${chosen.length} lançamento${chosen.length > 1 ? 's' : ''} importado${chosen.length > 1 ? 's' : ''} 💸`);
    onClose();
  };

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[80] flex items-end justify-center bg-black/50 backdrop-blur-sm" onClick={onClose}>
      <motion.div initial={{ y: 500 }} animate={{ y: 0 }} exit={{ y: 500 }} transition={{ type: 'spring', stiffness: 380, damping: 38 }} onClick={(e) => e.stopPropagation()}
        className="glass-strong flex max-h-[94dvh] w-full max-w-lg flex-col rounded-t-[32px] pb-[max(1rem,env(safe-area-inset-bottom))]">
        <div className="flex items-center gap-3 px-5 pb-3 pt-5">
          <span className="grid h-10 w-10 place-items-center rounded-[14px] bg-[#FBBC04]/20 text-[20px]">📝</span>
          <div className="min-w-0 flex-1"><p className="text-[18px] font-bold tracking-tight">Importar gastos</p><p className="truncate text-[12.5px] muted">{step === 'text' ? 'Do Keep ou de qualquer anotação' : `${list.length} linha${list.length !== 1 ? 's' : ''} entendida${list.length !== 1 ? 's' : ''}`}</p></div>
          <button onClick={onClose} aria-label="Fechar" className="grid h-9 w-9 place-items-center rounded-full muted"><X size={20} /></button>
        </div>

        {step === 'text' ? (
          <div className="flex min-h-0 flex-1 flex-col px-5">
            <textarea autoFocus rows={10} value={text} onChange={(e) => setText(e.target.value)} placeholder={'Escreva ou cole do seu jeito, por exemplo:\n\n24/11\nMercado 287,45\nUber 23\nFarmácia R$ 42,90\nSalário +2.500'} className="input min-h-[240px] flex-1 font-mono text-[14px] leading-relaxed" />
            <p className="mt-2 text-[12px] muted">{KEEP_HINT}</p>
            <div className="mt-4 flex gap-2">
              <button onClick={paste} className="glass-thin flex h-12 flex-1 items-center justify-center gap-2 rounded-full text-[15px] font-semibold"><ClipboardPaste size={17} /> Colar</button>
              <button disabled={!parsed.length} onClick={() => setStep('review')} className="flex h-12 flex-1 items-center justify-center gap-2 rounded-full bg-black text-[15px] font-semibold text-white disabled:opacity-30 dark:bg-white dark:text-black"><Sparkles size={16} /> Organizar</button>
            </div>
          </div>
        ) : (
          <>
            <div className="px-5">
              <div className="grid grid-cols-2 gap-2">
                <div className="glass-thin rounded-[18px] p-3"><p className="text-[11.5px] muted">Saídas</p><p className="text-[17px] font-bold tabular-nums">{money(outTotal)}</p></div>
                <div className="glass-thin rounded-[18px] p-3"><p className="text-[11.5px] muted">Entradas</p><p className="text-[17px] font-bold tabular-nums">{money(inTotal)}</p></div>
              </div>
              <div className="mt-3 flex gap-2">
                <button onClick={() => setAsBills(!asBills)} className={cn('h-9 flex-1 rounded-full text-[12.5px] font-semibold', asBills ? 'bg-black text-white dark:bg-white dark:text-black' : 'glass-thin')}>⏳ São contas a pagar</button>
                <button onClick={() => setFixed(!fixed)} className={cn('h-9 flex-1 rounded-full text-[12.5px] font-semibold', fixed ? 'bg-black text-white dark:bg-white dark:text-black' : 'glass-thin')}>🔁 Repetem todo mês</button>
              </div>
              {partner && !partner.pending && (
                <div className="mt-3 flex rounded-full bg-black/[0.05] p-1 dark:bg-white/[0.07]">
                  {(['individual', 'shared'] as const).map((s) => <button key={s} onClick={() => setScope(s)} className={cn('h-9 flex-1 rounded-full text-[13px] font-semibold transition', scope === s ? 'bg-black text-white dark:bg-white dark:text-black' : 'muted')}>{s === 'individual' ? 'Só meus' : 'Do casal'}</button>)}
                </div>
              )}
            </div>
            <div className="mt-3 min-h-0 flex-1 space-y-2 overflow-y-auto px-5 pb-2">
              {list.map((r, i) => (
                <motion.div key={r.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i * 0.025, 0.4) }} className={cn('glass-thin rounded-[20px] p-3 transition', !r.ok && 'opacity-45')}>
                  <div className="flex items-center gap-3">
                    <button onClick={() => upd(r.id, { ok: !r.ok })} aria-label={r.ok ? 'Não importar' : 'Importar'} className={cn('grid h-6 w-6 shrink-0 place-items-center rounded-full border text-[12px] font-bold', r.ok ? 'border-transparent bg-black text-white dark:bg-white dark:text-black' : 'border-current opacity-40')}>{r.ok ? '✓' : ''}</button>
                    <button onClick={() => setEdit(edit === r.id ? null : r.id)} className="min-w-0 flex-1 text-left">
                      <p className="truncate text-[14.5px] font-semibold">{r.description}</p>
                      <p className="truncate text-[12px] muted">{r.category} · {r.date.split('-').reverse().slice(0, 2).join('/')}{r.dup ? ' · já lançado' : ''}</p>
                    </button>
                    <span className={cn('shrink-0 text-[15px] font-bold tabular-nums', r.type === 'income' && 'text-emerald-500')}>{r.type === 'income' ? '+' : '−'}{money(r.amount)}</span>
                  </div>
                  <AnimatePresence>
                    {edit === r.id && (
                      <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                        <div className="space-y-2 pt-3">
                          <p className="truncate rounded-xl bg-black/[0.04] px-3 py-2 font-mono text-[11.5px] muted dark:bg-white/[0.05]">“{r.line}”</p>
                          <input value={r.description} onChange={(e) => upd(r.id, { description: e.target.value })} className="input !py-2.5 text-[14px]" />
                          <div className="flex gap-2">
                            <input type="number" inputMode="decimal" step="0.01" value={r.amount} onChange={(e) => upd(r.id, { amount: Number(e.target.value) || 0 })} className="input !py-2.5 text-[14px] tabular-nums" />
                            <input type="date" value={r.date} onChange={(e) => upd(r.id, { date: e.target.value })} className="input !py-2.5 text-[14px]" />
                          </div>
                          <div className="flex gap-1.5">
                            {(['expense', 'income'] as const).map((t) => <button key={t} onClick={() => upd(r.id, { type: t })} className={cn('h-8 flex-1 rounded-full text-[12.5px] font-semibold', r.type === t ? 'bg-black text-white dark:bg-white dark:text-black' : 'bg-black/[0.05] dark:bg-white/[0.07]')}>{t === 'expense' ? 'Saída' : 'Entrada'}</button>)}
                          </div>
                          <div className="no-scrollbar -mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
                            {TX_CATEGORIES.map((c) => <button key={c} onClick={() => upd(r.id, { category: c })} className={cn('h-8 shrink-0 rounded-full px-3 text-[12.5px] font-medium', r.category === c ? 'bg-black text-white dark:bg-white dark:text-black' : 'bg-black/[0.05] dark:bg-white/[0.07]')}>{c}</button>)}
                          </div>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </motion.div>
              ))}
              {!list.length && <p className="py-10 text-center text-[14px] muted">Não achei valores nessa nota. Cada gasto precisa de um número, tipo “Uber 23”.</p>}
            </div>
            <div className="flex gap-2 px-5 pt-3">
              <button onClick={() => setStep('text')} className="glass-thin h-12 rounded-full px-5 text-[15px] font-semibold">Editar texto</button>
              <button disabled={!chosen.length} onClick={importAll} className="h-12 flex-1 rounded-full bg-black text-[15px] font-semibold text-white disabled:opacity-30 dark:bg-white dark:text-black">Importar {chosen.length || ''}</button>
            </div>
          </>
        )}
      </motion.div>
    </motion.div>
  );
}
