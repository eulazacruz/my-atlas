'use client';
/* Crescer › Mente: treino de interpretação, distorções, registro de pensamentos, pré-mortem, antes de postar, se-então, testes, regra 24h. */
import { motion } from 'framer-motion';
import { Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useAtlas } from '@/components/providers/AtlasProvider';
import { useEntries, useEntryActions } from '@/components/ui/Collection';
import { Button } from '@/components/ui/primitives';
import { celebrate, playSound, vibe } from '@/lib/fx';
import { BEFORE_POST, DISTORTIONS, DISTORTION_QUIZ, DRILLS, IFTHEN_IDEAS, PREMORTEM } from '@/lib/grow/practice';
import { scoreTest, TESTS, type TestDef } from '@/lib/grow/tests';
import { cn, firstName, money, parseMoney, timeAgo, ymd } from '@/lib/utils';
import { EMERALD, shuffle } from '../kit';
import { Area, Card, Head, Label, markDay } from './parts';

/* ───── Treino de interpretação ───── */
export function Drill({ start = 0 }: { start?: number }) {
  const order = useMemo(() => { const a = DRILLS.map((_, i) => i); return [...a.slice(start), ...a.slice(0, start)]; }, [start]);
  const [i, setI] = useState(0);
  const [pick, setPick] = useState<number | null>(null);
  const [hits, setHits] = useState(0);
  const d = DRILLS[order[i % order.length]];
  const opts = useMemo(() => shuffle(d.opts.map((o, k) => ({ ...o, k }))), [d]);
  return (
    <div className="pb-8">
      <Head emoji="🔍" title="Fato ou suposição?" hint="Escolha a leitura que o texto realmente garante. O resto precisa de pergunta." />
      <p className="mb-2 text-[12.5px] font-semibold muted">Exercício {i + 1} · acertos {hits}</p>
      <Card><Label>Contexto</Label><p className="text-[14px]">{d.ctx}</p></Card>
      <div className="my-4 flex justify-start"><div className="max-w-[85%] rounded-[20px] rounded-bl-md bg-black/[0.06] px-4 py-3 text-[17px] font-medium dark:bg-white/[0.09]">{d.msg}</div></div>
      <div className="space-y-2">
        {opts.map((o, j) => (
          <button key={j} onClick={() => { if (pick != null) return; setPick(j); if (o.ok) setHits((h) => h + 1); playSound(o.ok ? 'done' : 'pop'); vibe('tick'); markDay(); }}
            className={cn('w-full rounded-2xl p-3.5 text-left text-[14.5px] transition', pick == null ? 'glass' : o.ok ? 'bg-emerald-500/15' : j === pick ? 'bg-red-500/12' : 'glass opacity-50')}>
            {o.t}
            {pick != null && (o.ok || j === pick) && <span className="mt-1 block text-[12.5px] font-medium">{o.ok ? '✅ ' : '⚠️ '}{o.note}</span>}
          </button>
        ))}
      </div>
      {pick != null && (
        <>
          <Card className="mt-3"><Label>Pergunta de checagem</Label><p className="text-[14.5px]">“{d.check}”</p></Card>
          <Button variant="primary" className="mt-4 w-full" onClick={() => { setI(i + 1); setPick(null); }}>Próximo</Button>
        </>
      )}
    </div>
  );
}

/* ───── Distorções ───── */
export function Distortions() {
  const [mode, setMode] = useState<'learn' | 'quiz'>('learn');
  const qs = useMemo(() => shuffle(DISTORTION_QUIZ), []);
  const [i, setI] = useState(0);
  const [pick, setPick] = useState<string | null>(null);
  const [ok, setOk] = useState(0);
  const q = qs[i % qs.length];
  const choices = useMemo(() => shuffle([q.a, ...shuffle(DISTORTIONS.filter((d) => d.id !== q.a)).slice(0, 3).map((d) => d.id)]), [q]);
  return (
    <div className="pb-8">
      <Head emoji="🌀" title="Distorções de pensamento" hint="Atalhos da mente que parecem verdade quando estamos emocionados. Dar nome a eles tira o poder deles." />
      <div className="mb-4 flex gap-2">
        <Button variant={mode === 'learn' ? 'primary' : 'secondary'} className="flex-1" onClick={() => setMode('learn')}>Conhecer</Button>
        <Button variant={mode === 'quiz' ? 'primary' : 'secondary'} className="flex-1" onClick={() => setMode('quiz')}>Treinar</Button>
      </div>
      {mode === 'learn' ? (
        <div className="space-y-2">
          {DISTORTIONS.map((d) => (
            <Card key={d.id}>
              <p className="text-[15.5px] font-bold">{d.emoji} {d.name}</p>
              <p className="mt-1 text-[14px]">{d.desc}</p>
              <p className="mt-1 text-[13px] muted">Ex.: “{d.example}”</p>
              <p className="mt-1.5 text-[13px] font-semibold" style={{ color: EMERALD }}>Pergunte-se: {d.question}</p>
            </Card>
          ))}
        </div>
      ) : (
        <>
          <p className="mb-2 text-[12.5px] font-semibold muted">Acertos: {ok} de {i}</p>
          <Card><p className="text-[17px] font-semibold leading-snug">“{q.phrase}”</p></Card>
          <div className="mt-3 grid grid-cols-2 gap-2">
            {choices.map((c) => {
              const d = DISTORTIONS.find((x) => x.id === c)!;
              return (
                <button key={c} onClick={() => { if (pick) return; setPick(c); if (c === q.a) setOk(ok + 1); playSound(c === q.a ? 'done' : 'pop'); markDay(); }}
                  className={cn('rounded-2xl p-3 text-[13.5px] font-semibold', !pick ? 'glass' : c === q.a ? 'bg-emerald-500/15' : c === pick ? 'bg-red-500/12' : 'glass opacity-50')}>{d.emoji} {d.name}</button>
              );
            })}
          </div>
          {pick && <><p className="mt-3 text-[13.5px]">{DISTORTIONS.find((d) => d.id === q.a)!.question}</p><Button variant="primary" className="mt-3 w-full" onClick={() => { setI(i + 1); setPick(null); }}>Próxima</Button></>}
        </>
      )}
    </div>
  );
}

/* ───── Registro de pensamentos ───── */
export function Thoughts() {
  const { me } = useAtlas();
  const list = useEntries('thought').filter((e) => e.createdBy === me?.id).sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''));
  const { put, del } = useEntryActions();
  const empty = { sit: '', pen: '', emo: '', int: 70, pro: '', contra: '', alt: '', depois: 40, dist: [] as string[] };
  const [f, setF] = useState(empty);
  const [open, setOpen] = useState(!list.length);
  const save = () => { put('thought', { title: f.sit.slice(0, 80), private: true, date: ymd(), data: f }); setF(empty); setOpen(false); markDay(); celebrate('Registro feito 📝'); };
  return (
    <div className="pb-8">
      <Head emoji="📝" title="Registro de pensamentos" hint="Quando algo te pegar, separe o fato do que você pensou. É privado: só você vê." />
      {!open ? <Button variant="primary" className="mb-4 w-full" onClick={() => setOpen(true)}>Novo registro</Button> : (
        <div className="mb-5 space-y-3">
          <Card><Label>1. Situação (só o fato)</Label><Area value={f.sit} onChange={(v) => setF({ ...f, sit: v })} rows={2} placeholder="O que aconteceu, como uma câmera veria" /></Card>
          <Card><Label>2. Pensamento automático</Label><Area value={f.pen} onChange={(v) => setF({ ...f, pen: v })} rows={2} placeholder="O que passou pela sua cabeça" />
            <p className="mb-1 mt-2 text-[12px] muted">Tem alguma distorção aqui?</p>
            <div className="flex flex-wrap gap-1.5">{DISTORTIONS.map((d) => <button key={d.id} onClick={() => setF({ ...f, dist: f.dist.includes(d.id) ? f.dist.filter((x) => x !== d.id) : [...f.dist, d.id] })} className={cn('rounded-full px-2.5 py-1 text-[12px] font-semibold', f.dist.includes(d.id) ? 'bg-black text-white dark:bg-white dark:text-black' : 'bg-black/[0.05] dark:bg-white/[0.07]')}>{d.emoji} {d.name}</button>)}</div>
          </Card>
          <Card><Label>3. Emoção e intensidade: {f.int}%</Label><input value={f.emo} onChange={(e) => setF({ ...f, emo: e.target.value })} placeholder="Ex.: tristeza, raiva, medo" className="mb-2 w-full rounded-2xl bg-black/[0.04] p-3 text-[15px] outline-none dark:bg-white/[0.06]" /><input type="range" min={0} max={100} step={5} value={f.int} onChange={(e) => setF({ ...f, int: Number(e.target.value) })} className="w-full" /></Card>
          <Card><Label>4. Evidências a favor</Label><Area value={f.pro} onChange={(v) => setF({ ...f, pro: v })} rows={2} /><Label><span className="mt-3 block">Evidências contra</span></Label><Area value={f.contra} onChange={(v) => setF({ ...f, contra: v })} rows={2} /></Card>
          <Card><Label>5. Pensamento alternativo, mais equilibrado</Label><Area value={f.alt} onChange={(v) => setF({ ...f, alt: v })} rows={2} /></Card>
          <Card><Label>6. Intensidade agora: {f.depois}%</Label><input type="range" min={0} max={100} step={5} value={f.depois} onChange={(e) => setF({ ...f, depois: Number(e.target.value) })} className="w-full" /></Card>
          <Button variant="primary" className="w-full" disabled={!f.sit.trim() || !f.pen.trim()} onClick={save}>Salvar registro</Button>
        </div>
      )}
      <div className="space-y-2">
        {list.map((e) => (
          <Card key={e.id}>
            <div className="flex items-start gap-2"><p className="flex-1 text-[14.5px] font-semibold">{e.title}</p><button onClick={() => del(e.id)} className="muted"><Trash2 size={14} /></button></div>
            <p className="mt-1 text-[13px] muted">💭 {e.data.pen}</p>
            {e.data.alt && <p className="mt-1 text-[13px]">🌱 {e.data.alt}</p>}
            <p className="mt-1 text-[12px] font-semibold" style={{ color: EMERALD }}>{e.data.emo || 'emoção'}: {e.data.int}% → {e.data.depois}%</p>
          </Card>
        ))}
      </div>
    </div>
  );
}

/* ───── Checklists guiados (pré-mortem / antes de postar) ───── */
function Guided({ kind, emoji, title, hint, steps, doneMsg }: { kind: string; emoji: string; title: string; hint: string; steps: { q: string; hint: string }[]; doneMsg: string }) {
  const { me } = useAtlas();
  const { put, del } = useEntryActions();
  const list = useEntries(kind).filter((e) => e.createdBy === me?.id).sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''));
  const [ans, setAns] = useState<string[]>(steps.map(() => ''));
  const [i, setI] = useState(0);
  const [verdict, setVerdict] = useState<string | null>(null);
  const finish = (v: string) => { put(kind, { title: ans[0].slice(0, 80) || title, private: true, date: ymd(), data: { answers: ans, verdict: v } }); setVerdict(v); markDay(); celebrate(doneMsg); };
  if (verdict) return (
    <div className="pb-8 text-center">
      <p className="text-[52px]">{verdict === 'go' ? '✅' : verdict === 'adjust' ? '✏️' : '🛑'}</p>
      <p className="mt-2 text-[20px] font-bold">{verdict === 'go' ? 'Pode seguir com tranquilidade' : verdict === 'adjust' ? 'Ajuste antes de seguir' : 'Melhor não agora'}</p>
      <p className="mt-1 text-[13.5px] muted">Seu registro ficou salvo (só você vê).</p>
      <Button variant="primary" className="mt-6 w-full" onClick={() => { setVerdict(null); setAns(steps.map(() => '')); setI(0); }}>Fazer outro</Button>
    </div>
  );
  return (
    <div className="pb-8">
      <Head emoji={emoji} title={title} hint={hint} />
      <p className="mb-2 text-[12.5px] font-semibold muted">Pergunta {i + 1} de {steps.length}</p>
      <Card><p className="text-[17px] font-bold leading-snug">{steps[i].q}</p><p className="mb-3 mt-1 text-[13px] muted">{steps[i].hint}</p><Area value={ans[i]} onChange={(v) => setAns(ans.map((x, k) => (k === i ? v : x)))} rows={3} /></Card>
      <div className="mt-3 flex gap-2">
        {i > 0 && <Button className="flex-1" onClick={() => setI(i - 1)}>Voltar</Button>}
        {i < steps.length - 1 ? <Button variant="primary" className="flex-1" disabled={!ans[i].trim()} onClick={() => setI(i + 1)}>Próxima</Button> : null}
      </div>
      {i === steps.length - 1 && ans[i].trim() && (
        <Card className="mt-3">
          <Label>Depois de pensar nisso tudo, sua decisão:</Label>
          <div className="grid grid-cols-3 gap-2">
            <Button onClick={() => finish('go')}>Seguir</Button>
            <Button onClick={() => finish('adjust')}>Ajustar</Button>
            <Button onClick={() => finish('stop')}>Não fazer</Button>
          </div>
        </Card>
      )}
      {list.length > 0 && <p className="mb-2 mt-7 text-[14px] font-bold">Anteriores</p>}
      {list.slice(0, 6).map((e) => (
        <Card key={e.id} className="mb-2"><div className="flex items-center gap-2"><span>{e.data.verdict === 'go' ? '✅' : e.data.verdict === 'adjust' ? '✏️' : '🛑'}</span><p className="flex-1 truncate text-[14px] font-semibold">{e.title}</p><span className="text-[11.5px] muted">{timeAgo(e.createdAt ?? '')}</span><button onClick={() => del(e.id)} className="muted"><Trash2 size={13} /></button></div></Card>
      ))}
    </div>
  );
}
export const BeforePost = () => <Guided kind="prepost" emoji="📲" title="Antes de postar" hint="30 segundos de prevenção evitam horas de conserto. Responda com honestidade." steps={BEFORE_POST} doneMsg="Pensado antes de postar 🛡️" />;
export const PreMortem = () => <Guided kind="premortem" emoji="⚰️" title="Pré-mortem" hint="Imagine que deu errado e descubra por quê — antes de acontecer." steps={PREMORTEM} doneMsg="Pré-mortem feito ⚰️" />;

/* ───── Se… então… ───── */
export function IfThen() {
  const { me } = useAtlas();
  const list = useEntries('ifthen').filter((e) => e.createdBy === me?.id);
  const { put, del } = useEntryActions();
  const [se, setSe] = useState(''); const [entao, setEntao] = useState('');
  const add = (t: string) => { put('ifthen', { title: t, private: true }); markDay(); vibe('tick'); };
  return (
    <div className="pb-8">
      <Head emoji="🔁" title="Planos se… então…" hint="Decida agora, com a cabeça fria, o que fazer quando a situação chegar." />
      <Card>
        <Label>Se…</Label><input value={se} onChange={(e) => setSe(e.target.value)} placeholder="eu sentir vontade de…" className="mb-2 w-full rounded-2xl bg-black/[0.04] p-3 text-[15px] outline-none dark:bg-white/[0.06]" />
        <Label>então eu…</Label><input value={entao} onChange={(e) => setEntao(e.target.value)} placeholder="faço…" className="w-full rounded-2xl bg-black/[0.04] p-3 text-[15px] outline-none dark:bg-white/[0.06]" />
        <Button variant="primary" className="mt-3 w-full" disabled={!se.trim() || !entao.trim()} onClick={() => { add(`Se ${se.trim().replace(/^se\s+/i, '')}, então ${entao.trim().replace(/^ent[aã]o\s+/i, '')}.`); setSe(''); setEntao(''); }}>Adicionar plano</Button>
      </Card>
      {list.length > 0 && <p className="mb-2 mt-5 text-[15px] font-bold">Meus planos</p>}
      {list.map((e) => <Card key={e.id} className="mb-2"><div className="flex gap-2"><p className="flex-1 text-[14.5px]">{e.title}</p><button onClick={() => del(e.id)} className="muted"><Trash2 size={14} /></button></div></Card>)}
      <p className="mb-2 mt-5 text-[15px] font-bold">Ideias</p>
      <div className="space-y-2">{IFTHEN_IDEAS.filter((t) => !list.some((e) => e.title === t)).map((t) => <motion.button key={t} whileTap={{ scale: 0.98 }} onClick={() => add(t)} className="glass w-full p-3.5 text-left text-[14px]">+ {t}</motion.button>)}</div>
    </div>
  );
}

/* ───── Testes ───── */
export function Tests({ only }: { only?: string[] }) {
  const [cur, setCur] = useState<TestDef | null>(null);
  const { me, partner } = useAtlas();
  const results = useEntries('selftest');
  const pn = partner && !partner.pending ? firstName(partner.displayName) : 'seu par';
  if (cur) return <RunTest def={cur} onExit={() => setCur(null)} />;
  const tests = TESTS.filter((t) => !only || only.includes(t.id));
  return (
    <div className="pb-8">
      <Head emoji="🧭" title="Autoconhecimento" hint="Questionários curtos para conversar a dois. Não são diagnóstico — são um ponto de partida." />
      <div className="space-y-3">
        {tests.map((t) => {
          const mine = results.filter((e) => e.createdBy === me?.id && e.title === t.id).sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''))[0];
          const theirs = results.filter((e) => e.createdBy !== me?.id && e.title === t.id).sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''))[0];
          return (
            <Card key={t.id}>
              <p className="text-[16px] font-bold">{t.emoji} {t.title}</p>
              {mine && <p className="mt-1 text-[13.5px]"><span className="muted">Você:</span> <b>{t.result[mine.data.top]?.name}</b></p>}
              {theirs && <p className="text-[13.5px]"><span className="muted">{pn}:</span> <b>{t.result[theirs.data.top]?.name}</b></p>}
              {theirs && <p className="mt-1 text-[12.5px] muted">💡 {t.result[theirs.data.top]?.tip}</p>}
              <Button className="mt-3 w-full" onClick={() => setCur(t)}>{mine ? 'Refazer' : 'Fazer agora'}</Button>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
function RunTest({ def, onExit }: { def: TestDef; onExit: () => void }) {
  const { put } = useEntryActions();
  const [a, setA] = useState<Record<number, number>>({});
  const [i, setI] = useState(0);
  const [res, setRes] = useState<{ top: string; scores: Record<string, number> } | null>(null);
  const n = def.kind === 'pair' ? def.pairs!.length : def.items!.length;
  const answer = (v: number) => {
    const na = { ...a, [i]: v }; setA(na); vibe('tick');
    if (i < n - 1) setTimeout(() => setI(i + 1), 160);
    else { const r = scoreTest(def, na); setRes(r); put('selftest', { title: def.id, data: r }); markDay(); playSound('celebrate'); }
  };
  if (res) {
    const r = def.result[res.top];
    return (
      <div className="pb-8">
        <Head emoji={def.emoji} title={r?.name ?? 'Resultado'} hint={def.title} />
        <Card><p className="text-[15px] leading-relaxed">{r?.desc}</p><p className="mt-2 text-[14px] font-semibold" style={{ color: EMERALD }}>{r?.tip}</p></Card>
        <Card className="mt-3"><Label>Pontuação</Label>{Object.entries(res.scores).sort((x, y) => y[1] - x[1]).map(([k, v]) => <p key={k} className="text-[13.5px]">{def.result[k]?.name ?? k}: <b>{v}</b></p>)}</Card>
        <p className="mt-3 text-[12px] muted">O resultado aparece para o seu par também, para vocês conversarem.</p>
        <Button variant="primary" className="mt-5 w-full" onClick={onExit}>Voltar</Button>
      </div>
    );
  }
  return (
    <div className="pb-8">
      <Head emoji={def.emoji} title={def.title} hint={def.intro} />
      <div className="mb-3 h-1.5 overflow-hidden rounded-full bg-black/10 dark:bg-white/10"><div className="h-full rounded-full transition-all" style={{ width: `${(i / n) * 100}%`, background: EMERALD }} /></div>
      <p className="mb-2 text-[12.5px] font-semibold muted">{i + 1} de {n}</p>
      {def.kind === 'pair' ? (
        <div className="space-y-2">
          {def.pairs![i].map((o, k) => <motion.button key={k} whileTap={{ scale: 0.97 }} onClick={() => answer(k)} className={cn('glass w-full p-5 text-left text-[16px] font-semibold', a[i] === k && 'ring-2 ring-emerald-500')}>{o.t}</motion.button>)}
        </div>
      ) : (
        <>
          <Card><p className="text-[18px] font-semibold leading-snug">{def.items![i].t}</p></Card>
          <div className="mt-3 grid grid-cols-5 gap-2">{[1, 2, 3, 4, 5].map((v) => <button key={v} onClick={() => answer(v)} className={cn('h-14 rounded-2xl text-[18px] font-bold', a[i] === v ? 'bg-black text-white dark:bg-white dark:text-black' : 'glass')}>{v}</button>)}</div>
          <div className="mt-1 flex justify-between text-[11px] muted"><span>nada</span><span>totalmente</span></div>
        </>
      )}
      {i > 0 && <Button className="mt-4 w-full" onClick={() => setI(i - 1)}>Voltar</Button>}
    </div>
  );
}

/* ───── Regra das 24h ───── */
export function Rule24() {
  const { me } = useAtlas();
  const list = useEntries('wait24').filter((e) => e.createdBy === me?.id && !e.done).sort((a, b) => (a.data.until ?? 0) - (b.data.until ?? 0));
  const { put, del } = useEntryActions();
  const [item, setItem] = useState(''); const [price, setPrice] = useState(''); const [hours, setHours] = useState(24);
  const now = Date.now();
  return (
    <div className="pb-8">
      <Head emoji="⏳" title="Regra das 24 horas" hint="Deu vontade de comprar? Guarde aqui e decida depois do prazo, com a cabeça fria." />
      <Card>
        <input value={item} onChange={(e) => setItem(e.target.value)} placeholder="O que você quer comprar?" className="mb-2 w-full rounded-2xl bg-black/[0.04] p-3 text-[15px] outline-none dark:bg-white/[0.06]" />
        <input value={price} onChange={(e) => setPrice(e.target.value.replace(/[^\d.,]/g, ''))} inputMode="decimal" placeholder="Valor (R$)" className="mb-2 w-full rounded-2xl bg-black/[0.04] p-3 text-[15px] outline-none dark:bg-white/[0.06]" />
        <div className="flex gap-2">{[24, 72, 168].map((h) => <button key={h} onClick={() => setHours(h)} className={cn('h-10 flex-1 rounded-full text-[13px] font-bold', hours === h ? 'bg-black text-white dark:bg-white dark:text-black' : 'bg-black/[0.05] dark:bg-white/[0.07]')}>{h === 168 ? '7 dias' : `${h}h`}</button>)}</div>
        <Button variant="primary" className="mt-3 w-full" disabled={!item.trim()} onClick={() => { put('wait24', { title: item.trim(), private: true, data: { price: parseMoney(price), until: Date.now() + hours * 3600000 } }); setItem(''); setPrice(''); markDay(); }}>Esperar antes de comprar</Button>
      </Card>
      <div className="mt-4 space-y-2">
        {list.map((e) => {
          const ready = (e.data.until ?? 0) <= now;
          const h = Math.max(0, Math.ceil(((e.data.until ?? 0) - now) / 3600000));
          return (
            <Card key={e.id}>
              <p className="text-[15px] font-semibold">{e.title}{e.data.price ? ` · ${money(e.data.price)}` : ''}</p>
              <p className="text-[12.5px] muted">{ready ? 'Prazo cumprido. Ainda faz sentido?' : `Faltam ${h}h`}</p>
              {ready && <div className="mt-2 flex gap-2"><Button className="flex-1" onClick={() => { put('wait24', { done: true, data: { ...e.data, decided: 'buy' } }, e); }}>Vou comprar</Button><Button variant="primary" className="flex-1" onClick={() => { put('wait24', { done: true, data: { ...e.data, decided: 'skip' } }, e); celebrate(e.data.price ? `Você economizou ${money(e.data.price)} 💚` : 'Boa decisão 💚'); }}>Desisti</Button></div>}
              {!ready && <button onClick={() => del(e.id)} className="mt-1 text-[12px] muted underline">remover</button>}
            </Card>
          );
        })}
      </div>
    </div>
  );
}
