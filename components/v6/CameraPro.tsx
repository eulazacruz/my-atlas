'use client';
/* Câmera Pro: controles manuais (ISO, obturador, WB, foco), LUTs .cube, peaking, zebra, false color, histograma. */
import { AnimatePresence, motion } from 'framer-motion';
import { Aperture, ChevronLeft, Film, Layers, Lock, RotateCw, SlidersHorizontal, SwitchCamera, Unlock, Upload, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AtlasNative, haptic, isNative, type CamCaps, type CamLens } from '@/lib/native';
import { cn } from '@/lib/utils';

/* ───────── LUTs ───────── */
type LutFn = (r: number, g: number, b: number) => [number, number, number];
const cl = (x: number) => Math.min(1, Math.max(0, x));
const sat = (r: number, g: number, b: number, s: number): [number, number, number] => { const y = 0.2126 * r + 0.7152 * g + 0.0722 * b; return [y + (r - y) * s, y + (g - y) * s, y + (b - y) * s]; };
const curve = (x: number, k: number) => { const c = cl(x); return c < 0.5 ? 0.5 * Math.pow(2 * c, k) : 1 - 0.5 * Math.pow(2 - 2 * c, k); };
const BUILTIN: { id: string; name: string; fn: LutFn; tone: string }[] = [
  { id: 'rec709', name: 'Rec.709', tone: 'linear-gradient(135deg,#d9d9d9,#555)', fn: (r, g, b) => [curve(r, 1.35), curve(g, 1.35), curve(b, 1.35)] },
  { id: 'teal', name: 'Teal & Orange', tone: 'linear-gradient(135deg,#ff9a4d,#0e7c86)', fn: (r, g, b) => { const y = 0.2126 * r + 0.7152 * g + 0.0722 * b; const w = cl((y - 0.35) * 2.2); let [R, G, B] = sat(curve(r, 1.25), curve(g, 1.25), curve(b, 1.25), 1.15); R += 0.07 * w - 0.06 * (1 - w); G += 0.01 * w + 0.03 * (1 - w); B += -0.08 * w + 0.07 * (1 - w); return [R, G, B]; } },
  { id: 'film', name: 'Película', tone: 'linear-gradient(135deg,#f3d9a4,#6b4b2e)', fn: (r, g, b) => { const [R, G, B] = sat(r, g, b, 0.85); return [0.04 + 0.92 * curve(R * 1.03, 1.2), 0.035 + 0.9 * curve(G, 1.2), 0.05 + 0.82 * curve(B * 0.95, 1.2)]; } },
  { id: 'warm', name: 'Quente', tone: 'linear-gradient(135deg,#ffcf7a,#a5532a)', fn: (r, g, b) => [curve(r * 1.08 + 0.02, 1.15), curve(g * 1.02, 1.15), curve(b * 0.88, 1.15)] },
  { id: 'cool', name: 'Noite fria', tone: 'linear-gradient(135deg,#8fb7ff,#1b2a4a)', fn: (r, g, b) => { const [R, G, B] = sat(r, g, b, 0.8); return [curve(R * 0.9, 1.25), curve(G * 0.98, 1.25), curve(B * 1.1 + 0.03, 1.25)]; } },
  { id: 'fade', name: 'Vintage', tone: 'linear-gradient(135deg,#e8d8c0,#7d6e5e)', fn: (r, g, b) => { const [R, G, B] = sat(r, g, b, 0.7); return [0.08 + 0.85 * R, 0.07 + 0.83 * G, 0.1 + 0.75 * B]; } },
  { id: 'bw', name: 'P&B clássico', tone: 'linear-gradient(135deg,#fff,#000)', fn: (r, g, b) => { const y = curve(0.3 * r + 0.59 * g + 0.11 * b, 1.4); return [y, y, y]; } },
  { id: 'vivid', name: 'Vívido', tone: 'linear-gradient(135deg,#ff4d8d,#3dd6ff)', fn: (r, g, b) => sat(curve(r, 1.2), curve(g, 1.2), curve(b, 1.2), 1.4) },
];
function bakeFn(fn: LutFn, n = 25): Uint8Array {
  const out = new Uint8Array(n * n * n * 3);
  for (let b = 0; b < n; b++) for (let g = 0; g < n; g++) for (let r = 0; r < n; r++) {
    const [R, G, B] = fn(r / (n - 1), g / (n - 1), b / (n - 1));
    const i = (g * n * n + b * n + r) * 3;
    out[i] = Math.round(cl(R) * 255); out[i + 1] = Math.round(cl(G) * 255); out[i + 2] = Math.round(cl(B) * 255);
  }
  return out;
}
/** Lê um .cube (3D) e devolve os bytes no formato do atlas (r mais rápido, depois g, depois b). */
export function parseCube(text: string): { size: number; data: Uint8Array } {
  let size = 0; const vals: number[] = []; let dmin = [0, 0, 0], dmax = [1, 1, 1];
  for (const raw of text.split(/\r?\n/)) {
    const l = raw.trim();
    if (!l || l.startsWith('#')) continue;
    if (/^LUT_3D_SIZE/i.test(l)) { size = parseInt(l.split(/\s+/)[1], 10); continue; }
    if (/^LUT_1D_SIZE/i.test(l)) throw new Error('LUT 1D não é suportado — use um LUT 3D (.cube)');
    if (/^DOMAIN_MIN/i.test(l)) { dmin = l.split(/\s+/).slice(1, 4).map(Number); continue; }
    if (/^DOMAIN_MAX/i.test(l)) { dmax = l.split(/\s+/).slice(1, 4).map(Number); continue; }
    if (/^[A-Za-z]/.test(l)) continue;
    const p = l.split(/\s+/).map(Number);
    if (p.length >= 3 && p.slice(0, 3).every((x) => Number.isFinite(x))) vals.push(p[0], p[1], p[2]);
  }
  if (size < 2 || size > 65) throw new Error('Arquivo .cube sem LUT_3D_SIZE válido');
  if (vals.length < size * size * size * 3) throw new Error('Arquivo .cube incompleto');
  const data = new Uint8Array(size * size * size * 3);
  for (let i = 0; i < size * size * size; i++) {
    const r = i % size, g = Math.floor(i / size) % size, b = Math.floor(i / (size * size));
    const o = (g * size * size + b * size + r) * 3;
    for (let k = 0; k < 3; k++) data[o + k] = Math.round(cl((vals[i * 3 + k] - dmin[k]) / ((dmax[k] - dmin[k]) || 1)) * 255);
  }
  return { size, data };
}
const toB64 = (u: Uint8Array) => { let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, Array.from(u.subarray(i, i + 0x8000))); return btoa(s); };

interface UserLut { id: string; name: string; size: number; b64: string }
const LUT_KEY = 'vivalo:cam-luts';
const loadUserLuts = (): UserLut[] => { try { return JSON.parse(localStorage.getItem(LUT_KEY) || '[]'); } catch { return []; } };
const saveUserLuts = (l: UserLut[]) => { try { localStorage.setItem(LUT_KEY, JSON.stringify(l.slice(0, 8))); return true; } catch { return false; } };

/* ───────── ajustes salvos ───────── */
interface Prefs {
  lens?: string; res: number; fps: number; bitrate: number; hevc: boolean;
  manualExp: boolean; iso: number; shutter: number; ev: number;
  manualWb: boolean; kelvin: number; tint: number;
  manualFocus: boolean; focus: number; zoom: number;
  stab: boolean; flat: boolean; lut: string; lutBake: boolean; lutView: boolean;
  peak: boolean; zebra: number; falseColor: boolean; grid: boolean; guide: 'off' | '239' | '185' | '916' | '45'; rotB: number; rotF: number; aspect: 'auto' | 'v' | 'h';
}
const DEF: Prefs = { res: 1080, fps: 30, bitrate: 20, hevc: false, manualExp: false, iso: 100, shutter: 60, ev: 0, manualWb: false, kelvin: 5600, tint: 0, manualFocus: false, focus: 0, zoom: 1, stab: true, flat: false, lut: 'none', lutBake: true, lutView: true, peak: false, zebra: 0, falseColor: false, grid: true, guide: 'off', rotB: 0, rotF: 0, aspect: 'auto' };
const PREF_KEY = 'vivalo:cam';
const loadPrefs = (): Prefs => { try { return { ...DEF, ...JSON.parse(localStorage.getItem(PREF_KEY) || '{}') }; } catch { return DEF; } };

const SHUTTERS = [24, 25, 30, 48, 50, 60, 100, 120, 125, 180, 250, 500, 1000, 2000, 4000, 8000];
const ISOS = [50, 64, 80, 100, 125, 160, 200, 250, 320, 400, 500, 640, 800, 1000, 1250, 1600, 2000, 2500, 3200, 4000, 5000, 6400, 12800];
const fmtTime = (ms: number) => { const s = Math.floor(ms / 1000); return `${String(Math.floor(s / 3600)).padStart(2, '0')}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };

type Param = 'iso' | 'shutter' | 'wb' | 'tint' | 'focus' | 'ev' | 'zoom';

/* ───────── ferramenta (entrada) ───────── */
export function CameraTool() {
  const [open, setOpen] = useState(false);
  if (!isNative()) {
    return (
      <div className="glass p-6 text-center">
        <p className="text-[46px]">🎥</p>
        <p className="mt-1 text-[18px] font-bold">A Câmera Pro funciona no app Android</p>
        <p className="mx-auto mt-1 max-w-[320px] text-[13.5px] muted">ISO, obturador, balanço de branco e foco manuais, LUTs .cube, peaking, zebra, false color e histograma ao vivo.</p>
      </div>
    );
  }
  return (
    <div className="space-y-3 pb-6">
      <button onClick={() => { haptic('medium'); setOpen(true); }} className="relative flex h-44 w-full flex-col items-center justify-center overflow-hidden rounded-[28px] bg-black text-white">
        <div className="pointer-events-none absolute inset-0 opacity-60" style={{ background: 'radial-gradient(circle at 30% 20%, #ff3b30 0, transparent 40%), radial-gradient(circle at 80% 80%, #0a84ff 0, transparent 45%)' }} />
        <Aperture className="relative h-12 w-12" strokeWidth={1.4} />
        <span className="relative mt-2 text-[20px] font-bold tracking-tight">Abrir Câmera Pro</span>
        <span className="relative text-[12.5px] opacity-70">Grava em Filmes › Vivalo</span>
      </button>
      <div className="glass p-4 text-[13px] leading-relaxed muted">
        <p className="font-semibold text-[14px] text-[var(--fg)]">Dicas rápidas</p>
        <p>• Toque na imagem para focar e medir a luz ali.</p>
        <p>• Toque num valor embaixo (ISO, 1/60, 5600K…) e arraste a régua. Toque em “A” para voltar ao automático.</p>
        <p>• Em <b>LUT</b> você escolhe um visual pronto ou importa seus arquivos <b>.cube</b>.</p>
        <p>• Gire o celular para gravar deitado — o vídeo sai na posição certa.</p>
        <p>• Alguns ajustes manuais dependem do aparelho; se a câmera não permitir, o app usa o automático.</p>
      </div>
      {open && <CameraPro onClose={() => setOpen(false)} />}
    </div>
  );
}

/* ───────── tela da câmera ───────── */
function CameraPro({ onClose }: { onClose: () => void }) {
  const [p, setP] = useState<Prefs>(loadPrefs);
  const pref = useRef(p); pref.current = p;
  const [caps, setCaps] = useState<CamCaps>({});
  const [lenses, setLenses] = useState<CamLens[]>([]);
  const lensesRef = useRef<CamLens[]>([]); lensesRef.current = lenses;
  const [perm, setPerm] = useState<'ask' | 'ok' | 'denied'>('ask');
  const [err, setErr] = useState('');
  const [live, setLive] = useState<{ iso?: number; shutterNs?: number; focus?: number }>({});
  const [rec, setRec] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [hist, setHist] = useState<{ hist: number[]; over: number; under: number } | null>(null);
  const [audio, setAudio] = useState(0);
  const [deg, setDeg] = useState(0);
  const [param, setParam] = useState<Param | null>(null);
  const [sheet, setSheet] = useState<'lut' | 'tools' | 'format' | null>(null);
  const [lastUri, setLastUri] = useState<string | null>(null);
  const [focusPt, setFocusPt] = useState<{ x: number; y: number; k: number } | null>(null);
  const [userLuts, setUserLuts] = useState<UserLut[]>(loadUserLuts);
  const [msg, setMsg] = useState('');
  const recStart = useRef(0);
  const recLand = useRef(false);
  const opened = useRef(false);

  const flash = (m: string) => { setMsg(m); window.setTimeout(() => setMsg((x) => (x === m ? '' : x)), 2600); };
  const update = (o: Partial<Prefs>) => setP((x) => { const n = { ...x, ...o }; try { localStorage.setItem(PREF_KEY, JSON.stringify(n)); } catch { /* cheio */ } return n; });

  /* esconde o app atrás e deixa a prévia nativa aparecer */
  useEffect(() => {
    const st = document.createElement('style');
    st.id = 'cam-style';
    st.textContent = 'html.cam-on,html.cam-on body{background:transparent!important}html.cam-on body>*:not(#cam-root){visibility:hidden!important}';
    document.head.appendChild(st);
    document.documentElement.classList.add('cam-on');
    AtlasNative.keepAwake({ on: true }).catch(() => {});
    return () => { document.documentElement.classList.remove('cam-on'); st.remove(); AtlasNative.keepAwake({ on: false }).catch(() => {}); };
  }, []);

  const isFrontId = (id?: string) => !!id && lensesRef.current.find((l) => l.id === id)?.facing === 'front';
  const native = useCallback((pr: Prefs) => ({
    manualExp: pr.manualExp, iso: pr.iso, shutterNs: Math.round(1e9 / pr.shutter), ev: pr.ev,
    manualWb: pr.manualWb, kelvin: pr.kelvin, tint: pr.tint,
    manualFocus: pr.manualFocus, focus: pr.focus, zoom: pr.zoom,
    stab: pr.stab, flat: pr.flat, peak: pr.peak, zebra: pr.zebra, falseColor: pr.falseColor,
    lutView: pr.lut !== 'none' && pr.lutView, lutBake: pr.lut !== 'none' && pr.lutBake, rotFix: isFrontId(pr.lens) ? pr.rotF : pr.rotB,
  }), []);

  const sendLut = useCallback(async (id: string) => {
    if (id === 'none') return;
    try {
      const b = BUILTIN.find((x) => x.id === id);
      if (b) { await AtlasNative.camLut({ data: toB64(bakeFn(b.fn)), size: 25 }); return; }
      const u = loadUserLuts().find((x) => x.id === id);
      if (u) await AtlasNative.camLut({ data: u.b64, size: u.size });
    } catch (e) { flash((e as Error).message || 'LUT não carregou'); }
  }, []);

  const openCam = useCallback(async () => {
    const pr = pref.current;
    setErr('');
    try {
      await AtlasNative.camOpen({ id: pr.lens, res: pr.res, fps: pr.fps });
      opened.current = true;
      await sendLut(pr.lut);
      window.setTimeout(() => AtlasNative.camSet(native(pref.current)).catch(() => {}), 700);
    } catch (e) { setErr((e as Error).message || 'Não consegui abrir a câmera'); }
  }, [native, sendLut]);

  /* permissões + abertura */
  useEffect(() => {
    let alive = true; let tries = 0;
    const subs: { remove: () => void }[] = [];
    const add = (ev: string, cb: (e: never) => void) => (AtlasNative.addListener as unknown as (e: string, c: (x: never) => void) => Promise<{ remove: () => void }>)(ev, cb).then((s) => { if (alive) subs.push(s); else s.remove(); }).catch(() => {});
    add('camReady', ((c: CamCaps) => setCaps(c)) as never);
    add('camStatus', ((s: { iso?: number; shutterNs?: number; focus?: number; recording?: boolean; elapsed?: number }) => setLive(s)) as never);
    add('camHist', ((h: { hist: number[]; over: number; under: number }) => setHist(h)) as never);
    add('camAudio', ((a: { rms: number; peak: number }) => setAudio(a.peak)) as never);
    add('camOrient', ((o: { deg: number }) => setDeg(o.deg)) as never);
    add('camError', ((e: { message: string }) => {
      const pr = pref.current;
      const l = lensesRef.current.find((x) => x.id === pr.lens);
      if (l?.phys) { const m = lensesRef.current.find((x) => x.facing === 'back' && !x.phys); flash('Este celular não libera essa lente para outros apps'); update({ lens: m?.id }); pref.current = { ...pr, lens: m?.id }; window.setTimeout(() => openCam(), 300); return; }
      setErr(e.message);
    }) as never);
    const check = async (request: boolean) => {
      try {
        const r = await AtlasNative.camPermissions({ request });
        if (!alive) return;
        if (r.camera) {
          setPerm('ok');
          AtlasNative.camLenses().then((l) => alive && setLenses(l.lenses)).catch(() => {});
          openCam();
          if (!r.mic) flash('Sem permissão de microfone: o vídeo sairá sem som');
          return;
        }
        if (tries++ < 40) window.setTimeout(() => check(false), 500); else setPerm('denied');
      } catch { setPerm('denied'); }
    };
    check(true);
    const vis = () => { if (document.visibilityState === 'visible' && opened.current) openCam(); };
    document.addEventListener('visibilitychange', vis);
    return () => {
      alive = false;
      document.removeEventListener('visibilitychange', vis);
      subs.forEach((s) => s.remove());
      AtlasNative.camClose().catch(() => {});
    };
  }, [openCam]);

  /* manda os ajustes quando mudam */
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    if (perm !== 'ok') return;
    const t = window.setTimeout(() => AtlasNative.camSet(native(p)).catch((e) => flash((e as Error).message)), 60);
    return () => window.clearTimeout(t);
  }, [p, perm, native]);

  /* cronômetro */
  useEffect(() => {
    if (!rec) return;
    const t = window.setInterval(() => setElapsed(Date.now() - recStart.current), 250);
    return () => window.clearInterval(t);
  }, [rec]);

  const toggleRec = async () => {
    haptic('medium');
    if (!rec) {
      try {
        await AtlasNative.camRecord({ start: true, res: p.res, bitrate: p.bitrate, hevc: p.hevc, mode: p.aspect });
        recLand.current = deg === 90 || deg === 270;
        recStart.current = Date.now(); setElapsed(0); setRec(true); setParam(null); setSheet(null);
      } catch (e) { flash((e as Error).message || 'Não consegui gravar'); }
    } else {
      setRec(false);
      try {
        const r = await AtlasNative.camRecord({ start: false });
        if (r.uri) { setLastUri(r.uri); flash('Vídeo salvo em Filmes › Vivalo'); haptic('success'); }
        else flash('A gravação não foi salva');
      } catch (e) { flash((e as Error).message || 'Erro ao finalizar'); }
    }
  };

  const reopen = (o: Partial<Prefs>) => {
    if (rec) return;
    update(o);
    pref.current = { ...pref.current, ...o };
    openCam();
  };

  const tapFocus = (e: React.PointerEvent<HTMLDivElement>) => {
    if (param || sheet) { setParam(null); setSheet(null); return; }
    const r = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
    setFocusPt({ x: e.clientX - r.left, y: e.clientY - r.top, k: Date.now() });
    if (p.manualFocus) update({ manualFocus: false });
    AtlasNative.camFocusAt({ x, y }).catch(() => {});
    haptic('light');
  };

  const importLut = async (f: File) => {
    try {
      if (f.size > 8 * 1024 * 1024) throw new Error('Arquivo grande demais');
      const { size, data } = parseCube(await f.text());
      const u: UserLut = { id: 'u' + Date.now(), name: f.name.replace(/\.cube$/i, '').slice(0, 28), size, b64: toB64(data) };
      const list = [u, ...userLuts];
      if (!saveUserLuts(list)) flash('LUT aplicado, mas sem espaço para guardar');
      setUserLuts(list.slice(0, 8));
      update({ lut: u.id });
      await AtlasNative.camLut({ data: u.b64, size });
      haptic('success');
    } catch (e) { flash((e as Error).message || 'Não consegui ler esse .cube'); }
  };

  const backs = lenses.filter((l) => l.facing === 'back');
  const front = lenses.find((l) => l.facing === 'front');
  const main = backs.find((l) => !l.phys) ?? backs[0];
  const onFront = !!front && p.lens === front.id;
  const onMain = !p.lens || p.lens === main?.id;
  const fmtZ = (z: number) => (z < 1 ? `${z.toFixed(1).replace('.', ',').replace(/^0/, '')}×` : `${Math.round(z)}×`);
  const lensChips = (() => {
    const out: { key: string; label: string; on: boolean; act: () => void }[] = [];
    if (onFront) return out;
    const zMin = caps.zoomMin ?? 1, zMax = caps.zoomMax ?? 1;
    const setZ = (z: number) => () => { haptic('light'); if (onMain) update({ zoom: z }); else reopen({ lens: main?.id, zoom: z }); };
    if (onMain && zMin < 0.95) out.push({ key: 'zmin', label: fmtZ(zMin <= 0.55 ? 0.5 : zMin), on: Math.abs(p.zoom - zMin) < 0.05, act: setZ(zMin) });
    out.push({ key: 'z1', label: '1×', on: onMain && Math.abs(p.zoom - 1) < 0.05, act: setZ(1) });
    if (onMain) [2, 3, 5, 10].filter((z) => zMax >= z && (z !== 3 || zMax < 5)).slice(0, 2).forEach((z) => out.push({ key: `z${z}`, label: `${z}×`, on: Math.abs(p.zoom - z) < 0.05, act: setZ(z) }));
    const mm = main?.mm || 26;
    backs.filter((l) => l.id !== main?.id && l.mm && Math.abs(l.mm - mm) > 3)
      .filter((l) => !(zMin < 0.95 && l.mm < mm))
      .forEach((l) => out.push({ key: l.id, label: `${l.mm}mm`, on: p.lens === l.id, act: () => reopen({ lens: l.id, zoom: 1 }) }));
    return out;
  })();
  const rot = { transform: `rotate(${-deg}deg)`, transition: 'transform .3s' };

  const isoShown = p.manualExp ? p.iso : live.iso;
  const shShown = p.manualExp ? `1/${p.shutter}` : live.shutterNs ? `1/${Math.max(1, Math.round(1e9 / live.shutterNs))}` : '—';
  const angle = p.manualExp ? Math.round(360 * p.fps / p.shutter) : live.shutterNs ? Math.round((360 * p.fps * live.shutterNs) / 1e9) : null;

  const ui = (
    <div id="cam-root" className="fixed inset-0 z-[9999] select-none text-white" style={{ visibility: 'visible', fontFeatureSettings: '"tnum"' }}>
      {/* área de toque da prévia */}
      <div className="absolute inset-0" onPointerUp={tapFocus}>
        {p.grid && <div className="pointer-events-none absolute inset-x-0 top-1/2 aspect-[9/16] w-full -translate-y-1/2 opacity-40" style={{ backgroundImage: 'linear-gradient(to right, transparent calc(33.33% - .5px), #fff calc(33.33% - .5px), #fff calc(33.33% + .5px), transparent calc(33.33% + .5px), transparent calc(66.66% - .5px), #fff calc(66.66% - .5px), #fff calc(66.66% + .5px), transparent calc(66.66% + .5px)), linear-gradient(to bottom, transparent calc(33.33% - .5px), #fff calc(33.33% - .5px), #fff calc(33.33% + .5px), transparent calc(33.33% + .5px), transparent calc(66.66% - .5px), #fff calc(66.66% - .5px), #fff calc(66.66% + .5px), transparent calc(66.66% + .5px))' }} />}
        <RecArea aspect={p.aspect} land={rec ? recLand.current : deg === 90 || deg === 270} />
        {p.guide !== 'off' && <Guide kind={p.guide} land={deg === 90 || deg === 270} />}
        <AnimatePresence>
          {focusPt && (
            <motion.div key={focusPt.k} initial={{ scale: 1.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }} onAnimationComplete={() => window.setTimeout(() => setFocusPt((f) => (f?.k === focusPt.k ? null : f)), 1200)}
              className="pointer-events-none absolute h-16 w-16 -translate-x-1/2 -translate-y-1/2 rounded-md border-2 border-[#FFD60A]" style={{ left: focusPt.x, top: focusPt.y }} />
          )}
        </AnimatePresence>
      </div>

      {/* topo */}
      <div className="pointer-events-none absolute inset-x-0 top-0 bg-gradient-to-b from-black/80 to-transparent px-3 pb-8" style={{ paddingTop: 'calc(env(safe-area-inset-top) + 8px)' }}>
        <div className="pointer-events-auto flex items-center gap-2">
          <button onClick={() => { if (rec) return flash('Pare a gravação antes de sair'); onClose(); }} className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 backdrop-blur" aria-label="Fechar"><X className="h-5 w-5" style={rot} /></button>
          <button disabled={rec} onClick={() => setSheet(sheet === 'format' ? null : 'format')} className="rounded-full bg-white/10 px-3 py-1.5 text-[12px] font-semibold backdrop-blur disabled:opacity-60">
            {p.res >= 2160 ? '4K' : p.res >= 1080 ? '1080p' : '720p'} · {p.fps} · {p.hevc ? 'HEVC' : 'H.264'} · {p.bitrate}Mb
          </button>
          <button disabled={rec} onClick={() => { haptic('light'); update({ aspect: p.aspect === 'auto' ? 'v' : p.aspect === 'v' ? 'h' : 'auto' }); }} className="rounded-full bg-white/10 px-3 py-1.5 text-[12px] font-bold backdrop-blur disabled:opacity-60">
            {p.aspect === 'auto' ? 'Auto' : p.aspect === 'v' ? '9:16' : '16:9'}
          </button>
          <div className="flex-1" />
          {rec ? (
            <div className="flex items-center gap-1.5 rounded-full bg-[#ff3b30] px-3 py-1.5 text-[13px] font-bold"><span className="h-2 w-2 animate-pulse rounded-full bg-white" />{fmtTime(elapsed)}</div>
          ) : (
            <div className="rounded-full bg-white/10 px-3 py-1.5 text-[12px] font-semibold backdrop-blur">{fmtTime(0)}</div>
          )}
        </div>
        <div className="mt-2 flex items-start justify-between">
          <Histogram h={hist} />
          <AudioMeter level={audio} />
        </div>
      </div>

      {/* lentes */}
      {!rec && (
        <div className="absolute inset-x-0 flex justify-center gap-2" style={{ bottom: 'calc(env(safe-area-inset-bottom) + 214px)' }}>
          <div className="flex items-center gap-1 rounded-full bg-black/45 p-1 backdrop-blur">
            {lensChips.map((c) => (
              <button key={c.key} onClick={c.act} className={cn('grid h-9 min-w-9 place-items-center rounded-full px-2 text-[12px] font-bold', c.on ? 'bg-[#FFD60A] text-black' : 'text-white')}>
                <span style={rot} className="inline-block">{c.label}</span>
              </button>
            ))}
          </div>
          {front && <button onClick={() => reopen({ lens: p.lens === front.id ? main?.id : front.id, zoom: 1 })} className={cn('flex h-11 w-11 items-center justify-center rounded-full backdrop-blur', p.lens === front.id ? 'bg-[#FFD60A] text-black' : 'bg-black/45')} aria-label="Trocar câmera"><SwitchCamera className="h-5 w-5" style={rot} /></button>}
        </div>
      )}

      {/* régua do parâmetro */}
      <AnimatePresence>
        {param && <Dial key={param} param={param} p={p} caps={caps} update={update} />}
      </AnimatePresence>

      {/* barra inferior */}
      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/70 to-transparent px-2 pt-6" style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 10px)' }}>
        <div className="grid grid-cols-6 gap-1">
          <Cell label="ISO" val={isoShown ? String(isoShown) : '—'} auto={!p.manualExp} on={param === 'iso'} onClick={() => setParam(param === 'iso' ? null : 'iso')} style={rot} />
          <Cell label={angle ? `${angle}°` : 'Obtur.'} val={shShown} auto={!p.manualExp} on={param === 'shutter'} onClick={() => setParam(param === 'shutter' ? null : 'shutter')} style={rot} />
          <Cell label="WB" val={p.manualWb ? `${p.kelvin}K` : 'Auto'} auto={!p.manualWb} on={param === 'wb'} onClick={() => setParam(param === 'wb' ? null : 'wb')} style={rot} />
          <Cell label="Tint" val={p.manualWb ? (p.tint > 0 ? `+${p.tint}` : String(p.tint)) : '—'} auto={!p.manualWb} on={param === 'tint'} onClick={() => setParam(param === 'tint' ? null : 'tint')} style={rot} />
          <Cell label="Foco" val={p.manualFocus ? (p.focus <= 0.01 ? '∞' : `${Math.round(p.focus * 100)}%`) : 'AF'} auto={!p.manualFocus} on={param === 'focus'} onClick={() => setParam(param === 'focus' ? null : 'focus')} style={rot} />
          <Cell label={p.manualExp ? 'Zoom' : 'EV'} val={p.manualExp ? `${p.zoom.toFixed(1)}×` : (p.ev > 0 ? `+${p.ev}` : String(p.ev))} auto={false} on={param === 'ev' || param === 'zoom'} onClick={() => { const k: Param = p.manualExp ? 'zoom' : 'ev'; setParam(param === k ? null : k); }} style={rot} />
        </div>
        <div className="mt-3 flex items-center justify-between px-3">
          <div className="flex gap-2">
            <RoundBtn on={sheet === 'lut' || p.lut !== 'none'} onClick={() => setSheet(sheet === 'lut' ? null : 'lut')} label="LUT"><Layers className="h-5 w-5" style={rot} /></RoundBtn>
            <RoundBtn on={!p.manualExp && param === 'zoom'} onClick={() => setParam(param === 'zoom' ? null : 'zoom')} label="Zoom"><span className="text-[12px] font-bold" style={rot}>{p.zoom.toFixed(1)}×</span></RoundBtn>
          </div>
          <button onClick={toggleRec} aria-label={rec ? 'Parar' : 'Gravar'} className="flex h-[78px] w-[78px] items-center justify-center rounded-full border-[4px] border-white">
            <motion.span animate={rec ? { width: 30, height: 30, borderRadius: 8 } : { width: 60, height: 60, borderRadius: 30 }} className="block bg-[#ff3b30]" />
          </button>
          <div className="flex gap-2">
            <RoundBtn on={sheet === 'tools'} onClick={() => setSheet(sheet === 'tools' ? null : 'tools')} label="Ferramentas"><SlidersHorizontal className="h-5 w-5" style={rot} /></RoundBtn>
            <RoundBtn on={false} disabled={!lastUri} onClick={() => lastUri && AtlasNative.camOpenVideo({ uri: lastUri }).catch((e) => flash((e as Error).message))} label="Último vídeo"><Film className="h-5 w-5" style={rot} /></RoundBtn>
          </div>
        </div>
      </div>

      {/* folhas */}
      <AnimatePresence>
        {sheet === 'lut' && (
          <Sheet key="lut" onClose={() => setSheet(null)} title="LUTs">
            <div className="grid grid-cols-3 gap-2">
              <LutChip name="Nenhum" tone="#222" on={p.lut === 'none'} onClick={() => update({ lut: 'none' })} />
              {BUILTIN.map((b) => <LutChip key={b.id} name={b.name} tone={b.tone} on={p.lut === b.id} onClick={() => { update({ lut: b.id }); sendLut(b.id); }} />)}
              {userLuts.map((u) => (
                <LutChip key={u.id} name={u.name} tone="linear-gradient(135deg,#444,#111)" on={p.lut === u.id} onClick={() => { update({ lut: u.id }); sendLut(u.id); }}
                  onRemove={() => { const l = userLuts.filter((x) => x.id !== u.id); setUserLuts(l); saveUserLuts(l); if (p.lut === u.id) update({ lut: 'none' }); }} />
              ))}
              <label className="flex h-[74px] cursor-pointer flex-col items-center justify-center gap-1 rounded-2xl border border-dashed border-white/40 text-[11.5px] font-semibold">
                <Upload className="h-5 w-5" />Importar .cube
                <input type="file" accept=".cube,text/plain,application/octet-stream,*/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) importLut(f); e.target.value = ''; }} />
              </label>
            </div>
            <div className="mt-3 space-y-1">
              <Toggle label="Mostrar LUT na tela" on={p.lutView} set={(v) => update({ lutView: v })} />
              <Toggle label="Gravar com o LUT aplicado" hint="Desligado: grava limpo e o LUT fica só na tela (como nas câmeras de cinema)" on={p.lutBake} set={(v) => update({ lutBake: v })} />
            </div>
          </Sheet>
        )}
        {sheet === 'tools' && (
          <Sheet key="tools" onClose={() => setSheet(null)} title="Ferramentas">
            <div className="space-y-1">
              <Toggle label="Focus peaking" hint="Contorna em verde o que está em foco" on={p.peak} set={(v) => update({ peak: v })} />
              <Seg label="Zebra" value={String(p.zebra)} options={[['0', 'Off'], ['0.95', '95%'], ['0.9', '90%'], ['0.8', '80%'], ['0.7', '70%']]} set={(v) => update({ zebra: Number(v) })} />
              <Toggle label="False color" hint="Roxo = escuro demais · verde = pele média · vermelho = estourado" on={p.falseColor} set={(v) => update({ falseColor: v })} />
              <Toggle label="Grade 3×3" on={p.grid} set={(v) => update({ grid: v })} />
              <Seg label="Guias de corte" value={p.guide} options={[['off', 'Off'], ['239', '2.39'], ['185', '1.85'], ['45', '4:5'], ['916', '9:16']]} set={(v) => update({ guide: v as Prefs['guide'] })} />
              <Toggle label="Perfil flat (mais latitude)" hint="Imagem menos contrastada para colorir depois. Use o LUT Rec.709 para ver normal." on={p.flat} set={(v) => update({ flat: v })} />
              <Toggle label="Estabilização" on={p.stab} set={(v) => update({ stab: v })} />
              <Toggle label="Exposição manual (ISO + obturador)" hint={caps.manualSensor === false ? 'Este aparelho não libera controle manual: fica no automático' : undefined} on={p.manualExp} set={(v) => update({ manualExp: v })} />
              <div className="flex items-center justify-between py-2">
                <div><p className="text-[14px] font-semibold">Imagem girada?</p><p className="text-[11.5px] opacity-60">Só se a imagem aparecer de lado ou de cabeça para baixo (vale para a câmera atual)</p></div>
                <button onClick={() => update(onFront ? { rotF: (p.rotF + 90) % 360 } : { rotB: (p.rotB + 90) % 360 })} className="flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1.5 text-[12.5px] font-semibold"><RotateCw className="h-4 w-4" />{onFront ? p.rotF : p.rotB}°</button>
              </div>
            </div>
          </Sheet>
        )}
        {sheet === 'format' && (
          <Sheet key="format" onClose={() => setSheet(null)} title="Formato de gravação">
            <Seg label="Resolução" value={String(p.res)} options={[['720', '720p'], ['1080', '1080p'], ...(caps.uhd ? [['2160', '4K'] as [string, string]] : [])]} set={(v) => reopen({ res: Number(v) })} />
            <Seg label="Quadros/s" value={String(p.fps)} options={(caps.fps?.length ? Array.from(new Set([24, 25, 30, 60].filter((f) => caps.fps!.includes(f) || f === 30))) : [24, 25, 30, 60]).map((f) => [String(f), String(f)] as [string, string])} set={(v) => reopen({ fps: Number(v) })} />
            <Seg label="Proporção" value={p.aspect} options={[['auto', 'Auto (giro)'], ['v', 'Vertical 9:16'], ['h', 'Horizontal 16:9']]} set={(v) => update({ aspect: v as Prefs['aspect'] })} />
            <Seg label="Codec" value={p.hevc ? 'hevc' : 'avc'} options={[['avc', 'H.264'], ...(caps.hevc ? [['hevc', 'HEVC'] as [string, string]] : [])]} set={(v) => update({ hevc: v === 'hevc' })} />
            <Seg label="Bitrate" value={String(p.bitrate)} options={[['12', '12'], ['20', '20'], ['35', '35'], ['50', '50'], ['80', '80']]} set={(v) => update({ bitrate: Number(v) })} />
            <p className="mt-2 text-[11.5px] opacity-60">Auto: celular em pé grava vertical, deitado grava horizontal. Mb/s. Mais alto = mais qualidade e arquivos maiores. 4K e HEVC aparecem só se o aparelho suportar.</p>
          </Sheet>
        )}
      </AnimatePresence>

      {/* permissões / erros / avisos */}
      {perm !== 'ok' && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-black px-8 text-center">
          <Aperture className="h-14 w-14 opacity-80" strokeWidth={1.3} />
          <p className="mt-3 text-[18px] font-bold">{perm === 'ask' ? 'Liberando câmera e microfone…' : 'Preciso da câmera e do microfone'}</p>
          <p className="mt-1 text-[13.5px] opacity-70">{perm === 'ask' ? 'Toque em “Permitir” na janela do Android.' : 'Abra as configurações do app › Permissões e libere Câmera e Microfone.'}</p>
          <div className="mt-5 flex gap-2">
            <button onClick={onClose} className="rounded-full bg-white/15 px-5 py-2.5 text-[14px] font-semibold">Voltar</button>
            {perm === 'denied' && <button onClick={() => { setPerm('ask'); AtlasNative.camPermissions({ request: true }).then((r) => { if (r.camera) { setPerm('ok'); openCam(); } else setPerm('denied'); }).catch(() => setPerm('denied')); }} className="rounded-full bg-white px-5 py-2.5 text-[14px] font-bold text-black">Tentar de novo</button>}
          </div>
        </div>
      )}
      {err && perm === 'ok' && (
        <div className="absolute inset-x-6 top-1/3 rounded-2xl bg-black/85 p-4 text-center backdrop-blur">
          <p className="text-[14px] font-semibold">{err}</p>
          <button onClick={() => { setErr(''); openCam(); }} className="mt-3 rounded-full bg-white px-4 py-2 text-[13px] font-bold text-black">Tentar de novo</button>
        </div>
      )}
      <AnimatePresence>
        {msg && <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="pointer-events-none absolute inset-x-0 top-[22%] mx-auto w-fit max-w-[86%] rounded-full bg-black/80 px-4 py-2 text-center text-[13px] font-semibold backdrop-blur">{msg}</motion.div>}
      </AnimatePresence>
    </div>
  );
  return createPortal(ui, document.body);
}

/* ───────── peças ───────── */
function Cell({ label, val, auto, on, onClick, style }: { label: string; val: string; auto: boolean; on: boolean; onClick: () => void; style: React.CSSProperties }) {
  return (
    <button onClick={onClick} className={cn('flex flex-col items-center rounded-xl py-1.5', on ? 'bg-[#FFD60A] text-black' : 'bg-white/5')}>
      <span style={style} className="flex flex-col items-center">
        <span className={cn('text-[9.5px] font-bold uppercase tracking-wider', on ? 'opacity-70' : 'opacity-55')}>{label}{auto && <span className={cn('ml-1 rounded px-0.5', on ? 'bg-black/15' : 'bg-white/15')}>A</span>}</span>
        <span className="text-[14.5px] font-bold leading-tight">{val}</span>
      </span>
    </button>
  );
}
function RoundBtn({ on, onClick, label, children, disabled }: { on: boolean; onClick: () => void; label: string; children: React.ReactNode; disabled?: boolean }) {
  return <button aria-label={label} disabled={disabled} onClick={onClick} className={cn('flex h-12 w-12 items-center justify-center rounded-full backdrop-blur disabled:opacity-30', on ? 'bg-[#FFD60A] text-black' : 'bg-white/10')}>{children}</button>;
}
function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <motion.div initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }} transition={{ type: 'spring', damping: 30, stiffness: 320 }}
      className="absolute inset-x-0 bottom-0 z-10 max-h-[70vh] overflow-y-auto rounded-t-[28px] bg-[#111]/95 px-5 pt-3 backdrop-blur-xl" style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 16px)' }}>
      <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-white/25" />
      <div className="mb-3 flex items-center justify-between"><p className="text-[17px] font-bold">{title}</p><button onClick={onClose} className="rounded-full bg-white/10 p-1.5" aria-label="Fechar"><ChevronLeft className="h-4 w-4 -rotate-90" /></button></div>
      {children}
    </motion.div>
  );
}
function Toggle({ label, hint, on, set }: { label: string; hint?: string; on: boolean; set: (v: boolean) => void }) {
  return (
    <button onClick={() => set(!on)} className="flex w-full items-center justify-between gap-3 py-2 text-left">
      <div><p className="text-[14px] font-semibold">{label}</p>{hint && <p className="text-[11.5px] opacity-60">{hint}</p>}</div>
      <span className={cn('relative h-7 w-12 shrink-0 rounded-full transition', on ? 'bg-[#FFD60A]' : 'bg-white/20')}><span className={cn('absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-all', on ? 'left-[22px]' : 'left-0.5')} /></span>
    </button>
  );
}
function Seg({ label, value, options, set }: { label: string; value: string; options: [string, string][]; set: (v: string) => void }) {
  return (
    <div className="py-2">
      <p className="mb-1.5 text-[12px] font-semibold uppercase tracking-wider opacity-60">{label}</p>
      <div className="flex gap-1 rounded-2xl bg-white/5 p-1">
        {options.map(([v, l]) => <button key={v} onClick={() => set(v)} className={cn('h-9 flex-1 rounded-xl text-[13px] font-bold', value === v ? 'bg-white text-black' : 'opacity-80')}>{l}</button>)}
      </div>
    </div>
  );
}
function LutChip({ name, tone, on, onClick, onRemove }: { name: string; tone: string; on: boolean; onClick: () => void; onRemove?: () => void }) {
  return (
    <div className="relative">
      <button onClick={onClick} className={cn('flex h-[74px] w-full flex-col justify-end overflow-hidden rounded-2xl p-2 text-left', on && 'ring-2 ring-[#FFD60A]')} style={{ background: tone }}>
        <span className="rounded-md bg-black/55 px-1.5 py-0.5 text-[11px] font-bold leading-tight">{name}</span>
      </button>
      {onRemove && <button onClick={onRemove} className="absolute right-1 top-1 rounded-full bg-black/70 p-1" aria-label="Remover"><X className="h-3 w-3" /></button>}
    </div>
  );
}
function Histogram({ h }: { h: { hist: number[]; over: number; under: number } | null }) {
  const path = useMemo(() => {
    if (!h?.hist?.length) return '';
    const max = Math.max(1, ...h.hist.slice(1, -1));
    const w = 120 / (h.hist.length - 1);
    return 'M0,48 ' + h.hist.map((v, i) => `L${(i * w).toFixed(1)},${(48 - Math.min(48, (v / max) * 46)).toFixed(1)}`).join(' ') + ' L120,48 Z';
  }, [h]);
  return (
    <div className="relative h-[52px] w-[124px] overflow-hidden rounded-lg bg-black/45 p-0.5 backdrop-blur">
      <svg viewBox="0 0 120 48" className="h-full w-full" preserveAspectRatio="none"><path d={path} fill="rgba(255,255,255,.75)" /></svg>
      {h && h.over > 2 && <span className="absolute right-1 top-0.5 text-[8.5px] font-bold text-[#ff453a]">▲{Math.round(h.over)}%</span>}
      {h && h.under > 4 && <span className="absolute left-1 top-0.5 text-[8.5px] font-bold text-[#64d2ff]">▼{Math.round(h.under)}%</span>}
    </div>
  );
}
function AudioMeter({ level }: { level: number }) {
  const db = level > 0 ? 20 * Math.log10(level) : -60;
  const pct = Math.max(0, Math.min(1, (db + 60) / 60));
  return (
    <div className="flex h-[52px] items-end gap-1 rounded-lg bg-black/45 px-2 py-1 backdrop-blur">
      {[0, 1].map((k) => (
        <div key={k} className="relative h-full w-1.5 overflow-hidden rounded-full bg-white/15">
          <div className="absolute inset-x-0 bottom-0 rounded-full transition-[height] duration-100" style={{ height: `${pct * 100}%`, background: pct > 0.92 ? '#ff453a' : pct > 0.75 ? '#ffd60a' : '#30d158' }} />
        </div>
      ))}
      <span className="ml-0.5 self-center text-[9px] font-bold opacity-70">{db <= -59 ? '-∞' : Math.round(db)}</span>
    </div>
  );
}
function Guide({ kind, land }: { kind: Prefs['guide']; land: boolean }) {
  const r = kind === '239' ? 2.39 : kind === '185' ? 1.85 : kind === '45' ? 0.8 : 0.5625;
  // proporção do recorte relativa ao quadro (no sentido da tela em pé)
  const rr = land ? 1 / r : r; // deitado, a largura visual vira altura
  const fw = 1, fh = 1 / (9 / 16);
  let w = fw, h = fw / rr;
  if (h > fh) { h = fh; w = fh * rr; }
  return (
    <div className="pointer-events-none absolute inset-x-0 top-1/2 aspect-[9/16] w-full -translate-y-1/2">
      <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 border border-white/80" style={{ width: `${(w / fw) * 100}%`, height: `${(h / fh) * 100}%`, boxShadow: '0 0 0 2000px rgba(0,0,0,.35)' }} />
    </div>
  );
}

/** Escurece o que fica fora do vídeo: a prévia mostra o quadro inteiro (9:16 em pé). */
function RecArea({ aspect, land }: { aspect: Prefs['aspect']; land: boolean }) {
  const wantV = aspect === 'v' || (aspect === 'auto' && !land);
  const full = wantV !== land;
  if (full) return null;
  return (
    <div className="pointer-events-none absolute inset-x-0 top-1/2 aspect-[9/16] w-full -translate-y-1/2">
      <div className="absolute inset-x-0 top-1/2 aspect-[16/9] w-full -translate-y-1/2 border-y border-white/70" style={{ boxShadow: '0 0 0 2000px rgba(0,0,0,.55)' }} />
    </div>
  );
}

/* régua de ajuste */
function Dial({ param, p, caps, update }: { param: Param; p: Prefs; caps: CamCaps; update: (o: Partial<Prefs>) => void }) {
  const isoList = ISOS.filter((x) => (caps.isoMin ?? 50) <= x && x <= (caps.isoMax ?? 6400));
  const shList = SHUTTERS.filter((x) => x >= p.fps && (!caps.expMin || 1e9 / x >= caps.expMin));
  const cfg: { title: string; auto?: boolean; setAuto?: () => void; min: number; max: number; step: number; value: number; set: (v: number) => void; fmt: (v: number) => string; marks?: string[] } = (() => {
    switch (param) {
      case 'iso': return { title: 'ISO', auto: !p.manualExp, setAuto: () => update({ manualExp: !p.manualExp }), min: 0, max: Math.max(0, isoList.length - 1), step: 1, value: Math.max(0, isoList.indexOf(p.iso) >= 0 ? isoList.indexOf(p.iso) : isoList.findIndex((x) => x >= p.iso)), set: (i) => update({ iso: isoList[i] ?? p.iso, manualExp: true }), fmt: (i) => String(isoList[i] ?? p.iso) };
      case 'shutter': return { title: 'Obturador', auto: !p.manualExp, setAuto: () => update({ manualExp: !p.manualExp }), min: 0, max: Math.max(0, shList.length - 1), step: 1, value: Math.max(0, shList.indexOf(p.shutter) >= 0 ? shList.indexOf(p.shutter) : shList.findIndex((x) => x >= p.shutter)), set: (i) => update({ shutter: shList[i] ?? p.shutter, manualExp: true }), fmt: (i) => `1/${shList[i] ?? p.shutter} · ${Math.round((360 * p.fps) / (shList[i] ?? p.shutter))}°` };
      case 'wb': return { title: 'Balanço de branco', auto: !p.manualWb, setAuto: () => update({ manualWb: !p.manualWb }), min: 2500, max: 10000, step: 100, value: p.kelvin, set: (v) => update({ kelvin: v, manualWb: true }), fmt: (v) => `${v}K`, marks: ['💡 3200', '☀️ 5600', '☁️ 6500', '⛱ 7500'] };
      case 'tint': return { title: 'Tint', auto: !p.manualWb, setAuto: () => update({ manualWb: !p.manualWb }), min: -50, max: 50, step: 1, value: p.tint, set: (v) => update({ tint: v, manualWb: true }), fmt: (v) => (v > 0 ? `+${v} magenta` : v < 0 ? `${v} verde` : '0') };
      case 'focus': return { title: 'Foco manual', auto: !p.manualFocus, setAuto: () => update({ manualFocus: !p.manualFocus }), min: 0, max: 100, step: 1, value: Math.round(p.focus * 100), set: (v) => update({ focus: v / 100, manualFocus: true }), fmt: (v) => (v <= 1 ? '∞ infinito' : v >= 99 ? 'mais perto' : `${v}%`) };
      case 'ev': return { title: 'Compensação de exposição', min: caps.evMin ?? -12, max: caps.evMax ?? 12, step: 1, value: p.ev, set: (v) => update({ ev: v }), fmt: (v) => (v > 0 ? `+${v}` : String(v)) };
      default: return { title: 'Zoom', min: Math.round((caps.zoomMin ?? 1) * 10), max: Math.round(Math.min(caps.zoomMax ?? 8, 20) * 10), step: 1, value: Math.round(p.zoom * 10), set: (v) => update({ zoom: v / 10 }), fmt: (v) => `${(v / 10).toFixed(1)}×` };
    }
  })();
  const unsupported = (param === 'iso' || param === 'shutter') && caps.manualSensor === false
    || (param === 'focus' && caps.manualFocus === false);
  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 12 }} className="absolute inset-x-3 rounded-2xl bg-black/70 px-4 py-3 backdrop-blur-xl" style={{ bottom: 'calc(env(safe-area-inset-bottom) + 200px)' }}>
      <div className="flex items-center justify-between">
        <p className="text-[12px] font-bold uppercase tracking-wider opacity-70">{cfg.title}</p>
        <p className="text-[17px] font-bold text-[#FFD60A]">{cfg.fmt(cfg.value)}</p>
        {cfg.setAuto ? (
          <button onClick={cfg.setAuto} className={cn('flex items-center gap-1 rounded-full px-2.5 py-1 text-[12px] font-bold', cfg.auto ? 'bg-[#FFD60A] text-black' : 'bg-white/15')}>{cfg.auto ? <Unlock className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}{cfg.auto ? 'Auto' : 'Manual'}</button>
        ) : <span className="w-14" />}
      </div>
      {unsupported ? (
        <p className="mt-2 text-[12.5px] opacity-70">Este aparelho não libera esse ajuste manual — a câmera segue no automático.</p>
      ) : (
        <>
          <input type="range" min={cfg.min} max={cfg.max} step={cfg.step} value={cfg.value} onChange={(e) => { cfg.set(Number(e.target.value)); haptic('light'); }} className="cam-range mt-3 w-full accent-[#FFD60A]" />
          {cfg.marks && <div className="mt-1 flex justify-between text-[10.5px] opacity-60">{cfg.marks.map((m) => <span key={m}>{m}</span>)}</div>}
        </>
      )}
      {param === 'wb' && (
        <div className="mt-2 flex gap-1.5">{[3200, 4300, 5600, 6500, 7500].map((k) => <button key={k} onClick={() => update({ kelvin: k, manualWb: true })} className={cn('flex-1 rounded-lg py-1 text-[11.5px] font-bold', p.manualWb && p.kelvin === k ? 'bg-white text-black' : 'bg-white/10')}>{k}</button>)}</div>
      )}
      {param === 'focus' && <p className="mt-1 text-[10.5px] opacity-55">Dica: ligue o focus peaking em Ferramentas para ver o que está nítido.</p>}
    </motion.div>
  );
}

