'use client';
/* Painéis da biblioteca (estilo MySword): Comentários, Interlinear, Referências e Dicionário, mais o gerenciador
   de módulos (baixar para offline e importar). */
import { AnimatePresence, motion } from 'framer-motion';
import { Download, FileUp, Search, Trash2, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { bookOf, loadBook, parseRef, refLabel } from '@/lib/bible';
import {
  allPaths, BUILTIN_CM, BUILTIN_DICT, bus, clearDownloads, CREDITS, deleteMod, importModule, isCached, lexEntry, listMods, loadCm, loadDict, loadIl, loadLex, loadXref,
  prefetch, safeHtml, type CmEntry, type DictEntry, type Il, type IlWord, type LexEntry, type ModMeta, type Xref,
} from '@/lib/study/library';
import { cn } from '@/lib/utils';
import type { Ref } from './Desk';

const Box = ({ children, className }: { children: ReactNode; className?: string }) => <div className={cn('rounded-2xl bg-black/[0.035] p-3.5 dark:bg-white/[0.05]', className)}>{children}</div>;
const Chip = ({ on, children, onClick }: { on?: boolean; children: ReactNode; onClick: () => void }) => (
  <button onClick={onClick} className={cn('shrink-0 rounded-full px-3 py-1 text-[12.5px] font-semibold', on ? 'bg-emerald-500 text-white' : 'bg-black/[0.05] dark:bg-white/[0.07]')}>{children}</button>
);
const Bar = ({ children }: { children: ReactNode }) => <div className="flex gap-1 overflow-x-auto px-2 py-1.5 no-scrollbar">{children}</div>;
const Loading = ({ label = 'Carregando…' }: { label?: string }) => <p className="px-1 py-3 text-[13px] opacity-60">{label}</p>;
const Offline = ({ retry, soon }: { retry: () => void; soon?: boolean }) => soon ? (
  <Box><p className="text-[14px] font-semibold">Este livro ainda está sendo preparado ⏳</p><p className="mt-1 text-[13px] opacity-70">A tradução deste comentário está sendo publicada aos poucos. Tente outro comentário ou volte mais tarde.</p><button onClick={retry} className="mt-2 rounded-full bg-black px-4 py-1.5 text-[13px] font-bold text-white dark:bg-white dark:text-black">Tentar de novo</button></Box>
) : (
  <Box><p className="text-[14px] font-semibold">Não consegui baixar agora.</p><p className="mt-1 text-[13px] opacity-70">Precisa de internet na primeira vez. Depois fica salvo no aparelho — ou baixe tudo de uma vez em Ferramentas › Biblioteca.</p><button onClick={retry} className="mt-2 rounded-full bg-black px-4 py-1.5 text-[13px] font-bold text-white dark:bg-white dark:text-black">Tentar de novo</button></Box>
);

function useMods() {
  const [mods, setMods] = useState<ModMeta[]>([]);
  useEffect(() => { const on = () => listMods().then(setMods); on(); bus?.addEventListener('change', on); return () => bus?.removeEventListener('change', on); }, []);
  return mods;
}
function useLoad<T>(fn: () => Promise<T>, deps: unknown[]) {
  const [s, set] = useState<{ data: T | null; err: boolean; missing: boolean; n: number }>({ data: null, err: false, missing: false, n: 0 });
  useEffect(() => {
    let on = true; set((x) => ({ ...x, data: null, err: false, missing: false }));
    fn().then((d) => on && set((x) => ({ ...x, data: d }))).catch((e: Error) => on && set((x) => ({ ...x, err: true, missing: /HTTP 404/.test(String(e?.message)) })));
    return () => { on = false; };
  }, [...deps, s.n]); // eslint-disable-line react-hooks/exhaustive-deps
  return { data: s.data, err: s.err, missing: s.missing, retry: () => set((x) => ({ ...x, n: x.n + 1 })) };
}

/* Texto com referências bíblicas clicáveis ("Jo 3:16", "Rm 8.28", "Joh 1:10"). */
const REF_RE = /\b((?:[1-3]\s?)?[A-ZÁÉÍÓÚÂÊÔ][a-záéíóúâêôãõç]{1,12}\.?)\s(\d{1,3})[:.](\d{1,3})(?:[-–](\d{1,3}))?/g;
const EN_ABBR: Record<string, string> = { Gen: 'Gn', Exo: 'Êx', Exod: 'Êx', Lev: 'Lv', Num: 'Nm', Deu: 'Dt', Deut: 'Dt', Jos: 'Js', Josh: 'Js', Jdg: 'Jz', Judg: 'Jz', Rut: 'Rt', Sa1: '1Sm', Sa2: '2Sm', Ki1: '1Rs', Ki2: '2Rs', Ch1: '1Cr', Ch2: '2Cr', Ezr: 'Ed', Neh: 'Ne', Est: 'Et', Job: 'Jó', Psa: 'Sl', Ps: 'Sl', Pro: 'Pv', Prov: 'Pv', Ecc: 'Ec', Sol: 'Ct', Isa: 'Is', Jer: 'Jr', Lam: 'Lm', Eze: 'Ez', Ezek: 'Ez', Dan: 'Dn', Hos: 'Os', Joe: 'Jl', Amo: 'Am', Oba: 'Ob', Jon: 'Jn', Mic: 'Mq', Nah: 'Na', Hab: 'Hc', Zep: 'Sf', Hag: 'Ag', Zec: 'Zc', Mal: 'Ml', Mat: 'Mt', Matt: 'Mt', Mar: 'Mc', Mark: 'Mc', Luk: 'Lc', Luke: 'Lc', Joh: 'Jo', John: 'Jo', Act: 'At', Acts: 'At', Rom: 'Rm', Co1: '1Co', Co2: '2Co', Gal: 'Gl', Eph: 'Ef', Phi: 'Fp', Php: 'Fp', Col: 'Cl', Th1: '1Ts', Th2: '2Ts', Ti1: '1Tm', Ti2: '2Tm', Tit: 'Tt', Phm: 'Fm', Heb: 'Hb', Jam: 'Tg', Jas: 'Tg', Pe1: '1Pe', Pe2: '2Pe', Jo1: '1Jo', Jo2: '2Jo', Jo3: '3Jo', Jde: 'Jd', Jud: 'Jd', Rev: 'Ap' };
function RichText({ text, openRef, className }: { text: string; openRef: (s: string) => void; className?: string }) {
  const parts: ReactNode[] = [];
  let last = 0; let m: RegExpExecArray | null; let k = 0;
  REF_RE.lastIndex = 0;
  while ((m = REF_RE.exec(text))) {
    const bk = m[1].replace(/\.$/, '').replace(/\s/g, '');
    const s = `${EN_ABBR[bk] ?? bk} ${m[2]}:${m[3]}`;
    if (!parseRef(s)) continue;
    parts.push(text.slice(last, m.index));
    parts.push(<button key={k++} onClick={() => openRef(s)} className="font-semibold text-sky-700 underline decoration-sky-400/40 underline-offset-2 dark:text-sky-300">{m[0]}</button>);
    last = m.index + m[0].length;
  }
  parts.push(text.slice(last));
  return <p className={className}>{parts}</p>;
}

/* ═════════ Comentários ═════════ */
const CM_KEY = 'my-atlas:study-cm';
export function CommentaryPane({ r, focus, openRef }: { r: Ref; focus?: number; openRef: (s: string) => void }) {
  const mods = useMods();
  const list = [...BUILTIN_CM, ...mods.filter((m) => m.kind === 'cm')];
  const [src, setSrc] = useState(() => { try { return localStorage.getItem(CM_KEY) || 'mh'; } catch { return 'mh'; } });
  useEffect(() => { try { localStorage.setItem(CM_KEY, src); } catch { /* noop */ } }, [src]);
  const meta = list.find((m) => m.id === src) ?? BUILTIN_CM[0];
  const { data, err, missing, retry } = useLoad(() => loadCm(meta.id, r.book), [meta.id, r.book]);
  const items = useMemo(() => (data ?? []).filter((e) => e.c === r.chapter || (e.c === 0 && r.chapter === 1)), [data, r.chapter]);
  const box = useRef<HTMLDivElement>(null);
  const hit = (e: CmEntry) => focus != null && e.c === r.chapter && focus >= e.v && focus <= Math.max(e.v, e.e);
  useEffect(() => {
    if (focus == null) return;
    const i = items.findIndex(hit);
    if (i >= 0) document.getElementById(`cm-${i}`)?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }, [focus, items]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="flex h-full flex-col">
      <Bar>{list.map((m) => <Chip key={m.id} on={m.id === meta.id} onClick={() => setSrc(m.id)}>{m.name}</Chip>)}</Bar>
      <div ref={box} className="min-h-0 flex-1 space-y-2.5 overflow-y-auto px-3 pb-12">
        <p className="pt-1 text-[12px] opacity-55">{meta.author ?? 'Módulo importado'} · {refLabel(r.book, r.chapter)}{focus ? ` · toque num versículo para acompanhar` : ''}</p>
        {err ? <Offline retry={retry} soon={missing} /> : !data ? <Loading /> : items.length === 0 ? <Box><p className="text-[14px]">Este comentário não tem notas para {refLabel(r.book, r.chapter)}.</p></Box> : items.map((e, i) => (
          <div key={i} id={`cm-${i}`} className={cn('scroll-mt-2 rounded-2xl p-3.5 transition', hit(e) ? 'bg-emerald-500/12 ring-1 ring-emerald-500/40' : 'bg-black/[0.035] dark:bg-white/[0.05]')}>
            <p className="mb-1 text-[12px] font-bold uppercase tracking-wider opacity-60">{e.c === 0 ? 'Introdução ao livro' : e.v === 0 ? `Capítulo ${e.c}` : `${bookOf(r.book).abbr} ${e.c}:${e.v}${e.e > e.v ? `-${e.e}` : ''}`}</p>
            {e.h ? <div className="study-html text-[15px] leading-relaxed" dangerouslySetInnerHTML={{ __html: safeHtml(e.t) }} />
              : e.t.split('\n').filter(Boolean).map((p, k) => <RichText key={k} text={p} openRef={openRef} className="mt-1.5 text-[15px] leading-relaxed first:mt-0" />)}
          </div>
        ))}
        {meta.builtin && <p className="pt-1 text-[11px] opacity-50">{meta.note}</p>}
      </div>
    </div>
  );
}

/* ═════════ Interlinear ═════════ */
export function InterlinearPane({ r, focus }: { r: Ref; focus?: number }) {
  const { data, err, retry } = useLoad<Il>(() => loadIl(r.book), [r.book]);
  const [word, setWord] = useState<IlWord | null>(null);
  const [only, setOnly] = useState(false);
  const nt = bookOf(r.book).nt;
  const verses = useMemo(() => {
    if (!data) return [];
    const out: [number, IlWord[]][] = [];
    for (let v = 1; v < 200; v++) { const w = data[`${r.chapter}:${v}`]; if (w) out.push([v, w]); else if (v > 3 && !data[`${r.chapter}:${v + 1}`]) break; }
    return out;
  }, [data, r.chapter]);
  useEffect(() => { if (focus) document.getElementById(`il-${focus}`)?.scrollIntoView({ block: 'start', behavior: 'smooth' }); }, [focus, verses.length]);
  const shown = only && focus ? verses.filter(([v]) => v === focus) : verses;
  return (
    <div className="flex h-full flex-col">
      <Bar><Chip on={!only} onClick={() => setOnly(false)}>Capítulo todo</Chip><Chip on={only} onClick={() => setOnly(true)}>Só o versículo tocado</Chip></Bar>
      <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-12">
        <p className="pb-2 text-[12px] opacity-55">{nt ? 'Grego' : 'Hebraico'} palavra por palavra. Toque numa palavra para abrir o Strong. {!nt && 'O hebraico se lê da direita para a esquerda.'}</p>
        {err ? <Offline retry={retry} /> : !data ? <Loading /> : shown.map(([v, ws]) => (
          <div key={v} id={`il-${v}`} className={cn('mb-3 scroll-mt-2 rounded-2xl p-2.5', v === focus ? 'bg-emerald-500/10 ring-1 ring-emerald-500/30' : 'bg-black/[0.03] dark:bg-white/[0.04]')}>
            <p className="mb-1 text-[11.5px] font-bold opacity-55">{bookOf(r.book).abbr} {r.chapter}:{v}</p>
            <div className="flex flex-wrap gap-1.5" dir={nt ? 'ltr' : 'rtl'}>
              {ws.map((w, i) => (
                <button key={i} onClick={() => setWord(w)} className="min-w-[56px] rounded-xl bg-[var(--bg,white)] px-2 py-1.5 text-center ring-1 ring-black/5 active:scale-95 dark:ring-white/10" dir="ltr">
                  <p className="text-[19px] leading-tight" style={{ fontFamily: 'serif' }}>{w[0]}</p>
                  <p className="text-[10.5px] italic opacity-60">{w[1]}</p>
                  <p className="text-[12px] font-semibold text-emerald-700 dark:text-emerald-400">{w[3]}</p>
                  <p className="text-[9.5px] font-bold opacity-40">{w[2]}</p>
                </button>
              ))}
            </div>
          </div>
        ))}
        <p className="text-[11px] opacity-50">Texto original e etiquetas: STEPBible.org (CC BY 4.0). Glosas traduzidas automaticamente.</p>
      </div>
      <LexSheet w={word} onClose={() => setWord(null)} />
    </div>
  );
}

function LexSheet({ w, onClose }: { w: IlWord | null; onClose: () => void }) {
  const [e, setE] = useState<(LexEntry & { id: string }) | null | undefined>(undefined);
  useEffect(() => { if (!w) return; setE(undefined); lexEntry(w[2]).then(setE).catch(() => setE(null)); }, [w]);
  if (typeof document === 'undefined') return null;
  return createPortal(
    <AnimatePresence>
      {w && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[120] flex items-end justify-center bg-black/40 sm:items-center" onClick={onClose}>
          <motion.div initial={{ y: 60 }} animate={{ y: 0 }} exit={{ y: 60 }} onClick={(ev) => ev.stopPropagation()} className="max-h-[80vh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-[var(--bg,white)] p-5 sm:rounded-3xl">
            <div className="flex items-start gap-2">
              <div className="min-w-0 flex-1"><p className="text-[30px] leading-tight" style={{ fontFamily: 'serif' }}>{e?.l ?? w[0]}</p><p className="text-[14px] italic opacity-70">{e?.t ?? w[1]}{e?.p ? ` · ${e.p}` : ''}</p></div>
              <span className="rounded-full bg-black/[0.06] px-2.5 py-1 text-[12px] font-bold dark:bg-white/[0.08]">{w[2]}</span>
              <button onClick={onClose} className="grid h-9 w-9 place-items-center rounded-full bg-black/[0.05] dark:bg-white/[0.08] vv-chip" aria-label="Fechar"><X size={16} /></button>
            </div>
            <p className="mt-2 text-[13px]"><b>Neste versículo:</b> “{w[3]}” {w[4] && <span className="opacity-60">· {w[4]}</span>}</p>
            {e === undefined ? <Loading /> : e === null ? <p className="mt-3 text-[13px] opacity-60">Sem verbete no léxico para este número.</p> : (
              <div className="mt-3 space-y-2">
                {e.d && <Box><p className="mb-1 text-[11.5px] font-bold uppercase tracking-wider opacity-55">Definição</p><p className="text-[15px] leading-relaxed">{e.d}</p></Box>}
                {e.v && <Box><p className="mb-1 text-[11.5px] font-bold uppercase tracking-wider opacity-55">Origem</p><p className="text-[14px] leading-relaxed">{e.v}</p></Box>}
                {e.k && <Box><p className="mb-1 text-[11.5px] font-bold uppercase tracking-wider opacity-55">Como a KJV traduz (inglês)</p><p className="text-[13px] leading-relaxed opacity-80">{e.k}</p></Box>}
                <p className="text-[11px] opacity-50">Léxico de Strong (Open Scriptures, CC BY-SA). Tradução automática.</p>
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

/* ═════════ Referências cruzadas ═════════ */
export function RefsPane({ r, focus, openRef }: { r: Ref; focus?: number; openRef: (s: string) => void }) {
  const { data, err, retry } = useLoad<Xref>(() => loadXref(r.book), [r.book]);
  const [v, setV] = useState(focus ?? 1);
  useEffect(() => { if (focus) setV(focus); }, [focus]);
  useEffect(() => { setV(focus ?? 1); }, [r.book, r.chapter]); // eslint-disable-line react-hooks/exhaustive-deps
  const [texts, setTexts] = useState<Record<string, string>>({});
  const refs = (data?.[`${r.chapter}:${v}`] ?? []).map((s) => s.split('.').map(Number) as [number, number, number]);
  const count = useMemo(() => { if (!data) return []; const o: number[] = []; for (let i = 1; i < 200; i++) { if (data[`${r.chapter}:${i}`]) o.push(i); } return o; }, [data, r.chapter]);
  useEffect(() => {
    let on = true;
    (async () => {
      const out: Record<string, string> = {};
      for (const [b, c, vv] of refs.slice(0, 40)) { try { const bk = await loadBook(b); out[`${b}.${c}.${vv}`] = bk[c - 1]?.[vv - 1]?.replace(/\[([^\]]+)\]/g, '$1') ?? ''; } catch { /* noop */ } }
      if (on) setTexts(out);
    })();
    return () => { on = false; };
  }, [data, r.chapter, v]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="flex h-full flex-col">
      <div className="flex gap-1 overflow-x-auto px-2 py-1.5 no-scrollbar">{count.map((i) => <Chip key={i} on={i === v} onClick={() => setV(i)}>{i}</Chip>)}</div>
      <div className="min-h-0 flex-1 space-y-2 overflow-y-auto px-3 pb-12">
        <p className="pt-1 text-[13px] font-semibold">{refLabel(r.book, r.chapter, v)} · {refs.length} referências</p>
        {err ? <Offline retry={retry} /> : !data ? <Loading /> : refs.length === 0 ? <Box><p className="text-[14px]">Sem referências para este versículo.</p></Box> : refs.map(([b, c, vv], i) => {
          const s = `${bookOf(b)?.abbr} ${c}:${vv}`;
          return (
            <button key={i} onClick={() => openRef(s)} className="block w-full rounded-2xl bg-black/[0.035] p-3 text-left dark:bg-white/[0.05]">
              <p className="text-[12.5px] font-bold text-sky-700 dark:text-sky-300">{refLabel(b, c, vv)}</p>
              {i < 40 && <p className="mt-0.5 text-[14.5px] leading-snug" style={{ fontFamily: 'Georgia, serif' }}>{texts[`${b}.${c}.${vv}`] ?? '…'}</p>}
            </button>
          );
        })}
        <p className="text-[11px] opacity-50">Referências do Treasury of Scripture Knowledge (domínio público).</p>
      </div>
    </div>
  );
}

/* ═════════ Dicionário ═════════ */
type DictSrc = { id: string; name: string; kind: 'dict' | 'lexg' | 'lexh' };
export function DictPane({ openRef, initial }: { openRef: (s: string) => void; initial?: string }) {
  const mods = useMods();
  const srcs: DictSrc[] = [...BUILTIN_DICT.map((m) => ({ id: m.id, name: m.name.replace('Dicionário Bíblico ', ''), kind: 'dict' as const })), { id: 'lexg', name: 'Strong grego', kind: 'lexg' }, { id: 'lexh', name: 'Strong hebraico', kind: 'lexh' }, ...mods.filter((m) => m.kind === 'dict').map((m) => ({ id: m.id, name: m.name, kind: 'dict' as const }))];
  const [src, setSrc] = useState('easton');
  const [q, setQ] = useState(initial ?? '');
  const [open, setOpen] = useState<DictEntry | null>(null);
  const cur = srcs.find((s) => s.id === src) ?? srcs[0];
  const { data, err, retry } = useLoad<DictEntry[]>(async () => {
    if (cur.kind === 'dict') return loadDict(cur.id);
    const lex = await loadLex(cur.kind === 'lexg' ? 'g' : 'h');
    return Object.entries(lex).map(([id, e]) => ({ w: `${id} · ${e.l}`, o: `${e.t ?? ''} ${e.g ?? ''} ${e.d ?? ''}`, d: [e.d ?? '', e.v ? `Origem: ${e.v}` : '', e.k ? `KJV: ${e.k}` : ''].filter(Boolean) }));
  }, [cur.id]);
  const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const res = useMemo(() => {
    if (!data) return [];
    const k = norm(q.trim());
    if (!k) return data.slice(0, 80);
    const num = k.match(/^[gh]?\s?0*(\d+)$/);
    if (num && cur.kind !== 'dict') return data.filter((e) => e.w.toLowerCase().startsWith(`${cur.kind === 'lexg' ? 'g' : 'h'}${num[1]} `));
    const a = data.filter((e) => norm(e.w).startsWith(k) || (e.o && norm(e.o).startsWith(k)));
    const b = data.filter((e) => !a.includes(e) && (norm(e.w).includes(k) || (e.o && norm(e.o).includes(k))));
    return [...a, ...b].slice(0, 120);
  }, [data, q, cur.kind]);
  return (
    <div className="flex h-full flex-col">
      <Bar>{srcs.map((s) => <Chip key={s.id} on={s.id === cur.id} onClick={() => { setSrc(s.id); setOpen(null); }}>{s.name}</Chip>)}</Bar>
      <div className="px-3 pb-2">
        <label className="flex items-center gap-2 rounded-full bg-black/[0.05] px-3 py-2 dark:bg-white/[0.07]"><Search size={15} className="opacity-50" /><input value={q} onChange={(e) => { setQ(e.target.value); setOpen(null); }} placeholder={cur.kind === 'dict' ? 'Buscar palavra, nome ou lugar' : 'Número (ex.: 26) ou palavra'} className="min-w-0 flex-1 bg-transparent text-[14.5px] outline-none" /></label>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-12">
        {err ? <Offline retry={retry} /> : !data ? <Loading /> : open ? (
          <div className="space-y-2">
            <button onClick={() => setOpen(null)} className="text-[13px] font-semibold opacity-70">← Resultados</button>
            <p className="text-[24px] font-bold leading-tight tracking-tight">{open.w}</p>
            {open.o && cur.kind === 'dict' && open.o !== open.w && <p className="-mt-1 text-[13px] italic opacity-60">{open.o}</p>}
            {open.d.map((p, i) => /<\w/.test(p) ? <div key={i} className="study-html text-[15px] leading-relaxed" dangerouslySetInnerHTML={{ __html: safeHtml(p) }} /> : <RichText key={i} text={p} openRef={openRef} className="text-[15px] leading-relaxed" />)}
          </div>
        ) : res.length === 0 ? <Box><p className="text-[14px]">Nada encontrado.</p></Box> : res.map((e, i) => (
          <button key={i} onClick={() => setOpen(e)} className="block w-full border-b py-2.5 text-left hairline">
            <p className="text-[15px] font-semibold">{e.w}</p>
            <p className="line-clamp-1 text-[12.5px] opacity-60">{(e.d[0] ?? '').replace(/<[^>]+>/g, '')}</p>
          </button>
        ))}
      </div>
    </div>
  );
}

/* ═════════ Biblioteca: baixar offline e importar ═════════ */
export function LibraryManager({ onClose }: { onClose: () => void }) {
  const mods = useMods();
  const [busy, setBusy] = useState<string | null>(null);
  const [prog, setProg] = useState<[number, number] | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [have, setHave] = useState<Record<string, boolean>>({});
  const file = useRef<HTMLInputElement>(null);
  const packs: { id: string; name: string; size: string; paths: string[] }[] = [
    { id: 'xref', name: 'Referências cruzadas', size: '≈ 4 MB', paths: allPaths('xref') },
    { id: 'lex', name: 'Léxico Strong (grego e hebraico)', size: '≈ 5 MB', paths: ['lex/g.json', 'lex/h.json'] },
    { id: 'il', name: 'Interlinear (AT e NT)', size: '≈ 30 MB', paths: allPaths('il') },
    ...BUILTIN_DICT.map((m) => ({ id: m.id, name: m.name, size: m.id === 'easton' ? '≈ 5 MB' : '≈ 0,5 MB', paths: allPaths('dict', m.id) })),
    ...BUILTIN_CM.map((m) => ({ id: m.id, name: `Comentário: ${m.name}`, size: m.id === 'mh' ? '≈ 40 MB' : m.id === 'jfb' ? '≈ 13 MB' : '≈ 7 MB', paths: allPaths('cm', m.id) })),
  ];
  const check = async () => { const o: Record<string, boolean> = {}; for (const p of packs) o[p.id] = await isCached(p.paths[p.paths.length - 1]); setHave(o); };
  useEffect(() => { check(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const get = async (p: (typeof packs)[number]) => { setBusy(p.id); setProg([0, p.paths.length]); await prefetch(p.paths, (d, t) => setProg([d, t])); setBusy(null); setProg(null); check(); };
  const onFile = async (f: File | undefined) => {
    if (!f) return; setBusy('import'); setMsg(null);
    try { const r = await importModule(f, (s) => setMsg(s)); setMsg(`✅ ${r.meta.name}: ${r.detail}.`); } catch (e) { setMsg(`⚠️ ${(e as Error).message}`); }
    setBusy(null);
  };
  return createPortal(
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="fixed inset-0 z-[110] flex items-end justify-center bg-black/40 sm:items-center" onClick={onClose}>
      <motion.div initial={{ y: 40 }} animate={{ y: 0 }} onClick={(e) => e.stopPropagation()} className="max-h-[88vh] w-full max-w-xl overflow-y-auto rounded-t-3xl bg-[var(--bg,white)] p-5 sm:rounded-3xl">
        <div className="flex items-center"><p className="flex-1 text-[22px] font-bold tracking-tight">📚 Biblioteca</p><button onClick={onClose} className="grid h-9 w-9 place-items-center rounded-full bg-black/[0.05] dark:bg-white/[0.08] vv-chip" aria-label="Fechar"><X size={16} /></button></div>
        <p className="mt-1 text-[13px] opacity-70">Tudo abre sozinho quando você usa, com internet. Baixe aqui para estudar sem internet (no culto, na viagem).</p>
        <div className="mt-3 space-y-1.5">
          {packs.map((p) => (
            <div key={p.id} className="flex items-center gap-2 rounded-2xl bg-black/[0.035] px-3 py-2.5 dark:bg-white/[0.05]">
              <div className="min-w-0 flex-1"><p className="text-[14px] font-semibold">{p.name}</p><p className="text-[11.5px] opacity-55">{have[p.id] ? 'Salvo no aparelho ✓' : p.size}{busy === p.id && prog ? ` · ${prog[0]}/${prog[1]}` : ''}</p></div>
              <button disabled={!!busy || have[p.id]} onClick={() => get(p)} className={cn('flex items-center gap-1 rounded-full px-3 py-1.5 text-[12.5px] font-bold', have[p.id] ? 'opacity-40' : 'bg-black text-white dark:bg-white dark:text-black')}><Download size={13} />{busy === p.id ? 'Baixando…' : have[p.id] ? 'Pronto' : 'Baixar'}</button>
            </div>
          ))}
          <button onClick={async () => { await clearDownloads(); check(); }} className="mt-1 text-[12px] font-semibold opacity-60">Apagar downloads</button>
        </div>
        <p className="mt-5 text-[16px] font-bold">Importar módulos</p>
        <p className="mt-1 text-[13px] opacity-70">Comentários, dicionários e Bíblias do MySword (.mybible), MyBible (.SQLite3) e e-Sword (.cmti, .dcti, .bblx), ou uma planilha CSV (livro;capítulo;versículo;texto ou palavra;definição). Ficam só neste aparelho. Use apenas material que você tem direito de usar.</p>
        <input ref={file} type="file" className="hidden" onChange={(e) => { onFile(e.target.files?.[0]); e.target.value = ''; }} />
        <button disabled={!!busy} onClick={() => file.current?.click()} className="mt-2 flex w-full items-center justify-center gap-2 rounded-full bg-emerald-500 py-3 text-[14.5px] font-bold text-white"><FileUp size={16} />{busy === 'import' ? 'Importando…' : 'Escolher arquivo'}</button>
        {msg && <p className="mt-2 text-[13px]">{msg}</p>}
        {mods.length > 0 && <div className="mt-3 space-y-1.5">{mods.map((m) => (
          <div key={m.id} className="flex items-center gap-2 rounded-2xl bg-black/[0.035] px-3 py-2.5 dark:bg-white/[0.05]">
            <span className="text-[18px]">{m.kind === 'cm' ? '💬' : m.kind === 'bible' ? '📖' : '📚'}</span>
            <div className="min-w-0 flex-1"><p className="truncate text-[14px] font-semibold">{m.name}</p><p className="text-[11.5px] opacity-55">{m.kind === 'cm' ? 'Comentário' : m.kind === 'bible' ? 'Bíblia' : 'Dicionário'} · {m.count ?? 0} itens</p></div>
            <button onClick={() => deleteMod(m.id)} className="grid h-8 w-8 place-items-center rounded-full bg-red-500/10 text-red-600" aria-label="Remover"><Trash2 size={14} /></button>
          </div>
        ))}</div>}
        <p className="mt-5 text-[12px] font-bold uppercase tracking-wider opacity-55">Créditos</p>
        {CREDITS.map((c) => <p key={c} className="mt-1 text-[11.5px] opacity-60">{c}</p>)}
      </motion.div>
    </motion.div>,
    document.body,
  );
}
