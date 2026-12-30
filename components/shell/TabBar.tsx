'use client';
import { useModules } from '@/lib/modules';

import { motion } from 'framer-motion';
import { BookOpen, CalendarDays, HeartPulse, House, LayoutGrid } from 'lucide-react';
import { useRef, useState } from 'react';
import { useUI, type Tab } from '@/components/providers/UIProvider';
import { useWide } from '@/lib/useWide';
import { cn, vibrate } from '@/lib/utils';

const ITEMS: { id: Tab; label: string; icon: typeof House }[] = [
  { id: 'home', label: 'Hoje', icon: House },
  { id: 'agenda', label: 'Agenda', icon: CalendarDays },
  { id: 'faith', label: 'Fé', icon: BookOpen },
  { id: 'health', label: 'Saúde', icon: HeartPulse },
  { id: 'more', label: 'Mais', icon: LayoutGrid },
];

/* Barra com gesto: arraste o dedo sobre ela e a bolha de vidro acompanha; ao soltar, abre a aba de baixo do dedo. */
export function TabBar() {
  const { tab, navigate } = useUI();
  const mods = useModules();
  const wide = useWide();
  const items = ITEMS.filter((it) => it.id !== 'faith' || mods.faith);
  const box = useRef<HTMLDivElement>(null);
  const btns = useRef<(HTMLButtonElement | null)[]>([]);
  const start = useRef<{ x: number; y: number; id: number } | null>(null);
  const moved = useRef(false);
  const [drag, setDrag] = useState<{ pos: number; idx: number; size: number } | null>(null);
  const activeIdx = items.findIndex((it) => it.id === tab);

  const measure = (cx: number, cy: number) => {
    const b = box.current?.getBoundingClientRect();
    if (!b) return null;
    const rects = btns.current.map((el) => el?.getBoundingClientRect()).filter(Boolean) as DOMRect[];
    if (!rects.length) return null;
    const p = wide ? cy : cx;
    let idx = 0; let best = Infinity;
    rects.forEach((r, i) => { const c = wide ? r.top + r.height / 2 : r.left + r.width / 2; const d = Math.abs(c - p); if (d < best) { best = d; idx = i; } });
    const size = wide ? rects[0].height : rects[0].width;
    const lo = wide ? rects[0].top - b.top : rects[0].left - b.left;
    const hi = wide ? rects[rects.length - 1].bottom - b.top - size : rects[rects.length - 1].right - b.left - size;
    const pos = Math.max(lo, Math.min(hi, p - (wide ? b.top : b.left) - size / 2));
    return { pos, idx, size };
  };

  const onDown = (e: React.PointerEvent) => { start.current = { x: e.clientX, y: e.clientY, id: e.pointerId }; moved.current = false; };
  const onMove = (e: React.PointerEvent) => {
    const s = start.current;
    if (!s || s.id !== e.pointerId) return;
    if (!moved.current) {
      if (Math.hypot(e.clientX - s.x, e.clientY - s.y) < 8) return;
      moved.current = true;
      try { box.current?.setPointerCapture(e.pointerId); } catch { /* noop */ }
    }
    const m = measure(e.clientX, e.clientY);
    if (!m) return;
    setDrag((d) => { if (d && d.idx !== m.idx) vibrate(5); return m; });
  };
  const onUp = (e: React.PointerEvent) => {
    const s = start.current;
    start.current = null;
    if (!s || !moved.current) return;
    const m = measure(e.clientX, e.clientY);
    setDrag(null);
    if (m) { vibrate(8); navigate(items[m.idx].id); }
  };

  return (
    <nav className="fixed inset-x-0 bottom-0 z-30 flex justify-center px-4 pb-[max(0.9rem,env(safe-area-inset-bottom))] wide:inset-y-0 wide:right-auto wide:w-[96px] wide:items-center wide:px-2 wide:pb-0 wide:pl-[max(0.5rem,env(safe-area-inset-left))]">
      <div
        ref={box}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={() => { start.current = null; setDrag(null); }}
        style={{ touchAction: 'none' }}
        className="glass relative flex w-full max-w-md select-none items-center justify-between !rounded-[30px] !bg-white/80 p-1.5 dark:!bg-[#0c0c0c]/75 wide:w-auto wide:flex-col wide:gap-1 wide:py-2"
      >
        {drag && (
          <motion.span
            aria-hidden
            initial={{ scale: 1 }}
            animate={{ scale: 1.14 }}
            transition={{ type: 'spring', stiffness: 600, damping: 30 }}
            className="pointer-events-none absolute z-10 rounded-[24px] border border-white/60 bg-white/25 shadow-[0_8px_28px_rgba(0,0,0,0.18),inset_0_1px_0_rgba(255,255,255,0.7)] backdrop-blur-md dark:border-white/25 dark:bg-white/[0.14]"
            style={wide ? { top: drag.pos, left: 6, width: 70, height: drag.size } : { left: drag.pos, top: 6, width: drag.size, height: 52 }}
          />
        )}
        {/* bolha da aba ativa: desliza só com transform (CSS), sem medir a tela na troca de aba */}
        {!drag && activeIdx >= 0 && (
          <span
            aria-hidden
            className="pointer-events-none absolute z-10 rounded-[24px] bg-black/[0.07] transition-transform duration-[380ms] ease-[cubic-bezier(0.32,1.25,0.5,1)] dark:bg-white/[0.12]"
            style={wide
              ? { left: 6, top: 8, width: 70, height: 62, transform: `translateY(${activeIdx * 66}px)` }
              : { left: 6, top: 6, height: 52, width: `calc((100% - 12px) / ${items.length})`, transform: `translateX(${activeIdx * 100}%)` }}
          />
        )}
        {items.map(({ id, label, icon: Icon }, i) => {
          const active = drag ? drag.idx === i : tab === id;
          return (
            <button
              key={id}
              ref={(el) => { btns.current[i] = el; }}
              onClick={() => {
                if (moved.current) { moved.current = false; return; }
                vibrate(6);
                navigate(id);
              }}
              className={cn('relative z-20 flex h-[52px] flex-1 flex-col items-center justify-center gap-0.5 rounded-[24px] text-[10.5px] font-semibold transition-transform wide:h-[62px] wide:w-[70px] wide:flex-none', active ? '' : 'muted', drag && drag.idx === i && 'scale-110')}
              aria-current={tab === id ? 'page' : undefined}
            >
              <Icon size={21} strokeWidth={active ? 2.3 : 1.8} className="relative" />
              <span className="relative">{label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
