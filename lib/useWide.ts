'use client';
import { useEffect, useState } from 'react';

/** tela larga: tablet, ou celular deitado (mesma regra do `wide:` do Tailwind) */
export const WIDE_QUERY = '(min-width: 1000px), (orientation: landscape) and (min-width: 700px)';
export function useWide() {
  const [w, setW] = useState(() => typeof window !== 'undefined' && window.matchMedia(WIDE_QUERY).matches);
  useEffect(() => { const m = window.matchMedia(WIDE_QUERY); const on = () => setW(m.matches); on(); m.addEventListener('change', on); return () => m.removeEventListener('change', on); }, []);
  return w;
}
