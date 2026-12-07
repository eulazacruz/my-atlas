/* Móveis e objetos internos modelados por código (frente = +Z, comprimento em X, base no chão). */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

const tex = (w: number, h: number, draw: (c: CanvasRenderingContext2D, w: number, h: number) => void) => {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; draw(cv.getContext('2d')!, w, h);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
};
const noise = (c: CanvasRenderingContext2D, w: number, h: number, a: number, n = 1500) => { for (let i = 0; i < n; i++) { c.fillStyle = `rgba(${Math.random() < 0.5 ? '0,0,0' : '255,255,255'},${Math.random() * a})`; c.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 2, 1 + Math.random() * 2); } };
const grain = (base: string) => tex(256, 256, (c, w, h) => { c.fillStyle = base; c.fillRect(0, 0, w, h); for (let i = 0; i < 70; i++) { c.strokeStyle = `rgba(35,18,6,${0.08 + Math.random() * 0.2})`; c.lineWidth = 1 + Math.random() * 2; c.beginPath(); const y = Math.random() * h; c.moveTo(0, y); c.bezierCurveTo(w * 0.3, y + Math.random() * 10 - 5, w * 0.6, y + Math.random() * 10 - 5, w, y + Math.random() * 6 - 3); c.stroke(); } noise(c, w, h, 0.08); });
const grime = (base: string, a = 0.25) => tex(128, 128, (c, w, h) => { c.fillStyle = base; c.fillRect(0, 0, w, h); for (let i = 0; i < 14; i++) { const g = c.createRadialGradient(Math.random() * w, Math.random() * h, 0, Math.random() * w, Math.random() * h, 10 + Math.random() * 30); g.addColorStop(0, `rgba(60,45,25,${a})`); g.addColorStop(1, 'rgba(60,45,25,0)'); c.fillStyle = g; c.fillRect(0, 0, w, h); } noise(c, w, h, 0.1); });

let M: Record<string, THREE.MeshStandardMaterial> | null = null;
function mats() {
  if (M) return M;
  const S = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ roughness: 0.7, ...o });
  M = {
    wood: S({ map: grain('#7a5536'), roughness: 0.75 }), woodL: S({ map: grain('#a07a52'), roughness: 0.7 }), woodD: S({ map: grain('#4e3420'), roughness: 0.7 }),
    white: S({ map: grime('#e8e6e0'), roughness: 0.55 }), porc: S({ map: grime('#f1efe9', 0.18), roughness: 0.18 }), steel: S({ color: 0xb4bbc2, roughness: 0.3, metalness: 0.9 }),
    dark: S({ color: 0x1c1d20, roughness: 0.5 }), screen: S({ color: 0x0a0c0e, roughness: 0.12, metalness: 0.4 }), counter: S({ map: grime('#b9b2a4', 0.2), roughness: 0.4 }),
    metal: S({ map: grime('#7d858c', 0.3), roughness: 0.45, metalness: 0.7 }), green: S({ map: grime('#4b5a46', 0.3), roughness: 0.6, metalness: 0.4 }), red: S({ color: 0xb02020, roughness: 0.5 }),
    fabric: S({ color: 0xd9d4c8, roughness: 0.95 }), blue: S({ color: 0x5f86a8, roughness: 0.9 }), water: S({ color: 0x3a4a3a, roughness: 0.1, metalness: 0.2 }), glass: S({ color: 0x9fb8c4, roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.4 }),
    p1: S({ color: 0xc0392b, roughness: 0.5 }), p2: S({ color: 0x2f6fb0, roughness: 0.5 }), p3: S({ color: 0xe0b030, roughness: 0.5 }), p4: S({ color: 0x3e8a4a, roughness: 0.5 }), p5: S({ color: 0xeeeeee, roughness: 0.5 }), p6: S({ color: 0x8a4a2a, roughness: 0.5 }),
  };
  return M;
}
const G = () => new THREE.Group();
const rb = (g: THREE.Group, m: THREE.Material, w: number, h: number, d: number, x: number, y: number, z: number, r = 0.015) => { const small = Math.max(w, h, d) < 0.3 || Math.min(w, h, d) < 0.03; const o = new THREE.Mesh(small ? new THREE.BoxGeometry(w, h, d) : new RoundedBoxGeometry(w, h, d, 1, Math.min(r, w / 2.1, h / 2.1, d / 2.1)), m); o.position.set(x, y + h / 2, z); g.add(o); return o; };
const cy = (g: THREE.Group, m: THREE.Material, r0: number, r1: number, h: number, x: number, y: number, z: number, seg = 10) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, h, seg), m); o.position.set(x, y + h / 2, z); g.add(o); return o; };
const lathe = (g: THREE.Group, m: THREE.Material, pts: [number, number][], x: number, y: number, z: number, sx = 1, sz = 1) => { const o = new THREE.Mesh(new THREE.LatheGeometry(pts.map(([r, h]) => new THREE.Vector2(r, h)), 16), m); o.position.set(x, y, z); o.scale.set(sx, 1, sz); g.add(o); return o; };
const handle = (g: THREE.Group, x: number, y: number, z: number, vert = true) => rb(g, mats().steel, vert ? 0.02 : 0.12, vert ? 0.12 : 0.02, 0.025, x, y, z, 0.008);

export function buildProps(): Record<string, THREE.Object3D> {
  const m = mats(); const out: Record<string, THREE.Object3D> = {};
  // vaso sanitário
  { const g = G(); lathe(g, m.porc, [[0, 0], [0.13, 0], [0.12, 0.25], [0.19, 0.38], [0.2, 0.42], [0.15, 0.42], [0.1, 0.3], [0, 0.3]], 0, 0, 0.06, 1, 1.25); rb(g, m.porc, 0.42, 0.36, 0.17, 0, 0.42, -0.23, 0.03); rb(g, m.porc, 0.44, 0.04, 0.19, 0, 0.78, -0.23, 0.015); rb(g, m.white, 0.36, 0.025, 0.42, 0, 0.42, 0.07, 0.04); rb(g, m.steel, 0.05, 0.02, 0.02, 0.14, 0.7, -0.13, 0.005); out.p_vaso = g; }
  // pia de banheiro com coluna e espelho
  { const g = G(); cy(g, m.porc, 0.09, 0.12, 0.72, 0, 0, -0.08); rb(g, m.porc, 0.56, 0.14, 0.44, 0, 0.72, -0.02, 0.05); lathe(g, m.steel, [[0, 0], [0.17, 0.0], [0.18, 0.005]], 0, 0.86, -0.02, 1.15, 0.9); cy(g, m.steel, 0.015, 0.015, 0.14, 0, 0.86, -0.2); rb(g, m.steel, 0.025, 0.025, 0.1, 0, 0.98, -0.16, 0.01); rb(g, m.glass, 0.5, 0.6, 0.02, 0, 1.15, -0.29, 0.01); rb(g, m.woodD, 0.54, 0.64, 0.015, 0, 1.13, -0.3, 0.01); out.p_pia_b = g; }
  // pia de cozinha: gabinete + bancada + cuba
  { const g = G(); rb(g, m.white, 0.98, 0.84, 0.58, 0, 0.04, 0); for (const x of [-0.245, 0.245]) { rb(g, m.white, 0.46, 0.74, 0.02, x, 0.09, 0.29, 0.01); handle(g, x + (x < 0 ? 0.18 : -0.18), 0.68, 0.31); } rb(g, m.dark, 0.98, 0.04, 0.58, 0, 0, 0); rb(g, m.counter, 1.0, 0.04, 0.62, 0, 0.88, 0.01, 0.01); rb(g, m.steel, 0.56, 0.012, 0.4, 0, 0.912, 0.02, 0.01); rb(g, m.dark, 0.5, 0.01, 0.34, 0, 0.92, 0.02, 0.01); cy(g, m.steel, 0.018, 0.018, 0.28, 0, 0.92, -0.23); rb(g, m.steel, 0.03, 0.03, 0.2, 0, 1.17, -0.15, 0.012); out.p_pia = g; }
  // armário de cozinha (baixo + aéreo)
  { const g = G(); rb(g, m.wood, 1.9, 0.84, 0.58, 0, 0.04, 0); for (let k = 0; k < 4; k++) { const x = -0.71 + k * 0.475; rb(g, m.woodL, 0.45, 0.74, 0.02, x, 0.09, 0.29, 0.01); handle(g, x + 0.17, 0.66, 0.31); } rb(g, m.counter, 1.94, 0.04, 0.62, 0, 0.88, 0.01, 0.01); rb(g, m.wood, 1.9, 0.62, 0.34, 0, 1.5, -0.12); for (let k = 0; k < 4; k++) { const x = -0.71 + k * 0.475; rb(g, m.woodL, 0.45, 0.56, 0.02, x, 1.53, 0.055, 0.01); handle(g, x + 0.17, 1.58, 0.075); } rb(g, m.dark, 1.9, 0.04, 0.58, 0, 0, 0); out.p_armario = g; }
  // guarda-roupa
  { const g = G(); rb(g, m.wood, 1.9, 1.92, 0.58, 0, 0.0, 0); for (const x of [-0.475, 0.475]) { rb(g, m.woodL, 0.92, 1.75, 0.025, x, 0.08, 0.29, 0.01); handle(g, x + (x < 0 ? 0.41 : -0.41), 0.95, 0.31); } rb(g, m.woodD, 1.96, 0.06, 0.62, 0, 1.92, 0, 0.01); rb(g, m.woodD, 1.92, 0.07, 0.6, 0, 0, 0, 0.01); out.p_guarda = g; }
  // cômoda com gavetas
  { const g = G(); rb(g, m.wood, 0.9, 0.82, 0.48, 0, 0.06, 0); for (let k = 0; k < 3; k++) { rb(g, m.woodL, 0.84, 0.22, 0.02, 0, 0.11 + k * 0.25, 0.24, 0.01); for (const x of [-0.22, 0.22]) rb(g, m.steel, 0.07, 0.02, 0.025, x, 0.2 + k * 0.25, 0.26, 0.006); } rb(g, m.woodD, 0.94, 0.04, 0.52, 0, 0.88, 0, 0.01); for (const x of [-0.4, 0.4]) for (const z of [-0.2, 0.2]) cy(g, m.woodD, 0.025, 0.025, 0.06, x, 0, z, 8); cy(g, m.p3, 0.06, 0.08, 0.25, -0.25, 0.92, -0.08, 12); out.p_comoda = g; }
  // banheira
  { const g = G(); rb(g, m.porc, 1.7, 0.56, 0.78, 0, 0, 0, 0.08); rb(g, m.water, 1.48, 0.02, 0.58, 0, 0.42, 0, 0.12); rb(g, m.porc, 1.72, 0.05, 0.1, 0, 0.53, 0.35, 0.02); rb(g, m.porc, 1.72, 0.05, 0.1, 0, 0.53, -0.35, 0.02); rb(g, m.porc, 0.1, 0.05, 0.78, 0.81, 0.53, 0, 0.02); rb(g, m.porc, 0.1, 0.05, 0.78, -0.81, 0.53, 0, 0.02); cy(g, m.steel, 0.015, 0.015, 0.2, -0.75, 0.56, -0.3); out.p_banheira = g; }
  // TV de tela plana sobre rack
  { const g = G(); rb(g, m.woodD, 1.2, 0.45, 0.42, 0, 0, 0); rb(g, m.dark, 1.16, 0.02, 0.4, 0, 0.45, 0); rb(g, m.dark, 0.3, 0.03, 0.18, 0, 0.47, -0.02); rb(g, m.dark, 0.05, 0.12, 0.04, 0, 0.5, -0.05); rb(g, m.dark, 1.0, 0.6, 0.05, 0, 0.6, -0.05, 0.01); rb(g, m.screen, 0.96, 0.56, 0.01, 0, 0.62, -0.02, 0.005); out.p_tv = g; }
  // gôndola de mercado (dupla face) com produtos
  for (const vv of [0, 1]) {
    const g = G(); rb(g, m.metal, 0.96, 0.12, 0.8, 0, 0, 0, 0.01); rb(g, m.metal, 0.96, 1.7, 0.06, 0, 0.12, 0, 0.01); rb(g, m.red, 0.98, 0.1, 0.1, 0, 1.8, 0, 0.01);
    const P = [m.p1, m.p2, m.p3, m.p4, m.p5, m.p6];
    for (let k = 0; k < 4; k++) { const y = 0.14 + k * 0.42; for (const sd of [-1, 1]) { rb(g, m.metal, 0.96, 0.02, 0.34, 0, y, sd * 0.2, 0.005); let x = -0.42; let q = k * 3 + vv * 7 + (sd > 0 ? 2 : 0); while (x < 0.42) { q = (q * 31 + 7) % 97; if (q % 5 === 0) { x += 0.12; continue; } const tall = 0.12 + (q % 4) * 0.05, wd = 0.07 + (q % 3) * 0.03; if (q % 2) cy(g, P[q % 6], wd / 2, wd / 2, tall, x + wd / 2, y + 0.02, sd * 0.2, 6); else rb(g, P[q % 6], wd, tall, 0.12, x + wd / 2, y + 0.02, sd * 0.2, 0.008); x += wd + 0.02; } } }
    out['p_prat' + vv] = g;
  }
  // balcão de loja com caixa registradora
  { const g = G(); rb(g, m.woodD, 1.9, 1.0, 0.62, 0, 0, 0); rb(g, m.counter, 1.96, 0.05, 0.7, 0, 1.0, 0, 0.01); rb(g, m.dark, 0.36, 0.14, 0.32, -0.45, 1.05, 0); rb(g, m.dark, 0.3, 0.2, 0.03, -0.45, 1.19, -0.1, 0.01); rb(g, m.screen, 0.24, 0.12, 0.01, -0.45, 1.22, -0.085, 0.005); rb(g, m.steel, 0.35, 0.04, 0.3, 0.4, 1.05, 0, 0.01); out.p_balcao = g; }
  // maca hospitalar
  { const g = G(); for (const x of [-0.85, 0.85]) for (const z of [-0.36, 0.36]) { cy(g, m.steel, 0.018, 0.018, 0.5, x, 0.06, z, 8); cy(g, m.dark, 0.05, 0.05, 0.04, x, 0, z, 10).rotation.x = Math.PI / 2; } rb(g, m.steel, 1.95, 0.05, 0.85, 0, 0.55, 0, 0.01); rb(g, m.blue, 1.88, 0.12, 0.8, 0, 0.6, 0, 0.05); const head = rb(g, m.blue, 0.6, 0.1, 0.8, -0.72, 0.68, 0, 0.04); head.rotation.z = -0.35; rb(g, m.fabric, 0.4, 0.08, 0.5, -0.78, 0.82, 0, 0.04); for (const z of [-0.43, 0.43]) { rb(g, m.steel, 1.2, 0.03, 0.03, 0.1, 0.92, z, 0.01); for (const x of [-0.45, 0.65]) cy(g, m.steel, 0.012, 0.012, 0.3, x, 0.62, z, 6); } rb(g, m.steel, 0.04, 0.6, 0.8, 0.95, 0.55, 0, 0.01); out.p_maca = g; }
  // armário de remédios (portas de vidro, cruz vermelha)
  { const g = G(); rb(g, m.white, 0.86, 1.86, 0.45, 0, 0, 0); for (let k = 0; k < 4; k++) rb(g, m.white, 0.8, 0.02, 0.4, 0, 0.3 + k * 0.38, 0, 0.005); const P = [m.p5, m.p1, m.p2, m.p3, m.p4]; for (let k = 0; k < 4; k++) for (let j = 0; j < 5; j++) cy(g, P[(j + k) % 5], 0.035, 0.035, 0.12, -0.3 + j * 0.15, 0.32 + k * 0.38, 0.03, 10); for (const x of [-0.205, 0.205]) rb(g, m.glass, 0.4, 1.7, 0.015, x, 0.08, 0.225, 0.005); rb(g, m.red, 0.2, 0.06, 0.01, 0, 1.68, 0.235); rb(g, m.red, 0.06, 0.2, 0.01, 0, 1.61, 0.235); out.p_armario_med = g; }
  // armário de armas / armário de aço
  { const g = G(); rb(g, m.green, 0.86, 1.9, 0.5, 0, 0, 0, 0.01); for (const x of [-0.215, 0.215]) { rb(g, m.green, 0.41, 1.8, 0.02, x, 0.05, 0.25, 0.005); for (let k = 0; k < 5; k++) rb(g, m.dark, 0.2, 0.012, 0.01, x, 1.55 + k * 0.04, 0.262, 0.003); } handle(g, -0.03, 0.95, 0.27); handle(g, 0.03, 0.95, 0.27); out.p_armario_pol = g; }
  // escrivaninha de escritório com monitor
  { const g = G(); rb(g, m.woodL, 1.5, 0.04, 0.7, 0, 0.72, 0, 0.01); rb(g, m.wood, 0.42, 0.72, 0.66, 0.52, 0, 0); for (let k = 0; k < 3; k++) { rb(g, m.woodL, 0.38, 0.2, 0.02, 0.52, 0.06 + k * 0.23, 0.33, 0.008); rb(g, m.steel, 0.1, 0.015, 0.02, 0.52, 0.17 + k * 0.23, 0.345, 0.005); } for (const z of [-0.3, 0.3]) rb(g, m.steel, 0.04, 0.72, 0.04, -0.7, 0, z, 0.01); rb(g, m.dark, 0.5, 0.32, 0.04, -0.15, 0.86, -0.15, 0.01); rb(g, m.screen, 0.46, 0.28, 0.01, -0.15, 0.88, -0.125, 0.005); rb(g, m.dark, 0.06, 0.1, 0.04, -0.15, 0.76, -0.17); rb(g, m.dark, 0.42, 0.015, 0.14, -0.15, 0.76, 0.12, 0.005); rb(g, m.p5, 0.21, 0.01, 0.29, 0.3, 0.76, 0.05, 0.002).rotation.y = 0.3; out.p_mesa_escritorio = g; }
  // lixeira de metal
  { const g = G(); lathe(g, m.metal, [[0, 0], [0.22, 0], [0.26, 0.85], [0, 0.85]], 0, 0, 0); lathe(g, m.dark, [[0, 0.9], [0.28, 0.85], [0.27, 0.83], [0, 0.83]], 0, 0, 0); rb(g, m.dark, 0.12, 0.03, 0.03, 0, 0.92, 0, 0.01); out.p_lixeira = g; }
  return out;
}
