'use client';
/* Detox digital: bloqueia apps escolhidos em dias e horários definidos. Para liberar, só cumprindo um requisito
   (esperar, fechar o "Seu dia", ler a Bíblia ou pedir ao par). Funciona no app Android. */
import { AnimatePresence, motion } from 'framer-motion';
import { Check, Plus, Search, ShieldCheck, Trash2, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useAtlas } from '@/components/providers/AtlasProvider';
import { useUI } from '@/components/providers/UIProvider';
import { useEntries, useEntryActions } from '@/components/ui/Collection';
import { DEFAULT_RESET_HOUR, lastReset } from '@/lib/daily';
import { celebrate, playSound } from '@/lib/fx';
import { AtlasNative, haptic, isNative } from '@/lib/native';
import { cn, firstName, uid } from '@/lib/utils';
import { openDayPlan, useDayStatus } from './DayPlan';

export type Unlock = 'wait' | 'day' | 'bible' | 'partner' | 'never';
export interface Rule { id: string; name: string; on: boolean; apps: string[]; days: number[]; start: string; end: string; always: boolean; unlock: Unlock; wait: number; minutes: number; strict: boolean }
const KEY = 'my-atlas:detox';
const LABELS_KEY = 'my-atlas:detox-labels';
const DAYS = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
export const UNLOCKS: { id: Unlock; label: string; hint: string }[] = [
  { id: 'wait', label: 'Esperar', hint: 'Fica olhando um contador antes de liberar' },
  { id: 'day', label: 'Fechar o "Seu dia"', hint: 'Só libera depois de registrar tudo do dia' },
  { id: 'bible', label: 'Ler a Bíblia', hint: 'Só libera depois da leitura de hoje' },
  { id: 'partner', label: 'Pedir ao par', hint: 'Seu par recebe o pedido e aprova ou recusa' },
  { id: 'never', label: 'Sem desbloqueio', hint: 'Só termina quando acabar o horário' },
];
const PRESETS: Omit<Rule, 'id' | 'apps'>[] = [
  { name: 'Noite sem tela', on: true, days: [0, 1, 2, 3, 4, 5, 6], start: '22:00', end: '07:00', always: false, unlock: 'partner', wait: 10, minutes: 10, strict: true },
  { name: 'Foco no trabalho', on: true, days: [1, 2, 3, 4, 5], start: '08:00', end: '12:00', always: false, unlock: 'wait', wait: 10, minutes: 10, strict: false },
  { name: 'Culto', on: true, days: [0], start: '18:00', end: '21:00', always: false, unlock: 'never', wait: 0, minutes: 0, strict: true },
  { name: 'Manhã com Deus', on: true, days: [0, 1, 2, 3, 4, 5, 6], start: '05:00', end: '09:00', always: false, unlock: 'bible', wait: 0, minutes: 30, strict: false },
];
const SOCIAL = ['com.instagram.android', 'com.zhiliaoapp.musically', 'com.ss.android.ugc.trill', 'com.facebook.katana', 'com.twitter.android', 'com.google.android.youtube', 'com.kwai.video', 'com.reddit.frontpage', 'com.pinterest', 'com.snapchat.android'];

export const readRules = (): Rule[] => { try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch { return []; } };
const toMin = (s: string) => { const [h, m] = s.split(':').map(Number); return h * 60 + (m || 0); };
export function activeNow(r: Rule, d = new Date()) {
  if (!r.on || !r.apps.length) return false;
  if (r.always) return true;
  const dow = d.getDay(), min = d.getHours() * 60 + d.getMinutes(), s = toMin(r.start), e = toMin(r.end);
  const has = (x: number) => !r.days.length || r.days.includes(x);
  return s <= e ? min >= s && min < e && has(dow) : (min >= s && has(dow)) || (min < e && has((dow + 6) % 7));
}
async function push(rules: Rule[]) {
  try { localStorage.setItem(KEY, JSON.stringify(rules)); } catch { /* noop */ }
  if (isNative()) await AtlasNative.detoxSet({ config: JSON.stringify({ rules }) }).catch(() => undefined);
}

export function DetoxTool() {
  const { me, partner } = useAtlas();
  const { put } = useEntryActions();
  const reqs = useEntries('detox_req');
  const [rules, setRules] = useState<Rule[]>(readRules);
  const [perm, setPerm] = useState<{ usage: boolean; overlay: boolean } | null>(null);
  const [edit, setEdit] = useState<Rule | null>(null);
  const [unlockPkg, setUnlockPkg] = useState<string | null>(() => { try { return sessionStorage.getItem('detox-unlock'); } catch { return null; } });
  const [labels, setLabels] = useState<Record<string, string>>(() => { try { return JSON.parse(localStorage.getItem(LABELS_KEY) || '{}'); } catch { return {}; } });
  const native = isNative();
  const refresh = () => { if (native) AtlasNative.detoxStatus().then(setPerm).catch(() => setPerm(null)); };
  useEffect(() => {
    refresh();
    const vis = () => document.visibilityState === 'visible' && refresh();
    document.addEventListener('visibilitychange', vis);
    const un = () => { try { setUnlockPkg(sessionStorage.getItem('detox-unlock')); } catch { /* noop */ } };
    window.addEventListener('atlas:detox-unlock', un);
    return () => { document.removeEventListener('visibilitychange', vis); window.removeEventListener('atlas:detox-unlock', un); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { push(rules); }, [rules]);
  if (!me) return null;
  const save = (r: Rule) => { setRules((rs) => (rs.some((x) => x.id === r.id) ? rs.map((x) => (x.id === r.id ? r : x)) : [...rs, r])); setEdit(null); haptic('success'); };
  const locked = (r: Rule) => r.strict && activeNow(r);
  const turnOff = (r: Rule) => {
    if (locked(r)) return;
    setRules((rs) => rs.map((x) => (x.id === r.id ? { ...x, on: !x.on } : x)));
    if (r.on && partner) put('detox_off', { title: r.name, data: { apps: r.apps.length } });
  };
  const incoming = reqs.filter((q) => q.createdBy !== me.id && q.data.status === 'pending' && Date.now() - new Date(q.createdAt ?? 0).getTime() < 3 * 3600_000);
  const ok = !native || (perm?.usage && perm?.overlay);

  return (
    <div className="pb-10">
      <div className="mb-3 flex items-center gap-3"><span className="text-[38px]">🌿</span><div><p className="text-[22px] font-bold leading-tight tracking-tight">Detox digital</p><p className="text-[13px] muted">Bloqueie os apps que roubam seu tempo, nos dias e horários que você escolher.</p></div></div>

      {incoming.map((q) => (
        <div key={q.id} className="mb-3 rounded-[22px] bg-amber-500/12 p-4">
          <p className="text-[15px] font-bold">{firstName(partner?.displayName ?? 'Seu par')} pediu para liberar {q.title} por {q.data.minutes} min</p>
          {q.data.why && <p className="mt-1 text-[13.5px]">“{q.data.why}”</p>}
          <div className="mt-3 flex gap-2">
            <button onClick={() => { put('detox_req', { data: { ...q.data, status: 'approved', at: new Date().toISOString() } }, q); haptic('success'); }} className="flex-1 rounded-full bg-emerald-500 py-2.5 text-[14px] font-bold text-white">Liberar</button>
            <button onClick={() => put('detox_req', { data: { ...q.data, status: 'denied', at: new Date().toISOString() } }, q)} className="flex-1 rounded-full bg-black/[0.07] py-2.5 text-[14px] font-bold dark:bg-white/[0.1]">Agora não</button>
          </div>
        </div>
      ))}

      {unlockPkg && <UnlockFlow pkg={unlockPkg} label={labels[unlockPkg] ?? unlockPkg} rules={rules} onClose={() => { try { sessionStorage.removeItem('detox-unlock'); } catch { /* noop */ } setUnlockPkg(null); }} />}

      {!native ? (
        <div className="mb-3 rounded-[22px] bg-black/[0.04] p-4 dark:bg-white/[0.06]"><p className="text-[14px] font-semibold">Funciona no app Android</p><p className="mt-1 text-[13px] muted">Aqui você já pode montar as regras; o bloqueio acontece no celular com o Vivalo instalado.</p></div>
      ) : !ok && (
        <div className="mb-3 rounded-[22px] bg-amber-500/12 p-4">
          <p className="text-[15px] font-bold">Duas permissões para funcionar</p>
          <p className="mt-1 text-[13px] muted">O Vivalo precisa ver qual app está aberto e poder mostrar a tela de pausa por cima. Nada disso sai do seu celular.</p>
          <div className="mt-3 space-y-2">
            <PermRow done={!!perm?.usage} label="Acesso de uso" hint="Procure Vivalo na lista e ative" onClick={() => AtlasNative.detoxOpenSettings({ which: 'usage' })} />
            <PermRow done={!!perm?.overlay} label="Sobrepor a outros apps" hint="Ative para o Vivalo" onClick={() => AtlasNative.detoxOpenSettings({ which: 'overlay' })} />
          </div>
        </div>
      )}

      <div className="space-y-2">
        {rules.map((r) => {
          const act = activeNow(r);
          return (
            <div key={r.id} className={cn('rounded-[22px] p-4', act ? 'bg-emerald-500/12 ring-1 ring-emerald-500/30' : 'bg-black/[0.04] dark:bg-white/[0.06]')}>
              <div className="flex items-start gap-2">
                <button onClick={() => !locked(r) && setEdit(r)} className="min-w-0 flex-1 text-left">
                  <p className="text-[16px] font-bold">{r.name} {act && <span className="ml-1 rounded-full bg-emerald-500 px-2 py-0.5 text-[10.5px] font-bold text-white align-middle">ATIVO</span>}</p>
                  <p className="text-[12.5px] muted">{r.always ? 'O dia todo' : `${r.start}–${r.end}`} · {r.days.length === 7 || !r.days.length ? 'todo dia' : r.days.map((d) => ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'][d]).join(', ')} · {r.apps.length} apps</p>
                  <p className="text-[12px] muted">Para liberar: {UNLOCKS.find((u) => u.id === r.unlock)?.label}{r.strict ? ' · rígido' : ''}</p>
                </button>
                <button onClick={() => turnOff(r)} disabled={locked(r)} className={cn('h-7 w-12 shrink-0 rounded-full p-0.5 transition', r.on ? 'bg-emerald-500' : 'bg-black/15 dark:bg-white/20', locked(r) && 'opacity-60')} aria-label="Ligar ou desligar"><span className={cn('block h-6 w-6 rounded-full bg-white shadow transition', r.on && 'translate-x-5')} /></button>
              </div>
              {locked(r) && <p className="mt-2 text-[12px] font-semibold text-emerald-700 dark:text-emerald-400">🔒 Modo rígido: não dá para editar nem desligar até {r.end}.</p>}
            </div>
          );
        })}
      </div>

      <p className="mb-2 mt-5 text-[12px] font-bold uppercase tracking-wider opacity-55">Nova regra</p>
      <div className="grid grid-cols-2 gap-2">
        {PRESETS.map((p) => (
          <button key={p.name} onClick={() => setEdit({ ...p, id: uid(), apps: [] })} className="rounded-[20px] bg-black/[0.04] p-3 text-left dark:bg-white/[0.06]">
            <p className="text-[14px] font-bold">{p.name}</p><p className="text-[11.5px] muted">{p.start}–{p.end} · {UNLOCKS.find((u) => u.id === p.unlock)?.label}</p>
          </button>
        ))}
        <button onClick={() => setEdit({ id: uid(), name: 'Minha regra', on: true, apps: [], days: [0, 1, 2, 3, 4, 5, 6], start: '21:00', end: '23:00', always: false, unlock: 'wait', wait: 5, minutes: 10, strict: false })} className="col-span-2 flex items-center justify-center gap-1.5 rounded-full bg-black py-3 text-[14px] font-bold text-white dark:bg-white dark:text-black"><Plus size={16} />Criar do zero</button>
      </div>
      <p className="mt-4 text-[11.5px] muted">Sendo honesto: dá para desinstalar o Vivalo ou tirar a permissão nas configurações do Android — nenhum app comum consegue impedir isso. Quando uma regra é desligada, seu par é avisado.</p>

      <AnimatePresence>{edit && <RuleEditor rule={edit} onSave={save} onDelete={() => { setRules((rs) => rs.filter((x) => x.id !== edit.id)); setEdit(null); }} onClose={() => setEdit(null)} onLabels={(l) => { setLabels(l); try { localStorage.setItem(LABELS_KEY, JSON.stringify(l)); } catch { /* noop */ } }} />}</AnimatePresence>
    </div>
  );
}

function PermRow({ done, label, hint, onClick }: { done: boolean; label: string; hint: string; onClick: () => void }) {
  return (
    <button onClick={onClick} disabled={done} className="flex w-full items-center gap-3 rounded-2xl bg-white/60 px-3 py-2.5 text-left dark:bg-black/30">
      <span className={cn('grid h-7 w-7 place-items-center rounded-full', done ? 'bg-emerald-500 text-white' : 'bg-black/10 dark:bg-white/15')}>{done ? <Check size={15} /> : <ShieldCheck size={15} />}</span>
      <span className="min-w-0 flex-1"><span className="block text-[14px] font-semibold">{label}</span><span className="block text-[12px] muted">{done ? 'Pronto' : hint}</span></span>
    </button>
  );
}

function RuleEditor({ rule, onSave, onDelete, onClose, onLabels }: { rule: Rule; onSave: (r: Rule) => void; onDelete: () => void; onClose: () => void; onLabels: (l: Record<string, string>) => void }) {
  const [r, setR] = useState(rule);
  const [apps, setApps] = useState<{ pkg: string; label: string; icon?: string }[] | null>(null);
  const [q, setQ] = useState('');
  const set = (o: Partial<Rule>) => setR((x) => ({ ...x, ...o }));
  useEffect(() => {
    if (!isNative()) { setApps(SOCIAL.map((p) => ({ pkg: p, label: p.split('.').slice(-2).join(' ') }))); return; }
    AtlasNative.detoxApps().then(({ apps: a }) => {
      const sorted = [...a].sort((x, y) => Number(SOCIAL.includes(y.pkg)) - Number(SOCIAL.includes(x.pkg)) || x.label.localeCompare(y.label, 'pt'));
      setApps(sorted);
      onLabels(Object.fromEntries(a.map((x) => [x.pkg, x.label])));
    }).catch(() => setApps([]));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const shown = useMemo(() => (apps ?? []).filter((a) => !q || a.label.toLowerCase().includes(q.toLowerCase())), [apps, q]);
  const tog = (p: string) => set({ apps: r.apps.includes(p) ? r.apps.filter((x) => x !== p) : [...r.apps, p] });
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[100] flex items-end justify-center bg-black/45 sm:items-center" onClick={onClose}>
      <motion.div initial={{ y: 60 }} animate={{ y: 0 }} exit={{ y: 60 }} onClick={(e) => e.stopPropagation()} className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-[28px] bg-[var(--bg,white)] p-5 sm:rounded-[28px]">
        <div className="flex items-center gap-2"><input value={r.name} onChange={(e) => set({ name: e.target.value })} className="min-w-0 flex-1 bg-transparent text-[22px] font-bold outline-none" /><button onClick={onClose} className="grid h-9 w-9 place-items-center rounded-full bg-black/[0.05] dark:bg-white/[0.08] vv-chip" aria-label="Fechar"><X size={16} /></button></div>

        <p className="mt-3 text-[12px] font-bold uppercase tracking-wider opacity-55">Quando</p>
        <div className="mt-1.5 flex gap-1">{DAYS.map((d, i) => <button key={i} onClick={() => set({ days: r.days.includes(i) ? r.days.filter((x) => x !== i) : [...r.days, i].sort() })} className={cn('h-9 flex-1 rounded-full text-[13px] font-bold', r.days.includes(i) ? 'bg-emerald-500 text-white' : 'bg-black/[0.05] dark:bg-white/[0.08]')}>{d}</button>)}</div>
        <div className="mt-2 flex items-center gap-2 text-[14px]">
          <button onClick={() => set({ always: !r.always })} className={cn('rounded-full px-3 py-1.5 text-[13px] font-bold', r.always ? 'bg-emerald-500 text-white' : 'bg-black/[0.05] dark:bg-white/[0.08]')}>O dia todo</button>
          {!r.always && <><input type="time" value={r.start} onChange={(e) => set({ start: e.target.value })} className="rounded-xl bg-black/[0.05] px-2 py-1.5 dark:bg-white/[0.08]" /> até <input type="time" value={r.end} onChange={(e) => set({ end: e.target.value })} className="rounded-xl bg-black/[0.05] px-2 py-1.5 dark:bg-white/[0.08]" /></>}
        </div>

        <p className="mt-4 text-[12px] font-bold uppercase tracking-wider opacity-55">Para liberar</p>
        <div className="mt-1.5 space-y-1.5">{UNLOCKS.map((u) => (
          <button key={u.id} onClick={() => set({ unlock: u.id })} className={cn('flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left', r.unlock === u.id ? 'bg-emerald-500/15 ring-1 ring-emerald-500/40' : 'bg-black/[0.04] dark:bg-white/[0.06]')}>
            <span className="min-w-0 flex-1"><span className="block text-[14px] font-semibold">{u.label}</span><span className="block text-[12px] muted">{u.hint}</span></span>{r.unlock === u.id && <Check size={16} className="text-emerald-600" />}
          </button>
        ))}</div>
        {r.unlock === 'wait' && <label className="mt-2 flex items-center gap-2 text-[13.5px]">Esperar <select value={r.wait} onChange={(e) => set({ wait: Number(e.target.value) })} className="rounded-xl bg-black/[0.05] px-2 py-1 dark:bg-white/[0.08]">{[1, 3, 5, 10, 15, 20].map((n) => <option key={n} value={n}>{n} min</option>)}</select></label>}
        {r.unlock !== 'never' && <label className="mt-2 flex items-center gap-2 text-[13.5px]">Libera por <select value={r.minutes} onChange={(e) => set({ minutes: Number(e.target.value) })} className="rounded-xl bg-black/[0.05] px-2 py-1 dark:bg-white/[0.08]">{[5, 10, 15, 30, 60].map((n) => <option key={n} value={n}>{n} min</option>)}</select></label>}
        <button onClick={() => set({ strict: !r.strict })} className="mt-3 flex w-full items-center justify-between rounded-2xl bg-black/[0.04] px-3 py-3 text-left dark:bg-white/[0.06]"><span><span className="block text-[14px] font-semibold">Modo rígido</span><span className="block text-[12px] muted">Durante o horário não dá para editar nem desligar a regra</span></span><span className={cn('rounded-full px-2.5 py-0.5 text-[12px] font-bold', r.strict ? 'bg-emerald-500 text-white' : 'bg-black/10 dark:bg-white/15')}>{r.strict ? 'Sim' : 'Não'}</span></button>

        <p className="mt-4 text-[12px] font-bold uppercase tracking-wider opacity-55">Apps bloqueados · {r.apps.length}</p>
        <label className="mt-1.5 flex items-center gap-2 rounded-full bg-black/[0.05] px-3 py-2 dark:bg-white/[0.07]"><Search size={15} className="opacity-50" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar app" className="min-w-0 flex-1 bg-transparent text-[14px] outline-none" /></label>
        <div className="mt-2 grid max-h-[34vh] grid-cols-4 gap-1.5 overflow-y-auto sm:grid-cols-5">
          {apps === null ? <p className="col-span-4 text-[13px] muted">Carregando apps…</p> : shown.map((a) => (
            <button key={a.pkg} onClick={() => tog(a.pkg)} className={cn('relative flex flex-col items-center gap-1 rounded-2xl p-2', r.apps.includes(a.pkg) ? 'bg-emerald-500/15 ring-1 ring-emerald-500/50' : 'bg-black/[0.03] dark:bg-white/[0.05]')}>
              {a.icon ? <img src={a.icon} alt="" className="h-10 w-10" /> : <span className="grid h-10 w-10 place-items-center rounded-xl bg-black/10 text-[16px] font-bold dark:bg-white/15">{a.label[0]?.toUpperCase()}</span>}
              <span className="line-clamp-1 text-[10.5px] font-medium">{a.label}</span>
              {r.apps.includes(a.pkg) && <span className="absolute right-1 top-1 grid h-4 w-4 place-items-center rounded-full bg-emerald-500 text-white"><Check size={10} /></span>}
            </button>
          ))}
        </div>

        <button disabled={!r.apps.length} onClick={() => onSave(r)} className="mt-4 w-full rounded-full bg-emerald-500 py-3 text-[15px] font-bold text-white disabled:opacity-40">Salvar regra</button>
        {readRules().some((x) => x.id === r.id) && <button onClick={onDelete} className="mt-2 flex w-full items-center justify-center gap-1.5 py-2 text-[13px] font-semibold text-red-600"><Trash2 size={14} />Apagar regra</button>}
      </motion.div>
    </motion.div>
  );
}

/* ───── liberar um app bloqueado ───── */
function UnlockFlow({ pkg, label, rules, onClose }: { pkg: string; label: string; rules: Rule[]; onClose: () => void }) {
  const { me, rows, couple, partner } = useAtlas();
  const { navigate } = useUI();
  const { put } = useEntryActions();
  const reqs = useEntries('detox_req');
  const day = useDayStatus();
  const rule = rules.find((r) => r.apps.includes(pkg) && activeNow(r));
  const [left, setLeft] = useState<number | null>(null);
  const [why, setWhy] = useState('');
  const since = lastReset(couple?.dayResetHour ?? DEFAULT_RESET_HOUR);
  const mine = reqs.filter((q) => q.createdBy === me?.id && q.data.pkg === pkg && Date.now() - new Date(q.createdAt ?? 0).getTime() < 3 * 3600_000).sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''))[0];
  const grant = async () => {
    if (!rule) return;
    if (isNative()) await AtlasNative.detoxUnlock({ pkg, minutes: rule.minutes }).catch(() => undefined);
    playSound('done'); celebrate(`${label} liberado por ${rule.minutes} min`);
    onClose();
  };
  useEffect(() => { if (mine?.data.status === 'approved' && !mine.data.used) { put('detox_req', { data: { ...mine.data, used: true } }, mine); grant(); } }, [mine?.data.status]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (left == null || left <= 0) return;
    const t = setTimeout(() => setLeft(left - 1), 1000);
    return () => clearTimeout(t);
  }, [left]);
  if (!me) return null;
  if (!rule) return <div className="mb-3 rounded-[22px] bg-emerald-500/12 p-4"><p className="text-[15px] font-bold">{label} não está bloqueado agora.</p><button onClick={onClose} className="mt-2 text-[13px] font-semibold underline">Fechar</button></div>;
  const readToday = rows('bible_reads').some((r) => r.profileId === me.id && new Date(r.readAt) >= since);
  return (
    <div className="mb-4 rounded-[24px] bg-black p-5 text-white dark:bg-white/[0.08]">
      <div className="flex items-start"><p className="flex-1 text-[13px] font-semibold uppercase tracking-widest text-white/50">Liberar {label}</p><button onClick={onClose} aria-label="Fechar"><X size={18} className="opacity-60" /></button></div>
      <p className="mt-1 text-[20px] font-bold leading-tight">Precisa mesmo agora? Regra “{rule.name}”.</p>
      {rule.unlock === 'never' && <p className="mt-2 text-[14px] text-white/75">Esta regra não tem desbloqueio. Termina às {rule.end}. Aguenta firme 💪</p>}
      {rule.unlock === 'wait' && (left === 0 ? <button onClick={grant} className="mt-3 w-full rounded-full bg-emerald-500 py-3 text-[15px] font-bold">Liberar por {rule.minutes} min</button>
        : left != null ? <p className="mt-3 text-center text-[44px] font-bold tabular-nums">{Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}</p>
        : <button onClick={() => setLeft(rule.wait * 60)} className="mt-3 w-full rounded-full bg-white py-3 text-[15px] font-bold text-black">Começar a esperar {rule.wait} min</button>)}
      {rule.unlock === 'wait' && left != null && left > 0 && <p className="text-center text-[12.5px] text-white/60">Fique nesta tela. Se sair, o contador recomeça.</p>}
      {rule.unlock === 'day' && (day.done >= day.total ? <button onClick={grant} className="mt-3 w-full rounded-full bg-emerald-500 py-3 text-[15px] font-bold">Seu dia está completo — liberar</button>
        : <><p className="mt-2 text-[14px] text-white/75">Faltam {day.total - day.done} itens do seu dia.</p><button onClick={openDayPlan} className="mt-3 w-full rounded-full bg-white py-3 text-[15px] font-bold text-black">Abrir “Seu dia”</button></>)}
      {rule.unlock === 'bible' && (readToday ? <button onClick={grant} className="mt-3 w-full rounded-full bg-emerald-500 py-3 text-[15px] font-bold">Leitura feita — liberar</button>
        : <button onClick={() => navigate('bible')} className="mt-3 w-full rounded-full bg-white py-3 text-[15px] font-bold text-black">Ler o capítulo de hoje</button>)}
      {rule.unlock === 'partner' && (!partner ? <p className="mt-2 text-[14px] text-white/75">Convide seu par para usar este tipo de desbloqueio.</p>
        : mine?.data.status === 'pending' ? <p className="mt-3 text-[14px] text-white/80">Pedido enviado para {firstName(partner.displayName)}. Assim que aprovar, libera aqui.</p>
        : mine?.data.status === 'denied' ? <p className="mt-3 text-[14px] text-white/80">{firstName(partner.displayName)} disse “agora não”. 🙂</p>
        : <>
          <input value={why} onChange={(e) => setWhy(e.target.value)} placeholder="Por quê? (opcional)" className="mt-3 w-full rounded-2xl bg-white/10 px-3.5 py-3 text-[14.5px] text-white outline-none placeholder:text-white/40" />
          <button onClick={() => put('detox_req', { title: label, data: { pkg, minutes: rule.minutes, why: why.trim() || undefined, status: 'pending' } })} className="mt-2 w-full rounded-full bg-white py-3 text-[15px] font-bold text-black">Pedir a {firstName(partner.displayName)}</button>
        </>)}
    </div>
  );
}
