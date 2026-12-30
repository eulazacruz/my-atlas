'use client';
/* Painéis da mesa de estudo: Estudo, Anotações, Pregação (com modo púlpito) e Ferramentas. */
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Lock, Mic, Plus, Trash2, Users, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useAtlas } from '@/components/providers/AtlasProvider';
import { useEntries, useEntryActions } from '@/components/ui/Collection';
import { bookOf, loadBook, refLabel } from '@/lib/bible';
import { celebrate, playSound } from '@/lib/fx';
import { AtlasNative, isNative } from '@/lib/native';
import { OVERVIEW } from '@/lib/study/books';
import { INDUCTIVE, NOTES as NOTES1, PEOPLE, QUIZ, THEMES, TIMELINE } from '@/lib/study/extras';
import { NOTES2 } from '@/lib/study/notes2';
import { type OrigWord, wordsIn } from '@/lib/study/words';
const NOTES = { ...NOTES1, ...NOTES2 };
import type { Entry } from '@/lib/types';
import { cn, firstName, timeAgo, uid, ymd } from '@/lib/utils';
import type { Ref } from './Desk';

const RefBtn = ({ s, openRef }: { s: string; openRef: (s: string) => void }) => (
  <button onClick={() => openRef(s)} className="mr-1.5 mt-1.5 inline-flex rounded-full bg-sky-500/12 px-2.5 py-1 text-[12.5px] font-semibold text-sky-700 dark:text-sky-300">{s}</button>
);
const Box = ({ children, className }: { children: React.ReactNode; className?: string }) => <div className={cn('rounded-2xl bg-black/[0.035] p-3.5 dark:bg-white/[0.05]', className)}>{children}</div>;
const H = ({ children }: { children: React.ReactNode }) => <p className="mb-1 text-[11.5px] font-bold uppercase tracking-wider opacity-55">{children}</p>;
const Tabs = <T extends string>({ v, set, opts }: { v: T; set: (t: T) => void; opts: [T, string][] }) => (
  <div className="flex gap-1 overflow-x-auto px-2 py-1.5 no-scrollbar">{opts.map(([k, l]) => <button key={k} onClick={() => set(k)} className={cn('shrink-0 rounded-full px-3 py-1 text-[12.5px] font-semibold', v === k ? 'bg-emerald-500 text-white' : 'bg-black/[0.05] dark:bg-white/[0.07]')}>{l}</button>)}</div>
);

/* ───── Estudo: notas do capítulo + panorama do livro ───── */
export function StudyPane({ r, openRef }: { r?: Ref; openRef: (s: string) => void }) {
  const [tab, setTab] = useState<'cap' | 'palavras' | 'livro'>('cap');
  const ref = r ?? { book: 43, chapter: 1 };
  const [words, setWords] = useState<OrigWord[] | null>(null);
  useEffect(() => {
    let on = true; setWords(null);
    loadBook(ref.book).then((b) => { if (on) setWords(wordsIn((b[ref.chapter - 1] ?? []).join(' '), bookOf(ref.book).nt)); }).catch(() => setWords([]));
    return () => { on = false; };
  }, [ref.book, ref.chapter]);
  const note = NOTES[`${ref.book}:${ref.chapter}`];
  const ov = OVERVIEW[ref.book];
  const b = bookOf(ref.book);
  const avail = useMemo(() => Object.keys(NOTES).map((k) => k.split(':').map(Number) as [number, number]), []);
  return (
    <div className="flex h-full flex-col">
      <Tabs v={tab} set={setTab} opts={[['cap', `${b.abbr} ${ref.chapter}`], ['palavras', `Original${words?.length ? ` · ${words.length}` : ''}`], ['livro', `Livro de ${b.name}`]]} />
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-3 pb-10">
        {tab === 'palavras' ? (
          <>
            <p className="pt-1 text-[13px] opacity-70">Palavras-chave deste capítulo no {b.nt ? 'grego' : 'hebraico'} original, com o número Strong para quem quiser se aprofundar.</p>
            {words === null ? <p className="text-[13px] opacity-60">Procurando…</p> : words.length === 0 ? <Box><p className="text-[14px]">Nenhuma das palavras-chave do glossário aparece neste capítulo.</p></Box> : words.map((w) => (
              <Box key={w.strong}>
                <div className="flex items-baseline gap-2"><p className="text-[22px] font-semibold" style={{ fontFamily: 'serif' }}>{w.orig}</p><p className="text-[13px] italic opacity-70">{w.tr}</p><span className="ml-auto rounded-full bg-black/[0.06] px-2 py-0.5 text-[11px] font-bold dark:bg-white/[0.08]">{w.strong}</span></div>
                <p className="text-[12px] font-semibold text-emerald-600 dark:text-emerald-400">“{w.pt.slice(0, 3).join('”, “')}”</p>
                <p className="mt-1 text-[14px] leading-relaxed">{w.sentido}</p>
                {w.nota && <p className="mt-1 text-[12.5px] opacity-70">💡 {w.nota}</p>}
              </Box>
            ))}
            <p className="text-[11px] opacity-50">A tradução nem sempre usa a mesma palavra portuguesa para o mesmo termo original; o glossário mostra o sentido mais comum.</p>
          </>
        ) : tab === 'cap' ? (note ? (
          <>
            <p className="pt-1 text-[22px] font-bold leading-tight tracking-tight">{note.titulo}</p>
            <p className="text-[15px] leading-relaxed">{note.resumo}</p>
            <Box><H>Pontos de estudo</H>{note.pontos.map((p, i) => <p key={i} className="mt-1.5 text-[14.5px] leading-relaxed">• {p}</p>)}</Box>
            <Box className="!bg-emerald-500/10"><H>Para a vida</H><p className="text-[14.5px] leading-relaxed">{note.aplicacao}</p></Box>
            <Box><H>Para conversar</H><p className="text-[15px] font-semibold leading-snug">{note.pergunta}</p></Box>
          </>
        ) : (
          <>
            <Box><p className="text-[14.5px] font-semibold">Estudo indutivo de {b.name} {ref.chapter}</p><p className="mt-1 text-[13px] opacity-70">Ainda não há nota pronta para este capítulo. Use o roteiro abaixo e anote no Caderno ou em Anotações.</p></Box>
            {INDUCTIVE.map((s) => <Box key={s.etapa}><H>{s.emoji} {s.etapa}</H>{s.perguntas.map((q) => <p key={q} className="mt-1 text-[14px]">• {q}</p>)}</Box>)}
            <Box><H>Capítulos com notas prontas</H><div>{avail.map(([bk, c]) => <RefBtn key={`${bk}:${c}`} s={`${bookOf(bk).abbr} ${c}`} openRef={openRef} />)}</div></Box>
          </>
        )) : ov ? (
          <>
            <p className="pt-1 text-[24px] font-bold tracking-tight">{b.name}</p>
            <p className="text-[15px] leading-relaxed">{ov.tema}</p>
            <div className="grid grid-cols-2 gap-2"><Box><H>Autor</H><p className="text-[13.5px]">{ov.autor}</p></Box><Box><H>Data</H><p className="text-[13.5px]">{ov.data}</p></Box></div>
            <Box><H>Contexto</H><p className="text-[14px] leading-relaxed">{ov.contexto}</p></Box>
            <Box><H>Esboço</H>{ov.esboco.map((e) => <p key={e} className="mt-1 text-[14px]">• {e}</p>)}</Box>
            <Box><H>Versículo-chave</H><RefBtn s={ov.chave} openRef={openRef} /></Box>
            <Box className="!bg-amber-500/10"><H>Cristo em {b.name}</H><p className="text-[14px] leading-relaxed">{ov.cristo}</p></Box>
          </>
        ) : null}
        <p className="pt-2 text-[11px] opacity-50">Notas e panoramas escritos pelo Vivalo para estudo pessoal. Datas e autorias seguem a tradição e o consenso mais comum.</p>
      </div>
    </div>
  );
}

/* ───── Anotações por passagem ───── */
export function NotesPane({ r, openRef }: { r: Ref; openRef: (s: string) => void }) {
  const { me, partner } = useAtlas();
  const all = useEntries('snote').sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''));
  const { put, del } = useEntryActions();
  const [tab, setTab] = useState<'cap' | 'todas'>('cap');
  const [text, setText] = useState('');
  const [priv, setPriv] = useState(false);
  const list = tab === 'cap' ? all.filter((e) => e.data.book === r.book && e.data.chapter === r.chapter) : all;
  const who = (e: Entry) => (e.createdBy === me?.id ? 'Você' : partner ? firstName(partner.displayName) : '');
  return (
    <div className="flex h-full flex-col">
      <Tabs v={tab} set={setTab} opts={[['cap', `Em ${bookOf(r.book).abbr} ${r.chapter}`], ['todas', `Todas (${all.length})`]]} />
      <div className="px-3">
        <textarea value={text} onChange={(e) => setText(e.target.value)} rows={3} placeholder={`Anotação sobre ${refLabel(r.book, r.chapter, r.verse)}…`} className="w-full resize-none rounded-2xl bg-black/[0.04] p-3 text-[15px] outline-none dark:bg-white/[0.06]" />
        <div className="mt-1.5 flex items-center gap-2">
          <button onClick={() => setPriv(!priv)} className="flex items-center gap-1 rounded-full bg-black/[0.05] px-3 py-1.5 text-[12px] font-semibold dark:bg-white/[0.07]">{priv ? <><Lock size={12} /> Só eu</> : <><Users size={12} /> Casal</>}</button>
          <button disabled={!text.trim()} onClick={() => { put('snote', { title: refLabel(r.book, r.chapter, r.verse), body: text.trim(), private: priv, date: ymd(), data: { book: r.book, chapter: r.chapter, verse: r.verse ?? null } }); setText(''); playSound('pop'); }} className="ml-auto rounded-full bg-black px-4 py-1.5 text-[13px] font-bold text-white disabled:opacity-30 dark:bg-white dark:text-black">Salvar</button>
        </div>
      </div>
      <div className="mt-2 min-h-0 flex-1 space-y-2 overflow-y-auto px-3 pb-10">
        {list.map((e) => (
          <Box key={e.id}>
            <div className="flex items-center gap-2"><button onClick={() => openRef(e.title)} className="text-[12.5px] font-bold text-sky-600 dark:text-sky-300">{e.title}</button><span className="text-[11.5px] opacity-55">· {who(e)} · {timeAgo(e.createdAt ?? '')}{e.private ? ' · 🔒' : ''}</span>{e.createdBy === me?.id && <button onClick={() => del(e.id)} className="ml-auto opacity-50"><Trash2 size={13} /></button>}</div>
            <p className="mt-1 whitespace-pre-wrap text-[14.5px] leading-relaxed">{e.body}</p>
          </Box>
        ))}
        {!list.length && <p className="pt-4 text-center text-[13px] opacity-55">Nenhuma anotação aqui ainda.</p>}
      </div>
    </div>
  );
}

/* ───── Pregação ───── */
interface Point { id: string; t: string; ref?: string; note?: string }
export function SermonPane({ r, openRef, incoming, clearIncoming }: { r: Ref; openRef: (s: string) => void; incoming: { ref: string; text: string } | null; clearIncoming: () => void }) {
  const { me } = useAtlas();
  const list = useEntries('sermon').filter((e) => e.createdBy === me?.id).sort((a, b) => (b.updatedAt ?? b.createdAt ?? '').localeCompare(a.updatedAt ?? a.createdAt ?? ''));
  const { put, del } = useEntryActions();
  const [id, setId] = useState<string | null>(null);
  const [pulpit, setPulpit] = useState(false);
  const cur = list.find((e) => e.id === id);
  useEffect(() => {
    if (!incoming) return;
    const target = cur ?? list[0];
    const pt: Point = { id: uid(), t: incoming.ref, ref: incoming.ref, note: incoming.text };
    if (target) { put('sermon', { data: { ...target.data, points: [...(target.data.points ?? []), pt] } }, target); setId(target.id); }
    else { const e = put('sermon', { title: 'Nova pregação', private: true, data: { base: incoming.ref, intro: '', conclusion: '', minutes: 30, points: [pt] } }); if (e?.id) setId(e.id); }
    celebrate(`${incoming.ref} na pregação 🎤`);
    clearIncoming();
  }, [incoming]); // eslint-disable-line react-hooks/exhaustive-deps
  const create = () => { const e = put('sermon', { title: 'Nova pregação', private: true, date: ymd(), data: { base: `${bookOf(r.book).abbr} ${r.chapter}`, intro: '', conclusion: '', minutes: 30, points: [] } }); if (e?.id) setId(e.id); };
  if (!cur) return (
    <div className="h-full overflow-y-auto p-3">
      <button onClick={create} className="mb-3 flex w-full items-center justify-center gap-1.5 rounded-2xl bg-black py-3 text-[14px] font-bold text-white dark:bg-white dark:text-black"><Plus size={15} /> Nova pregação / estudo</button>
      <p className="mb-2 text-[12.5px] opacity-60">Dica: selecione versículos no painel da Bíblia e toque em “🎤 Pregação” para adicioná-los aqui.</p>
      {list.map((e) => <button key={e.id} onClick={() => setId(e.id)} className="mb-2 w-full rounded-2xl bg-black/[0.035] p-3.5 text-left dark:bg-white/[0.05]"><p className="text-[15px] font-bold">{e.title}</p><p className="text-[12.5px] opacity-60">{e.data.base} · {(e.data.points ?? []).length} tópicos</p></button>)}
    </div>
  );
  const d = cur.data as { base: string; intro: string; conclusion: string; minutes: number; points: Point[] };
  const upd = (o: Partial<typeof d>, title?: string) => put('sermon', { ...(title !== undefined ? { title } : {}), data: { ...d, ...o } }, cur);
  const pts = d.points ?? [];
  const setPt = (i: number, o: Partial<Point>) => upd({ points: pts.map((p, k) => (k === i ? { ...p, ...o } : p)) });
  const moveP = (i: number, dir: number) => { const j = i + dir; if (j < 0 || j >= pts.length) return; const a = [...pts]; [a[i], a[j]] = [a[j], a[i]]; upd({ points: a }); };
  const inp = 'w-full rounded-xl bg-black/[0.04] px-3 py-2 text-[14.5px] outline-none dark:bg-white/[0.06]';
  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-2 px-2 py-1.5">
        <button onClick={() => setId(null)} className="grid h-8 w-8 place-items-center rounded-full bg-black/[0.05] dark:bg-white/[0.07] vv-chip" aria-label="Voltar"><ChevronLeft size={16} /></button>
        <input value={cur.title} onChange={(e) => put('sermon', { title: e.target.value }, cur)} className="min-w-0 flex-1 bg-transparent text-[16px] font-bold outline-none" />
        <button onClick={() => setPulpit(true)} className="flex items-center gap-1 rounded-full bg-emerald-500 px-3 py-1.5 text-[13px] font-bold text-white"><Mic size={14} /> Púlpito</button>
      </div>
      <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto px-3 pb-10">
        <div className="grid grid-cols-[1fr_90px] gap-2">
          <div><H>Texto base</H><input value={d.base ?? ''} onChange={(e) => upd({ base: e.target.value })} placeholder="Ex.: Jo 3:16" className={inp} /></div>
          <div><H>Minutos</H><input value={d.minutes ?? 30} onChange={(e) => upd({ minutes: Number(e.target.value.replace(/\D/g, '')) || 0 })} inputMode="numeric" className={inp} /></div>
        </div>
        <div><H>Introdução</H><textarea value={d.intro ?? ''} onChange={(e) => upd({ intro: e.target.value })} rows={2} className={inp} /></div>
        <H>Tópicos</H>
        {pts.map((p, i) => (
          <Box key={p.id}>
            <div className="flex items-center gap-1.5">
              <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-emerald-500 text-[12px] font-bold text-white">{i + 1}</span>
              <input value={p.t} onChange={(e) => setPt(i, { t: e.target.value })} placeholder="Título do tópico" className="min-w-0 flex-1 bg-transparent text-[15px] font-semibold outline-none" />
              <button onClick={() => moveP(i, -1)} className="opacity-50"><ArrowUp size={14} /></button>
              <button onClick={() => moveP(i, 1)} className="opacity-50"><ArrowDown size={14} /></button>
              <button onClick={() => upd({ points: pts.filter((_, k) => k !== i) })} className="opacity-50"><Trash2 size={13} /></button>
            </div>
            <input value={p.ref ?? ''} onChange={(e) => setPt(i, { ref: e.target.value })} placeholder="Referência (ex.: Rm 8:28)" className={cn(inp, 'mt-2 !py-1.5 text-[13.5px]')} />
            <textarea value={p.note ?? ''} onChange={(e) => setPt(i, { note: e.target.value })} rows={2} placeholder="Explicação, ilustração, aplicação…" className={cn(inp, 'mt-1.5 text-[13.5px]')} />
            {p.ref && <RefBtn s={p.ref} openRef={openRef} />}
          </Box>
        ))}
        <button onClick={() => upd({ points: [...pts, { id: uid(), t: '', ref: '' }] })} className="w-full rounded-2xl border border-dashed border-black/20 py-2.5 text-[13px] font-semibold dark:border-white/25">+ Tópico</button>
        <div><H>Conclusão e apelo</H><textarea value={d.conclusion ?? ''} onChange={(e) => upd({ conclusion: e.target.value })} rows={2} className={inp} /></div>
        <button onClick={() => { if (window.confirm('Apagar esta pregação?')) { del(cur.id); setId(null); } }} className="w-full py-2 text-[12.5px] font-semibold text-red-500">Apagar</button>
      </div>
      {pulpit && <Pulpit title={cur.title} d={d} onClose={() => setPulpit(false)} />}
    </div>
  );
}

function Pulpit({ title, d, onClose }: { title: string; d: { base: string; intro: string; conclusion: string; minutes: number; points: Point[] }; onClose: () => void }) {
  const slides = useMemo(() => [
    { k: 'intro', t: title, sub: d.base, body: d.intro, ref: d.base },
    ...(d.points ?? []).map((p, i) => ({ k: p.id, t: `${i + 1}. ${p.t || p.ref || 'Tópico'}`, sub: p.ref ?? '', body: p.note ?? '', ref: p.ref })),
    { k: 'end', t: 'Conclusão', sub: '', body: d.conclusion, ref: '' },
  ], [title, d]);
  const [i, setI] = useState(0);
  const [t0] = useState(Date.now());
  const [now, setNow] = useState(Date.now());
  const [size, setSize] = useState(30);
  const [verse, setVerse] = useState<string | null>(null);
  useEffect(() => { const x = window.setInterval(() => setNow(Date.now()), 1000); return () => window.clearInterval(x); }, []);
  useEffect(() => {
    if (!isNative()) return;
    AtlasNative.keepAwake({ on: true }).catch(() => {});
    AtlasNative.setVolumeKeys({ on: true }).catch(() => {});
    let h: { remove: () => void } | null = null;
    AtlasNative.addListener('volumeKey', (e) => setI((x) => Math.max(0, Math.min(slides.length - 1, x + (e.dir > 0 ? -1 : 1))))).then((x) => { h = x; });
    return () => { h?.remove(); AtlasNative.setVolumeKeys({ on: false }).catch(() => {}); AtlasNative.keepAwake({ on: false }).catch(() => {}); };
  }, [slides.length]);
  // texto do versículo do slide
  const s = slides[i];
  useEffect(() => {
    setVerse(null);
    const m = s.ref?.match(/^([1-3]?\s?\S+?)\s*(\d+)(?::(\d+)(?:-(\d+))?)?/);
    if (!m) return;
    import('@/lib/bible').then(({ parseRef }) => {
      const r = parseRef(s.ref!.replace(/[–-]\d+.*$/, '')); if (!r) return;
      loadBook(r.book).then((b) => {
        const ch = b[r.chapter - 1] ?? [];
        const a = r.verse ?? 1, z = m[4] ? Number(m[4]) : r.verse ?? Math.min(ch.length, 3);
        setVerse(ch.slice(a - 1, z).map((v, k) => `${a + k} ${v.replace(/[[\]]/g, '')}`).join(' '));
      }).catch(() => {});
    });
  }, [i]); // eslint-disable-line react-hooks/exhaustive-deps
  const el = Math.floor((now - t0) / 1000), target = (d.minutes || 30) * 60;
  const mm = (n: number) => `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`;
  return createPortal(
    <div className="fixed inset-0 z-[400] flex flex-col bg-black text-white" style={{ paddingTop: 'env(safe-area-inset-top)', paddingBottom: 'env(safe-area-inset-bottom)' }}>
      <div className="flex items-center gap-2 px-4 py-2">
        <button onClick={onClose} className="grid h-10 w-10 place-items-center rounded-full bg-white/10" aria-label="Sair"><X size={18} /></button>
        <p className={cn('flex-1 text-center text-[22px] font-bold tabular-nums', el > target ? 'text-red-400' : el > target - 300 ? 'text-amber-300' : '')}>{mm(el)} <span className="text-[14px] opacity-50">/ {mm(target)}</span></p>
        <button onClick={() => setSize(Math.max(20, size - 4))} className="grid h-10 w-10 place-items-center rounded-full bg-white/10 text-[13px] font-bold">A−</button>
        <button onClick={() => setSize(Math.min(56, size + 4))} className="grid h-10 w-10 place-items-center rounded-full bg-white/10 text-[15px] font-bold">A+</button>
      </div>
      <div className="h-1 bg-white/10"><div className="h-full bg-emerald-500 transition-all" style={{ width: `${((i + 1) / slides.length) * 100}%` }} /></div>
      <AnimatePresence mode="wait">
        <motion.div key={s.k} initial={{ opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -30 }} className="min-h-0 flex-1 overflow-y-auto px-6 py-6" onClick={(e) => { const w = (e.currentTarget as HTMLElement).clientWidth; setI(e.clientX > w / 2 ? Math.min(slides.length - 1, i + 1) : Math.max(0, i - 1)); }}>
          <p className="font-bold leading-tight" style={{ fontSize: size * 1.25 }}>{s.t}</p>
          {s.sub && <p className="mt-2 font-semibold text-emerald-400" style={{ fontSize: size * 0.7 }}>{s.sub}</p>}
          {verse && <p className="mt-4 rounded-2xl bg-white/[0.07] p-4 italic leading-relaxed" style={{ fontSize: size * 0.85, fontFamily: 'Georgia, serif' }}>{verse}</p>}
          {s.body && <p className="mt-4 whitespace-pre-wrap leading-relaxed" style={{ fontSize: size }}>{s.body}</p>}
        </motion.div>
      </AnimatePresence>
      <div className="flex items-center gap-3 px-4 py-3">
        <button onClick={() => setI(Math.max(0, i - 1))} className="grid h-14 flex-1 place-items-center rounded-2xl bg-white/10"><ChevronLeft size={24} /></button>
        <p className="text-[14px] tabular-nums opacity-70">{i + 1}/{slides.length}</p>
        <button onClick={() => setI(Math.min(slides.length - 1, i + 1))} className="grid h-14 flex-1 place-items-center rounded-2xl bg-emerald-500"><ChevronRight size={24} /></button>
      </div>
      <p className="pb-2 text-center text-[11px] opacity-40">Toque à direita/esquerda ou use as teclas de volume para avançar</p>
    </div>,
    document.body,
  );
}

/* ───── Ferramentas: temas, personagens, linha do tempo, quiz ───── */
export function ToolsPane({ openRef, onLibrary }: { openRef: (s: string) => void; onLibrary: () => void }) {
  const [tab, setTab] = useState<'temas' | 'pessoas' | 'tempo' | 'quiz'>('temas');
  return (
    <div className="flex h-full flex-col">
      <button onClick={onLibrary} className="mx-3 mt-2 flex items-center gap-3 rounded-2xl bg-emerald-500/12 p-3 text-left"><span className="text-[24px]">📚</span><span className="min-w-0 flex-1"><span className="block text-[14.5px] font-bold">Biblioteca</span><span className="block text-[12px] opacity-70">Baixar comentários e dicionários para usar offline · importar módulos MySword, MyBible e e-Sword</span></span></button>
      <Tabs v={tab} set={setTab} opts={[['temas', 'Temas'], ['pessoas', 'Personagens'], ['tempo', 'Linha do tempo'], ['quiz', 'Quiz']]} />
      <div className="min-h-0 flex-1 space-y-2 overflow-y-auto px-3 pb-10">
        {tab === 'temas' && THEMES.map((t) => <Box key={t.id}><p className="text-[15.5px] font-bold">{t.emoji} {t.titulo}</p><p className="text-[13px] opacity-70">{t.intro}</p><div>{t.refs.map((s) => <RefBtn key={s} s={s} openRef={openRef} />)}</div></Box>)}
        {tab === 'pessoas' && PEOPLE.map((p) => <Box key={p.nome}><p className="text-[15.5px] font-bold">{p.emoji} {p.nome}</p><p className="text-[13.5px]">{p.quem}</p><p className="mt-1 text-[13.5px] font-semibold text-emerald-600 dark:text-emerald-400">{p.licao}</p><div>{p.refs.split(';').map((s) => <RefBtn key={s} s={s.trim()} openRef={openRef} />)}</div></Box>)}
        {tab === 'tempo' && (
          <div className="relative pl-5">
            <span className="absolute bottom-2 left-[7px] top-2 w-0.5 bg-black/10 dark:bg-white/15" />
            {TIMELINE.map((e, i) => (
              <button key={i} onClick={() => openRef(e.ref)} className="relative mb-2 block w-full rounded-2xl bg-black/[0.035] p-3 text-left dark:bg-white/[0.05]">
                <span className="absolute -left-[17px] top-4 h-3 w-3 rounded-full border-2 border-[var(--bg)] bg-emerald-500" />
                <p className="text-[11.5px] font-bold opacity-55">{e.ano}</p><p className="text-[14.5px] font-semibold">{e.titulo}</p><p className="text-[12px] text-sky-600 dark:text-sky-300">{e.ref}</p>
              </button>
            ))}
          </div>
        )}
        {tab === 'quiz' && <Quiz />}
      </div>
    </div>
  );
}
function Quiz() {
  const qs = useMemo(() => [...QUIZ].sort(() => Math.random() - 0.5).slice(0, 10), []);
  const [i, setI] = useState(0); const [pick, setPick] = useState<number | null>(null); const [ok, setOk] = useState(0);
  if (i >= qs.length) return <Box className="text-center"><p className="text-[44px]">{ok >= 8 ? '🏆' : ok >= 5 ? '👏' : '📖'}</p><p className="text-[18px] font-bold">{ok} de {qs.length}</p><button onClick={() => { setI(0); setOk(0); setPick(null); }} className="mt-3 rounded-full bg-black px-5 py-2 text-[14px] font-bold text-white dark:bg-white dark:text-black">Jogar de novo</button></Box>;
  const q = qs[i];
  return (
    <Box>
      <p className="text-[12px] font-bold opacity-55">Pergunta {i + 1} de {qs.length} · acertos {ok}</p>
      <p className="mt-1 text-[17px] font-bold leading-snug">{q.q}</p>
      <div className="mt-3 space-y-2">{q.o.map((o, k) => <button key={k} onClick={() => { if (pick != null) return; setPick(k); if (k === q.a) { setOk(ok + 1); playSound('done'); } else playSound('pop'); }} className={cn('w-full rounded-xl px-3 py-2.5 text-left text-[14.5px] font-medium', pick == null ? 'bg-black/[0.05] dark:bg-white/[0.07]' : k === q.a ? 'bg-emerald-500/20' : k === pick ? 'bg-red-500/15' : 'opacity-50')}>{o}</button>)}</div>
      {pick != null && <button onClick={() => { setI(i + 1); setPick(null); }} className="mt-3 w-full rounded-full bg-black py-2.5 text-[14px] font-bold text-white dark:bg-white dark:text-black">Próxima</button>}
    </Box>
  );
}
