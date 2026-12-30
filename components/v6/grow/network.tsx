'use client';
/* Networking: mapa de contatos com lembrete de retomar contato, roteiros prontos e perguntas para puxar conversa. */
import { motion } from 'framer-motion';
import { Copy, Phone, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useAtlas } from '@/components/providers/AtlasProvider';
import { useEntries, useEntryActions } from '@/components/ui/Collection';
import { Button } from '@/components/ui/primitives';
import { celebrate } from '@/lib/fx';
import type { Entry } from '@/lib/types';
import { cn, timeAgo, ymd } from '@/lib/utils';
import { EMERALD } from '../kit';
import { Area, Card, Head, Label, markDay } from './parts';

const inp = 'w-full rounded-2xl bg-black/[0.04] p-3 text-[15px] outline-none dark:bg-white/[0.06]';
const daysSince = (d?: string) => (d ? Math.floor((Date.now() - new Date(`${d}T12:00:00`).getTime()) / 86400000) : 9999);
const copy = async (t: string) => { try { await navigator.clipboard.writeText(t); celebrate('Copiado 📋'); } catch { /* noop */ } };

export function useContactsDue() {
  const { me } = useAtlas();
  return useEntries('contact').filter((e) => e.createdBy === me?.id && daysSince(e.data.last) >= (e.data.every || 60)).length;
}

export function Contacts() {
  const { me } = useAtlas();
  const list = useEntries('contact').filter((e) => e.createdBy === me?.id);
  const { put, del } = useEntryActions();
  const [open, setOpen] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [q, setQ] = useState('');
  const [f, setF] = useState({ name: '', where: '', how: '', every: 60, phone: '', bday: '', notes: '' });
  const sorted = [...list].filter((e) => !q || `${e.title} ${e.data.where} ${e.data.how}`.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => (daysSince(b.data.last) - (b.data.every || 60)) - (daysSince(a.data.last) - (a.data.every || 60)));
  const due = sorted.filter((e) => daysSince(e.data.last) >= (e.data.every || 60));
  const save = () => { put('contact', { title: f.name.trim(), private: true, data: { where: f.where, how: f.how, every: f.every, phone: f.phone, bday: f.bday, notes: f.notes, last: ymd(), log: [{ date: ymd(), note: 'Conhecemos / adicionado' }] } }); setF({ name: '', where: '', how: '', every: 60, phone: '', bday: '', notes: '' }); setAdding(false); markDay(); };
  return (
    <div className="pb-8">
      <Head emoji="🤝" title="Mapa de contatos" hint="Relacionamentos se mantêm com pequenos contatos. O app lembra quando é hora de retomar. Só você vê." />
      {due.length > 0 && <Card className="mb-3 !bg-amber-500/10"><p className="text-[14px] font-semibold">⏰ {due.length} contato{due.length > 1 ? 's' : ''} para retomar</p><p className="text-[12.5px] muted">Uma mensagem curta já mantém a conexão viva. Veja os roteiros prontos.</p></Card>}
      <div className="mb-3 flex gap-2"><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar" className={cn(inp, 'flex-1 !py-2.5')} /><Button variant="primary" onClick={() => setAdding(!adding)}><Plus size={15} /> Contato</Button></div>
      {adding && (
        <Card className="mb-3 space-y-2">
          <input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="Nome" className={inp} />
          <input value={f.where} onChange={(e) => setF({ ...f, where: e.target.value })} placeholder="Empresa / cargo / igreja" className={inp} />
          <input value={f.how} onChange={(e) => setF({ ...f, how: e.target.value })} placeholder="Como se conheceram" className={inp} />
          <div className="grid grid-cols-2 gap-2"><input value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} inputMode="tel" placeholder="WhatsApp" className={inp} /><input value={f.bday} onChange={(e) => setF({ ...f, bday: e.target.value })} placeholder="Aniversário (dd/mm)" className={inp} /></div>
          <div><Label>Retomar contato a cada</Label><div className="flex gap-1.5">{[14, 30, 60, 90, 180].map((d) => <button key={d} onClick={() => setF({ ...f, every: d })} className={cn('h-9 flex-1 rounded-full text-[12.5px] font-bold', f.every === d ? 'bg-black text-white dark:bg-white dark:text-black' : 'bg-black/[0.05] dark:bg-white/[0.07]')}>{d < 30 ? `${d}d` : `${d / 30}m`}</button>)}</div></div>
          <Area value={f.notes} onChange={(v) => setF({ ...f, notes: v })} rows={2} placeholder="Notas: interesses, família, o que conversaram…" />
          <Button variant="primary" className="w-full" disabled={!f.name.trim()} onClick={save}>Salvar contato</Button>
        </Card>
      )}
      <div className="space-y-2">
        {sorted.map((e) => <ContactRow key={e.id} e={e} open={open === e.id} onToggle={() => setOpen(open === e.id ? null : e.id)} onTouch={(note) => { put('contact', { data: { ...e.data, last: ymd(), log: [{ date: ymd(), note }, ...(e.data.log ?? [])].slice(0, 30) } }, e); markDay(); celebrate('Contato registrado ✓'); }} onDelete={() => { if (window.confirm('Remover contato?')) del(e.id); }} />)}
        {!list.length && !adding && <Card><p className="text-[13.5px] muted">Adicione pessoas importantes: colegas, ex-gestores, mentores, amigos da igreja, clientes. Comece com 10.</p></Card>}
      </div>
    </div>
  );
}
function ContactRow({ e, open, onToggle, onTouch, onDelete }: { e: Entry; open: boolean; onToggle: () => void; onTouch: (note: string) => void; onDelete: () => void }) {
  const d = daysSince(e.data.last), every = e.data.every || 60, late = d >= every;
  const [note, setNote] = useState('');
  const wa = (e.data.phone ?? '').replace(/\D/g, '');
  return (
    <div className="glass overflow-hidden">
      <button onClick={onToggle} className="flex w-full items-center gap-3 p-3.5 text-left">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-black/[0.06] text-[15px] font-bold dark:bg-white/[0.08] vv-chip">{e.title.slice(0, 1).toUpperCase()}</span>
        <span className="min-w-0 flex-1"><span className="block truncate text-[15px] font-semibold">{e.title}</span><span className="block truncate text-[12.5px] muted">{e.data.where || e.data.how || '—'}</span></span>
        <span className={cn('rounded-full px-2 py-0.5 text-[11.5px] font-bold', late ? 'bg-amber-500/15 text-amber-600' : 'bg-emerald-500/12 text-emerald-600')}>{d === 0 ? 'hoje' : `${d}d`}</span>
      </button>
      {open && (
        <div className="space-y-2 border-t px-3.5 pb-3.5 pt-3 hairline">
          {e.data.how && <p className="text-[13px]"><span className="muted">Conheceram:</span> {e.data.how}</p>}
          {e.data.bday && <p className="text-[13px]"><span className="muted">Aniversário:</span> {e.data.bday}</p>}
          {e.data.notes && <p className="whitespace-pre-wrap text-[13.5px]">{e.data.notes}</p>}
          <div className="flex gap-2">
            <input value={note} onChange={(x) => setNote(x.target.value)} placeholder="O que conversaram?" className={cn(inp, '!py-2 text-[14px]')} />
            <Button variant="primary" onClick={() => { onTouch(note.trim() || 'Contato'); setNote(''); }}>Falei hoje</Button>
          </div>
          {wa && <a href={`https://wa.me/${wa.length <= 11 ? `55${wa}` : wa}`} target="_blank" rel="noreferrer" className="flex items-center justify-center gap-1.5 rounded-full bg-emerald-500 py-2 text-[13px] font-bold text-white"><Phone size={14} /> Chamar no WhatsApp</a>}
          {(e.data.log ?? []).slice(0, 6).map((l: { date: string; note: string }, i: number) => <p key={i} className="text-[12.5px] muted">• {timeAgo(`${l.date}T12:00:00`)} — {l.note}</p>)}
          <button onClick={onDelete} className="flex items-center gap-1 text-[12px] font-semibold text-red-500"><Trash2 size={12} /> remover</button>
        </div>
      )}
    </div>
  );
}

const SCRIPTS: { t: string; e: string; body: string }[] = [
  { t: 'Retomar contato', e: '👋', body: 'Oi, [nome]! Lembrei de você hoje quando [motivo]. Como estão as coisas por aí? Faz tempo que a gente não conversa.' },
  { t: 'Depois de conhecer num evento', e: '🎟️', body: 'Oi, [nome]! Foi muito bom te conhecer no [evento]. Fiquei pensando no que você falou sobre [assunto]. Vamos manter contato!' },
  { t: 'Convite para um café', e: '☕', body: 'Oi, [nome]! Admiro muito seu trabalho com [área]. Você toparia um café de 30 minutos nas próximas semanas? Queria ouvir sua visão sobre [tema].' },
  { t: 'Pedir indicação', e: '📨', body: 'Oi, [nome]! Vi que a [empresa] abriu uma vaga de [cargo]. Acho que meu histórico em [área/resultado] combina bem. Você se sentiria à vontade em me indicar ou me apresentar a alguém do time?' },
  { t: 'Agradecer uma ajuda', e: '🙏', body: '[nome], passando para agradecer pela [ajuda]. Fez diferença real: [resultado]. Conte comigo para o que precisar.' },
  { t: 'Pedir feedback', e: '🎯', body: 'Oi, [nome]! Estou trabalhando para crescer em [habilidade]. Você poderia me dizer uma coisa que eu faço bem e uma que posso melhorar?' },
  { t: 'Parabenizar uma conquista', e: '🎉', body: 'Parabéns pela [conquista], [nome]! Muito merecido. Como foi esse processo?' },
  { t: 'Negociar salário', e: '💼', body: 'Agradeço muito a proposta e estou animado com a vaga. Considerando [experiência/resultados] e o mercado para essa função, eu esperava algo em torno de [valor]. Há flexibilidade para chegarmos nesse valor?' },
  { t: 'Aniversário', e: '🎂', body: 'Feliz aniversário, [nome]! Que Deus abençoe seu novo ano com muita saúde e conquistas. Bora marcar algo para comemorar?' },
];
const OPENERS = [
  'O que te trouxe a esse evento?', 'Como você começou na sua área?', 'Qual projeto está te animando ultimamente?', 'O que você mais gosta no seu trabalho?',
  'Qual foi o maior aprendizado do seu ano?', 'Que livro ou podcast mudou sua visão recentemente?', 'Se pudesse aprender qualquer coisa nova, o que seria?',
  'Como é um dia normal no seu trabalho?', 'Qual o maior desafio da sua área hoje?', 'Quem te ajudou muito no início da carreira?',
  'O que você faz para descansar?', 'Qual conselho você daria para quem está começando?', 'Tem alguma viagem marcada?', 'O que você acha que muda na sua área nos próximos anos?',
];
export function Scripts() {
  return (
    <div className="pb-8">
      <Head emoji="✉️" title="Roteiros e perguntas" hint="Mensagens prontas para personalizar e perguntas para puxar conversa com qualquer pessoa." />
      <div className="space-y-2">
        {SCRIPTS.map((s) => (
          <Card key={s.t}><div className="flex items-center gap-2"><p className="flex-1 text-[15px] font-bold">{s.e} {s.t}</p><button onClick={() => copy(s.body)} className="muted" aria-label="Copiar"><Copy size={15} /></button></div><p className="mt-1 text-[14px] leading-relaxed">{s.body}</p></Card>
        ))}
      </div>
      <p className="mb-2 mt-6 text-[15px] font-bold">Para puxar conversa</p>
      <div className="flex flex-wrap gap-2">{OPENERS.map((o) => <motion.button key={o} whileTap={{ scale: 0.96 }} onClick={() => copy(o)} className="glass px-3 py-2 text-left text-[13.5px]">{o}</motion.button>)}</div>
      <Card className="mt-6"><Label>Regra de ouro do networking</Label><p className="text-[14px] leading-relaxed">Pergunte mais do que fala, lembre o nome, anote algo pessoal e retome o contato antes de precisar de algo. <span style={{ color: EMERALD }} className="font-semibold">Ofereça ajuda primeiro.</span></p></Card>
    </div>
  );
}
