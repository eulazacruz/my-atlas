'use client';
/* Crescer › Coach: analisar antes de enviar, entender o que recebi, reescrever em 4 passos. Tudo no aparelho. */
import { motion } from 'framer-motion';
import { Copy, Send } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/primitives';
import { analyze, buildCnv, FEELINGS, NEEDS, receivedHints, SWAPS } from '@/lib/grow/coach';
import { celebrate } from '@/lib/fx';
import { cn } from '@/lib/utils';
import { EMERALD } from '../kit';
import { Area, Card, Head, Label, markDay } from './parts';

const copy = async (t: string) => { try { await navigator.clipboard.writeText(t); celebrate('Copiado 📋'); } catch { /* noop */ } };

/* ───── Antes de enviar ───── */
export function Analyze({ onRewrite }: { onRewrite: () => void }) {
  const [text, setText] = useState('');
  const r = useMemo(() => (text.trim() ? analyze(text) : null), [text]);
  const parts = useMemo(() => {
    if (!r) return [];
    const chars = Array.from(text); const out: { t: string; hit?: number }[] = []; let pos = 0;
    r.hits.forEach((h, k) => { if (h.start > pos) out.push({ t: chars.slice(pos, h.start).join('') }); out.push({ t: chars.slice(h.start, h.end).join(''), hit: k }); pos = h.end; });
    if (pos < chars.length) out.push({ t: chars.slice(pos).join('') });
    return out;
  }, [r, text]);
  const color = !r ? '#999' : r.score >= 75 ? EMERALD : r.score >= 45 ? '#F59E0B' : '#EF4444';
  return (
    <div className="pb-8">
      <Head emoji="🧑‍🏫" title="Antes de enviar" hint="Escreva a mensagem que você quer mandar. O coach aponta o que pode soar como ataque e sugere outro caminho. Nada sai do seu celular." />
      <Area value={text} onChange={(v) => { setText(v); }} rows={4} placeholder="Ex.: Você nunca me avisa nada, só pensa em você!" />
      {r && (
        <>
          <Card className="mt-3">
            <div className="flex items-center gap-3">
              <div className="grid h-14 w-14 shrink-0 place-items-center rounded-full text-[18px] font-bold text-white" style={{ background: color }}>{r.score}</div>
              <p className="text-[14px] font-semibold leading-snug">{r.score >= 75 ? 'Mensagem cuidadosa. Boa chance de ser bem recebida.' : r.score >= 45 ? 'Dá para melhorar alguns trechos.' : 'Alto risco de virar briga. Vale reescrever.'}</p>
            </div>
            {r.hits.length > 0 && <p className="mt-3 text-[15px] leading-relaxed">{parts.map((p, k) => p.hit != null ? <mark key={k} className="rounded bg-red-500/20 px-0.5 text-inherit">{p.t}</mark> : <span key={k}>{p.t}</span>)}</p>}
          </Card>
          {r.hits.map((h, k) => (
            <Card key={k} className="mt-2">
              <p className="text-[14.5px] font-bold">⚠️ {h.p.label} <span className="font-normal muted">· “{h.text}”</span></p>
              <p className="mt-1 text-[13.5px]">{h.p.why}</p>
              <p className="mt-1 text-[13.5px] font-semibold" style={{ color: EMERALD }}>Tente: {h.p.tip}</p>
            </Card>
          ))}
          {r.intensity.map((t) => <Card key={t} className="mt-2"><p className="text-[13.5px]">🔊 {t}</p></Card>)}
          {r.good.length > 0 && <Card className="mt-2"><Label>Pontos fortes</Label>{r.good.map((g) => <p key={g.label} className="text-[13.5px]">✅ {g.label} <span className="muted">· “{g.text}”</span></p>)}</Card>}
          <div className="mt-4 flex gap-2">
            <Button className="flex-1" onClick={() => { copy(text); markDay(); }}><Copy size={15} /> Copiar</Button>
            <Button variant="primary" className="flex-1" onClick={onRewrite}>Reescrever em 4 passos</Button>
          </div>
        </>
      )}
      <p className="mb-2 mt-8 text-[15px] font-bold">Trocas que funcionam</p>
      <div className="space-y-2">
        {SWAPS.map(([a, b]) => (
          <Card key={a}><p className="text-[13.5px] text-red-500 line-through decoration-1">{a}</p><p className="mt-1 text-[14px] font-medium">{b}</p></Card>
        ))}
      </div>
    </div>
  );
}

/* ───── O que recebi ───── */
export function Received({ onAsk }: { onAsk: (quote: string, question: string) => void }) {
  const [text, setText] = useState('');
  const [step, setStep] = useState(0);
  const [concl, setConcl] = useState('');
  const [alt1, setAlt1] = useState(''); const [alt2, setAlt2] = useState('');
  const hints = useMemo(() => (text.trim() ? receivedHints(text) : []), [text]);
  const r = useMemo(() => (text.trim() ? analyze(text) : null), [text]);
  const question = concl.trim() ? `Quando você disse “${text.trim().slice(0, 80)}”, você quis dizer que ${concl.trim().replace(/^(que|ele|ela)\s+/i, '').replace(/[.?!]+$/, '')}? Ou foi outra coisa?` : '';
  return (
    <div className="pb-8">
      <Head emoji="📩" title="Entender o que recebi" hint="Uma mensagem mexeu com você? Vamos separar o que foi dito do que a sua cabeça completou." />
      <Card><Label>Cole a mensagem que você recebeu</Label><Area value={text} onChange={(v) => { setText(v); setStep(0); }} rows={3} /></Card>
      {text.trim() && step === 0 && (
        <>
          <Card className="mt-3"><Label>O que o texto garante</Label>{hints.map((h) => <p key={h} className="mt-1 text-[14px]">• {h}</p>)}
            {r && r.hits.length > 0 && <p className="mt-2 text-[13px] muted">A mensagem tem {r.hits.map((h) => h.p.label.toLowerCase()).join(', ')}. Por trás disso normalmente há um sentimento — vale perguntar qual.</p>}
          </Card>
          <Button variant="primary" className="mt-3 w-full" onClick={() => setStep(1)}>Continuar</Button>
        </>
      )}
      {step >= 1 && (
        <div className="mt-3 space-y-3">
          <Card><Label>O que você concluiu?</Label><Area value={concl} onChange={setConcl} rows={2} placeholder="Ex.: que ela está brava comigo" /></Card>
          <Card><Label>Que outras duas leituras seriam possíveis?</Label>
            <input value={alt1} onChange={(e) => setAlt1(e.target.value)} placeholder="1. Ex.: ela está cansada" className="mb-2 w-full rounded-2xl bg-black/[0.04] p-3 text-[15px] outline-none dark:bg-white/[0.06]" />
            <input value={alt2} onChange={(e) => setAlt2(e.target.value)} placeholder="2. Ex.: ela respondeu rápido no trabalho" className="w-full rounded-2xl bg-black/[0.04] p-3 text-[15px] outline-none dark:bg-white/[0.06]" />
          </Card>
          {concl.trim() && alt1.trim() && (
            <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}>
              <Card className="!bg-emerald-500/10">
                <Label>Você tem 3 leituras e nenhuma certeza. Pergunte:</Label>
                <p className="text-[15px] font-semibold leading-snug">{question}</p>
                <div className="mt-3 flex gap-2">
                  <Button className="flex-1" onClick={() => copy(question)}><Copy size={15} /> Copiar</Button>
                  <Button variant="primary" className="flex-1" onClick={() => { markDay(); onAsk(text.trim(), question); }}><Send size={15} /> Enviar no app</Button>
                </div>
              </Card>
            </motion.div>
          )}
        </div>
      )}
    </div>
  );
}

/* ───── Reescrever (CNV) ───── */
export function Rewrite() {
  const [f, setF] = useState({ fato: '', sinto: '', preciso: '', pedido: '' });
  const txt = buildCnv(f);
  const r = useMemo(() => (f.fato ? analyze(f.fato) : null), [f.fato]);
  const tog = (k: 'sinto' | 'preciso', v: string) => setF({ ...f, [k]: f[k] === v ? '' : v });
  return (
    <div className="pb-8">
      <Head emoji="🕊️" title="Reescrever em 4 passos" hint="Fato → sentimento → necessidade → pedido. Preencha e a frase se monta." />
      <Card><Label>1. O fato (sem julgamento)</Label><Area value={f.fato} onChange={(v) => setF({ ...f, fato: v })} rows={2} placeholder="Ex.: você postou a nossa foto sem me mostrar" />
        {r && r.hits.length > 0 && <p className="mt-1 text-[12.5px] text-amber-600">Tem julgamento aqui ({r.hits[0].p.label.toLowerCase()}). Descreva como uma câmera veria.</p>}
      </Card>
      <Card className="mt-2"><Label>2. Como eu me senti</Label><div className="flex flex-wrap gap-1.5">{FEELINGS.map((x) => <button key={x} onClick={() => tog('sinto', x)} className={cn('rounded-full px-3 py-1.5 text-[13px] font-semibold', f.sinto === x ? 'bg-black text-white dark:bg-white dark:text-black' : 'bg-black/[0.05] dark:bg-white/[0.07]')}>{x}</button>)}</div></Card>
      <Card className="mt-2"><Label>3. Do que eu preciso</Label><div className="flex flex-wrap gap-1.5">{NEEDS.map((x) => <button key={x} onClick={() => tog('preciso', `preciso de ${x}`)} className={cn('rounded-full px-3 py-1.5 text-[13px] font-semibold', f.preciso === `preciso de ${x}` ? 'bg-black text-white dark:bg-white dark:text-black' : 'bg-black/[0.05] dark:bg-white/[0.07]')}>{x}</button>)}</div></Card>
      <Card className="mt-2"><Label>4. Meu pedido (concreto e possível)</Label><Area value={f.pedido} onChange={(v) => setF({ ...f, pedido: v })} rows={2} placeholder="Ex.: pode me mostrar antes de postar algo sobre nós" /></Card>
      {txt && (
        <Card className="mt-4 !bg-emerald-500/10">
          <Label>Sua mensagem</Label>
          <p className="text-[16px] font-medium leading-relaxed">{txt}</p>
          <Button variant="primary" className="mt-3 w-full" onClick={() => { copy(txt); markDay(); }}><Copy size={15} /> Copiar</Button>
        </Card>
      )}
    </div>
  );
}

