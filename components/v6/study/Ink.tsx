'use client';
/* Caderno com caneta: traços vetoriais com pressão, marca-texto, borracha, fundos e modo "só caneta" (a mão rola a página). */
import { Eraser, Hand, Highlighter, PenTool, Plus, Redo2, Share2, Trash2, Undo2 } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useAtlas } from '@/components/providers/AtlasProvider';
import { useEntries, useEntryActions } from '@/components/ui/Collection';
import type { Entry } from '@/lib/types';
import { cn, ymd } from '@/lib/utils';

export interface Stroke { c: string; w: number; t: 'pen' | 'hl'; p: number[] } // p = [x, y, pressão*100, ...] em unidades de página (largura 1000)
type Bg = 'liso' | 'linhas' | 'grade' | 'pontos';
const W = 1000;
const COLORS = ['#111111', '#2563EB', '#DC2626', '#059669', '#D97706', '#7C3AED', '#9CA3AF'];
const HL = ['#FDE047', '#86EFAC', '#93C5FD', '#F9A8D4'];

function drawStroke(ctx: CanvasRenderingContext2D, s: Stroke, k: number) {
  const p = s.p;
  if (p.length < 3) return;
  ctx.save();
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.strokeStyle = s.c;
  if (s.t === 'hl') { ctx.globalAlpha = 0.38; ctx.globalCompositeOperation = 'multiply'; ctx.lineWidth = s.w * k; ctx.lineCap = 'butt'; }
  if (p.length === 3) { ctx.beginPath(); ctx.arc(p[0] * k, p[1] * k, (s.w * k) / 2, 0, Math.PI * 2); ctx.fillStyle = s.c; ctx.fill(); ctx.restore(); return; }
  if (s.t === 'hl') {
    ctx.beginPath(); ctx.moveTo(p[0] * k, p[1] * k);
    for (let i = 3; i < p.length; i += 3) ctx.lineTo(p[i] * k, p[i + 1] * k);
    ctx.stroke(); ctx.restore(); return;
  }
  // caneta: segmentos suavizados com largura variando pela pressão
  for (let i = 3; i < p.length; i += 3) {
    const x0 = p[i - 3], y0 = p[i - 2], x1 = p[i], y1 = p[i + 1];
    const pr = ((p[i - 1] + p[i + 2]) / 2) / 100;
    ctx.lineWidth = Math.max(0.6, s.w * (0.35 + pr * 0.9)) * k;
    ctx.beginPath();
    if (i >= 6) { const xm = (p[i - 6] + x0) / 2, ym = (p[i - 5] + y0) / 2; ctx.moveTo(xm * k, ym * k); ctx.quadraticCurveTo(x0 * k, y0 * k, ((x0 + x1) / 2) * k, ((y0 + y1) / 2) * k); }
    else { ctx.moveTo(x0 * k, y0 * k); ctx.lineTo(x1 * k, y1 * k); }
    ctx.stroke();
  }
  ctx.restore();
}

function drawBg(ctx: CanvasRenderingContext2D, bg: Bg, k: number, h: number, dark: boolean) {
  void dark; // o papel é sempre claro, como um caderno de verdade (e exporta bem)
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, W * k, h * k);
  if (bg === 'liso') return;
  ctx.strokeStyle = 'rgba(0,0,0,0.09)';
  ctx.fillStyle = 'rgba(0,0,0,0.2)';
  ctx.lineWidth = 1;
  const step = 40 * k;
  if (bg === 'pontos') { for (let y = step; y < h * k; y += step) for (let x = step; x < W * k; x += step) { ctx.beginPath(); ctx.arc(x, y, 1.3, 0, Math.PI * 2); ctx.fill(); } return; }
  for (let y = step; y < h * k; y += step) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W * k, y); ctx.stroke(); }
  if (bg === 'grade') for (let x = step; x < W * k; x += step) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h * k); ctx.stroke(); }
}

export function InkPane({ title }: { title?: string }) {
  const { me } = useAtlas();
  const docs = useEntries('ink').filter((e) => e.createdBy === me?.id).sort((a, b) => (b.updatedAt ?? b.createdAt ?? '').localeCompare(a.updatedAt ?? a.createdAt ?? ''));
  const { put, del } = useEntryActions();
  const [openId, setOpenId] = useState<string | null>(null);
  const doc = docs.find((d) => d.id === openId);
  useEffect(() => { if (!openId && docs[0]) setOpenId(docs[0].id); }, [docs.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const create = () => {
    const e = put('ink', { title: title || `Caderno ${new Date().toLocaleDateString('pt-BR')}`, private: true, date: ymd(), data: { bg: 'linhas', h: 1600, strokes: [] } });
    if (e?.id) setOpenId(e.id);
  };
  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-1.5 overflow-x-auto px-2 py-1.5 no-scrollbar">
        {docs.map((d) => (
          <button key={d.id} onClick={() => setOpenId(d.id)} className={cn('shrink-0 rounded-full px-3 py-1 text-[12px] font-semibold', d.id === openId ? 'bg-black text-white dark:bg-white dark:text-black' : 'bg-black/[0.05] dark:bg-white/[0.07]')}>{d.title}</button>
        ))}
        <button onClick={create} className="flex shrink-0 items-center gap-1 rounded-full bg-black/[0.05] px-3 py-1 text-[12px] font-semibold dark:bg-white/[0.07]"><Plus size={12} /> Novo</button>
      </div>
      {doc ? <Board key={doc.id} doc={doc} onSave={(data) => put('ink', { data }, doc)} onRename={(t) => put('ink', { title: t }, doc)} onDelete={() => { del(doc.id); setOpenId(null); }} /> : (
        <div className="grid flex-1 place-items-center p-6 text-center"><div><p className="text-[40px]">✍️</p><p className="mt-2 text-[15px] font-semibold">Seu caderno de estudo</p><p className="mt-1 text-[13px] muted">Escreva e desenhe com a caneta do tablet ou com o dedo.</p><button onClick={create} className="mt-4 rounded-full bg-black px-5 py-2.5 text-[14px] font-bold text-white dark:bg-white dark:text-black">Criar caderno</button></div></div>
      )}
    </div>
  );
}

function Board({ doc, onSave, onRename, onDelete }: { doc: Entry; onSave: (d: Record<string, unknown>) => void; onRename: (t: string) => void; onDelete: () => void }) {
  const wrap = useRef<HTMLDivElement>(null);
  const cv = useRef<HTMLCanvasElement>(null);
  const [strokes, setStrokes] = useState<Stroke[]>(doc.data.strokes ?? []);
  const [redo, setRedo] = useState<Stroke[]>([]);
  const [bg, setBg] = useState<Bg>(doc.data.bg ?? 'linhas');
  const [h, setH] = useState<number>(doc.data.h ?? 1600);
  const [tool, setTool] = useState<'pen' | 'hl' | 'eraser'>('pen');
  const [color, setColor] = useState('#111111');
  const [hl, setHl] = useState(HL[0]);
  const [size, setSize] = useState(3);
  const [penOnly, setPenOnly] = useState(() => { try { return localStorage.getItem('my-atlas:ink-penonly') === '1'; } catch { return false; } });
  const [cw, setCw] = useState(360);
  const cur = useRef<Stroke | null>(null);
  const dirty = useRef(false);
  const dark = typeof document !== 'undefined' && document.documentElement.classList.contains('dark');

  useEffect(() => {
    const ro = new ResizeObserver(() => setCw(wrap.current?.clientWidth ?? 360));
    if (wrap.current) ro.observe(wrap.current);
    return () => ro.disconnect();
  }, []);
  const k = cw / W;

  const redraw = useCallback(() => {
    const c = cv.current; if (!c) return;
    const dpr = window.devicePixelRatio || 1;
    c.width = Math.round(cw * dpr); c.height = Math.round(h * k * dpr);
    c.style.width = `${cw}px`; c.style.height = `${h * k}px`;
    const ctx = c.getContext('2d')!; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawBg(ctx, bg, k, h, dark);
    strokes.forEach((s) => drawStroke(ctx, s, k));
    if (cur.current) drawStroke(ctx, cur.current, k);
  }, [cw, h, k, bg, strokes, dark]);
  useEffect(() => { redraw(); }, [redraw]);

  // salva com atraso
  useEffect(() => {
    if (!dirty.current) return;
    const t = window.setTimeout(() => { onSave({ bg, h, strokes }); dirty.current = false; }, 1200);
    return () => window.clearTimeout(t);
  }, [strokes, bg, h]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { if (dirty.current) onSave({ bg, h, strokes }); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const pt = (e: React.PointerEvent) => {
    const r = cv.current!.getBoundingClientRect();
    return [Math.round(((e.clientX - r.left) / k) * 10) / 10, Math.round(((e.clientY - r.top) / k) * 10) / 10, Math.round((e.pointerType === 'mouse' || !e.pressure ? 0.5 : e.pressure) * 100)];
  };
  const eraseAt = (x: number, y: number) => {
    const r = 14;
    setStrokes((ss) => {
      const keep = ss.filter((s) => { for (let i = 0; i < s.p.length; i += 3) if (Math.abs(s.p[i] - x) < r + s.w && Math.abs(s.p[i + 1] - y) < r + s.w) return false; return true; });
      if (keep.length !== ss.length) dirty.current = true;
      return keep;
    });
  };
  const allowed = (e: React.PointerEvent) => !(penOnly && e.pointerType === 'touch');
  const pan = useRef<number | null>(null);
  const down = (e: React.PointerEvent) => {
    if (!allowed(e)) { pan.current = e.clientY; return; } // dedo rola a página no modo só caneta
    e.preventDefault();
    (e.target as Element).setPointerCapture?.(e.pointerId);
    const [x, y, p] = pt(e);
    if (tool === 'eraser') { eraseAt(x, y); cur.current = { c: '', w: 0, t: 'pen', p: [-1] }; return; }
    cur.current = { c: tool === 'hl' ? hl : color, w: tool === 'hl' ? size * 6 + 10 : size, t: tool, p: [x, y, p] };
    redraw();
  };
  const move = (e: React.PointerEvent) => {
    if (!allowed(e)) { if (pan.current != null && wrap.current) { wrap.current.scrollTop -= e.clientY - pan.current; pan.current = e.clientY; } return; }
    if (!cur.current) return;
    const evs = (e.nativeEvent as PointerEvent).getCoalescedEvents?.() ?? [e.nativeEvent];
    for (const ev of evs) {
      const [x, y, p] = pt(ev as unknown as React.PointerEvent);
      if (tool === 'eraser') { eraseAt(x, y); continue; }
      const s = cur.current.p, lx = s[s.length - 3], ly = s[s.length - 2];
      if (Math.hypot(x - lx, y - ly) < 1.2) continue;
      s.push(x, y, p);
    }
    if (tool !== 'eraser') {
      const c = cv.current; if (!c) return;
      const ctx = c.getContext('2d')!;
      drawStroke(ctx, { ...cur.current, p: cur.current.p.slice(-12) }, k);
      if (cur.current.p.length / 3 > 2 && cur.current.p[cur.current.p.length - 2] > h - 120) { setH(h + 600); dirty.current = true; }
    }
  };
  const up = () => {
    pan.current = null;
    const s = cur.current; cur.current = null;
    if (!s || s.p[0] === -1) return;
    setStrokes((ss) => [...ss, s]); setRedo([]); dirty.current = true;
  };
  const undo = () => { if (!strokes.length) return; setRedo([...redo, strokes[strokes.length - 1]]); setStrokes(strokes.slice(0, -1)); dirty.current = true; };
  const reDo = () => { if (!redo.length) return; setStrokes([...strokes, redo[redo.length - 1]]); setRedo(redo.slice(0, -1)); dirty.current = true; };
  const share = async () => {
    const c = cv.current; if (!c) return;
    const blob: Blob | null = await new Promise((r) => c.toBlob(r, 'image/png'));
    if (!blob) return;
    const file = new File([blob], `${doc.title}.png`, { type: 'image/png' });
    try {
      if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], title: doc.title });
      else { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file.name; a.click(); }
    } catch { /* cancelado */ }
  };

  const btn = (on: boolean) => cn('grid h-9 w-9 shrink-0 place-items-center rounded-full', on ? 'bg-black text-white dark:bg-white dark:text-black' : 'bg-black/[0.05] dark:bg-white/[0.07]');
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-center gap-1.5 overflow-x-auto border-b px-2 py-1.5 hairline no-scrollbar">
        <button className={btn(tool === 'pen')} onClick={() => setTool('pen')} aria-label="Caneta"><PenTool size={16} /></button>
        <button className={btn(tool === 'hl')} onClick={() => setTool('hl')} aria-label="Marca-texto"><Highlighter size={16} /></button>
        <button className={btn(tool === 'eraser')} onClick={() => setTool('eraser')} aria-label="Borracha"><Eraser size={16} /></button>
        <span className="mx-0.5 h-6 w-px bg-black/10 dark:bg-white/15" />
        {(tool === 'hl' ? HL : COLORS).map((c) => (
          <button key={c} onClick={() => (tool === 'hl' ? setHl(c) : setColor(c))} aria-label={c} className={cn('h-7 w-7 shrink-0 rounded-full border-2', (tool === 'hl' ? hl : color) === c ? 'border-emerald-500' : 'border-black/10 dark:border-white/20')} style={{ background: c }} />
        ))}
        <span className="mx-0.5 h-6 w-px bg-black/10 dark:bg-white/15" />
        {[2, 3, 5, 8].map((s) => <button key={s} onClick={() => setSize(s)} className={btn(size === s)} aria-label={`Espessura ${s}`}><span className="rounded-full bg-current" style={{ width: s + 2, height: s + 2 }} /></button>)}
        <span className="mx-0.5 h-6 w-px bg-black/10 dark:bg-white/15" />
        <button className={btn(false)} onClick={undo} aria-label="Desfazer"><Undo2 size={16} /></button>
        <button className={btn(false)} onClick={reDo} aria-label="Refazer"><Redo2 size={16} /></button>
        <button className={btn(penOnly)} onClick={() => { const v = !penOnly; setPenOnly(v); try { localStorage.setItem('my-atlas:ink-penonly', v ? '1' : '0'); } catch { /* noop */ } }} aria-label="Só caneta"><Hand size={16} /></button>
        <select value={bg} onChange={(e) => { setBg(e.target.value as Bg); dirty.current = true; }} className="h-9 shrink-0 rounded-full bg-black/[0.05] px-2 text-[12px] font-semibold outline-none dark:bg-white/[0.07]">
          <option value="liso">Liso</option><option value="linhas">Pautado</option><option value="grade">Grade</option><option value="pontos">Pontos</option>
        </select>
        <button className={btn(false)} onClick={share} aria-label="Exportar"><Share2 size={16} /></button>
        <button className={btn(false)} onClick={() => { const t = window.prompt('Nome do caderno', doc.title); if (t?.trim()) onRename(t.trim()); }} aria-label="Renomear"><span className="text-[11px] font-bold">Aa</span></button>
        <button className={btn(false)} onClick={() => { if (window.confirm('Apagar este caderno?')) onDelete(); }} aria-label="Apagar"><Trash2 size={15} /></button>
      </div>
      {penOnly && <p className="bg-emerald-500/10 px-3 py-1 text-[11.5px] font-medium">Modo só caneta: a caneta escreve e o dedo rola a página.</p>}
      <div ref={wrap} className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <canvas ref={cv} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onPointerLeave={(e) => { if (e.pointerType === 'mouse') up(); }}
          style={{ touchAction: 'none', display: 'block' }} />
        <button onClick={() => { setH(h + 800); dirty.current = true; }} className="my-3 w-full text-center text-[12.5px] font-semibold muted">+ mais espaço</button>
      </div>
    </div>
  );
}
