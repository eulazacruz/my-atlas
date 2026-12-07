'use client';
import { useEffect, useState } from 'react';
import { ZED_URL } from './r3d/assets';
import { ICON_COLS, ICON_IDS, ICON_INDEX } from '@/lib/zed/icons';

/* Ícones dos itens: um atlas renderizado em 3D (icons.webp), guardado no cache do jogo para funcionar offline. */
let atlas: string | null = null; let loading: Promise<string | null> | null = null; const subs = new Set<(u: string | null) => void>();
function loadAtlas() {
  if (!loading) loading = (async () => {
    const url = ZED_URL + 'icons.webp?v=1';
    try {
      let res: Response | undefined;
      try { const c = await caches.open('vivalo-zed-v3'); res = await c.match(url); if (!res) { const r = await fetch(url); if (r.ok) { await c.put(url, r.clone()); res = r; } } } catch { res = await fetch(url); }
      if (!res || !res.ok) return null;
      atlas = URL.createObjectURL(await res.blob()); return atlas;
    } catch { return null; }
  })().then((u) => { subs.forEach((f) => f(u)); return u; });
  return loading;
}
const ROWS = Math.ceil(ICON_IDS.length / ICON_COLS);

export function ItemIcon({ id, size = 32, fallback, className }: { id: string; size?: number; fallback?: string; className?: string }) {
  const [url, setUrl] = useState<string | null>(atlas);
  useEffect(() => { if (atlas) return; subs.add(setUrl); void loadAtlas(); return () => { subs.delete(setUrl); }; }, []);
  const i = ICON_INDEX[id];
  if (!url || i === undefined) return <span className={className} style={{ fontSize: size * 0.62, lineHeight: 1 }}>{fallback ?? '❔'}</span>;
  return <span aria-hidden className={className} style={{ display: 'inline-block', width: size, height: size, flex: 'none', backgroundImage: `url(${url})`, backgroundSize: `${ICON_COLS * size}px ${ROWS * size}px`, backgroundPosition: `-${(i % ICON_COLS) * size}px -${Math.floor(i / ICON_COLS) * size}px`, verticalAlign: 'middle' }} />;
}
