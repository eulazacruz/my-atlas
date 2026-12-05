'use client';
/* Desenvolvimento: profissional (PDI, conquistas, 1:1, metas), pessoal (roda da vida, valores, revisões) e conjugal (encontro, perguntas, visão, check-in). */
import { motion } from 'framer-motion';
import { Check, Copy, Plus, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useAtlas } from '@/components/providers/AtlasProvider';
import { useEntries, useEntryActions } from '@/components/ui/Collection';
import { Button, Progress } from '@/components/ui/primitives';
import { celebrate, playSound } from '@/lib/fx';
import type { Entry } from '@/lib/types';
import { cn, firstName, timeAgo, uid, ymd } from '@/lib/utils';
import { Countdown, EMERALD } from '../kit';
import { Area, Card, Head, Label, markDay, weekKey } from './parts';

const inp = 'w-full rounded-2xl bg-black/[0.04] p-3 text-[15px] outline-none dark:bg-white/[0.06]';
const copy = async (t: string) => { try { await navigator.clipboard.writeText(t); celebrate('Copiado 📋'); } catch { /* noop */ } };
const quarter = (d = new Date()) => `${d.getFullYear()}-T${Math.floor(d.getMonth() / 3) + 1}`;
function useMine(kind: string) { const { me } = useAtlas(); return useEntries(kind).filter((e) => e.createdBy === me?.id).sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? '')); }

/* ───── PDI ───── */
export function Pdi() {
  const list = useMine('pdi');
  const { put, del } = useEntryActions();
  const [f, setF] = useState({ skill: '', why: '', deadline: '', actions: '' });
  const [adding, setAdding] = useState(!list.length);
  return (
    <div className="pb-8">
      <Head emoji="🧗" title="Plano de desenvolvimento (PDI)" hint="Escolha 1 a 3 competências, defina ações práticas e prazo. Simples e executável." />
      {adding ? (
        <Card className="mb-3 space-y-2">
          <input value={f.skill} onChange={(e) => setF({ ...f, skill: e.target.value })} placeholder="Competência (ex.: comunicação com a equipe)" className={inp} />
          <Area value={f.why} onChange={(v) => setF({ ...f, why: v })} rows={2} placeholder="Por que isso importa agora?" />
          <Area value={f.actions} onChange={(v) => setF({ ...f, actions: v })} rows={4} placeholder={'Ações (uma por linha)\nEx.: Ler 1 livro sobre feedback\nFazer 1:1 quinzenal com cada pessoa\nPedir feedback ao gestor'} />
          <input type="date" value={f.deadline} onChange={(e) => setF({ ...f, deadline: e.target.value })} className={inp} />
          <Button variant="primary" className="w-full" disabled={!f.skill.trim()} onClick={() => { put('pdi', { title: f.skill.trim(), private: true, date: f.deadline || null, data: { why: f.why, actions: f.actions.split('\n').map((t) => t.trim()).filter(Boolean).map((t) => ({ id: uid(), t, done: false })) } }); setF({ skill: '', why: '', deadline: '', actions: '' }); setAdding(false); markDay(); }}>Salvar</Button>
        </Card>
      ) : <Button variant="primary" className="mb-3 w-full" onClick={() => setAdding(true)}><Plus size={15} /> Nova competência</Button>}
      <div className="space-y-2">
        {list.map((e) => {
          const acts: { id: string; t: string; done: boolean }[] = e.data.actions ?? [];
          const pct = acts.length ? (acts.filter((a) => a.done).length / acts.length) * 100 : 0;
          return (
            <Card key={e.id}>
              <div className="flex items-start gap-2"><p className="flex-1 text-[16px] font-bold">{e.title}</p><button onClick={() => del(e.id)} className="muted"><Trash2 size={14} /></button></div>
              {e.data.why && <p className="text-[13px] muted">{e.data.why}</p>}
              <Progress value={pct} className="my-2" />
              {acts.map((a) => <button key={a.id} onClick={() => { put('pdi', { data: { ...e.data, actions: acts.map((x) => (x.id === a.id ? { ...x, done: !x.done } : x)) } }, e); if (!a.done) playSound('done'); }} className="flex w-full items-center gap-2 py-1 text-left text-[14px]"><span className={cn('grid h-5 w-5 shrink-0 place-items-center rounded-md border', a.done ? 'border-emerald-500 bg-emerald-500 text-white' : 'border-black/25 dark:border-white/30')}>{a.done && <Check size={12} />}</span><span className={a.done ? 'line-through opacity-50' : ''}>{a.t}</span></button>)}
              {e.date && <p className="mt-1 text-[12px] muted">Prazo: {new Date(`${e.date}T12:00:00`).toLocaleDateString('pt-BR')}</p>}
            </Card>
          );
        })}
      </div>
    </div>
  );
}

/* ───── Diário de conquistas ───── */
export function Wins() {
  const list = useMine('win');
  const { put, del } = useEntryActions();
  const [f, setF] = useState({ s: '', a: '', r: '' });
  const all = list.map((e) => `• ${e.title}: ${e.data.a} → ${e.data.r} (${new Date(e.createdAt ?? '').toLocaleDateString('pt-BR')})`).join('\n');
  return (
    <div className="pb-8">
      <Head emoji="🏅" title="Diário de conquistas" hint="Registre resultados assim que acontecem. Na avaliação ou na hora de pedir aumento, está tudo aqui." />
      <Card className="space-y-2">
        <input value={f.s} onChange={(e) => setF({ ...f, s: e.target.value })} placeholder="Situação / desafio" className={inp} />
        <input value={f.a} onChange={(e) => setF({ ...f, a: e.target.value })} placeholder="O que eu fiz" className={inp} />
        <input value={f.r} onChange={(e) => setF({ ...f, r: e.target.value })} placeholder="Resultado (de preferência com número)" className={inp} />
        <Button variant="primary" className="w-full" disabled={!f.s.trim() || !f.r.trim()} onClick={() => { put('win', { title: f.s.trim(), private: true, date: ymd(), data: { a: f.a.trim(), r: f.r.trim() } }); setF({ s: '', a: '', r: '' }); markDay(); celebrate('Conquista registrada 🏅'); }}>Registrar</Button>
      </Card>
      {list.length > 0 && <Button className="mt-3 w-full" onClick={() => copy(all)}><Copy size={15} /> Copiar tudo para a avaliação</Button>}
      <div className="mt-3 space-y-2">{list.map((e) => <Card key={e.id}><div className="flex gap-2"><p className="flex-1 text-[14.5px] font-semibold">{e.title}</p><button onClick={() => del(e.id)} className="muted"><Trash2 size={13} /></button></div>{e.data.a && <p className="text-[13.5px]">🛠️ {e.data.a}</p>}<p className="text-[13.5px] font-semibold" style={{ color: EMERALD }}>📈 {e.data.r}</p><p className="text-[11.5px] muted">{timeAgo(e.createdAt ?? '')}</p></Card>)}</div>
    </div>
  );
}

/* ───── Preparação de 1:1 ───── */
const ONE_Q = ['Como você está, de verdade? (vida e trabalho)', 'O que está indo bem desde a última conversa?', 'O que está travando você?', 'Como posso te ajudar mais?', 'Que feedback você tem para mim?', 'Em que você quer crescer nos próximos meses?'];
export function OneOnOne() {
  const list = useMine('oneonone');
  const { put, del } = useEntryActions();
  const [open, setOpen] = useState<string | null>(null);
  const [person, setPerson] = useState('');
  const cur = list.find((e) => e.id === open);
  if (cur) {
    const d = cur.data as { notes: Record<string, string>; next: string };
    return (
      <div className="pb-8">
        <Head emoji="☕" title={`1:1 com ${cur.title}`} hint={new Date(cur.createdAt ?? '').toLocaleDateString('pt-BR')} />
        <div className="space-y-2">{ONE_Q.map((q, i) => <Card key={i}><Label>{q}</Label><Area value={d.notes?.[i] ?? ''} onChange={(v) => put('oneonone', { data: { ...d, notes: { ...(d.notes ?? {}), [i]: v } } }, cur)} rows={2} /></Card>)}</div>
        <Card className="mt-2 !bg-emerald-500/10"><Label>Próximos passos combinados</Label><Area value={d.next ?? ''} onChange={(v) => put('oneonone', { data: { ...d, next: v } }, cur)} rows={3} /></Card>
        <div className="mt-3 flex gap-2"><Button className="flex-1" onClick={() => setOpen(null)}>Voltar</Button><Button className="flex-1" onClick={() => { if (window.confirm('Apagar?')) { del(cur.id); setOpen(null); } }}>Apagar</Button></div>
      </div>
    );
  }
  const people = [...new Set(list.map((e) => e.title))];
  return (
    <div className="pb-8">
      <Head emoji="☕" title="Reuniões individuais (1:1)" hint="Prepare e registre conversas individuais com a equipe. Perguntas que constroem confiança." />
      <Card><div className="flex gap-2"><input value={person} onChange={(e) => setPerson(e.target.value)} placeholder="Nome da pessoa" className={inp} /><Button variant="primary" disabled={!person.trim()} onClick={() => { const e = put('oneonone', { title: person.trim(), private: true, date: ymd(), data: { notes: {}, next: '' } }); setPerson(''); if (e) setOpen(e.id); markDay(); }}>Novo</Button></div>
        {people.length > 0 && <div className="mt-2 flex flex-wrap gap-1.5">{people.map((p) => <button key={p} onClick={() => setPerson(p)} className="rounded-full bg-black/[0.05] px-3 py-1 text-[12.5px] font-semibold dark:bg-white/[0.07]">{p}</button>)}</div>}
      </Card>
      <div className="mt-3 space-y-2">{list.map((e) => <motion.button key={e.id} whileTap={{ scale: 0.98 }} onClick={() => setOpen(e.id)} className="glass w-full p-3.5 text-left"><p className="text-[15px] font-semibold">{e.title}</p><p className="text-[12.5px] muted">{new Date(e.createdAt ?? '').toLocaleDateString('pt-BR')}{e.data.next ? ` · ${String(e.data.next).slice(0, 60)}` : ''}</p></motion.button>)}</div>
    </div>
  );
}

/* ───── Metas do trimestre (OKR) ───── */
export function Okrs() {
  const list = useMine('okr').filter((e) => e.data.q === quarter());
  const { put, del } = useEntryActions();
  const [obj, setObj] = useState(''); const [krs, setKrs] = useState('');
  return (
    <div className="pb-8">
      <Head emoji="🎯" title={`Metas do trimestre · ${quarter().replace('-', ' ')}`} hint="Um objetivo inspirador e 2 a 4 resultados mensuráveis. Atualize o progresso toda semana." />
      <Card className="space-y-2">
        <input value={obj} onChange={(e) => setObj(e.target.value)} placeholder="Objetivo (ex.: Ser referência em atendimento na operação)" className={inp} />
        <Area value={krs} onChange={setKrs} rows={3} placeholder={'Resultados-chave, um por linha, com número no fim\nEx.: Subir a nota de qualidade para 95\nReduzir absenteísmo para 3'} />
        <Button variant="primary" className="w-full" disabled={!obj.trim() || !krs.trim()} onClick={() => { put('okr', { title: obj.trim(), private: true, data: { q: quarter(), krs: krs.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => { const n = Number((l.match(/(\d+[.,]?\d*)\s*%?$/)?.[1] ?? '').replace(',', '.')); return { id: uid(), t: l, target: n || 100, cur: 0 }; }) } }); setObj(''); setKrs(''); markDay(); }}>Criar meta</Button>
      </Card>
      <div className="mt-3 space-y-2">
        {list.map((e) => {
          const ks: { id: string; t: string; target: number; cur: number }[] = e.data.krs ?? [];
          const pct = ks.length ? ks.reduce((s, k) => s + Math.min(1, k.cur / (k.target || 1)), 0) / ks.length * 100 : 0;
          return (
            <Card key={e.id}>
              <div className="flex gap-2"><p className="flex-1 text-[16px] font-bold">{e.title}</p><span className="text-[14px] font-bold" style={{ color: EMERALD }}>{Math.round(pct)}%</span><button onClick={() => del(e.id)} className="muted"><Trash2 size={13} /></button></div>
              {ks.map((k) => (
                <div key={k.id} className="mt-2">
                  <div className="flex items-center gap-2 text-[13px]"><span className="flex-1">{k.t}</span><input value={k.cur} onChange={(x) => put('okr', { data: { ...e.data, krs: ks.map((y) => (y.id === k.id ? { ...y, cur: Number(x.target.value.replace(',', '.')) || 0 } : y)) } }, e)} inputMode="decimal" className="w-16 rounded-lg bg-black/[0.05] px-2 py-1 text-right tabular-nums outline-none dark:bg-white/[0.07]" /><span className="muted">/ {k.target}</span></div>
                  <Progress value={Math.min(100, (k.cur / (k.target || 1)) * 100)} className="mt-1" />
                </div>
              ))}
            </Card>
          );
        })}
      </div>
    </div>
  );
}

/* ───── Roda da vida ───── */
const AREAS = ['Espiritual', 'Casamento', 'Saúde', 'Finanças', 'Carreira', 'Amizades', 'Lazer', 'Crescimento'];
function Radar({ a, b }: { a: number[]; b?: number[] }) {
  const R = 96, C = 150, n = AREAS.length;
  const pt = (v: number, i: number) => { const ang = (Math.PI * 2 * i) / n - Math.PI / 2; return [C + Math.cos(ang) * R * (v / 10), C + Math.sin(ang) * R * (v / 10)]; };
  const poly = (vs: number[]) => vs.map((v, i) => pt(v, i).join(',')).join(' ');
  return (
    <svg viewBox="0 0 300 300" className="mx-auto w-full max-w-[320px]">
      {[2, 4, 6, 8, 10].map((r) => <polygon key={r} points={poly(AREAS.map(() => r))} fill="none" stroke="currentColor" strokeOpacity={0.1} />)}
      {AREAS.map((l, i) => { const [x, y] = pt(12.4, i); return <text key={l} x={x} y={y} fontSize="10" textAnchor="middle" dominantBaseline="middle" fill="currentColor" opacity={0.7}>{l}</text>; })}
      {b && <polygon points={poly(b)} fill="#60A5FA33" stroke="#60A5FA" strokeWidth={1.5} strokeDasharray="4 3" />}
      <polygon points={poly(a)} fill={`${EMERALD}40`} stroke={EMERALD} strokeWidth={2} />
    </svg>
  );
}
export function Wheel() {
  const list = useMine('wheel');
  const { put } = useEntryActions();
  const last = list[0], prev = list[1];
  const [v, setV] = useState<number[]>(last?.data.v ?? AREAS.map(() => 5));
  const ym = ymd().slice(0, 7);
  const thisMonth = list.find((e) => e.title === ym);
  return (
    <div className="pb-8">
      <Head emoji="🛞" title="Roda da vida" hint="Dê uma nota de 0 a 10 para cada área. Faça uma vez por mês e veja a evolução (tracejado = mês anterior)." />
      <Card><Radar a={v} b={prev && thisMonth ? prev.data.v : last && !thisMonth ? last.data.v : undefined} /></Card>
      <div className="mt-3 space-y-1">{AREAS.map((a, i) => <div key={a} className="flex items-center gap-3"><span className="w-28 text-[13.5px] font-medium">{a}</span><input type="range" min={0} max={10} value={v[i]} onChange={(e) => setV(v.map((x, k) => (k === i ? Number(e.target.value) : x)))} className="flex-1" /><span className="w-6 text-right text-[14px] font-bold tabular-nums">{v[i]}</span></div>)}</div>
      <Button variant="primary" className="mt-4 w-full" onClick={() => { put('wheel', { title: ym, private: true, data: { v } }, thisMonth); markDay(); celebrate('Roda salva 🛞'); }}>{thisMonth ? 'Atualizar este mês' : 'Salvar este mês'}</Button>
      {(() => { const low = AREAS.map((a, i) => [a, v[i]] as const).sort((x, y) => x[1] - y[1])[0]; return <Card className="mt-3"><p className="text-[14px]">🎯 Foco sugerido: <b>{low[0]}</b>. Qual é <b>uma</b> ação pequena que subiria essa nota em 1 ponto este mês?</p></Card>; })()}
    </div>
  );
}

/* ───── Valores pessoais ───── */
const VALUES = ['Fé', 'Família', 'Integridade', 'Liberdade', 'Segurança', 'Crescimento', 'Generosidade', 'Excelência', 'Humildade', 'Coragem', 'Justiça', 'Lealdade', 'Saúde', 'Aventura', 'Criatividade', 'Disciplina', 'Alegria', 'Paz', 'Respeito', 'Serviço', 'Sabedoria', 'Autenticidade', 'Influência', 'Prosperidade', 'Comunidade', 'Gratidão', 'Simplicidade', 'Legado', 'Amor', 'Responsabilidade'];
export function Values() {
  const [sel, setSel] = useState<string[]>(() => { try { return JSON.parse(localStorage.getItem('my-atlas:values') || '[]'); } catch { return []; } });
  useEffect(() => { try { localStorage.setItem('my-atlas:values', JSON.stringify(sel)); } catch { /* noop */ } }, [sel]);
  return (
    <div className="pb-8">
      <Head emoji="🧭" title="Meus valores" hint="Escolha os 5 valores que mais definem como você quer viver. Use-os como filtro para decisões." />
      <div className="flex flex-wrap gap-2">{VALUES.map((v) => { const i = sel.indexOf(v); return <button key={v} onClick={() => setSel(i >= 0 ? sel.filter((x) => x !== v) : sel.length < 5 ? [...sel, v] : sel)} className={cn('rounded-full px-3.5 py-2 text-[14px] font-semibold', i >= 0 ? 'bg-black text-white dark:bg-white dark:text-black' : 'glass')}>{i >= 0 ? `${i + 1}. ` : ''}{v}</button>; })}</div>
      {sel.length === 5 && <Card className="mt-4 !bg-emerald-500/10"><Label>Filtro de decisão</Label><p className="text-[14.5px] leading-relaxed">Antes de decidir algo importante, pergunte: isso honra <b>{sel.slice(0, 4).join(', ')}</b> e <b>{sel[4]}</b>?</p></Card>}
    </div>
  );
}

/* ───── Revisões guiadas (semana / ano) ───── */
const WEEK_Q = ['Quais foram minhas 3 vitórias da semana?', 'O que não saiu como eu queria — e o que aprendi?', 'Pelo que sou grato(a)?', 'Quais são as 3 prioridades da próxima semana?', 'O que preciso dizer "não" para proteger essas prioridades?'];
const YEAR_Q = ['Qual foi a palavra que resume meu ano?', 'Quais foram as 5 maiores conquistas?', 'Quais foram as maiores lições?', 'O que eu quero deixar para trás?', 'Quem foi importante e merece um agradecimento?', 'Como Deus foi fiel neste ano?', 'Qual palavra quero para o próximo ano?', 'Quais são minhas 3 metas principais para o próximo ano?'];
export function Review({ kind }: { kind: 'week' | 'year' }) {
  const key = kind === 'week' ? weekKey() : String(new Date().getFullYear());
  const qs = kind === 'week' ? WEEK_Q : YEAR_Q;
  const list = useMine(kind === 'week' ? 'review' : 'yearreview');
  const cur = list.find((e) => e.title === key);
  const { put } = useEntryActions();
  const [a, setA] = useState<Record<number, string>>(cur?.data.a ?? {});
  return (
    <div className="pb-8">
      <Head emoji={kind === 'week' ? '🗓️' : '🎆'} title={kind === 'week' ? 'Revisão da semana' : `Retrospectiva ${key}`} hint={kind === 'week' ? '10 minutos no domingo para fechar a semana e planejar a próxima.' : 'Olhe para trás com gratidão e para frente com intenção.'} />
      <div className="space-y-2">{qs.map((q, i) => <Card key={i}><Label>{q}</Label><Area value={a[i] ?? ''} onChange={(v) => setA({ ...a, [i]: v })} rows={2} /></Card>)}</div>
      <Button variant="primary" className="mt-3 w-full" onClick={() => { put(kind === 'week' ? 'review' : 'yearreview', { title: key, private: true, data: { a } }, cur); markDay(); celebrate('Revisão salva ✨'); }}>Salvar</Button>
      {list.filter((e) => e.title !== key).slice(0, 6).map((e) => <Card key={e.id} className="mt-2"><p className="text-[13px] font-bold">{e.title}</p><p className="mt-1 line-clamp-3 text-[13px] muted">{Object.values(e.data.a ?? {}).filter(Boolean).join(' · ')}</p></Card>)}
    </div>
  );
}

/* ───── Encontro semanal do casal ───── */
const MEET = [
  { t: 'Apreciação', m: 3, q: 'Cada um diz 3 coisas que admirou no outro esta semana.' },
  { t: 'Como estamos', m: 3, q: 'De 0 a 10, como cada um está? Tem algo pesando?' },
  { t: 'Agenda da semana', m: 4, q: 'Compromissos, quem leva/busca, eventos, horários.' },
  { t: 'Finanças rápidas', m: 3, q: 'Contas a pagar da semana e um gasto a evitar.' },
  { t: 'Um assunto', m: 5, q: 'Um tema que precisa de conversa (um só). Use a escuta que devolve.' },
  { t: 'Planejar diversão', m: 2, q: 'O que vamos fazer juntos de bom esta semana?' },
  { t: 'Oração', m: 3, q: 'Orem um pelo outro e pelos pedidos da semana.' },
];
export function CoupleMeeting() {
  const [i, setI] = useState(-1);
  const { put } = useEntryActions();
  const [notes, setNotes] = useState<Record<number, string>>({});
  const step = MEET[i];
  if (i < 0) return (
    <div className="pb-8">
      <Head emoji="🫶" title="Encontro semanal do casal" hint="~25 minutos, uma vez por semana. Um roteiro que transforma conversas soltas em rotina de cuidado." />
      <div className="space-y-2">{MEET.map((m, k) => <Card key={k} className="flex items-center gap-3 !py-3"><span className="grid h-8 w-8 place-items-center rounded-full bg-emerald-500 text-[13px] font-bold text-white">{k + 1}</span><span className="flex-1"><span className="block text-[14.5px] font-semibold">{m.t}</span><span className="block text-[12.5px] muted">{m.q}</span></span><span className="text-[12px] muted">{m.m}min</span></Card>)}</div>
      <Button variant="primary" className="mt-4 h-14 w-full text-[16px]" onClick={() => setI(0)}>Começar encontro</Button>
    </div>
  );
  if (i >= MEET.length) return (
    <div className="pb-8 text-center"><p className="text-[56px]">💞</p><p className="text-[22px] font-bold">Encontro concluído</p><p className="mt-1 text-[14px] muted">As anotações ficaram salvas para vocês dois.</p><Button variant="primary" className="mt-6 w-full" onClick={() => setI(-1)}>Voltar</Button></div>
  );
  return (
    <div className="pb-8 text-center">
      <p className="text-[12.5px] font-semibold muted">Etapa {i + 1} de {MEET.length}</p>
      <p className="mt-1 text-[26px] font-bold">{step.t}</p>
      <p className="mt-2 text-[15px] leading-relaxed">{step.q}</p>
      <div className="my-5 flex justify-center"><Countdown key={i} seconds={step.m * 60} size={140} onEnd={() => playSound('chime')} /></div>
      <Area value={notes[i] ?? ''} onChange={(v) => setNotes({ ...notes, [i]: v })} rows={3} placeholder="Anotações (opcional)" />
      <div className="mt-3 flex gap-2">
        {i > 0 && <Button className="flex-1" onClick={() => setI(i - 1)}>Voltar</Button>}
        <Button variant="primary" className="flex-1" onClick={() => { if (i === MEET.length - 1) { put('couplemeet', { title: `Encontro ${new Date().toLocaleDateString('pt-BR')}`, date: ymd(), data: { notes } }); markDay(); celebrate('Encontro feito 💞'); } setI(i + 1); }}>{i === MEET.length - 1 ? 'Concluir' : 'Próxima'}</Button>
      </div>
    </div>
  );
}

/* ───── 36 perguntas (originais, em 3 níveis) ───── */
const Q36 = [
  ['Se pudesse jantar com qualquer pessoa da história, quem seria?', 'Qual seria um dia perfeito para você, do acordar ao dormir?', 'Quando foi a última vez que você cantou sozinho(a)?', 'Se pudesse manter a mente ou o corpo de 30 anos pelo resto da vida, o que escolheria?', 'Que hábito seu você acha engraçado?', 'Pelo que você mais é grato(a) hoje?', 'Se pudesse mudar algo na forma como foi criado(a), o que seria?', 'Conte sua história de vida em 4 minutos.', 'Se pudesse acordar amanhã com uma habilidade nova, qual seria?', 'Que pergunta você gostaria de fazer a uma bola de cristal?', 'Tem algo que você sonha fazer há muito tempo? Por que ainda não fez?', 'Qual a maior conquista da sua vida?'],
  ['O que você mais valoriza numa amizade?', 'Qual sua memória mais preciosa?', 'Qual sua memória mais difícil?', 'Se soubesse que tem um ano de vida, o que mudaria?', 'O que amizade significa para você?', 'Que papel o carinho e o afeto têm na sua vida?', 'Diga 5 qualidades que você vê no outro.', 'Como era a relação da sua família? Acha que sua infância foi feliz?', 'Como você se sente sobre a relação com sua mãe/pai hoje?', 'O que você nunca contou para quase ninguém?', 'Qual foi o momento em que você mais se sentiu amado(a)?', 'Do que você tem mais medo no nosso futuro?'],
  ['Complete: "Eu gostaria de ter alguém com quem pudesse dividir…"', 'Se fôssemos ser amigos íntimos, o que seria importante eu saber?', 'Diga o que você gosta em mim, com sinceridade incomum.', 'Conte um momento constrangedor da sua vida.', 'Quando foi a última vez que você chorou na frente de alguém? E sozinho(a)?', 'Diga algo que você já admira em mim.', 'O que é sério demais para virar piada?', 'Se você partisse hoje sem falar com ninguém, o que mais se arrependeria de não ter dito?', 'Sua casa pega fogo: depois das pessoas, o que você salvaria?', 'De todas as pessoas da família, a perda de quem seria mais difícil? Por quê?', 'Compartilhe um problema pessoal e peça ao outro como ele lidaria.', 'O que você sente olhando nos meus olhos agora, em silêncio, por 1 minuto?'],
];
export function Questions36() {
  const [lvl, setLvl] = useState(0);
  const [i, setI] = useState(0);
  const q = Q36[lvl][i];
  return (
    <div className="pb-8">
      <Head emoji="💬" title="36 perguntas para se aproximar" hint="Três níveis de profundidade. Revezem: cada um responde a mesma pergunta. Sem pressa." />
      <div className="mb-4 flex gap-2">{['Leve', 'Profunda', 'Íntima'].map((l, k) => <Button key={l} variant={lvl === k ? 'primary' : 'secondary'} className="flex-1" onClick={() => { setLvl(k); setI(0); }}>{l}</Button>)}</div>
      <motion.div key={`${lvl}-${i}`} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="glass grid min-h-[220px] place-items-center p-6 text-center">
        <div><p className="text-[12.5px] font-bold muted">{lvl * 12 + i + 1} / 36</p><p className="mt-2 text-[22px] font-bold leading-snug">{q}</p></div>
      </motion.div>
      <div className="mt-3 flex gap-2"><Button className="flex-1" disabled={i === 0 && lvl === 0} onClick={() => { if (i > 0) setI(i - 1); else if (lvl > 0) { setLvl(lvl - 1); setI(11); } }}>Anterior</Button><Button variant="primary" className="flex-1" onClick={() => { if (i < 11) setI(i + 1); else if (lvl < 2) { setLvl(lvl + 1); setI(0); } else celebrate('Vocês chegaram ao fim 💞'); markDay(); }}>Próxima</Button></div>
    </div>
  );
}

/* ───── Visão do casal ───── */
const VISION = [
  { k: 'missao', q: 'Nossa missão como casal (por que existimos juntos?)' },
  { k: 'valores', q: 'Nossos 3 valores inegociáveis' },
  { k: 'fe', q: 'Fé: como queremos crescer juntos' },
  { k: 'casa', q: 'Lar e família: como queremos que seja nossa casa' },
  { k: 'dinheiro', q: 'Finanças: onde queremos chegar' },
  { k: 'm1', q: 'Metas para 1 ano' },
  { k: 'm5', q: 'Metas para 5 anos' },
  { k: 'm10', q: 'Sonhos para 10 anos' },
];
export function CoupleVision() {
  const e = useEntries('vision')[0];
  const { put } = useEntryActions();
  const { me, partner } = useAtlas();
  const [v, setV] = useState<Record<string, string>>(e?.data.v ?? {});
  useEffect(() => { if (e) setV(e.data.v ?? {}); }, [e?.updatedAt]); // eslint-disable-line react-hooks/exhaustive-deps
  const by = e?.data.by === me?.id ? 'você' : partner ? firstName(partner.displayName) : '';
  return (
    <div className="pb-8">
      <Head emoji="🔭" title="Visão do casal" hint="Escrevam juntos. Os dois podem editar. Releiam a cada 3 meses." />
      <div className="space-y-2">{VISION.map((f) => <Card key={f.k}><Label>{f.q}</Label><Area value={v[f.k] ?? ''} onChange={(x) => setV({ ...v, [f.k]: x })} rows={2} /></Card>)}</div>
      <Button variant="primary" className="mt-3 w-full" onClick={() => { put('vision', { title: 'Visão do casal', data: { v, by: me?.id } }, e); markDay(); celebrate('Visão salva 🔭'); }}>Salvar</Button>
      {e && <p className="mt-2 text-center text-[12px] muted">Última edição por {by} · {timeAgo(e.updatedAt ?? e.createdAt ?? '')}</p>}
    </div>
  );
}

/* ───── Check-in de 5 minutos ───── */
export function QuickCheckin() {
  const { me, partner } = useAtlas();
  const day = ymd();
  const all = useEntries('qcheck').filter((e) => e.title === day);
  const mine = all.find((e) => e.createdBy === me?.id), theirs = all.find((e) => e.createdBy !== me?.id);
  const { put } = useEntryActions();
  const [f, setF] = useState({ n: 7, need: '', grat: '' });
  const pn = partner && !partner.pending ? firstName(partner.displayName) : 'seu amor';
  const hist = useEntries('qcheck').filter((e) => e.title !== day);
  const days = useMemo(() => [...new Set(hist.map((e) => e.title))].sort().reverse().slice(0, 5), [hist]);
  return (
    <div className="pb-8">
      <Head emoji="⏱️" title="Check-in de 5 minutos" hint="Três perguntas por dia. As respostas aparecem quando os dois responderem." />
      {!mine ? (
        <div className="space-y-2">
          <Card><Label>Como estou hoje (0–10): {f.n}</Label><input type="range" min={0} max={10} value={f.n} onChange={(e) => setF({ ...f, n: Number(e.target.value) })} className="w-full" /></Card>
          <Card><Label>Do que preciso de você hoje</Label><Area value={f.need} onChange={(v) => setF({ ...f, need: v })} rows={2} /></Card>
          <Card><Label>Uma gratidão sobre você</Label><Area value={f.grat} onChange={(v) => setF({ ...f, grat: v })} rows={2} /></Card>
          <Button variant="primary" className="w-full" disabled={!f.need.trim() || !f.grat.trim()} onClick={() => { put('qcheck', { title: day, data: f }); markDay(); celebrate('Check-in enviado ⏱️'); }}>Enviar</Button>
        </div>
      ) : !theirs ? <Card><p className="text-[14.5px]">✅ Você respondeu. Assim que {pn} responder, vocês veem um ao outro.</p></Card> : (
        <div className="space-y-2">
          {[[mine, 'Você'], [theirs, pn]].map(([e, n]) => <Card key={(e as Entry).id}><p className="text-[15px] font-bold">{n as string} · {(e as Entry).data.n}/10</p><p className="mt-1 text-[14px]"><span className="muted">Precisa:</span> {(e as Entry).data.need}</p><p className="text-[14px]"><span className="muted">Gratidão:</span> {(e as Entry).data.grat}</p></Card>)}
        </div>
      )}
      {days.length > 0 && <p className="mb-2 mt-6 text-[14px] font-bold">Dias anteriores</p>}
      {days.map((d) => { const a = hist.find((e) => e.title === d && e.createdBy === me?.id), b = hist.find((e) => e.title === d && e.createdBy !== me?.id); return <Card key={d} className="mb-2 !py-2.5"><p className="text-[13px]">{new Date(`${d}T12:00:00`).toLocaleDateString('pt-BR')} · você {a?.data.n ?? '—'}/10 · {pn} {b?.data.n ?? '—'}/10</p></Card>; })}
    </div>
  );
}
