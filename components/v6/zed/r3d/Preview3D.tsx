'use client';
/* Terra Morta — prévia 3D do personagem na criação (gira devagar). Mostra a prévia 2D enquanto baixa os modelos. */
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import type { Look } from '@/lib/zed/data';
import { Actor } from './actor';
import { loadZedAssets, type ZAssets } from './assets';

export function Preview3D({ look, size = 220, weapon, fallback }: { look: Look; size?: number; weapon?: string; fallback: React.ReactNode }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [A, setA] = useState<ZAssets | null>(null);
  const [p, setP] = useState(0);
  const st = useRef<{ r: THREE.WebGLRenderer; s: THREE.Scene; c: THREE.PerspectiveCamera; a: Actor | null; sex: string } | null>(null);
  const lookRef = useRef(look); lookRef.current = look;
  useEffect(() => { let on = true; loadZedAssets((x) => on && setP(x)).then((a) => on && setA(a)).catch(() => {}); return () => { on = false; }; }, []);
  useEffect(() => {
    if (!A || !ref.current) return;
    const r = new THREE.WebGLRenderer({ canvas: ref.current, antialias: true, alpha: true }); r.setPixelRatio(Math.min(2, window.devicePixelRatio || 1)); r.setSize(size, size * 1.25, false);
    r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.ACESFilmicToneMapping;
    const s = new THREE.Scene(); s.add(new THREE.HemisphereLight(0xdde4ff, 0x40382c, 1.3)); const d = new THREE.DirectionalLight(0xfff2dd, 2.6); d.position.set(2, 4, 5); s.add(d); const b = new THREE.DirectionalLight(0x9fb4ff, 1.2); b.position.set(-3, 2, -3); s.add(b);
    const c = new THREE.PerspectiveCamera(26, 1 / 1.25, 0.1, 50); c.position.set(0, 1.15, 4.6); c.lookAt(0, 0.95, 0);
    st.current = { r, s, c, a: null, sex: '' };
    let raf = 0, last = performance.now(), ang = 0.4;
    const loop = () => {
      const now = performance.now(); const dt = Math.min(0.05, (now - last) / 1000); last = now;
      const S = st.current!; const lk = lookRef.current;
      if (!S.a || S.sex !== lk.body) { S.a?.dispose(); S.a = new Actor(A, lk.body); S.sex = lk.body; S.s.add(S.a.root); }
      S.a.setLook(lk); S.a.setWeapon(weapon ?? null);
      ang += dt * 0.5;
      S.a.update(dt, { x: 0, y: 0, dir: Math.PI / 2, speed: 0 }, null); S.a.root.rotation.y = Math.sin(ang) * 0.8;
      r.render(s, c); raf = requestAnimationFrame(loop);
    };
    loop();
    return () => { cancelAnimationFrame(raf); st.current?.a?.dispose(); r.dispose(); st.current = null; };
  }, [A, size, weapon]);
  if (!A) return <div className="relative">{fallback}<div className="absolute inset-x-6 bottom-3 h-1 overflow-hidden rounded-full bg-white/10"><div className="h-full bg-amber-500" style={{ width: `${Math.round(p * 100)}%` }} /></div></div>;
  return <canvas ref={ref} style={{ width: size, height: size * 1.25 }} className="rounded-3xl bg-[radial-gradient(circle_at_50%_40%,#3a3f35,#141612)]" />;
}
