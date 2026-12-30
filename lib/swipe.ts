'use client';
/* Arrastar para baixo para fechar, com eventos de ponteiro simples.
   O "drag" do framer-motion mede a página inteira a cada atualização da tela, o que deixava tudo mais lento. */
import { useRef } from 'react';

export function useSwipeDown(onDone: () => void, { threshold = 120, elastic = 0.5 }: { threshold?: number; elastic?: number } = {}) {
  const ref = useRef<HTMLDivElement | null>(null);
  const st = useRef<{ y0: number; id: number; dy: number } | null>(null);
  const set = (dy: number, anim: boolean) => {
    const el = ref.current;
    if (!el) return;
    el.style.transition = anim ? 'transform 0.3s cubic-bezier(0.32,1.2,0.5,1)' : 'none';
    el.style.transform = dy > 0 ? `translate3d(0, ${dy}px, 0)` : '';
  };
  return {
    ref,
    handlers: {
      onPointerDown: (e: React.PointerEvent) => {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        st.current = { y0: e.clientY, id: e.pointerId, dy: 0 };
      },
      onPointerMove: (e: React.PointerEvent) => {
        const s = st.current;
        if (!s || s.id !== e.pointerId) return;
        const raw = e.clientY - s.y0;
        if (raw > 8 && s.dy === 0) { try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); } catch { /* noop */ } }
        s.dy = Math.max(0, raw);
        if (s.dy > 0) set(s.dy * elastic, false);
      },
      onPointerUp: (e: React.PointerEvent) => {
        const s = st.current;
        st.current = null;
        if (!s || s.id !== e.pointerId) return;
        if (s.dy > threshold) { onDone(); return; }
        set(0, true);
      },
      onPointerCancel: () => { st.current = null; set(0, true); },
    },
  };
}
