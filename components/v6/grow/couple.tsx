'use client';
/* Crescer › Casal: manual de mim, mapas do amor, convites e 5:1, pausa, reparo, "você quis dizer?", combinados, simulador. */
import { AnimatePresence, motion } from 'framer-motion';
import { Check, Send } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useAtlas } from '@/components/providers/AtlasProvider';
import { useEntries, useEntryActions } from '@/components/ui/Collection';
import { Button } from '@/components/ui/primitives';
import { celebrate, playSound, vibe } from '@/lib/fx';
import { LOVEMAP_QS, MANUAL_FIELDS, PACT_TEMPLATES, REPAIRS, SCENES, type Scene } from '@/lib/grow/practice';
import type { Entry } from '@/lib/types';
import { cn, firstName, timeAgo, ymd } from '@/lib/utils';
import { Countdown, EMERALD } from '../kit';
import { Area, Card, Head, Label, markDay, weekKey } from './parts';

const usePartnerName = () => { const { partner } = useAtlas(); return partner && !partner.pending ? firstName(partner.displayName) : 'seu amor'; };

/* ───── Manual de mim ───── */
export function Manual() {
  const { me, partner } = useAtlas();
  const all = useEntries('manual');
  const { put } = useEntryActions();
  const mine = all.find((e) => e.createdBy === me?.id);
  const theirs = all.find((e) => e.createdBy !== me?.id);
  const [tab, setTab] = useState<'meu' | 'dele'>(mine ? 'dele' : 'meu');
  const [v, setV] = useState<Record<string, string>>(mine?.data.fields ?? {});
  useEffect(() => { if (mine) setV(mine.data.fields ?? {}); }, [mine?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const pn = usePartnerName();
  return (
    <div className="pb-8">
      <Head emoji="📘" title="Manual de mim" hint="Como cada um funciona por dentro. Consulte o do outro antes de uma conversa difícil." />
      <div className="mb-4 flex gap-2">
        <Button variant={tab === 'meu' ? 'primary' : 'secondary'} className="flex-1" onClick={() => setTab('meu')}>Meu manual</Button>
        <Button variant={tab === 'dele' ? 'primary' : 'secondary'} className="flex-1" onClick={() => setTab('dele')}>De {pn}</Button>
      </div>
      {tab === 'meu' ? (
        <div className="space-y-3">
          {MANUAL_FIELDS.map((f) => (
            <Card key={f.id}><Label>{f.q}</Label><Area value={v[f.id] ?? ''} onChange={(x) => setV({ ...v, [f.id]: x })} rows={2} /></Card>
          ))}
          <Button variant="primary" className="w-full" onClick={() => { put('manual', { title: 'Manual', data: { fields: v } }, mine); markDay(); celebrate('Manual salvo 📘'); }}>Salvar meu manual</Button>
        </div>
      ) : theirs ? (
        <div className="space-y-3">
          {MANUAL_FIELDS.filter((f) => theirs.data.fields?.[f.id]).map((f) => (
            <Card key={f.id}><Label>{f.q}</Label><p className="text-[15px] leading-relaxed">{theirs.data.fields[f.id]}</p></Card>
          ))}
          <p className="text-center text-[12px] muted">Atualizado {timeAgo(theirs.updatedAt ?? theirs.createdAt ?? '')}</p>
        </div>
      ) : (
        <Card><p className="text-[14.5px] muted">{partner?.pending ? 'Convide seu par para ver o manual dele(a).' : `${pn} ainda não preencheu. Que tal preencher o seu primeiro e mandar um convite?`}</p></Card>
      )}
    </div>
  );
}

/* ───── Mapas do amor ───── */
export function LoveMap() {
  const { me } = useAtlas();
  const pn = usePartnerName();
  const wk = weekKey();
  const idx = parseInt(wk.slice(-2), 10) % LOVEMAP_QS.length;
  const q = LOVEMAP_QS[idx];
  const all = useEntries('lovemap').filter((e) => e.title === wk);
  const { put } = useEntryActions();
  const mine = all.find((e) => e.createdBy === me?.id);
  const theirs = all.find((e) => e.createdBy !== me?.id);
  const [about, setAbout] = useState(mine?.data.about ?? '');
  const [self, setSelf] = useState(mine?.data.self ?? '');
  const both = mine && theirs;
  const history = useEntries('lovemap').filter((e) => e.title !== wk);
  const weeks = useMemo(() => [...new Set(history.map((e) => e.title))].sort().reverse().slice(0, 6), [history]);
  return (
    <div className="pb-8">
      <Head emoji="🗺️" title="Mapas do amor" hint="Uma pergunta por semana. Responda sobre o outro e sobre você. As respostas aparecem quando os dois responderem." />
      <Card><Label>Pergunta da semana</Label><p className="text-[18px] font-bold leading-snug">{q}</p></Card>
      {!mine ? (
        <div className="mt-3 space-y-3">
          <Card><Label>Sua resposta sobre {pn}</Label><Area value={about} onChange={setAbout} placeholder="O que você acha que é…" /></Card>
          <Card><Label>Sua resposta sobre você</Label><Area value={self} onChange={setSelf} placeholder="A verdade sobre você…" /></Card>
          <Button variant="primary" className="w-full" disabled={!about.trim() || !self.trim()} onClick={() => { put('lovemap', { title: wk, data: { q, about: about.trim(), self: self.trim() } }); markDay(); celebrate('Resposta guardada 🗺️'); }}>Responder</Button>
        </div>
      ) : !both ? (
        <Card className="mt-3"><p className="text-[14.5px]">✅ Você respondeu. Assim que {pn} responder, as respostas aparecem aqui.</p></Card>
      ) : (
        <Compare q={q} mine={mine} theirs={theirs} pn={pn} />
      )}
      {weeks.length > 0 && (
        <>
          <p className="mb-2 mt-7 text-[15px] font-bold">Semanas anteriores</p>
          <div className="space-y-2">
            {weeks.map((w) => {
              const a = history.find((e) => e.title === w && e.createdBy === me?.id), b = history.find((e) => e.title === w && e.createdBy !== me?.id);
              return (
                <Card key={w}>
                  <p className="text-[13.5px] font-semibold">{a?.data.q ?? b?.data.q}</p>
                  {a && b ? <p className="mt-1 text-[13px] muted">Você achou: “{a.data.about}” · {pn}: “{b.data.self}”</p> : <p className="mt-1 text-[12.5px] muted">Só {a ? 'você' : pn} respondeu.</p>}
                </Card>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
function Compare({ mine, theirs, pn }: { q: string; mine: Entry; theirs: Entry; pn: string }) {
  return (
    <div className="mt-3 space-y-3">
      <Card>
        <Label>Sobre {pn}</Label>
        <p className="text-[14px]"><span className="muted">Você achou:</span> {mine.data.about}</p>
        <p className="mt-1 text-[14px]"><span className="muted">{pn} disse:</span> <b>{theirs.data.self}</b></p>
      </Card>
      <Card>
        <Label>Sobre você</Label>
        <p className="text-[14px]"><span className="muted">{pn} achou:</span> {theirs.data.about}</p>
        <p className="mt-1 text-[14px]"><span className="muted">Você disse:</span> <b>{mine.data.self}</b></p>
      </Card>
      <p className="text-center text-[12.5px] muted">Acertaram? Conversem sobre o que surpreendeu — é aí que o mapa se atualiza.</p>
    </div>
  );
}

/* ───── Convites de conexão + 5:1 ───── */
export function Bids() {
  const { me } = useAtlas();
  const { put } = useEntryActions();
  const all = useEntries('bid').filter((e) => e.createdBy === me?.id);
  const since = Date.now() - 7 * 86400000;
  const week = all.filter((e) => new Date(e.createdAt ?? 0).getTime() >= since);
  const c = (k: string) => week.filter((e) => e.data.k === k).length;
  const pos = c('pos') + c('para'), neg = c('neg') + c('contra') + c('costas');
  const ratio = neg ? (pos / neg) : pos;
  const add = (k: string, label: string) => { put('bid', { title: label, private: true, data: { k } }); vibe('tick'); playSound('pop'); markDay(); };
  return (
    <div className="pb-8">
      <Head emoji="🤲" title="Convites e placar 5:1" hint="Registre como você respondeu aos pedidos de atenção e as interações do dia. Só você vê os seus números." />
      <Card>
        <Label>Recebi um convite de conexão e eu…</Label>
        <div className="grid grid-cols-3 gap-2">
          {[['para', '🫶', 'Virei para'], ['costas', '🙈', 'Virei as costas'], ['contra', '😤', 'Virei contra']].map(([k, e, l]) => (
            <motion.button key={k} whileTap={{ scale: 0.92 }} onClick={() => add(k, l)} className="flex flex-col items-center gap-1 rounded-2xl bg-black/[0.04] py-3 dark:bg-white/[0.06]">
              <span className="text-[24px]">{e}</span><span className="text-[12px] font-semibold">{l}</span><span className="text-[11px] muted">{c(k)} na semana</span>
            </motion.button>
          ))}
        </div>
      </Card>
      <Card className="mt-3">
        <Label>Interação de hoje</Label>
        <div className="grid grid-cols-2 gap-2">
          <motion.button whileTap={{ scale: 0.94 }} onClick={() => add('pos', 'Positiva')} className="rounded-2xl bg-emerald-500/12 py-4 text-[15px] font-bold text-emerald-600 dark:text-emerald-400">+ Positiva</motion.button>
          <motion.button whileTap={{ scale: 0.94 }} onClick={() => add('neg', 'Negativa')} className="rounded-2xl bg-red-500/10 py-4 text-[15px] font-bold text-red-500">− Negativa</motion.button>
        </div>
      </Card>
      <Card className="mt-3 text-center">
        <Label>Sua semana</Label>
        <p className="text-[44px] font-bold tabular-nums" style={{ color: ratio >= 5 ? EMERALD : ratio >= 2 ? '#F59E0B' : '#EF4444' }}>{neg ? `${ratio.toFixed(1)} : 1` : pos ? `${pos} : 0` : '—'}</p>
        <p className="text-[13px] muted">{pos} positivas · {neg} negativas · meta: 5 para 1</p>
      </Card>
    </div>
  );
}

/* ───── Botão de pausa ───── */
export function Pause() {
  const { me } = useAtlas();
  const pn = usePartnerName();
  const pauses = useEntries('pause');
  const { put } = useEntryActions();
  const active = pauses.filter((e) => e.data.until && e.data.until > Date.now() && !e.done).sort((a, b) => b.data.until - a.data.until)[0];
  const [mins, setMins] = useState(20);
  const start = () => {
    const until = Date.now() + mins * 60000;
    put('pause', { title: `Pausa de ${mins} min`, data: { until, minutes: mins } });
    vibe('tick'); markDay();
  };
  if (active) {
    const mine = active.createdBy === me?.id;
    const left = Math.max(0, Math.round((active.data.until - Date.now()) / 1000));
    return (
      <div className="pb-8 text-center">
        <Head emoji="🌊" title={mine ? 'Você pediu uma pausa' : `${pn} pediu uma pausa`} hint="Respire. Faça algo que acalme o corpo — não fique repassando a briga. Na volta, comecem pela escuta." />
        <Countdown seconds={left} size={170} onEnd={() => { playSound('chime'); vibe('tick'); }} />
        <Breath />
        <p className="mt-4 text-[13.5px] muted">Volta às {new Date(active.data.until).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</p>
        <Button className="mt-5 w-full" onClick={() => put('pause', { done: true }, active)}>Estamos prontos para voltar</Button>
      </div>
    );
  }
  return (
    <div className="pb-8">
      <Head emoji="⏸️" title="Botão de pausa" hint={`Quando a conversa esquentar, peça uma pausa sem sumir. ${pn} recebe um aviso com carinho e a hora de voltar.`} />
      <Card>
        <Label>Duração</Label>
        <div className="flex gap-2">{[20, 30, 45, 60].map((m) => <button key={m} onClick={() => setMins(m)} className={cn('h-11 flex-1 rounded-full text-[14px] font-bold', mins === m ? 'bg-black text-white dark:bg-white dark:text-black' : 'bg-black/[0.05] dark:bg-white/[0.07]')}>{m} min</button>)}</div>
      </Card>
      <Card className="mt-3"><p className="text-[14px] leading-relaxed">Mensagem que {pn} vai receber: <i>“Preciso de {mins} minutos para me acalmar. Não estou fugindo — volto para a gente conversar.”</i></p></Card>
      <Button variant="primary" className="mt-5 h-14 w-full text-[16px]" onClick={start}>Pedir pausa agora</Button>
    </div>
  );
}
function Breath() {
  const [phase, setPhase] = useState(0);
  useEffect(() => { const t = window.setInterval(() => setPhase((p) => (p + 1) % 2), 4000); return () => window.clearInterval(t); }, []);
  return (
    <div className="mt-6 flex flex-col items-center">
      <motion.div animate={{ scale: phase ? 0.6 : 1 }} transition={{ duration: 4, ease: 'easeInOut' }} className="h-28 w-28 rounded-full" style={{ background: `radial-gradient(circle, ${EMERALD}55, ${EMERALD}11)` }} />
      <p className="mt-3 text-[15px] font-semibold">{phase ? 'Solte o ar devagar…' : 'Inspire…'}</p>
    </div>
  );
}

/* ───── Reparo ───── */
export function Repair() {
  const pn = usePartnerName();
  const { me } = useAtlas();
  const { put } = useEntryActions();
  const got = useEntries('repair').filter((e) => e.createdBy !== me?.id).slice(-5).reverse();
  const [custom, setCustom] = useState('');
  const send = (t: string) => { put('repair', { title: t }); playSound('love'); vibe('love'); markDay(); celebrate('Reparo enviado 🩹'); };
  return (
    <div className="pb-8">
      <Head emoji="🩹" title="Tentativa de reparo" hint={`Uma frase para desarmar a briga no meio. ${pn} recebe na hora. Combinem de aceitar os reparos, mesmo imperfeitos.`} />
      {got.length > 0 && (
        <Card className="mb-3"><Label>{pn} te mandou</Label>{got.map((e) => <p key={e.id} className="mt-1 text-[14.5px]">“{e.title}” <span className="text-[11.5px] muted">· {timeAgo(e.createdAt ?? '')}</span></p>)}</Card>
      )}
      <div className="space-y-2">
        {REPAIRS.map((r) => (
          <motion.button key={r} whileTap={{ scale: 0.98 }} onClick={() => send(r)} className="glass flex w-full items-center gap-3 p-3.5 text-left">
            <span className="flex-1 text-[14.5px]">{r}</span><Send size={15} className="muted" />
          </motion.button>
        ))}
      </div>
      <Card className="mt-4"><Label>Com suas palavras</Label><Area value={custom} onChange={setCustom} rows={2} /><Button variant="primary" className="mt-2 w-full" disabled={!custom.trim()} onClick={() => { send(custom.trim()); setCustom(''); }}>Enviar</Button></Card>
    </div>
  );
}

/* ───── "Você quis dizer…?" ───── */
export function CheckQ({ preset }: { preset?: { quote: string; question: string } }) {
  const { me } = useAtlas();
  const pn = usePartnerName();
  const all = useEntries('checkq').sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''));
  const { put } = useEntryActions();
  const [quote, setQuote] = useState(preset?.quote ?? '');
  const [question, setQuestion] = useState(preset?.question ?? '');
  const toMe = all.filter((e) => e.createdBy !== me?.id && e.data.status === 'open');
  const [ans, setAns] = useState<Record<string, string>>({});
  return (
    <div className="pb-8">
      <Head emoji="❓" title="Você quis dizer…?" hint="Antes de supor, pergunte. Cole o que foi dito e escreva o que você entendeu — o outro confirma ou explica." />
      {toMe.map((e) => (
        <Card key={e.id} className="mb-3 !bg-amber-500/10">
          <Label>{pn} quer confirmar</Label>
          {e.data.quote && <p className="text-[13.5px] muted">Você disse: “{e.data.quote}”</p>}
          <p className="mt-1 text-[15px] font-semibold">{e.title}</p>
          <div className="mt-3 flex gap-2">
            <Button className="flex-1" onClick={() => put('checkq', { data: { ...e.data, status: 'answered', answer: 'Sim, é isso 👍' } }, e)}>É isso</Button>
            <Button className="flex-1" onClick={() => setAns({ ...ans, [e.id]: ans[e.id] ?? '' })}>Não, eu quis…</Button>
          </div>
          {ans[e.id] !== undefined && <div className="mt-2"><Area value={ans[e.id]} onChange={(v) => setAns({ ...ans, [e.id]: v })} rows={2} placeholder="O que eu quis dizer foi…" /><Button variant="primary" className="mt-2 w-full" disabled={!ans[e.id]?.trim()} onClick={() => put('checkq', { data: { ...e.data, status: 'answered', answer: ans[e.id].trim() } }, e)}>Responder</Button></div>}
        </Card>
      ))}
      <Card>
        <Label>O que foi dito (opcional)</Label>
        <Area value={quote} onChange={setQuote} rows={2} placeholder="Ex.: “faz como você achar melhor”" />
        <Label><span className="mt-3 block">Sua pergunta de checagem</span></Label>
        <Area value={question} onChange={setQuestion} rows={2} placeholder="Ex.: Você quis dizer que tanto faz pra você, ou que não concorda?" />
        <Button variant="primary" className="mt-3 w-full" disabled={!question.trim()} onClick={() => { put('checkq', { title: question.trim(), data: { quote: quote.trim(), status: 'open' } }); setQuote(''); setQuestion(''); markDay(); celebrate('Pergunta enviada ❓'); }}><Send size={15} /> Enviar para {pn}</Button>
      </Card>
      {all.filter((e) => e.createdBy === me?.id).slice(0, 8).map((e) => (
        <Card key={e.id} className="mt-2">
          <p className="text-[14px] font-semibold">{e.title}</p>
          <p className="mt-1 text-[13px]">{e.data.status === 'answered' ? <>💬 <b>{pn}:</b> {e.data.answer}</> : <span className="muted">Aguardando resposta…</span>}</p>
        </Card>
      ))}
    </div>
  );
}

/* ───── Combinados ───── */
export function Pacts() {
  const { me } = useAtlas();
  const pn = usePartnerName();
  const all = useEntries('pact').sort((a, b) => (a.data.status === 'active' ? 1 : 0) - (b.data.status === 'active' ? 1 : 0));
  const { put, del } = useEntryActions();
  const [t, setT] = useState(''); const [b, setB] = useState('');
  const active = all.filter((e) => e.data.status === 'active');
  const pending = all.filter((e) => e.data.status !== 'active');
  const used = new Set(all.map((e) => e.title));
  const propose = (title: string, body: string) => { put('pact', { title, body, data: { status: 'proposed' } }); markDay(); celebrate('Combinado proposto 🤝'); };
  return (
    <div className="pb-8">
      <Head emoji="🤝" title="Combinados do casal" hint={`Acordos escritos e aceitos pelos dois. Um propõe, ${pn} aceita — e fica valendo.`} />
      {pending.map((e) => {
        const mine = e.createdBy === me?.id;
        return (
          <Card key={e.id} className="mb-2 !bg-amber-500/10">
            <Label>{mine ? `Aguardando ${pn}` : `${pn} propôs`}</Label>
            <p className="text-[15px] font-bold">{e.title}</p><p className="mt-1 text-[14px]">{e.body}</p>
            <div className="mt-3 flex gap-2">
              {!mine && <Button variant="primary" className="flex-1" onClick={() => { put('pact', { data: { status: 'active', acceptedBy: me?.id, acceptedAt: ymd() } }, e); celebrate('Combinado fechado 🤝'); }}><Check size={15} /> Aceito</Button>}
              <Button className="flex-1" onClick={() => del(e.id)}>{mine ? 'Retirar' : 'Conversar antes'}</Button>
            </div>
          </Card>
        );
      })}
      {active.length > 0 && <p className="mb-2 mt-4 text-[15px] font-bold">Valendo ({active.length})</p>}
      {active.map((e) => (
        <Card key={e.id} className="mb-2"><p className="text-[15px] font-bold">✅ {e.title}</p><p className="mt-1 text-[14px]">{e.body}</p><p className="mt-1 text-[11.5px] muted">Desde {e.data.acceptedAt ?? ''}</p></Card>
      ))}
      <p className="mb-2 mt-6 text-[15px] font-bold">Sugestões</p>
      <div className="space-y-2">
        {PACT_TEMPLATES.filter((p) => !used.has(p.title)).map((p) => (
          <motion.button key={p.title} whileTap={{ scale: 0.98 }} onClick={() => propose(p.title, p.body)} className="glass w-full p-3.5 text-left">
            <p className="text-[14.5px] font-semibold">{p.title}</p><p className="text-[13px] muted">{p.body}</p>
          </motion.button>
        ))}
      </div>
      <Card className="mt-4">
        <Label>Criar o nosso</Label>
        <input value={t} onChange={(e) => setT(e.target.value)} placeholder="Título" className="mb-2 w-full rounded-2xl bg-black/[0.04] p-3.5 text-[15px] outline-none dark:bg-white/[0.06]" />
        <Area value={b} onChange={setB} rows={2} placeholder="O que combinamos…" />
        <Button variant="primary" className="mt-2 w-full" disabled={!t.trim() || !b.trim()} onClick={() => { propose(t.trim(), b.trim()); setT(''); setB(''); }}>Propor para {pn}</Button>
      </Card>
    </div>
  );
}

/* ───── Simulador ───── */
export function Simulator() {
  const [scene, setScene] = useState<Scene | null>(null);
  if (scene) return <Play scene={scene} onExit={() => setScene(null)} />;
  return (
    <div className="pb-8">
      <Head emoji="🎭" title="Simulador de conversas" hint="Situações reais com escolhas. Veja o efeito de cada resposta antes de viver de verdade." />
      <div className="space-y-2">
        {SCENES.map((s) => (
          <motion.button key={s.id} whileTap={{ scale: 0.98 }} onClick={() => setScene(s)} className="glass flex w-full items-center gap-3 p-3.5 text-left">
            <span className="text-[26px]">{s.emoji}</span><span className="flex-1"><span className="block text-[15px] font-semibold">{s.title}</span><span className="block text-[12.5px] muted">{s.ctx}</span></span>
          </motion.button>
        ))}
      </div>
    </div>
  );
}
function Play({ scene, onExit }: { scene: Scene; onExit: () => void }) {
  const [i, setI] = useState(0);
  const [pick, setPick] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [end, setEnd] = useState(false);
  const step = scene.steps[i];
  const choose = (k: number) => {
    if (pick != null) return;
    setPick(k); const c = step.choices[k]; setScore((s) => s + c.score);
    playSound(c.score > 0 ? 'done' : 'pop'); vibe('tick');
  };
  const next = () => {
    const c = step.choices[pick!];
    if (c.next != null && c.score > 0) { setI(c.next); setPick(null); } else { setEnd(true); markDay(); }
  };
  if (end) {
    const max = scene.steps.length * 2;
    return (
      <div className="pb-8 text-center">
        <p className="text-[56px]">{score >= max - 1 ? '🏆' : score > 0 ? '👍' : '🔁'}</p>
        <p className="mt-2 text-[22px] font-bold">{score >= max - 1 ? 'Conversa de mestre!' : score > 0 ? 'Bom caminho' : 'Vale tentar de novo'}</p>
        <p className="mt-1 text-[14px] muted">Pontos: {score} de {max}</p>
        <div className="mt-6 flex gap-2"><Button className="flex-1" onClick={onExit}>Outras situações</Button><Button variant="primary" className="flex-1" onClick={() => { setI(0); setPick(null); setScore(0); setEnd(false); }}>Repetir</Button></div>
      </div>
    );
  }
  return (
    <div className="pb-8">
      <Head emoji={scene.emoji} title={scene.title} hint={scene.ctx} />
      <Card><Label>{step.who}</Label><p className="text-[16px] font-semibold leading-snug">{step.say}</p></Card>
      <div className="mt-3 space-y-2">
        {step.choices.map((c, k) => (
          <button key={k} onClick={() => choose(k)} className={cn('w-full rounded-2xl p-3.5 text-left text-[14.5px] transition', pick == null ? 'glass' : k === pick ? (c.score > 0 ? 'bg-emerald-500/15' : 'bg-red-500/12') : 'opacity-40 glass')}>
            {c.t}
            <AnimatePresence>{pick === k && <motion.p initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} className="mt-2 text-[13px] font-medium">{c.score > 0 ? '✅ ' : '⚠️ '}{c.fb}</motion.p>}</AnimatePresence>
          </button>
        ))}
      </div>
      {pick != null && <Button variant="primary" className="mt-4 w-full" onClick={next}>{step.choices[pick].next != null && step.choices[pick].score > 0 ? 'Continuar' : 'Ver resultado'}</Button>}
      {pick != null && step.choices[pick].score <= 0 && <Button className="mt-2 w-full" onClick={() => { setPick(null); setScore((s) => s - step.choices[pick].score); }}>Tentar outra resposta</Button>}
    </div>
  );
}
