'use client';
/* Terra Morta — criação de personagem: aparência, profissão e traços. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { BOTTOMS, CLOTHES, DEFAULT_LOOK, HAIR_STYLES, HAIRS, PROFS, SHOES, SKINS, TOPS, TRAITS, type Look } from '@/lib/zed/data';
import { Preview3D } from './r3d/Preview3D';
import { cn } from '@/lib/utils';
import { Renderer } from './render';

export interface CharSpec { name: string; look: Look; prof: string; traits: string[] }

export function Preview({ look, size = 180, weapon }: { look: Look; size?: number; weapon?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const r = useMemo(() => (typeof document !== 'undefined' ? new Renderer(null as never) : null), []);
  useEffect(() => {
    let raf = 0; const t0 = performance.now();
    const loop = () => {
      const c = ref.current; if (!c || !r) return;
      const g = c.getContext('2d')!; const dpr = Math.min(2, window.devicePixelRatio || 1);
      if (c.width !== size * dpr) { c.width = size * dpr; c.height = size * dpr; }
      g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, size, size);
      const bg = g.createRadialGradient(size / 2, size / 2, 10, size / 2, size / 2, size / 2); bg.addColorStop(0, '#3a3f35'); bg.addColorStop(1, '#141612'); g.fillStyle = bg; g.fillRect(0, 0, size, size);
      g.save(); g.translate(size / 2, size / 2); g.scale(size / 60, size / 60);
      const t = (performance.now() - t0) / 1000;
      r.human(g, 0, 0, -Math.PI / 2 + Math.sin(t * 0.8) * 0.5, look, { t, moving: true, weapon });
      g.restore();
      raf = requestAnimationFrame(loop);
    };
    loop();
    return () => cancelAnimationFrame(raf);
  }, [look, size, r, weapon]);
  return <canvas ref={ref} style={{ width: size, height: size }} className="rounded-3xl" />;
}

export function Creator({ initial, onDone, onCancel }: { initial?: Partial<CharSpec>; onDone: (c: CharSpec) => void; onCancel?: () => void }) {
  const [name, setName] = useState(initial?.name ?? '');
  const [look, setLook] = useState<Look>(initial?.look ?? DEFAULT_LOOK);
  const FIG_M: [string, string][] = [['casual_m', 'Casual'], ['executivo', 'Executivo'], ['operario', 'Operário'], ['soldado', 'Soldado'], ['alan', 'Alan'], ['classico', 'Personalizado']];
  const FIG_F: [string, string][] = [['casual_f', 'Casual'], ['executiva', 'Executiva'], ['medica', 'Médica'], ['corredora', 'Corredora'], ['classico', 'Personalizado']];
  const [prof, setProf] = useState(initial?.prof ?? 'policial');
  const [traits, setTraits] = useState<string[]>(initial?.traits ?? []);
  const set = (o: Partial<Look>) => setLook((l) => ({ ...l, ...o }));
  const budget = prof === 'desempregado' ? 8 : 0;
  const spent = traits.reduce((s, id) => s + (TRAITS.find((t) => t.id === id)?.cost ?? 0), 0);
  const left = budget - spent;
  const toggle = (id: string) => setTraits((ts) => (ts.includes(id) ? ts.filter((x) => x !== id) : [...ts, id]));
  const Sw = ({ c, on, onClick }: { c: string; on: boolean; onClick: () => void }) => <button onClick={onClick} className={cn('h-8 w-8 rounded-full ring-2 ring-offset-2 ring-offset-[#111]', on ? 'ring-amber-400' : 'ring-transparent')} style={{ background: c }} />;
  const H = ({ children }: { children: React.ReactNode }) => <p className="mb-2 mt-5 text-[11.5px] font-bold uppercase tracking-[0.18em] text-white/45">{children}</p>;
  return (
    <div className="mx-auto max-w-xl pb-10 text-white">
      <div className="flex flex-col items-center gap-3 sm:flex-row sm:items-start">
        <Preview3D look={look} fallback={<Preview look={look} />} />
        <div className="w-full flex-1">
          <H>Nome</H>
          <input value={name} onChange={(e) => setName(e.target.value.slice(0, 18))} placeholder="Como seu sobrevivente se chama?" className="w-full rounded-2xl bg-white/10 px-4 py-3 text-[16px] outline-none placeholder:text-white/35" />
          <H>Corpo</H>
          <div className="flex gap-2">{(['m', 'f'] as const).map((b) => <button key={b} onClick={() => set({ body: b, beard: b === 'm' ? look.beard : false, skin3d: undefined })} className={cn('flex-1 rounded-full py-2 text-[14px] font-semibold', look.body === b ? 'bg-amber-500 text-black' : 'bg-white/10')}>{b === 'm' ? 'Masculino' : 'Feminino'}</button>)}</div>
        </div>
      </div>
      <H>Personagem</H>
      <div className="flex flex-wrap gap-1.5">{(look.body === 'f' ? FIG_F : FIG_M).map(([k, l]) => <button key={k} onClick={() => set({ skin3d: k })} className={cn('rounded-full px-3 py-1.5 text-[13px] font-semibold', (look.skin3d ?? (look.body === 'f' ? 'casual_f' : 'casual_m')) === k ? 'bg-amber-500 text-black' : 'bg-white/10')}>{l}</button>)}</div>
      {look.skin3d === 'classico' && <>
      <H>Pele</H>
      <div className="flex flex-wrap gap-3">{SKINS.map((c, i) => <Sw key={c} c={c} on={look.skin === i} onClick={() => set({ skin: i })} />)}</div>
      <H>Cabelo</H>
      <div className="flex flex-wrap gap-1.5">{HAIR_STYLES.map((s) => <button key={s} onClick={() => set({ hairStyle: s })} className={cn('rounded-full px-3 py-1.5 text-[13px] font-semibold capitalize', look.hairStyle === s ? 'bg-amber-500 text-black' : 'bg-white/10')}>{s}</button>)}</div>
      <div className="mt-3 flex flex-wrap gap-3">{HAIRS.map((c, i) => <Sw key={c} c={c} on={look.hair === i} onClick={() => set({ hair: i })} />)}</div>
      {look.body === 'm' && <button onClick={() => set({ beard: !look.beard })} className={cn('mt-3 rounded-full px-4 py-1.5 text-[13px] font-semibold', look.beard ? 'bg-amber-500 text-black' : 'bg-white/10')}>Barba {look.beard ? '✓' : ''}</button>}
      <H>Camisa</H>
      <div className="flex flex-wrap gap-3">{CLOTHES.map((c) => <Sw key={c} c={c} on={look.shirt === c} onClick={() => set({ shirt: c })} />)}</div>
      <div className="mt-3 flex flex-wrap gap-1.5">{TOPS.map(([k, l]) => <button key={k} onClick={() => set({ top: k })} className={cn('rounded-full px-3 py-1.5 text-[13px] font-semibold', (look.top ?? 'camiseta') === k ? 'bg-amber-500 text-black' : 'bg-white/10')}>{l}</button>)}</div>
      <H>Calça</H>
      <div className="flex flex-wrap gap-3">{CLOTHES.map((c) => <Sw key={c} c={c} on={look.pants === c} onClick={() => set({ pants: c })} />)}</div>
      <div className="mt-3 flex flex-wrap gap-1.5">{BOTTOMS.map(([k, l]) => <button key={k} onClick={() => set({ bottom: k })} className={cn('rounded-full px-3 py-1.5 text-[13px] font-semibold', (look.bottom ?? 'calca') === k ? 'bg-amber-500 text-black' : 'bg-white/10')}>{l}</button>)}</div>
      <H>Calçado</H>
      <div className="flex flex-wrap gap-3">{SHOES.map((c) => <Sw key={c} c={c} on={(look.shoes ?? SHOES[0]) === c} onClick={() => set({ shoes: c })} />)}</div>
      </>}
      <H>Profissão antes do fim do mundo</H>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {PROFS.map((p) => (
          <button key={p.id} onClick={() => { setProf(p.id); if (p.id !== 'desempregado') setTraits((ts) => ts.filter((x) => (TRAITS.find((t) => t.id === x)?.cost ?? 0) < 0)); }} className={cn('rounded-2xl p-3 text-left', prof === p.id ? 'bg-amber-500 text-black' : 'bg-white/[0.07]')}>
            <p className="text-[22px]">{p.emoji}</p><p className="text-[13.5px] font-bold leading-tight">{p.name}</p><p className={cn('text-[11px] leading-snug', prof === p.id ? 'text-black/70' : 'text-white/50')}>{p.desc}</p>
          </button>
        ))}
      </div>
      <H>Traços · pontos: <span className={left < 0 ? 'text-red-400' : 'text-amber-300'}>{left}</span></H>
      <p className="-mt-1 mb-2 text-[12px] text-white/45">Traços bons custam pontos; traços ruins dão pontos.</p>
      <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
        {TRAITS.map((t) => (
          <button key={t.id} onClick={() => toggle(t.id)} className={cn('flex items-center gap-2 rounded-2xl px-3 py-2 text-left', traits.includes(t.id) ? (t.cost > 0 ? 'bg-emerald-600/80' : 'bg-red-700/80') : 'bg-white/[0.06]')}>
            <span className="min-w-0 flex-1"><span className="block text-[13.5px] font-semibold">{t.name}</span><span className="block text-[11px] text-white/55">{t.desc}</span></span>
            <span className={cn('rounded-full px-2 py-0.5 text-[11px] font-bold', t.cost > 0 ? 'bg-emerald-400/20 text-emerald-200' : 'bg-red-400/20 text-red-200')}>{t.cost > 0 ? `-${t.cost}` : `+${-t.cost}`}</span>
          </button>
        ))}
      </div>
      <div className="mt-6 flex gap-2">
        {onCancel && <button onClick={onCancel} className="rounded-full bg-white/10 px-5 py-3.5 text-[15px] font-semibold">Voltar</button>}
        <button disabled={!name.trim() || left < 0} onClick={() => onDone({ name: name.trim(), look, prof, traits })} className="flex-1 rounded-full bg-amber-500 py-3.5 text-[16px] font-black uppercase tracking-wider text-black disabled:opacity-40">Sobreviver</button>
      </div>
    </div>
  );
}
