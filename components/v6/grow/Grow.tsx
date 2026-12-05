'use client';
/* Crescer: comunicação, psicologia, trabalho e dinheiro — trilhas, exercícios e ferramentas para os dois. */
import { motion } from 'framer-motion';
import { useMemo, useState } from 'react';
import { useAtlas } from '@/components/providers/AtlasProvider';
import { useSubNav } from '@/components/providers/UIProvider';
import { useEntries } from '@/components/ui/Collection';
import { ALL_LESSONS, TRACKS, type TrackId } from '@/lib/grow/lessons';
import { DRILLS, LOVEMAP_QS } from '@/lib/grow/practice';
import { firstName } from '@/lib/utils';
import { EMERALD, Pills } from '../kit';
import { Analyze, Received, Rewrite } from './coach';
import { Bids, CheckQ, LoveMap, Manual, Pacts, Pause, Repair, Simulator } from './couple';
import { BeforePost, Distortions, Drill, IfThen, PreMortem, Rule24, Tests, Thoughts } from './mind';
import { dayIndex, LessonView, Row, streak, useLessonDone, weekKey } from './parts';
import { CoupleMeeting, CoupleVision, OneOnOne, Okrs, Pdi, Questions36, QuickCheckin, Review, Values, Wheel, Wins } from './develop';
import { Contacts, Scripts, useContactsDue } from './network';
import { Oratory, PitchBuilder, VoiceTalk } from './voice';

type Tab = 'hoje' | TrackId | 'coach' | 'voz' | 'rede' | 'vida';

export function GrowTool() {
  const [page, setPage] = useSubNav<string>('');
  const [tab, setTab] = useState<Tab>('hoje');
  const [ask, setAsk] = useState<{ quote: string; question: string } | undefined>();
  const [pitch, setPitch] = useState<string | undefined>();
  const due = useContactsDue();
  const go = (p: string) => setPage(p);

  if (page.startsWith('lesson:')) {
    const l = ALL_LESSONS.find((x) => x.id === page.slice(7));
    if (l) return <LessonView lesson={l} onDone={() => setPage('')} />;
  }
  if (page.startsWith('test:')) return <Tests only={[page.slice(5)]} />;
  switch (page) {
    case 'drill': return <Drill start={dayIndex(DRILLS.length)} />;
    case 'distort': return <Distortions />;
    case 'thought': return <Thoughts />;
    case 'premortem': return <PreMortem />;
    case 'post': return <BeforePost />;
    case 'ifthen': return <IfThen />;
    case 'tests': return <Tests />;
    case 'rule24': return <Rule24 />;
    case 'manual': return <Manual />;
    case 'lovemap': return <LoveMap />;
    case 'bids': return <Bids />;
    case 'pause': return <Pause />;
    case 'repair': return <Repair />;
    case 'check': return <CheckQ preset={ask} />;
    case 'pacts': return <Pacts />;
    case 'sim': return <Simulator />;
    case 'analyze': return <Analyze onRewrite={() => go('rewrite')} />;
    case 'received': return <Received onAsk={(quote, question) => { setAsk({ quote, question }); go('check'); }} />;
    case 'rewrite': return <Rewrite />;
    case 'voicetalk': return <VoiceTalk />;
    case 'oratory': return <Oratory key={pitch ?? 'free'} preset={pitch} />;
    case 'pitch': return <PitchBuilder onPractice={(t) => { setPitch(`Seu pitch: “${t.slice(0, 140)}${t.length > 140 ? '…' : ''}”`); go('oratory'); }} />;
    case 'contacts': return <Contacts />;
    case 'scripts': return <Scripts />;
    case 'pdi': return <Pdi />;
    case 'wins': return <Wins />;
    case 'oneonone': return <OneOnOne />;
    case 'okr': return <Okrs />;
    case 'wheel': return <Wheel />;
    case 'values': return <Values />;
    case 'review-week': return <Review kind="week" />;
    case 'review-year': return <Review kind="year" />;
    case 'meet': return <CoupleMeeting />;
    case 'q36': return <Questions36 />;
    case 'vision': return <CoupleVision />;
    case 'qcheck': return <QuickCheckin />;
  }

  return (
    <div className="pb-6">
      <Pills<Tab> value={tab} onChange={setTab} options={[['hoje', 'Hoje'], ['casal', 'Casal'], ['mente', 'Mente'], ['coach', 'Coach'], ['voz', 'Voz'], ['trabalho', 'Trabalho'], ['rede', due ? `Rede · ${due}` : 'Rede'], ['vida', 'Vida'], ['dinheiro', 'Dinheiro']]} />
      {tab === 'hoje' && <Today go={go} />}
      {tab === 'casal' && <TrackTab id="casal" go={go} tools={[
        ['meet', '🫶', 'Encontro semanal', 'Roteiro de 25 minutos a dois'],
        ['qcheck', '⏱️', 'Check-in de 5 minutos', 'Três perguntas por dia'],
        ['pause', '⏸️', 'Botão de pausa', 'Quando a conversa esquentar'],
        ['repair', '🩹', 'Tentativa de reparo', 'Frases que desarmam a briga'],
        ['check', '❓', 'Você quis dizer…?', 'Pergunte antes de supor'],
        ['manual', '📘', 'Manual de mim', 'Como cada um funciona por dentro'],
        ['lovemap', '🗺️', 'Mapas do amor', 'A pergunta da semana'],
        ['bids', '🤲', 'Convites e placar 5:1', 'Pequenas respostas, grande diferença'],
        ['pacts', '🤝', 'Combinados do casal', 'Acordos aceitos pelos dois'],
        ['sim', '🎭', 'Simulador de conversas', 'Treine antes de viver'],
        ['voicetalk', '🎙️', 'Conversa difícil por voz', 'Responda em voz alta'],
        ['q36', '💬', '36 perguntas', 'Para se aproximar ainda mais'],
        ['vision', '🔭', 'Visão do casal', 'Missão, valores e metas 1/5/10 anos'],
        ['test:love', '💝', 'Como me sinto amado(a)', 'Teste a dois'],
        ['test:conflict', '⚔️', 'Meu estilo em conflitos', 'Teste a dois'],
      ]} />}
      {tab === 'mente' && <TrackTab id="mente" go={go} tools={[
        ['drill', '🔍', 'Fato ou suposição?', 'Treino de interpretação'],
        ['distort', '🌀', 'Distorções de pensamento', 'Conhecer e treinar'],
        ['thought', '📝', 'Registro de pensamentos', 'Privado'],
        ['post', '📲', 'Antes de postar', 'Prevenção em 30 segundos'],
        ['premortem', '⚰️', 'Pré-mortem', 'Para decisões importantes'],
        ['ifthen', '🔁', 'Planos se… então…', 'Decida antes, com a cabeça fria'],
        ['test:attach', '🪢', 'Como me vinculo', 'Autoavaliação'],
      ]} />}
      {tab === 'coach' && (
        <div className="space-y-2.5">
          <div className="glass mb-3 p-4"><p className="text-[16px] font-bold">Seu coach de comunicação</p><p className="mt-1 text-[13.5px] muted">Ele reconhece padrões que costumam virar briga e conduz você com perguntas. Funciona sem internet e nada sai do celular.</p></div>
          <Row emoji="🧑‍🏫" title="Antes de enviar" sub="Analise uma mensagem que você vai mandar" onClick={() => go('analyze')} />
          <Row emoji="📩" title="Entender o que recebi" sub="Separe o que foi dito do que você supôs" onClick={() => go('received')} />
          <Row emoji="🕊️" title="Reescrever em 4 passos" sub="Fato, sentimento, necessidade e pedido" onClick={() => go('rewrite')} />
          <Row emoji="❓" title="Você quis dizer…?" sub="Mande uma pergunta de checagem" onClick={() => go('check')} />
        </div>
      )}
      {tab === 'trabalho' && <TrackTab id="trabalho" go={go} tools={[
        ['pdi', '🧗', 'Plano de desenvolvimento', 'Competências, ações e prazo'],
        ['wins', '🏅', 'Diário de conquistas', 'Para avaliação e aumento'],
        ['oneonone', '☕', 'Reuniões 1:1', 'Com a sua equipe'],
        ['okr', '🎯', 'Metas do trimestre', 'Objetivos e resultados-chave'],
        ['voicetalk', '🎙️', 'Treinar conversa difícil', 'Feedback, aumento, dizer não'],
        ['premortem', '⚰️', 'Pré-mortem', 'Antes de uma decisão grande'],
        ['analyze', '🧑‍🏫', 'Revisar mensagem', 'E-mails e conversas difíceis'],
      ]} />}
      {tab === 'voz' && (
        <div className="space-y-2.5">
          <div className="glass mb-3 p-4"><p className="text-[16px] font-bold">Treino por voz</p><p className="mt-1 text-[13.5px] muted">Fale em voz alta e receba feedback. Usa o reconhecimento de voz do próprio celular.</p></div>
          <Row emoji="🎙️" title="Conversa difícil por voz" sub="Casal, trabalho e networking" onClick={() => go('voicetalk')} />
          <Row emoji="🎤" title="Oratória" sub="Ritmo, vícios de linguagem e repetições" onClick={() => { setPitch(undefined); go('oratory'); }} />
          <Row emoji="🚀" title="Minha apresentação pessoal" sub="Monte e treine seu pitch de 30s" onClick={() => go('pitch')} />
        </div>
      )}
      {tab === 'rede' && (
        <div className="space-y-2.5">
          <Row emoji="🤝" title="Mapa de contatos" sub="Quem, quando e o que conversaram" badge={due} onClick={() => go('contacts')} />
          <Row emoji="✉️" title="Roteiros e perguntas" sub="Mensagens prontas e quebra-gelos" onClick={() => go('scripts')} />
          <Row emoji="🎙️" title="Treinar abordagem por voz" sub="Evento e pedido de indicação" onClick={() => go('voicetalk')} />
          <Row emoji="🚀" title="Minha apresentação pessoal" sub="Pitch de 30 segundos" onClick={() => go('pitch')} />
        </div>
      )}
      {tab === 'vida' && (
        <div className="space-y-2.5">
          <Row emoji="🛞" title="Roda da vida" sub="Como estão as 8 áreas da sua vida" onClick={() => go('wheel')} />
          <Row emoji="🧭" title="Meus valores" sub="Os 5 que guiam suas decisões" onClick={() => go('values')} />
          <Row emoji="🗓️" title="Revisão da semana" sub="Vitórias, lições e prioridades" onClick={() => go('review-week')} />
          <Row emoji="🎆" title={`Retrospectiva ${new Date().getFullYear()}`} sub="Feche o ano com gratidão e intenção" onClick={() => go('review-year')} />
        </div>
      )}
      {tab === 'dinheiro' && <TrackTab id="dinheiro" go={go} tools={[['rule24', '⏳', 'Regra das 24 horas', 'Antes de comprar por impulso'], ['test:money', '💸', 'Minhas crenças sobre dinheiro', 'Teste a dois']]} />}
    </div>
  );
}

function Today({ go }: { go: (p: string) => void }) {
  const { me, partner } = useAtlas();
  const { ids } = useLessonDone();
  const s = useMemo(() => streak(), []);
  const next = ALL_LESSONS.find((l) => !ids.has(l.id));
  const wk = weekKey();
  const lm = useEntries('lovemap').filter((e) => e.title === wk);
  const lmMine = lm.some((e) => e.createdBy === me?.id), lmTheirs = lm.some((e) => e.createdBy !== me?.id);
  const pendQ = useEntries('checkq').filter((e) => e.createdBy !== me?.id && e.data.status === 'open').length;
  const pendP = useEntries('pact').filter((e) => e.createdBy !== me?.id && e.data.status !== 'active').length;
  const pending = pendQ + pendP;
  const pause = useEntries('pause').some((e) => e.data.until > Date.now() && !e.done);
  const pn = partner && !partner.pending ? firstName(partner.displayName) : 'seu amor';
  const total = ALL_LESSONS.length;
  return (
    <div className="space-y-2.5">
      <div className="glass relative mb-2 overflow-hidden p-5">
        <div className="pointer-events-none absolute -right-4 -top-6 text-[110px] opacity-[0.07]">🌱</div>
        <p className="text-[13px] font-semibold uppercase tracking-wider muted">Crescer</p>
        <p className="mt-1 text-[22px] font-bold leading-tight tracking-tight">{s > 0 ? `${s} dia${s > 1 ? 's' : ''} seguidos 🔥` : 'Comece hoje 🌱'}</p>
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-black/10 dark:bg-white/10"><motion.div initial={{ width: 0 }} animate={{ width: `${(ids.size / total) * 100}%` }} className="h-full rounded-full" style={{ background: EMERALD }} /></div>
        <p className="mt-1.5 text-[12.5px] muted">{ids.size} de {total} lições concluídas</p>
      </div>
      {pause && <Row emoji="🌊" title="Pausa em andamento" sub="Respirem. Toque para ver o tempo" onClick={() => go('pause')} />}
      {pending > 0 && <Row emoji="📬" title={`${pn} está esperando você`} sub="Pergunta de checagem ou combinado para responder" badge={pending} onClick={() => go(pendQ ? 'check' : 'pacts')} />}
      <Row emoji="🔍" title="Treino do dia" sub="Fato ou suposição? · 2 min" onClick={() => go('drill')} />
      {next && <Row emoji={next.emoji} title={next.title} sub={`Próxima lição · ${next.min} min`} onClick={() => go(`lesson:${next.id}`)} />}
      <Row emoji="🗺️" title="Mapa do amor da semana" sub={lmMine && lmTheirs ? 'Os dois responderam — vejam as respostas!' : lmMine ? `Esperando ${pn}` : LOVEMAP_QS[parseInt(wk.slice(-2), 10) % LOVEMAP_QS.length]} done={lmMine && lmTheirs} onClick={() => go('lovemap')} />
      <Row emoji="🧑‍🏫" title="Coach: antes de enviar" sub="Cheque o tom de uma mensagem" onClick={() => go('analyze')} />
      <p className="px-1 pt-3 text-[11.5px] leading-snug muted">O Crescer é um apoio para conversar e se conhecer melhor. Não substitui terapia ou acompanhamento profissional quando a situação pedir.</p>
    </div>
  );
}

function TrackTab({ id, go, tools }: { id: TrackId; go: (p: string) => void; tools: [string, string, string, string][] }) {
  const t = TRACKS.find((x) => x.id === id)!;
  const { ids } = useLessonDone();
  const done = t.lessons.filter((l) => ids.has(l.id)).length;
  return (
    <div>
      <p className="mb-2 px-1 text-[15px] font-bold">Ferramentas</p>
      <div className="space-y-2">{tools.map(([p, e, ti, sub]) => <Row key={p} emoji={e} title={ti} sub={sub} onClick={() => go(p)} />)}</div>
      <p className="mb-2 mt-6 px-1 text-[15px] font-bold">Lições · {done}/{t.lessons.length}</p>
      <div className="space-y-2">{t.lessons.map((l) => <Row key={l.id} emoji={l.emoji} title={l.title} sub={`${l.min} min${l.source ? ` · ${l.source}` : ''}`} done={ids.has(l.id)} onClick={() => go(`lesson:${l.id}`)} />)}</div>
    </div>
  );
}
