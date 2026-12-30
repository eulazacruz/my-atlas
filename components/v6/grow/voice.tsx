'use client';
/* Treino por voz: conversa difícil (o app fala, você responde), oratória/pitch com contagem de vícios e montador de pitch. */
import { AnimatePresence, motion } from 'framer-motion';
import { Mic, RotateCcw, Square, Volume2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useAtlas } from '@/components/providers/AtlasProvider';
import { useEntries, useEntryActions } from '@/components/ui/Collection';
import { Button } from '@/components/ui/primitives';
import { celebrate, playSound } from '@/lib/fx';
import { analyze } from '@/lib/grow/coach';
import { CHECKS, checkTurn, PITCH_PARTS, PITCH_TOPICS, VOICE_SCENES, type VoiceScene } from '@/lib/grow/voice';
import { speechStats, useListen } from '@/lib/speech';
import { speak, stopSpeak } from '@/lib/tts';
import { cn, ymd } from '@/lib/utils';
import { EMERALD } from '../kit';
import { Area, Card, Head, Label, markDay } from './parts';

function MicButton({ on, level, onClick, size = 84 }: { on: boolean; level: number; onClick: () => void; size?: number }) {
  return (
    <div className="relative grid place-items-center" style={{ width: size + 40, height: size + 40 }}>
      {on && <motion.span className="absolute rounded-full" style={{ background: `${EMERALD}33`, width: size, height: size }} animate={{ scale: 1 + level * 0.6 }} transition={{ duration: 0.1 }} />}
      <motion.button whileTap={{ scale: 0.92 }} onClick={onClick} className="relative grid place-items-center rounded-full text-white shadow-lg" style={{ width: size, height: size, background: on ? '#EF4444' : EMERALD }} aria-label={on ? 'Parar' : 'Falar'}>
        {on ? <Square size={size * 0.32} fill="white" /> : <Mic size={size * 0.38} />}
      </motion.button>
    </div>
  );
}
function NoVoice({ supported, error }: { supported: boolean | null; error: string }) {
  if (supported === false) return <Card className="mt-3 !bg-amber-500/10"><p className="text-[13.5px]">O reconhecimento de voz não está disponível neste aparelho. Instale/ative o “Google” (serviço de fala) nas configurações. Você ainda pode digitar a resposta.</p></Card>;
  if (error) return <p className="mt-2 text-center text-[13px] font-semibold text-red-500">{error}</p>;
  return null;
}

/* ───── Conversa difícil por voz ───── */
export function VoiceTalk() {
  const [scene, setScene] = useState<VoiceScene | null>(null);
  const [area, setArea] = useState<'casal' | 'trabalho' | 'network'>('casal');
  if (scene) return <PlayVoice scene={scene} onExit={() => setScene(null)} />;
  return (
    <div className="pb-8">
      <Head emoji="🎙️" title="Conversa difícil por voz" hint="O app fala a parte da outra pessoa. Você responde em voz alta e recebe feedback na hora. Funciona com a voz do próprio celular, sem custo." />
      <div className="mb-3 flex gap-2">{([['casal', '💞 Casal'], ['trabalho', '💼 Trabalho'], ['network', '🤝 Networking']] as const).map(([k, l]) => <Button key={k} variant={area === k ? 'primary' : 'secondary'} className="flex-1 !px-2 text-[13px]" onClick={() => setArea(k)}>{l}</Button>)}</div>
      <div className="space-y-2">
        {VOICE_SCENES.filter((s) => s.area === area).map((s) => (
          <motion.button key={s.id} whileTap={{ scale: 0.98 }} onClick={() => setScene(s)} className="glass flex w-full items-center gap-3 p-3.5 text-left">
            <span className="text-[26px]">{s.emoji}</span><span className="flex-1"><span className="block text-[15px] font-semibold">{s.title}</span><span className="block text-[12.5px] muted">{s.ctx}</span></span>
          </motion.button>
        ))}
      </div>
    </div>
  );
}
function PlayVoice({ scene, onExit }: { scene: VoiceScene; onExit: () => void }) {
  const { put } = useEntryActions();
  const L = useListen();
  const [i, setI] = useState(0);
  const [typed, setTyped] = useState('');
  const [result, setResult] = useState<{ text: string; checks: { w: string; ok: boolean }[]; hits: string[]; score: number } | null>(null);
  const [scores, setScores] = useState<number[]>([]);
  const [talking, setTalking] = useState(false);
  const turn = scene.turns[i];
  const say = () => { setTalking(true); speak([turn.say], undefined, () => setTalking(false), { rate: 1 }).catch(() => setTalking(false)); };
  useEffect(() => { setResult(null); setTyped(''); L.setText(''); const t = window.setTimeout(say, 400); return () => { window.clearTimeout(t); stopSpeak(); }; }, [i]); // eslint-disable-line react-hooks/exhaustive-deps
  const evaluate = (text: string) => {
    if (!text.trim()) return;
    const checks = checkTurn(text, turn.want);
    const a = analyze(text);
    const score = Math.max(0, Math.min(100, Math.round((checks.filter((c) => c.ok).length / Math.max(1, checks.length)) * 70 + 30 - a.hits.length * 15)));
    setResult({ text, checks, hits: a.hits.map((h) => `${h.p.label}: “${h.text}”`), score });
    playSound(score >= 70 ? 'done' : 'pop');
  };
  const toggle = async () => { if (L.listening) { const t = await L.stop(); evaluate(t || L.text); } else { stopSpeak(); L.start(); } };
  const next = () => {
    const all = [...scores, result?.score ?? 0];
    if (i < scene.turns.length - 1) { setScores(all); setI(i + 1); }
    else { setScores(all); put('voice_session', { title: scene.title, private: true, date: ymd(), data: { kind: 'talk', scene: scene.id, score: Math.round(all.reduce((a, b) => a + b, 0) / all.length) } }); markDay(); setI(scene.turns.length); }
  };
  if (i >= scene.turns.length) {
    const avg = Math.round(scores.reduce((a, b) => a + b, 0) / Math.max(1, scores.length));
    return (
      <div className="pb-8 text-center">
        <p className="text-[56px]">{avg >= 80 ? '🏆' : avg >= 55 ? '👏' : '🔁'}</p>
        <p className="mt-2 text-[22px] font-bold">{avg >= 80 ? 'Conversa de mestre' : avg >= 55 ? 'Bom caminho' : 'Vale repetir'}</p>
        <p className="mt-1 text-[14px] muted">Média {avg}/100</p>
        <div className="mt-6 flex gap-2"><Button className="flex-1" onClick={onExit}>Outros cenários</Button><Button variant="primary" className="flex-1" onClick={() => { setScores([]); setI(0); }}>Repetir</Button></div>
      </div>
    );
  }
  return (
    <div className="pb-8">
      <Head emoji={scene.emoji} title={scene.title} hint={scene.ctx} />
      <p className="mb-2 text-[12.5px] font-semibold muted">Fala {i + 1} de {scene.turns.length}</p>
      <div className="flex items-start gap-2">
        <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-black/[0.06] text-[18px] dark:bg-white/[0.08] vv-chip">🗣️</div>
        <div className="flex-1 rounded-[20px] rounded-tl-md bg-black/[0.06] px-4 py-3 dark:bg-white/[0.08]"><p className="text-[11.5px] font-bold muted">{scene.who}</p><p className="text-[16px] font-medium leading-snug">{turn.say}</p></div>
        <button onClick={say} className={cn('grid h-10 w-10 shrink-0 place-items-center rounded-full bg-black/[0.05] dark:bg-white/[0.07]', talking && 'text-emerald-500')} aria-label="Ouvir de novo"><Volume2 size={17} /></button>
      </div>
      <p className="mt-3 text-[13px] muted">💡 {turn.hint}</p>
      {!result && (
        <>
          <div className="mt-4 flex flex-col items-center">
            <MicButton on={L.listening} level={L.level} onClick={toggle} />
            <p className="mt-1 text-[13px] font-semibold">{L.listening ? 'Ouvindo… toque para terminar' : 'Toque e responda em voz alta'}</p>
            <NoVoice supported={L.supported} error={L.error} />
          </div>
          {L.text && <Card className="mt-3"><Label>Você disse</Label><p className="text-[15px]">{L.text}</p></Card>}
          <details className="mt-3"><summary className="cursor-pointer text-[13px] font-semibold muted">Prefiro digitar</summary><Area value={typed} onChange={setTyped} rows={2} /><Button className="mt-2 w-full" disabled={!typed.trim()} onClick={() => evaluate(typed)}>Avaliar</Button></details>
        </>
      )}
      <AnimatePresence>
        {result && (
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="mt-4 space-y-2">
            <Card><Label>Sua resposta</Label><p className="text-[15px]">{result.text}</p></Card>
            <Card>
              <div className="mb-2 flex items-center gap-3"><div className="grid h-12 w-12 place-items-center rounded-full text-[16px] font-bold text-white" style={{ background: result.score >= 70 ? EMERALD : result.score >= 45 ? '#F59E0B' : '#EF4444' }}>{result.score}</div><p className="text-[14px] font-semibold">{result.score >= 70 ? 'Ótima resposta!' : result.score >= 45 ? 'Quase lá.' : 'Dá para melhorar.'}</p></div>
              {result.checks.map((c) => <p key={c.w} className="text-[13.5px]">{c.ok ? '✅' : '⬜'} {CHECKS[c.w as keyof typeof CHECKS].label}{!c.ok && <span className="muted"> — {CHECKS[c.w as keyof typeof CHECKS].tip}</span>}</p>)}
              {result.hits.map((h) => <p key={h} className="mt-1 text-[13px] text-red-500">⚠️ {h}</p>)}
            </Card>
            <div className="flex gap-2"><Button className="flex-1" onClick={() => { setResult(null); L.setText(''); }}><RotateCcw size={15} /> Tentar de novo</Button><Button variant="primary" className="flex-1" onClick={next}>{i < scene.turns.length - 1 ? 'Próxima fala' : 'Concluir'}</Button></div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/* ───── Oratória e pitch ───── */
export function Oratory({ preset }: { preset?: string }) {
  const { me } = useAtlas();
  const L = useListen();
  const { put } = useEntryActions();
  const hist = useEntries('voice_session').filter((e) => e.createdBy === me?.id && e.data.kind === 'speech').sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? '')).slice(0, 8);
  const [target, setTarget] = useState(60);
  const [topic, setTopic] = useState(preset ?? PITCH_TOPICS[new Date().getDate() % PITCH_TOPICS.length]);
  const [t0, setT0] = useState<number | null>(null);
  const [now, setNow] = useState(Date.now());
  const [done, setDone] = useState<{ secs: number; text: string } | null>(null);
  const timer = useRef<number | null>(null);
  useEffect(() => () => { if (timer.current) window.clearInterval(timer.current); }, []);
  const secs = t0 ? Math.floor((now - t0) / 1000) : 0;
  const start = () => { setDone(null); L.start(); setT0(Date.now()); setNow(Date.now()); timer.current = window.setInterval(() => setNow(Date.now()), 250); };
  const stop = async () => {
    const t = await L.stop(); if (timer.current) window.clearInterval(timer.current);
    const s = Math.max(1, Math.floor((Date.now() - (t0 ?? Date.now())) / 1000));
    const text = t || L.text; setT0(null); setDone({ secs: s, text });
    if (text.trim()) { const st = speechStats(text, s); put('voice_session', { title: topic.slice(0, 60), private: true, date: ymd(), data: { kind: 'speech', secs: s, wpm: st.wpm, fillers: st.fillerCount, words: st.words } }); markDay(); }
  };
  const st = useMemo(() => (done ? speechStats(done.text, done.secs) : null), [done]);
  const mm = (n: number) => `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`;
  return (
    <div className="pb-8">
      <Head emoji="🎤" title="Oratória e pitch" hint="Fale sobre o tema. Ao final você vê palavras por minuto, vícios de linguagem e repetições." />
      <Card><Label>Tema</Label><p className="text-[15.5px] font-semibold leading-snug">{topic}</p><button onClick={() => setTopic(PITCH_TOPICS[(PITCH_TOPICS.indexOf(topic) + 1) % PITCH_TOPICS.length])} className="mt-2 text-[12.5px] font-semibold muted underline">outro tema</button></Card>
      <div className="mt-3 flex gap-2">{[30, 60, 120, 180].map((s) => <button key={s} onClick={() => setTarget(s)} className={cn('h-10 flex-1 rounded-full text-[13px] font-bold', target === s ? 'bg-black text-white dark:bg-white dark:text-black' : 'bg-black/[0.05] dark:bg-white/[0.07]')}>{s < 60 ? `${s}s` : `${s / 60} min`}</button>)}</div>
      <div className="mt-4 flex flex-col items-center">
        <p className={cn('text-[44px] font-bold tabular-nums', secs > target ? 'text-red-500' : secs > target - 10 && t0 ? 'text-amber-500' : '')}>{mm(secs)}<span className="text-[16px] muted"> / {mm(target)}</span></p>
        <MicButton on={L.listening} level={L.level} onClick={() => (L.listening ? stop() : start())} />
        <NoVoice supported={L.supported} error={L.error} />
      </div>
      {L.listening && L.text && <Card className="mt-3"><p className="text-[14.5px] leading-relaxed">{L.text}</p></Card>}
      {done && st && (
        <div className="mt-4 space-y-2">
          <div className="grid grid-cols-3 gap-2">
            <Card className="text-center"><p className="text-[24px] font-bold tabular-nums">{st.wpm}</p><p className="text-[11.5px] muted">palavras/min</p></Card>
            <Card className="text-center"><p className="text-[24px] font-bold tabular-nums" style={{ color: st.fillerCount > 5 ? '#EF4444' : EMERALD }}>{st.fillerCount}</p><p className="text-[11.5px] muted">vícios</p></Card>
            <Card className="text-center"><p className="text-[24px] font-bold tabular-nums">{mm(done.secs)}</p><p className="text-[11.5px] muted">duração</p></Card>
          </div>
          <Card>
            <p className="text-[13.5px]">{st.wpm === 0 ? 'Não captei palavras suficientes.' : st.wpm < 110 ? '🐢 Ritmo calmo. Ótimo para temas sérios; em pitch, acelere um pouco.' : st.wpm <= 160 ? '✅ Ritmo ideal para ser bem entendido.' : '🐇 Rápido demais — respire entre as frases.'}</p>
            {st.fillerCount > 0 && <p className="mt-1 text-[13.5px]">Vícios: {Object.entries(st.fillers).map(([k, v]) => `“${k}” ×${v}`).join(', ')}</p>}
            {st.repeated.length > 0 && <p className="mt-1 text-[13.5px]">Repetiu muito: {st.repeated.map(([w, n]) => `${w} (${n})`).join(', ')}</p>}
            <p className="mt-1 text-[12px] muted">O reconhecimento do celular às vezes “limpa” hesitações como “é…” e “hã”, então o número real pode ser maior.</p>
          </Card>
          <Card><Label>Transcrição</Label><p className="text-[14px] leading-relaxed">{done.text || '—'}</p></Card>
        </div>
      )}
      {hist.length > 0 && (
        <>
          <p className="mb-2 mt-6 text-[15px] font-bold">Sua evolução</p>
          <div className="space-y-1.5">{hist.map((e) => <Card key={e.id} className="!py-2.5"><div className="flex items-center gap-2 text-[13px]"><span className="flex-1 truncate">{e.title}</span><span className="tabular-nums">{e.data.wpm} ppm</span><span className="tabular-nums" style={{ color: e.data.fillers > 5 ? '#EF4444' : EMERALD }}>{e.data.fillers} vícios</span></div></Card>)}</div>
        </>
      )}
    </div>
  );
}

/* ───── Montador de pitch ───── */
export function PitchBuilder({ onPractice }: { onPractice: (text: string) => void }) {
  const [v, setV] = useState<Record<string, string>>(() => { try { return JSON.parse(localStorage.getItem('my-atlas:pitch') || '{}'); } catch { return {}; } });
  useEffect(() => { try { localStorage.setItem('my-atlas:pitch', JSON.stringify(v)); } catch { /* noop */ } }, [v]);
  const full = PITCH_PARTS.map((p) => (v[p.k] ?? '').trim()).filter(Boolean).join(' ');
  const words = full.split(/\s+/).filter(Boolean).length;
  return (
    <div className="pb-8">
      <Head emoji="🚀" title="Minha apresentação pessoal" hint="Monte o seu pitch de 30 segundos em 5 partes. Depois treine em voz alta." />
      <div className="space-y-2">{PITCH_PARTS.map((p) => <Card key={p.k}><Label>{p.q}</Label><Area value={v[p.k] ?? ''} onChange={(x) => setV({ ...v, [p.k]: x })} rows={2} placeholder={p.ph} /></Card>)}</div>
      {full && (
        <Card className="mt-3 !bg-emerald-500/10">
          <Label>Seu pitch · {words} palavras · ~{Math.round(words / 2.3)}s</Label>
          <p className="text-[15px] leading-relaxed">{full}</p>
          <div className="mt-3 flex gap-2"><Button className="flex-1" onClick={() => speak([full])}><Volume2 size={15} /> Ouvir</Button><Button variant="primary" className="flex-1" onClick={() => { onPractice(full); celebrate('Bora treinar 🎤'); }}><Mic size={15} /> Treinar</Button></div>
        </Card>
      )}
    </div>
  );
}
