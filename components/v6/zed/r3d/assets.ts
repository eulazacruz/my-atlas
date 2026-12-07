/* Terra Morta 3D — carrega e guarda os modelos (personagens, cidade, árvores, armas), animações e texturas.
   Tudo fica no site do Vivalo (pasta zed/) e é guardado no Cache Storage depois do primeiro download. */
import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { SITE } from '@/lib/version';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

export const ZED_URL = process.env.NEXT_PUBLIC_ZED_URL || `${SITE}zed/`;
const CACHE = 'vivalo-zed-v3';

async function fetchBuf(path: string, onBytes?: (n: number) => void): Promise<ArrayBuffer> {
  const url = ZED_URL + path;
  let c: Cache | null = null;
  try { c = await caches.open(CACHE); const hit = await c.match(url); if (hit) { const b = await hit.arrayBuffer(); onBytes?.(b.byteLength); return b; } } catch { /* sem Cache Storage */ }
  const r = await fetch(url);
  if (!r.ok) throw new Error(`Não consegui baixar ${path} (${r.status})`);
  const b = await r.arrayBuffer(); onBytes?.(b.byteLength);
  try { await c?.put(url, new Response(b.slice(0), { headers: { 'content-type': r.headers.get('content-type') ?? 'application/octet-stream' } })); } catch { /* cheio */ }
  return b;
}

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
async function glb(path: string, onBytes?: (n: number) => void): Promise<GLTF> { const b = await fetchBuf(path, onBytes); return loader.parseAsync(b, ''); }

async function tex(path: string, color = true, onBytes?: (n: number) => void): Promise<THREE.Texture> {
  const b = await fetchBuf(`tex/${path}.webp`, onBytes);
  const bmp = await createImageBitmap(new Blob([b], { type: 'image/webp' }), { imageOrientation: 'flipY' });
  const t = new THREE.Texture(bmp as unknown as HTMLImageElement);
  t.flipY = false; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; t.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.needsUpdate = true;
  return t;
}

/* ── animações (retargeting feito offline para o esqueleto dos personagens) ── */
interface AnimFile { fps: number; bones: string[]; clips: { name: string; fps: number; n: number; dur: number; q: string; p: string; ps: number }[] }
const dec = (b: string) => { const bin = atob(b); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return new Int16Array(u.buffer); };
function buildClips(A: AnimFile) {
  const out: Record<string, THREE.AnimationClip> = {};
  const nb = A.bones.length;
  for (const c of A.clips) {
    const Q = dec(c.q), P = dec(c.p); const times = new Float32Array(c.n); for (let i = 0; i < c.n; i++) times[i] = i / c.fps;
    const tracks: THREE.KeyframeTrack[] = [];
    A.bones.forEach((b, i) => { const v = new Float32Array(c.n * 4); for (let f = 0; f < c.n; f++) for (let k = 0; k < 4; k++) v[f * 4 + k] = Q[(f * nb + i) * 4 + k] / 32767; tracks.push(new THREE.QuaternionKeyframeTrack(`${b}.quaternion`, times, v)); });
    const pv = new Float32Array(c.n * 3); for (let i = 0; i < pv.length; i++) pv[i] = (P[i] / 32767) * c.ps;
    tracks.push(new THREE.VectorKeyframeTrack('pelvis.position', times, pv));
    out[c.name] = new THREE.AnimationClip(c.name, c.dur, tracks);
  }
  return out;
}

/* ── texturas desenhadas na hora (grama, madeira, carpete…) ── */
function canvasTex(size: number, draw: (g: CanvasRenderingContext2D, s: number) => void, color = true) {
  const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d')!; draw(g, size);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; if (color) t.colorSpace = THREE.SRGBColorSpace; return t;
}
let seed = 1; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
function speckle(g: CanvasRenderingContext2D, s: number, base: string, cols: string[], n: number, r0: number, r1: number) {
  g.fillStyle = base; g.fillRect(0, 0, s, s);
  for (let i = 0; i < n; i++) { g.fillStyle = cols[Math.floor(rnd() * cols.length)]; const r = r0 + rnd() * (r1 - r0); const x = rnd() * s, y = rnd() * s; for (const [dx, dy] of [[0, 0], [s, 0], [-s, 0], [0, s], [0, -s]]) { g.beginPath(); g.ellipse(x + dx, y + dy, r, r * (0.4 + rnd() * 0.6), rnd() * 3, 0, Math.PI * 2); g.fill(); } }
}
function makeProcTex() {
  seed = 7;
  const grass = canvasTex(256, (g, s) => {
    speckle(g, s, '#4a5234', ['#3f4a2c', '#565c3a', '#5f5a3c', '#3a4228', '#6a6444'], 1600, 1, 4);
    g.globalAlpha = 0.5; for (let i = 0; i < 900; i++) { g.strokeStyle = rnd() < 0.5 ? '#2f3a22' : '#727047'; g.lineWidth = 1; const x = rnd() * s, y = rnd() * s; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rnd() - 0.5) * 3, y - 3 - rnd() * 4); g.stroke(); } g.globalAlpha = 1;
  });
  const dirt = canvasTex(256, (g, s) => speckle(g, s, '#5e4d39', ['#4f3f2e', '#6d5a43', '#56452f', '#7a6650', '#3f3226'], 1400, 1, 5));
  const sand = canvasTex(256, (g, s) => speckle(g, s, '#8a7a5c', ['#7a6b4f', '#998a6a', '#6f6249', '#a09276'], 1500, 0.8, 3));
  const field = canvasTex(256, (g, s) => { speckle(g, s, '#4b3a29', ['#3f3022', '#5a4733', '#45352a'], 1200, 1, 4); g.fillStyle = 'rgba(0,0,0,0.25)'; for (let y = 0; y < s; y += 32) g.fillRect(0, y + 10, s, 9); });
  const wood = canvasTex(256, (g, s) => {
    const h = s / 8;
    for (let r = 0; r < 8; r++) { let x = -rnd() * 200; while (x < s) { const L = 90 + rnd() * 120; const b = 70 + rnd() * 30; g.fillStyle = `rgb(${b + 30},${b * 0.72 + 8},${b * 0.48})`; g.fillRect(x, r * h, L, h); g.globalAlpha = 0.18; for (let k = 0; k < 6; k++) { g.fillStyle = rnd() < 0.5 ? '#000' : '#fff'; g.fillRect(x, r * h + rnd() * h, L, 1); } g.globalAlpha = 1; g.fillStyle = 'rgba(0,0,0,0.45)'; g.fillRect(x, r * h, 2, h); x += L; } g.fillStyle = 'rgba(0,0,0,0.5)'; g.fillRect(0, r * h + h - 2, s, 2); }
  });
  const carpet = canvasTex(256, (g, s) => speckle(g, s, '#5a4650', ['#4e3c46', '#64505a', '#55424c'], 3000, 0.6, 1.6));
  const plaster = canvasTex(256, (g, s) => speckle(g, s, '#bdb5a6', ['#b3ab9c', '#c6bfb1', '#a99f8f', '#cfc8bb'], 1800, 1, 6));
  const planks = canvasTex(256, (g, s) => { for (let r = 0; r < 4; r++) { const b = 85 + rnd() * 30; g.fillStyle = `rgb(${b + 25},${b * 0.75},${b * 0.5})`; g.fillRect(0, r * 64, s, 62); g.fillStyle = 'rgba(0,0,0,0.5)'; g.fillRect(0, r * 64 + 62, s, 2); g.globalAlpha = 0.2; for (let k = 0; k < 10; k++) { g.fillStyle = '#000'; g.fillRect(0, r * 64 + rnd() * 62, s, 1); } g.globalAlpha = 1; g.fillStyle = '#333'; g.beginPath(); g.arc(20, r * 64 + 31, 3, 0, 7); g.arc(s - 20, r * 64 + 31, 3, 0, 7); g.fill(); } });
  const splat = canvasTex(128, (g) => {
    g.clearRect(0, 0, 128, 128);
    for (let k = 0; k < 3; k++) { g.fillStyle = `rgba(${70 + k * 10},${6},${8},${0.75 - k * 0.15})`; g.beginPath(); for (let a = 0; a < 20; a++) { const ang = (a / 20) * Math.PI * 2, r = 22 + rnd() * 24 - k * 6; g.lineTo(64 + Math.cos(ang) * r, 64 + Math.sin(ang) * r); } g.fill(); }
    for (let d = 0; d < 14; d++) { const ang = rnd() * Math.PI * 2, r = 36 + rnd() * 24; g.fillStyle = 'rgba(80,6,8,0.8)'; g.beginPath(); g.arc(64 + Math.cos(ang) * r, 64 + Math.sin(ang) * r, 1.5 + rnd() * 4, 0, 7); g.fill(); }
  });
  const flame = canvasTex(64, (g) => { const gr = g.createRadialGradient(32, 36, 2, 32, 36, 30); gr.addColorStop(0, 'rgba(255,240,180,1)'); gr.addColorStop(0.35, 'rgba(255,150,40,0.85)'); gr.addColorStop(1, 'rgba(120,20,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); });
  const lines = canvasTex(64, (g) => { g.clearRect(0, 0, 64, 64); g.fillStyle = 'rgba(214,176,58,0.85)'; g.fillRect(29, 6, 6, 38); });
  return { grass, dirt, sand, field, wood, carpet, plaster, planks, splat, flame, lines };
}

/** personagens realistas: chave usada no visual → nó dentro de people.glb */
export const PEOPLE_NODES: Record<string, string> = { executivo: 'p_business-man', casual_m: 'p_casual-man', operario: 'p_construction-worker', soldado: 'p_soldier', executiva: 'p_business-woman', casual_f: 'p_casual-woman', medica: 'p_doctor', corredora: 'p_runner-woman' };
export const PEOPLE_M = ['casual_m', 'executivo', 'operario', 'soldado'], PEOPLE_F = ['casual_f', 'executiva', 'medica', 'corredora'];
export interface ZAssets {
  m: GLTF; f: GLTF; hair: Record<string, GLTF>; clips: Record<string, THREE.AnimationClip>;
  city: GLTF; trees: GLTF; guns: GLTF; ruins: GLTF | null; furn: GLTF | null; cars: GLTF | null; weap: GLTF | null; skins: Record<string, { scene: THREE.Object3D }>;
  t: Record<string, THREE.Texture>;
}
let loading: Promise<ZAssets> | null = null;
export const HAIR_FILES = ['Hair_SimpleParted', 'Hair_Buzzed', 'Hair_BuzzedFemale', 'Hair_Long', 'Hair_Buns', 'Hair_Beard', 'Eyebrows_Female', 'Eyebrows_Regular'];
const TEX = ['brick', 'brick_n', 'concrete', 'concrete_n', 'asphalt', 'marble', 'roof', 'roof_n', 'trim', 'metal', 'decals'];
const TOTAL_BYTES = 27.5e6;

/** Carrega tudo uma vez; onProgress recebe 0..1 */
export function loadZedAssets(onProgress?: (p: number) => void): Promise<ZAssets> {
  if (loading) return loading;
  let got = 0; const add = (n: number) => { got += n; onProgress?.(Math.min(0.99, got / TOTAL_BYTES)); };
  loading = (async () => {
    try { await caches.delete('vivalo-zed-v1'); await caches.delete('vivalo-zed-v2'); } catch { /* */ }
    const [m, f, city, trees, guns, animBuf, ruins] = await Promise.all([glb('m.glb', add), glb('f.glb', add), glb('city.glb', add), glb('trees.glb', add), glb('guns.glb', add), fetchBuf('anims.json', add), glb('ruins.glb', add).catch(() => null)]);
    const [furn, cars, weap] = await Promise.all([glb('furn.glb', add).catch(() => null), glb('cars.glb?v=3', add).catch(() => null), glb('weapons.glb', add).catch(() => null)]);
    const skins: Record<string, { scene: THREE.Object3D }> = {}; for (const [k, f] of [['zf2', 'zf2.glb'], ['alan', 'alan.glb']] as const) { const g = await glb(f, add).catch(() => null); if (g) skins[k] = g; }
    { const ppl = await glb('people.glb', add).catch(() => null); if (ppl) for (const [k, n] of Object.entries(PEOPLE_NODES)) { const o = ppl.scene.getObjectByName(n); if (o) skins[k] = { scene: o }; } }
    const hair: Record<string, GLTF> = {};
    await Promise.all(HAIR_FILES.map(async (h) => { hair[h] = await glb(`${h}.glb`, add); }));
    const tl = await Promise.all(TEX.map((n) => tex(n, !n.endsWith('_n'), add)));
    const t: Record<string, THREE.Texture> = { ...makeProcTex() };
    TEX.forEach((n, i) => (t[n] = tl[i]));
    const clips = buildClips(JSON.parse(new TextDecoder().decode(animBuf)) as AnimFile);
    onProgress?.(1);
    return { m, f, hair, clips, city, trees, guns, t, ruins, furn, cars, weap, skins };
  })();
  loading.catch(() => { loading = null; });
  return loading;
}
