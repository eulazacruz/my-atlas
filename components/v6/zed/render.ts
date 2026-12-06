/* Terra Morta — renderização em canvas: chão em blocos pré-desenhados, personagens, zumbis, luz e visão. */
import { CLOTHES, HAIRS, ITEMS, SKINS, type Look, type ZType } from '@/lib/zed/data';
import { hash, idx, inb, MH, MW, opaque, T, TS, type GameMap, type Obj } from '@/lib/zed/map';
import { lightLevel, type Player, type World, type Zed } from '@/lib/zed/sim';

const CH = 16; // tiles por bloco
const shade = (hex: string, f: number) => {
  const n = parseInt(hex.slice(1), 16); const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  const k = (v: number) => Math.max(0, Math.min(255, Math.round(f < 0 ? v * (1 + f) : v + (255 - v) * f)));
  return `rgb(${k(r)},${k(g)},${k(b)})`;
};
const mix = (a: string, b: string, t: number) => {
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
  const c = (s: number) => Math.round(((pa >> s) & 255) * (1 - t) + ((pb >> s) & 255) * t);
  return `rgb(${c(16)},${c(8)},${c(0)})`;
};

export class Renderer {
  chunks = new Map<number, HTMLCanvasElement>(); roofs = new Map<number, HTMLCanvasElement>();
  dark: HTMLCanvasElement; grain: HTMLCanvasElement; splats: HTMLCanvasElement[] = []; mini: HTMLCanvasElement | null = null;
  explored = new Uint8Array(MW * MH);
  constructor(public w: World) {
    this.dark = document.createElement('canvas');
    this.grain = document.createElement('canvas'); this.grain.width = 256; this.grain.height = 256;
    const g = this.grain.getContext('2d')!; const img = g.createImageData(256, 256);
    for (let i = 0; i < img.data.length; i += 4) { const v = Math.random() * 255; img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 14; }
    g.putImageData(img, 0, 0);
    for (let k = 0; k < 12; k++) this.splats.push(this.makeSplat(k));
  }
  get m(): GameMap { return this.w.m; }

  makeSplat(k: number) {
    const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d')!;
    const R = (n: number) => hash(k, n, 77);
    g.fillStyle = 'rgba(70,6,8,0.85)';
    g.beginPath(); for (let a = 0; a < 18; a++) { const ang = (a / 18) * Math.PI * 2, r = 14 + R(a) * 12; g.lineTo(32 + Math.cos(ang) * r, 32 + Math.sin(ang) * r); } g.fill();
    for (let d = 0; d < 9; d++) { const ang = R(d + 40) * Math.PI * 2, r = 18 + R(d + 60) * 13; g.beginPath(); g.arc(32 + Math.cos(ang) * r, 32 + Math.sin(ang) * r, 1.5 + R(d + 80) * 3.5, 0, Math.PI * 2); g.fill(); }
    g.fillStyle = 'rgba(40,2,4,0.5)'; g.beginPath(); g.arc(32 + (R(1) - 0.5) * 6, 32 + (R(2) - 0.5) * 6, 9, 0, Math.PI * 2); g.fill();
    return c;
  }

  /* ───────── blocos estáticos do mapa ───────── */
  chunk(cx: number, cy: number) {
    const key = cy * 100 + cx; let c = this.chunks.get(key);
    if (c) return c;
    c = document.createElement('canvas'); c.width = c.height = CH * TS;
    const g = c.getContext('2d')!;
    for (let j = 0; j < CH; j++) for (let i = 0; i < CH; i++) { const x = cx * CH + i, y = cy * CH + j; if (inb(x, y)) this.tile(g, x, y, i * TS, j * TS); }
    // móveis (os que começam neste bloco)
    for (const o of this.m.objs) if (Math.floor(o.x / CH) === cx && Math.floor(o.y / CH) === cy) this.obj(g, o, (o.x - cx * CH) * TS, (o.y - cy * CH) * TS);
    // copas das árvores por cima
    for (let j = -1; j <= CH; j++) for (let i = -1; i <= CH; i++) { const x = cx * CH + i, y = cy * CH + j; if (inb(x, y) && this.m.tiles[idx(x, y)] === T.TREE) this.tree(g, x, y, i * TS, j * TS); }
    this.chunks.set(key, c);
    if (this.chunks.size > 70) { const first = this.chunks.keys().next().value as number; this.chunks.delete(first); }
    return c;
  }
  tile(g: CanvasRenderingContext2D, x: number, y: number, px: number, py: number) {
    const t = this.m.tiles[idx(x, y)]; const h = (n: number) => hash(x, y, n);
    const at = (a: number, b: number) => (inb(a, b) ? this.m.tiles[idx(a, b)] : -1);
    const speck = (base: string, n: number, dark: number, light: number, size = 2) => {
      g.fillStyle = base; g.fillRect(px, py, TS, TS);
      for (let k = 0; k < n; k++) { g.fillStyle = h(k) < 0.5 ? shade(base, -dark) : shade(base, light); g.fillRect(px + h(k + 20) * TS, py + h(k + 40) * TS, size, size); }
    };
    const floorUnder = () => { // porta/janela: piso do lado de dentro
      for (const [a, b] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) { const n = at(x + a, y + b); if (n === T.WOOD || n === T.TILE || n === T.CONCRETE || n === T.CARPET) return n; }
      return T.SIDEWALK;
    };
    let tt = t;
    if (t === T.DOOR || t === T.WINDOW) tt = floorUnder();
    if (t === T.TREE || t === T.BUSH || t === T.FENCE) tt = T.GRASS;
    switch (tt) {
      case T.GRASS: {
        const n = hash(Math.floor(x / 3), Math.floor(y / 3), 5);
        speck(n < 0.2 ? '#4a4a33' : n < 0.45 ? '#3a4630' : '#34422b', 14, 0.18, 0.08, 2);
        if (h(9) < 0.15) { g.fillStyle = 'rgba(90,80,50,0.35)'; g.beginPath(); g.ellipse(px + h(10) * TS, py + h(11) * TS, 6 + h(12) * 8, 4 + h(13) * 5, h(14) * 3, 0, Math.PI * 2); g.fill(); }
        break;
      }
      case T.DIRT: speck('#5b4a36', 16, 0.2, 0.1); break;
      case T.SAND: speck('#857659', 12, 0.12, 0.08); break;
      case T.FIELD: speck('#4d3b29', 10, 0.2, 0.08); g.fillStyle = 'rgba(0,0,0,0.18)'; for (let k = 0; k < 4; k++) g.fillRect(px, py + k * 8 + 3, TS, 2); break;
      case T.CROPS: speck('#4d3b29', 8, 0.2, 0.08); for (let k = 0; k < 4; k++) { g.fillStyle = h(k + 50) < 0.3 ? '#6b6a2e' : '#3f5a27'; g.beginPath(); g.ellipse(px + 4 + k * 8, py + 16 + (h(k) - 0.5) * 6, 3, 6, 0.3, 0, Math.PI * 2); g.fill(); } break;
      case T.ROAD: case T.BRIDGE: case T.PARKING: {
        const base = tt === T.PARKING ? '#3b3c3d' : tt === T.BRIDGE ? '#4d3d2c' : '#2c2d2f';
        speck(base, 18, 0.25, 0.08, 1.5);
        if (tt === T.BRIDGE) { g.fillStyle = 'rgba(0,0,0,0.3)'; for (let k = 0; k < 4; k++) g.fillRect(px + k * 8, py, 1, TS); }
        if (tt === T.ROAD) {
          if (h(70) < 0.08) { g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 1; g.beginPath(); g.moveTo(px + h(71) * TS, py); g.lineTo(px + h(72) * TS, py + TS / 2); g.lineTo(px + h(73) * TS, py + TS); g.stroke(); }
          const vMid = at(x - 1, y) === T.ROAD && at(x + 1, y) === T.ROAD && at(x - 2, y) !== T.ROAD;
          const hMid = at(x, y - 1) === T.ROAD && at(x, y + 1) === T.ROAD && at(x, y - 2) !== T.ROAD;
          g.fillStyle = 'rgba(200,170,60,0.55)';
          if (vMid && !hMid && y % 3) g.fillRect(px + TS / 2 - 1.5, py + 4, 3, TS - 8);
          if (hMid && !vMid && x % 3) g.fillRect(px + 4, py + TS / 2 - 1.5, TS - 8, 3);
        }
        if (tt === T.PARKING && x % 3 === 0) { g.fillStyle = 'rgba(200,200,190,0.35)'; g.fillRect(px, py + 2, 2, TS - 4); }
        break;
      }
      case T.SIDEWALK: speck('#646059', 8, 0.12, 0.06); g.strokeStyle = 'rgba(0,0,0,0.25)'; g.lineWidth = 1; g.strokeRect(px + 0.5, py + 0.5, TS - 1, TS - 1); break;
      case T.WOOD: {
        const base = hash(Math.floor(x / 8), Math.floor(y / 8), 2) < 0.5 ? '#5e4430' : '#674b33';
        g.fillStyle = base; g.fillRect(px, py, TS, TS);
        for (let k = 0; k < 4; k++) { g.fillStyle = shade(base, (h(k) - 0.5) * 0.18); g.fillRect(px, py + k * 8, TS, 7); g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(px, py + k * 8 + 7, TS, 1); g.fillRect(px + ((h(k + 9) * TS) | 0), py + k * 8, 1, 7); }
        break;
      }
      case T.TILE: { for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) { g.fillStyle = (a + b) % 2 ? '#8b8a84' : '#7a7973'; g.fillRect(px + a * 16, py + b * 16, 16, 16); } g.strokeStyle = 'rgba(0,0,0,0.15)'; g.strokeRect(px + 0.5, py + 0.5, TS - 1, TS - 1); if (h(3) < 0.2) { g.fillStyle = 'rgba(60,50,30,0.25)'; g.fillRect(px + h(4) * 20, py + h(5) * 20, 10, 8); } break; }
      case T.CARPET: speck('#4a3a42', 20, 0.15, 0.06, 1.5); break;
      case T.CONCRETE: speck('#56575a', 14, 0.15, 0.06); break;
      case T.WATER: { g.fillStyle = '#1c3138'; g.fillRect(px, py, TS, TS); g.strokeStyle = 'rgba(150,180,190,0.12)'; g.lineWidth = 1; for (let k = 0; k < 2; k++) { const yy = py + 8 + k * 14 + h(k) * 4; g.beginPath(); g.moveTo(px + h(k + 3) * 10, yy); g.quadraticCurveTo(px + 16, yy - 3, px + 22 + h(k + 5) * 10, yy); g.stroke(); } break; }
      case T.WALL: {
        g.fillStyle = '#2b2623'; g.fillRect(px, py, TS, TS);
        g.fillStyle = '#3d3632'; g.fillRect(px + 2, py + 2, TS - 4, TS - 4);
        g.fillStyle = 'rgba(255,255,255,0.05)'; g.fillRect(px + 2, py + 2, TS - 4, 3);
        const s = at(x, y + 1); if (s !== T.WALL && s !== T.WINDOW && s !== T.DOOR) { g.fillStyle = '#524843'; g.fillRect(px, py + TS - 7, TS, 7); g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(px, py + TS - 7, TS, 1); }
        break;
      }
    }
    // sombra das paredes no chão ao lado
    if (t !== T.WALL && at(x, y - 1) === T.WALL) { g.fillStyle = 'rgba(0,0,0,0.28)'; g.fillRect(px, py, TS, 6); }
    if (t !== T.WALL && at(x - 1, y) === T.WALL) { g.fillStyle = 'rgba(0,0,0,0.2)'; g.fillRect(px, py, 5, TS); }
    if (t === T.BUSH) { g.fillStyle = '#26351f'; g.beginPath(); g.arc(px + 16, py + 17, 12, 0, Math.PI * 2); g.fill(); g.fillStyle = '#2f4426'; for (let k = 0; k < 5; k++) { g.beginPath(); g.arc(px + 8 + h(k) * 16, py + 8 + h(k + 5) * 16, 5 + h(k + 9) * 3, 0, Math.PI * 2); g.fill(); } }
    if (t === T.FENCE) {
      g.fillStyle = '#4a3a2a';
      const hz = at(x - 1, y) === T.FENCE || at(x + 1, y) === T.FENCE; const vt = at(x, y - 1) === T.FENCE || at(x, y + 1) === T.FENCE;
      if (hz || !vt) { g.fillRect(px, py + 12, TS, 3); g.fillRect(px, py + 19, TS, 3); }
      if (vt) { g.fillRect(px + 12, py, 3, TS); g.fillRect(px + 19, py, 3, TS); }
      g.fillStyle = '#3a2c1f'; g.fillRect(px + 13, py + 13, 7, 7);
    }
  }
  tree(g: CanvasRenderingContext2D, x: number, y: number, px: number, py: number) {
    const h = (n: number) => hash(x, y, n + 300);
    const r = 20 + h(1) * 12, cx = px + 16 + (h(2) - 0.5) * 8, cy = py + 16 + (h(3) - 0.5) * 8;
    g.fillStyle = 'rgba(0,0,0,0.3)'; g.beginPath(); g.ellipse(cx + 6, cy + 8, r, r * 0.85, 0, 0, Math.PI * 2); g.fill();
    const dead = h(4) < 0.12;
    const base = dead ? '#4a4334' : h(5) < 0.5 ? '#22301c' : '#273620';
    g.fillStyle = base; g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fill();
    for (let k = 0; k < 7; k++) { g.fillStyle = shade(base, (h(k + 10) - 0.4) * 0.35); g.beginPath(); g.arc(cx + (h(k + 20) - 0.5) * r * 1.2, cy + (h(k + 30) - 0.5) * r * 1.2, r * (0.3 + h(k + 40) * 0.3), 0, Math.PI * 2); g.fill(); }
    g.fillStyle = 'rgba(255,255,255,0.04)'; g.beginPath(); g.arc(cx - r * 0.3, cy - r * 0.3, r * 0.5, 0, Math.PI * 2); g.fill();
  }
  obj(g: CanvasRenderingContext2D, o: Obj, px: number, py: number) {
    const W = o.w * TS, H = o.h * TS; const r = (n: number) => hash(o.x, o.y, n + 900);
    const box = (fill: string, inset = 2, rad = 3) => { g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(px + inset + 2, py + inset + 3, W - inset * 2, H - inset * 2); g.fillStyle = fill; g.beginPath(); g.roundRect(px + inset, py + inset, W - inset * 2, H - inset * 2, rad); g.fill(); g.fillStyle = 'rgba(255,255,255,0.06)'; g.fillRect(px + inset, py + inset, W - inset * 2, 3); };
    switch (o.type) {
      case 'geladeira': box('#b9b8b0'); g.fillStyle = '#8f8e87'; g.fillRect(px + 4, py + 12, TS - 8, 1); break;
      case 'armario': case 'guarda': case 'comoda': case 'estante': case 'mesa_escritorio': box(o.type === 'estante' ? '#4a3626' : '#5a4130'); g.strokeStyle = 'rgba(0,0,0,0.35)'; g.strokeRect(px + 4, py + 4, W - 8, H - 8); if (o.type === 'estante') for (let k = 0; k < o.w * 3; k++) { g.fillStyle = ['#6b2d2d', '#2d4a6b', '#6b6b2d', '#3d6b2d'][k % 4]; g.fillRect(px + 5 + k * 9, py + 7, 6, H - 14); } break;
      case 'fogao': box('#3a3a3c'); for (const [a, b] of [[9, 9], [23, 9], [9, 23], [23, 23]]) { g.strokeStyle = '#1a1a1a'; g.lineWidth = 2; g.beginPath(); g.arc(px + a, py + b, 4, 0, Math.PI * 2); g.stroke(); } break;
      case 'pia': case 'pia_b': box('#9a9a94'); g.fillStyle = '#6d7a80'; g.beginPath(); g.roundRect(px + 7, py + 8, W - 14, H - 14, 6); g.fill(); break;
      case 'mesa': case 'balcao': box(o.type === 'balcao' ? '#4b4038' : '#6a4d34'); break;
      case 'cama': case 'maca': { box(o.type === 'maca' ? '#cfcfc8' : '#d8d2c4'); const c = o.color ?? '#5a6d7a'; g.fillStyle = c; const hor = o.w > o.h; if (hor) g.fillRect(px + 12, py + 4, W - 16, H - 8); else g.fillRect(px + 4, py + 12, W - 8, H - 16); g.fillStyle = '#eee8da'; if (hor) g.fillRect(px + 4, py + 6, 8, H - 12); else g.fillRect(px + 6, py + 4, W - 12, 8); if (r(1) < 0.35) { g.fillStyle = 'rgba(80,5,8,0.6)'; g.beginPath(); g.ellipse(px + W / 2, py + H / 2, 7, 5, 0, 0, Math.PI * 2); g.fill(); } break; }
      case 'vaso': box('#d7d5ce', 7, 8); break;
      case 'banheira': box('#d7d5ce'); g.fillStyle = '#9aa8ae'; g.beginPath(); g.roundRect(px + 6, py + 6, W - 12, H - 12, 8); g.fill(); break;
      case 'sofa': { const c = o.color ?? '#5a4636'; box(c); g.fillStyle = shade(c, -0.25); if (o.w > o.h) g.fillRect(px + 2, py + 2, W - 4, 8); else g.fillRect(px + 2, py + 2, 8, H - 4); break; }
      case 'tv': box('#1c1c1e', 5, 2); g.fillStyle = '#2b3338'; g.fillRect(px + 8, py + 9, TS - 16, TS - 18); break;
      case 'prateleira': box('#5b5f63'); for (let k = 0; k < o.h * 3; k++) { g.fillStyle = r(k) < 0.45 ? 'rgba(0,0,0,0.25)' : ['#8a4a3a', '#3a6a8a', '#8a8a3a', '#5a8a4a', '#aaaaaa'][Math.floor(r(k + 5) * 5)]; g.fillRect(px + 6, py + 4 + k * 10, W - 12, 7); } break;
      case 'caixa': box('#6b5233'); g.strokeStyle = 'rgba(0,0,0,0.4)'; g.lineWidth = 2; g.beginPath(); g.moveTo(px + 4, py + 4); g.lineTo(px + W - 4, py + H - 4); g.moveTo(px + W - 4, py + 4); g.lineTo(px + 4, py + H - 4); g.stroke(); break;
      case 'bomba': box('#7a2b26', 6, 3); g.fillStyle = '#ddd'; g.fillRect(px + 10, py + 9, 12, 6); break;
      case 'poco': g.fillStyle = 'rgba(0,0,0,0.35)'; g.beginPath(); g.arc(px + 18, py + 19, 14, 0, Math.PI * 2); g.fill(); g.fillStyle = '#6a6661'; g.beginPath(); g.arc(px + 16, py + 16, 14, 0, Math.PI * 2); g.fill(); g.fillStyle = '#122127'; g.beginPath(); g.arc(px + 16, py + 16, 9, 0, Math.PI * 2); g.fill(); break;
      case 'banco': case 'carteira': box('#5a412c', 3, 2); break;
      case 'altar': box('#d6cfbf'); g.fillStyle = '#8b6b2b'; g.fillRect(px + 14, py + 10, 4, H - 20); g.fillRect(px + 8, py + 18, 16, 4); break;
      case 'armario_med': box('#d9d9d3'); g.fillStyle = '#b33'; g.fillRect(px + 13, py + 8, 6, 16); g.fillRect(px + 8, py + 13, 16, 6); break;
      case 'armario_pol': box('#3c4652'); g.strokeStyle = 'rgba(0,0,0,0.4)'; g.strokeRect(px + 5, py + 5, W - 10, H - 10); break;
      case 'feno': box('#a38a45', 3, 6); g.strokeStyle = 'rgba(0,0,0,0.2)'; for (let k = 0; k < 4; k++) { g.beginPath(); g.moveTo(px + 4, py + 8 + k * 6); g.lineTo(px + W - 4, py + 8 + k * 6); g.stroke(); } break;
      case 'lixeira': box('#2f3a31', 7, 4); break;
      case 'trator': case 'carro': this.car(g, px, py, W, H, o.color ?? '#555', o.type === 'trator', r); break;
    }
  }
  car(g: CanvasRenderingContext2D, px: number, py: number, W: number, H: number, color: string, tractor: boolean, r: (n: number) => number) {
    const hor = W > H; const L = hor ? W : H, S = hor ? H : W;
    g.save(); g.translate(px + W / 2, py + H / 2); if (!hor) g.rotate(Math.PI / 2); if (r(7) < 0.5) g.rotate(Math.PI);
    g.rotate((r(8) - 0.5) * 0.25);
    g.fillStyle = 'rgba(0,0,0,0.45)'; g.beginPath(); g.roundRect(-L / 2 + 3, -S / 2 + 3, L - 2, S - 2, 8); g.fill();
    g.fillStyle = '#111'; for (const a of [-1, 1]) for (const b of [-1, 1]) g.fillRect(a * (L / 2 - 14) - 6, b * (S / 2 - 2) - 3, 12, 6);
    g.fillStyle = color; g.beginPath(); g.roundRect(-L / 2 + 2, -S / 2 + 3, L - 4, S - 6, 8); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.08)'; g.fillRect(-L / 2 + 4, -S / 2 + 5, L - 8, 3);
    if (!tractor) { g.fillStyle = '#1b2226'; g.beginPath(); g.roundRect(-L / 2 + 18, -S / 2 + 7, 12, S - 14, 3); g.fill(); g.beginPath(); g.roundRect(L / 2 - 26, -S / 2 + 7, 9, S - 14, 3); g.fill(); g.fillStyle = shade(color, -0.15); g.fillRect(-L / 2 + 30, -S / 2 + 6, L - 56, S - 12); }
    else { g.fillStyle = '#222'; g.fillRect(-4, -S / 2 + 5, 14, S - 10); }
    // ferrugem e sangue
    g.fillStyle = 'rgba(90,50,20,0.35)'; g.beginPath(); g.arc(-L / 4 + r(9) * L / 2, (r(10) - 0.5) * S * 0.6, 5 + r(11) * 4, 0, Math.PI * 2); g.fill();
    if (r(12) < 0.3) { g.fillStyle = 'rgba(80,5,8,0.7)'; g.beginPath(); g.ellipse(-L / 2 + 22, 0, 6, 4, 0, 0, Math.PI * 2); g.fill(); }
    if (r(13) < 0.4) { g.strokeStyle = 'rgba(220,230,235,0.5)'; g.lineWidth = 1; g.beginPath(); g.moveTo(L / 2 - 24, -4); g.lineTo(L / 2 - 20, 2); g.lineTo(L / 2 - 23, 6); g.stroke(); }
    g.restore();
  }
  roof(bid: number) {
    let c = this.roofs.get(bid); if (c) return c;
    const b = this.m.buildings[bid]; c = document.createElement('canvas'); c.width = b.w * TS; c.height = b.h * TS + 8;
    const g = c.getContext('2d')!;
    const hor = b.w >= b.h;
    g.fillStyle = 'rgba(0,0,0,0.4)'; g.fillRect(6, 10, b.w * TS, b.h * TS - 2);
    g.fillStyle = b.roof; g.fillRect(0, 0, b.w * TS, b.h * TS);
    // telhas
    for (let k = 0; k < (hor ? b.h : b.w) * 4; k++) { g.fillStyle = k % 2 ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,255,0.03)'; if (hor) g.fillRect(0, k * 8, b.w * TS, 4); else g.fillRect(k * 8, 0, 4, b.h * TS); }
    for (let k = 0; k < 40; k++) { g.fillStyle = `rgba(0,0,0,${0.08 + hash(bid, k, 3) * 0.15})`; g.fillRect(hash(bid, k, 4) * b.w * TS, hash(bid, k, 5) * b.h * TS, 6 + hash(bid, k, 6) * 10, 4); }
    // cumeeira
    g.fillStyle = 'rgba(0,0,0,0.3)'; if (hor) g.fillRect(0, (b.h * TS) / 2 - 2, b.w * TS, 4); else g.fillRect((b.w * TS) / 2 - 2, 0, 4, b.h * TS);
    g.fillStyle = 'rgba(255,255,255,0.05)'; if (hor) g.fillRect(0, 0, b.w * TS, (b.h * TS) / 2 - 2); else g.fillRect(0, 0, (b.w * TS) / 2 - 2, b.h * TS);
    g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 3; g.strokeRect(1.5, 1.5, b.w * TS - 3, b.h * TS - 3);
    if (b.kind !== 'casa' && b.kind !== 'galpao') { g.fillStyle = 'rgba(230,225,210,0.55)'; g.font = 'bold 18px system-ui'; g.textAlign = 'center'; g.fillText(b.name.toUpperCase(), (b.w * TS) / 2, (b.h * TS) / 2 + 6); }
    this.roofs.set(bid, c);
    return c;
  }

  /* ───────── personagens ───────── */
  human(g: CanvasRenderingContext2D, x: number, y: number, dir: number, look: Look, o: { t: number; moving?: boolean; zombie?: ZType; seed?: number; weapon?: string; swing?: number; shot?: number; down?: boolean; dead?: boolean; hit?: number; sleeping?: boolean }) {
    g.save(); g.translate(x, y);
    const z = o.zombie;
    const sd = o.seed ?? 1; const R = (n: number) => hash(sd, n, 5);
    let skin = SKINS[look.skin] ?? SKINS[2];
    let shirt = look.shirt, pants = look.pants;
    if (z) { skin = mix(skin.startsWith('#') ? skin : '#a0a0a0', z === 'bloated' ? '#7f7a86' : '#7d8a74', 0.6); shirt = mix(shirt, '#3a332b', 0.45); pants = mix(pants, '#2a2520', 0.4); }
    // sombra
    g.fillStyle = 'rgba(0,0,0,0.38)'; g.beginPath(); g.ellipse(2, 4, z === 'bloated' ? 15 : 12, z === 'bloated' ? 12 : 9, 0, 0, Math.PI * 2); g.fill();
    if (o.dead || o.sleeping || z === 'crawler' || o.down) { this.prone(g, dir, skin, shirt, pants, look, !!z, R, !!o.dead); g.restore(); return; }
    g.rotate(dir);
    const walk = o.moving ? Math.sin(o.t * (z ? 6 : 11)) : 0;
    const big = z === 'bloated' ? 1.35 : 1;
    // pernas
    g.fillStyle = shade(pants, -0.2);
    g.beginPath(); g.ellipse(walk * 5, -5, 5, 3.6, 0, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(-walk * 5, 5, 5, 3.6, 0, 0, Math.PI * 2); g.fill();
    // braços
    const reach = z ? 1 : 0;
    const sw = o.swing ? Math.sin((1 - o.swing / 0.25) * Math.PI) : 0;
    g.fillStyle = skin;
    if (z) {
      const s1 = Math.sin(o.t * 2.4 + sd) * 2.5, s2 = Math.cos(o.t * 2.1 + sd) * 2.5;
      g.save(); g.rotate(-0.25 + s1 * 0.03); g.fillStyle = shade(shirt, -0.1); g.fillRect(2, -10 * big, 6, 4.5); g.fillStyle = skin; g.fillRect(7, -10 * big, 11 + s1, 4); g.restore();
      g.save(); g.rotate(0.2 + s2 * 0.03); g.fillStyle = shade(shirt, -0.1); g.fillRect(2, 6 * big, 6, 4.5); g.fillStyle = skin; g.fillRect(7, 6 * big, 10 + s2, 4); g.restore();
    } else {
      const w = o.weapon ? ITEMS[o.weapon] : null;
      if (w && (w.cat === 'gun')) { g.fillStyle = shade(shirt, -0.1); g.fillRect(0, -7, 12, 4.5); g.fillRect(0, 3, 12, 4.5); g.fillStyle = skin; g.beginPath(); g.arc(13, -3, 3, 0, Math.PI * 2); g.arc(13, 3, 3, 0, Math.PI * 2); g.fill(); g.fillStyle = '#1a1a1a'; g.fillRect(12, -1.5, w.twoHand ? 22 : 12, 3); if (o.shot) { g.fillStyle = 'rgba(255,210,120,0.95)'; g.beginPath(); g.arc(w.twoHand ? 36 : 26, 0, 5, 0, Math.PI * 2); g.fill(); } }
      else if (w) { g.save(); g.rotate(-0.9 + sw * 1.9); g.fillStyle = shade(shirt, -0.1); g.fillRect(0, 3, 10, 4.5); g.fillStyle = skin; g.beginPath(); g.arc(12, 5, 3, 0, Math.PI * 2); g.fill(); this.weaponShape(g, w.id); g.restore(); g.fillStyle = shade(shirt, -0.1); g.fillRect(-2, -10, 7, 4.5); g.fillStyle = skin; g.fillRect(4, -10, 4, 4); }
      else { const p = sw * 8; g.fillStyle = shade(shirt, -0.1); g.fillRect(-2 + walk * 2, -11, 8 + p, 4.5); g.fillRect(-2 - walk * 2, 6.5, 8 + p, 4.5); g.fillStyle = skin; g.beginPath(); g.arc(7 + walk * 2 + p, -8.5, 2.8, 0, Math.PI * 2); g.arc(7 - walk * 2 + p, 9, 2.8, 0, Math.PI * 2); g.fill(); }
      void reach;
    }
    // tronco
    g.fillStyle = z === 'armored' ? '#1f2a38' : shirt;
    g.beginPath(); g.ellipse(0, 0, 7 * big, 11.5 * big, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.06)'; g.beginPath(); g.ellipse(1.5, -2, 4 * big, 8 * big, 0, 0, Math.PI * 2); g.fill();
    if (z) { // manchas de sangue e roupa rasgada
      g.fillStyle = 'rgba(70,6,8,0.75)'; for (let k = 0; k < 3; k++) { g.beginPath(); g.ellipse((R(k) - 0.5) * 8, (R(k + 3) - 0.5) * 14, 2 + R(k + 6) * 3, 1.5 + R(k + 9) * 3, R(k), 0, Math.PI * 2); g.fill(); }
      g.fillStyle = skin; if (R(20) < 0.6) { g.beginPath(); g.ellipse(-3 + R(21) * 6, (R(22) - 0.5) * 10, 2.5, 3.5, 0, 0, Math.PI * 2); g.fill(); }
      if (z === 'armored') { g.fillStyle = '#2b394a'; g.fillRect(-5, -9, 10, 18); g.fillStyle = 'rgba(255,255,255,0.15)'; g.fillRect(-1, -6, 3, 3); }
    }
    // cabeça
    const hr = z === 'bloated' ? 7.5 : 6.6;
    g.fillStyle = skin; g.beginPath(); g.arc(1, 0, hr, 0, Math.PI * 2); g.fill();
    const hair = HAIRS[look.hair] ?? HAIRS[0];
    const style = z ? (['curto', 'longo', 'raspado', 'careca', 'cacheado'] as const)[Math.floor(R(30) * 5)] : look.hairStyle;
    const hc = z ? mix(hair, '#3a3a3a', 0.4) : hair;
    g.fillStyle = hc;
    if (z === 'armored') { g.fillStyle = '#3a4048'; g.beginPath(); g.arc(0, 0, hr + 1.5, 0, Math.PI * 2); g.fill(); g.fillStyle = 'rgba(255,255,255,0.12)'; g.beginPath(); g.arc(-2, -2, 3, 0, Math.PI * 2); g.fill(); }
    else if (style === 'boné') { g.fillStyle = shade(shirt, -0.3); g.beginPath(); g.arc(0, 0, hr + 0.5, 0, Math.PI * 2); g.fill(); g.fillRect(3, -4.5, 7, 9); }
    else if (style !== 'careca') {
      g.beginPath(); g.arc(-1.2, 0, hr * (style === 'raspado' ? 0.85 : 1.02), Math.PI * 0.45, Math.PI * 1.55 + (style === 'longo' || style === 'cacheado' ? 0.3 : 0)); g.arc(-1, 0, hr * 0.7, Math.PI * 1.5, Math.PI * 0.5, true); g.fill();
      g.beginPath(); g.arc(-1.5, 0, hr * 0.95, 0, Math.PI * 2); g.globalAlpha = style === 'raspado' ? 0.45 : 1; g.fill(); g.globalAlpha = 1;
      if (style === 'longo') { g.beginPath(); g.ellipse(-8, 0, 5, 8, 0, 0, Math.PI * 2); g.fill(); }
      if (style === 'rabo') { g.beginPath(); g.ellipse(-10, 0, 4, 3, 0, 0, Math.PI * 2); g.fill(); }
      if (style === 'cacheado') for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; g.beginPath(); g.arc(-1.5 + Math.cos(a) * hr * 0.9, Math.sin(a) * hr * 0.9, 2.6, 0, Math.PI * 2); g.fill(); }
    }
    if (look.beard && look.body === 'm' && !z) { g.fillStyle = hair; g.globalAlpha = 0.7; g.beginPath(); g.arc(3.5, 0, hr * 0.75, -0.9, 0.9); g.fill(); g.globalAlpha = 1; }
    if (z) { g.fillStyle = 'rgba(60,5,8,0.7)'; g.beginPath(); g.arc(4.5, 1, 2, 0, Math.PI * 2); g.fill(); }
    if (o.hit && o.hit > 0) { g.fillStyle = `rgba(255,255,255,${o.hit * 0.6})`; g.beginPath(); g.arc(0, 0, 12, 0, Math.PI * 2); g.fill(); }
    g.restore();
  }
  prone(g: CanvasRenderingContext2D, dir: number, skin: string, shirt: string, pants: string, look: Look, zombie: boolean, R: (n: number) => number, dead: boolean) {
    g.rotate(dir);
    if (dead) { g.fillStyle = 'rgba(60,4,6,0.6)'; g.beginPath(); g.ellipse(-4, 2, 18, 12, 0.3, 0, Math.PI * 2); g.fill(); }
    g.fillStyle = shade(pants, -0.15); if (!zombie || R(40) > 0.5 || dead) { g.fillRect(-22, -6, 12, 5); g.fillRect(-22, 1, 12, 5); }
    g.fillStyle = shirt; g.beginPath(); g.ellipse(-4, 0, 11, 7.5, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = skin; g.fillRect(4, -9, 12, 3.5); g.fillRect(4, 5.5, 13, 3.5);
    g.beginPath(); g.arc(10, 0, 6, 0, Math.PI * 2); g.fill();
    g.fillStyle = HAIRS[look.hair] ?? '#222'; g.beginPath(); g.arc(8.5, 0, 5.4, Math.PI * 0.5, Math.PI * 1.5); g.fill();
    if (zombie) { g.fillStyle = 'rgba(70,6,8,0.8)'; g.beginPath(); g.ellipse(-12, 0, 5, 6, 0, 0, Math.PI * 2); g.fill(); }
  }
  weaponShape(g: CanvasRenderingContext2D, id: string) {
    g.save(); g.translate(12, 5);
    const c = (s: string, x: number, y: number, w: number, h: number) => { g.fillStyle = s; g.fillRect(x, y, w, h); };
    switch (id) {
      case 'taco': c('#8b6a44', 0, -1.5, 22, 3.5); c('#6d5234', 14, -2.5, 9, 5.5); break;
      case 'machado': c('#6b4f33', 0, -1.2, 22, 2.6); c('#9aa0a6', 17, -6, 6, 9); break;
      case 'facao': case 'katana': c('#2a2a2a', 0, -1.2, 5, 2.6); c('#c9ced3', 5, -1.5, id === 'katana' ? 24 : 18, 3); break;
      case 'faca': c('#2a2a2a', 0, -1, 4, 2); c('#c9ced3', 4, -1, 9, 2.4); break;
      case 'pecabra': c('#9b2c2c', 0, -1.2, 20, 2.6); c('#9b2c2c', 18, -4, 2.5, 5); break;
      case 'cano': c('#6f7478', 0, -1.4, 21, 3); break;
      case 'martelo': c('#6b4f33', 0, -1, 14, 2.4); c('#555b60', 12, -4, 4, 8); break;
      case 'pa': c('#6b4f33', 0, -1, 20, 2.4); c('#666b70', 18, -5, 8, 10); break;
      case 'frigideira': c('#2b2b2b', 0, -1, 9, 2.4); g.fillStyle = '#222'; g.beginPath(); g.arc(14, 0, 6, 0, Math.PI * 2); g.fill(); break;
      default: c('#888', 0, -1, 10, 2.4);
    }
    g.restore();
  }

  /* ───────── quadro ───────── */
  draw(ctx: CanvasRenderingContext2D, W: number, H: number, t: number, opts: { showAll?: boolean }) {
    const w = this.w; const me = w.P; if (!me) return;
    const scale = Math.max(0.9, Math.min(1.8, Math.min(W, H) / (10.5 * TS)));
    const camX = me.x * TS - W / 2 / scale, camY = me.y * TS - H / 2 / scale;
    ctx.fillStyle = '#070809'; ctx.fillRect(0, 0, W, H);
    ctx.save(); ctx.scale(scale, scale); ctx.translate(-camX, -camY);
    const vw = W / scale, vh = H / scale;
    const c0 = Math.floor(camX / (CH * TS)), c1 = Math.floor((camX + vw) / (CH * TS)), r0 = Math.floor(camY / (CH * TS)), r1 = Math.floor((camY + vh) / (CH * TS));
    for (let cy = r0; cy <= r1; cy++) for (let cx = c0; cx <= c1; cx++) if (cx >= 0 && cy >= 0 && cx * CH < MW && cy * CH < MH) ctx.drawImage(this.chunk(cx, cy), cx * CH * TS, cy * CH * TS);
    const inView = (x: number, y: number, m = 2) => x * TS > camX - m * TS && x * TS < camX + vw + m * TS && y * TS > camY - m * TS && y * TS < camY + vh + m * TS;
    // água viva
    // sangue
    for (const d of w.decals) if (inView(d.x, d.y)) { const s = d.r * TS * 2.2; ctx.globalAlpha = 0.9; ctx.drawImage(this.splats[d.k % this.splats.length], d.x * TS - s / 2, d.y * TS - s / 2, s, s); }
    ctx.globalAlpha = 1;
    // portas e janelas
    const tx0 = Math.max(0, Math.floor(camX / TS) - 1), tx1 = Math.min(MW - 1, Math.floor((camX + vw) / TS) + 1), ty0 = Math.max(0, Math.floor(camY / TS) - 1), ty1 = Math.min(MH - 1, Math.floor((camY + vh) / TS) + 1);
    for (let y = ty0; y <= ty1; y++) for (let x = tx0; x <= tx1; x++) {
      const i = idx(x, y), tt = w.m.tiles[i];
      if (tt === T.DOOR) this.door(ctx, x, y, w.m.doors.get(i));
      else if (tt === T.WINDOW) this.window(ctx, x, y, w.m.wins.get(i));
    }
    // fogo
    for (const f of w.fires.values()) if (inView(f.x, f.y, 4)) this.fire(ctx, f.x * TS, f.y * TS, f.camp ? 0.7 : f.r, t);
    // visibilidade
    const light = lightLevel(w.time);
    const visR = (light > 0.5 ? 22 : 6.5 + light * 6) * (hasEyes(me) ? 1.25 : 1) * (myopic(me) ? 0.8 : 1);
    const visible = (x: number, y: number) => {
      const d = Math.hypot(x - me.x, y - me.y);
      if (d < 1.6) return true;
      const flashOk = me.flash && d < 15 && Math.abs(Math.atan2(Math.sin(Math.atan2(y - me.y, x - me.x) - me.dir), Math.cos(Math.atan2(y - me.y, x - me.x) - me.dir))) < 0.55;
      const fireOk = [...w.fires.values()].some((f) => Math.hypot(f.x - x, f.y - y) < 4);
      if (d > visR && !flashOk && !fireOk) return false;
      return w.los(me.x, me.y, x, y);
    };
    // itens no chão e corpos
    for (const p of w.piles.values()) {
      if (!inView(p.x, p.y)) continue;
      if (p.corpse) { const lk = zLook(p.corpse.look); this.human(ctx, p.x * TS, p.y * TS, p.corpse.dir, lk, { t, dead: true, zombie: p.corpse.type === 'p' ? undefined : p.corpse.type, seed: p.corpse.look }); }
      if (p.items.length && (!p.corpse || visible(p.x, p.y))) { ctx.fillStyle = 'rgba(0,0,0,0.4)'; ctx.beginPath(); ctx.ellipse(p.x * TS + 2, p.y * TS + 3, 8, 5, 0, 0, Math.PI * 2); ctx.fill(); if (!p.corpse) { ctx.fillStyle = '#6b5a3e'; ctx.fillRect(p.x * TS - 7, p.y * TS - 6, 14, 11); ctx.fillStyle = '#8a7650'; ctx.fillRect(p.x * TS - 7, p.y * TS - 6, 14, 3); } else { ctx.strokeStyle = 'rgba(250,220,120,0.6)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(p.x * TS, p.y * TS, 15 + Math.sin(t * 3) * 1.5, 0, Math.PI * 2); ctx.stroke(); } }
    }
    // personagens ordenados por y
    const ents: { y: number; f: () => void }[] = [];
    for (const z of w.zeds.values()) {
      if (!inView(z.x, z.y) || z.hp <= 0) continue;
      const show = opts.showAll || visible(z.x, z.y);
      if (!show) continue;
      ents.push({ y: z.y, f: () => this.human(ctx, z.x * TS, z.y * TS, z.dir, zLook(z.seed), { t: t + z.seed, moving: z.st !== 'idle' && z.st !== 'bang' && !z.stun, zombie: z.type, seed: z.seed, down: z.down > 0, hit: z.stun > 0 ? z.stun : 0 }) });
      if (z.burn > 0) ents.push({ y: z.y + 0.01, f: () => this.fire(ctx, z.x * TS, z.y * TS - 6, 0.45, t + z.id) });
    }
    for (const p of w.players.values()) {
      if (!inView(p.x, p.y)) continue;
      const it = p.hand >= 0 ? p.inv[p.hand] : null;
      const wep = it?.d ?? (p as Player & { handDef?: string }).handDef;
      ents.push({ y: p.y, f: () => { this.human(ctx, p.x * TS, p.y * TS, p.dir, p.look, { t, moving: p.moving, weapon: wep, swing: p.swing, shot: p.shot, dead: p.dead, sleeping: p.sleeping }); if (p.id !== w.me) { ctx.font = 'bold 11px system-ui'; ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillText(p.name, p.x * TS + 1, p.y * TS - 21); ctx.fillStyle = '#e5e7eb'; ctx.fillText(p.name, p.x * TS, p.y * TS - 22); } } });
    }
    ents.sort((a, b) => a.y - b.y).forEach((e) => e.f());
    // telhados dos prédios onde eu não estou
    const myB = w.m.bld[idx(Math.floor(me.x), Math.floor(me.y))];
    for (const b of w.m.buildings) {
      if (b.id === myB) continue;
      if (b.x * TS > camX + vw || (b.x + b.w) * TS < camX || b.y * TS > camY + vh || (b.y + b.h) * TS < camY) continue;
      ctx.drawImage(this.roof(b.id), b.x * TS, b.y * TS);
    }
    // helicóptero
    if (w.heli) { const tt2 = (w.time - w.heli.at) / 30; if (tt2 >= 0 && tt2 <= 1) { const hx = (w.heli.x0 + (w.heli.x1 - w.heli.x0) * tt2) * TS, hy = (w.heli.y0 + (w.heli.y1 - w.heli.y0) * tt2) * TS; ctx.save(); ctx.translate(hx, hy); ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.beginPath(); ctx.ellipse(30, 40, 40, 16, 0, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#2f3a2c'; ctx.beginPath(); ctx.ellipse(0, 0, 28, 11, 0, 0, Math.PI * 2); ctx.fill(); ctx.fillRect(-60, -3, 40, 6); ctx.strokeStyle = 'rgba(30,30,30,0.6)'; ctx.lineWidth = 3; const a = t * 30; ctx.beginPath(); ctx.moveTo(Math.cos(a) * 45, Math.sin(a) * 45); ctx.lineTo(-Math.cos(a) * 45, -Math.sin(a) * 45); ctx.moveTo(Math.cos(a + 1.57) * 45, Math.sin(a + 1.57) * 45); ctx.lineTo(-Math.cos(a + 1.57) * 45, -Math.sin(a + 1.57) * 45); ctx.stroke(); ctx.restore(); } }
    ctx.restore();

    // ── luz e visão ──
    this.lighting(ctx, W, H, scale, camX, camY, me, light, visR, t);
    // névoa de cor (noite azulada), granulação e vinheta
    if (light < 1) { ctx.fillStyle = `rgba(8,16,34,${(1 - light) * 0.28})`; ctx.fillRect(0, 0, W, H); }
    ctx.globalAlpha = 1;
    const ox = Math.floor(Math.random() * 256), oy = Math.floor(Math.random() * 256);
    ctx.save(); ctx.translate(-ox, -oy); ctx.fillStyle = ctx.createPattern(this.grain, 'repeat')!; ctx.fillRect(0, 0, W + 256, H + 256); ctx.restore();
    const vg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.75);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.6)'); ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
    if (me.hp < 35 || me.zinf > 12) { ctx.fillStyle = `rgba(120,0,0,${(0.12 + Math.sin(t * 3) * 0.05) * (me.hp < 35 ? 1 : 0.6)})`; ctx.fillRect(0, 0, W, H); }
    // marca o explorado
    for (let j = -8; j <= 8; j++) for (let i = -8; i <= 8; i++) { const x = Math.floor(me.x) + i, y = Math.floor(me.y) + j; if (inb(x, y)) this.explored[idx(x, y)] = 1; }
  }
  lighting(ctx: CanvasRenderingContext2D, W: number, H: number, scale: number, camX: number, camY: number, me: Player, light: number, visR: number, t: number) {
    const d = this.dark; if (d.width !== W || d.height !== H) { d.width = W; d.height = H; }
    const g = d.getContext('2d')!;
    g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, W, H);
    const outside = 0.42 + (1 - light) * 0.52;
    g.fillStyle = `rgba(4,5,8,${outside})`; g.fillRect(0, 0, W, H);
    g.globalCompositeOperation = 'destination-out';
    const sx = (x: number) => (x * TS - camX) * scale, sy = (y: number) => (y * TS - camY) * scale;
    const cx = sx(me.x), cy = sy(me.y);
    const poly = (radius: number, a0 = -Math.PI, a1 = Math.PI, rays = 220) => {
      const pts: [number, number][] = [];
      for (let k = 0; k <= rays; k++) {
        const a = a0 + ((a1 - a0) * k) / rays; const cs = Math.cos(a), sn = Math.sin(a);
        let dist = radius;
        for (let s = 0.3; s < radius; s += 0.22) { const x = me.x + cs * s, y = me.y + sn * s; if (opaque(this.m, Math.floor(x), Math.floor(y))) { dist = s + 0.5; break; } }
        pts.push([sx(me.x + cs * dist), sy(me.y + sn * dist)]);
      }
      return pts;
    };
    const fillPoly = (pts: [number, number][], grad: CanvasGradient | string, center = true) => { g.fillStyle = grad; g.beginPath(); if (center) g.moveTo(cx, cy); pts.forEach(([x, y], i) => (i || center ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fill(); };
    const rad = (r: number, a: number) => { const gr = g.createRadialGradient(cx, cy, 0, cx, cy, r * TS * scale); gr.addColorStop(0, `rgba(0,0,0,${a})`); gr.addColorStop(0.7, `rgba(0,0,0,${a * 0.85})`); gr.addColorStop(1, 'rgba(0,0,0,0)'); return gr; };
    fillPoly(poly(visR), rad(visR, 1));
    if (me.flash) { const r = 15; fillPoly(poly(r, me.dir - 0.55, me.dir + 0.55, 70), rad(r, 0.95)); }
    // fogueiras e incêndios iluminam
    for (const f of this.w.fires.values()) { const x = sx(f.x), y = sy(f.y); const r = (f.camp ? 5 : 6) * TS * scale * (0.92 + Math.sin(t * 9 + f.x) * 0.05); const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(0,0,0,0.9)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); }
    g.globalCompositeOperation = 'source-over';
    ctx.drawImage(d, 0, 0);
    // brilho quente das chamas
    for (const f of this.w.fires.values()) { const x = sx(f.x), y = sy(f.y); const r = 4 * TS * scale; const gr = ctx.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(255,140,40,0.22)'); gr.addColorStop(1, 'rgba(255,140,40,0)'); ctx.fillStyle = gr; ctx.fillRect(x - r, y - r, r * 2, r * 2); }
    if (me.flash) { const gr = ctx.createRadialGradient(cx + Math.cos(me.dir) * 120 * scale, cy + Math.sin(me.dir) * 120 * scale, 0, cx + Math.cos(me.dir) * 120 * scale, cy + Math.sin(me.dir) * 120 * scale, 200 * scale); gr.addColorStop(0, 'rgba(255,240,200,0.07)'); gr.addColorStop(1, 'rgba(255,240,200,0)'); ctx.fillStyle = gr; ctx.fillRect(0, 0, W, H); }
  }
  door(ctx: CanvasRenderingContext2D, x: number, y: number, d?: { open: boolean; bar: number; broken?: boolean }) {
    if (!d) return;
    const vert = this.m.tiles[idx(x, y - 1)] === T.WALL || this.m.tiles[idx(x, y + 1)] === T.WALL;
    const px = x * TS, py = y * TS;
    ctx.save();
    if (d.broken) { ctx.fillStyle = '#3e2c1e'; ctx.save(); ctx.translate(px + 6, py + 20); ctx.rotate(0.7); ctx.fillRect(0, 0, 22, 5); ctx.restore(); ctx.restore(); return; }
    ctx.fillStyle = '#4a3423'; ctx.strokeStyle = '#2a1d13'; ctx.lineWidth = 1.5;
    if (!d.open) { if (vert) { ctx.fillRect(px + 11, py, 10, TS); ctx.strokeRect(px + 11, py, 10, TS); } else { ctx.fillRect(px, py + 11, TS, 10); ctx.strokeRect(px, py + 11, TS, 10); } ctx.fillStyle = '#b8a060'; if (vert) ctx.fillRect(px + 14, py + 20, 4, 3); else ctx.fillRect(px + 20, py + 14, 3, 4); }
    else { if (vert) { ctx.fillRect(px + 2, py, 26, 6); } else { ctx.fillRect(px, py + 2, 6, 26); } }
    for (let k = 0; k < d.bar; k++) { ctx.fillStyle = '#7a5c3a'; ctx.strokeStyle = '#3a2a1a'; ctx.save(); ctx.translate(px + 16, py + 16); ctx.rotate((vert ? Math.PI / 2 : 0) + (k % 2 ? 0.25 : -0.25)); ctx.fillRect(-19, -3 + (k - 1.5) * 4, 38, 5); ctx.strokeRect(-19, -3 + (k - 1.5) * 4, 38, 5); ctx.restore(); }
    ctx.restore();
  }
  window(ctx: CanvasRenderingContext2D, x: number, y: number, w?: { broken: boolean; bar: number }) {
    if (!w) return;
    const vert = this.m.tiles[idx(x, y - 1)] === T.WALL || this.m.tiles[idx(x, y + 1)] === T.WALL;
    const px = x * TS, py = y * TS;
    ctx.fillStyle = '#3a312c'; if (vert) { ctx.fillRect(px + 10, py, 12, TS); } else { ctx.fillRect(px, py + 10, TS, 12); }
    if (!w.broken) { ctx.fillStyle = 'rgba(140,175,190,0.55)'; if (vert) ctx.fillRect(px + 13, py + 2, 6, TS - 4); else ctx.fillRect(px + 2, py + 13, TS - 4, 6); }
    else { ctx.fillStyle = 'rgba(160,190,200,0.6)'; for (let k = 0; k < 4; k++) { const a = hash(x, y, k), b = hash(x, y, k + 9); ctx.beginPath(); if (vert) { ctx.moveTo(px + 13, py + a * TS); ctx.lineTo(px + 19, py + a * TS + 4); ctx.lineTo(px + 13 + b * 5, py + a * TS + 8); } else { ctx.moveTo(px + a * TS, py + 13); ctx.lineTo(px + a * TS + 4, py + 19); ctx.lineTo(px + a * TS + 8, py + 13 + b * 5); } ctx.fill(); } }
    for (let k = 0; k < w.bar; k++) { ctx.fillStyle = '#7a5c3a'; ctx.strokeStyle = '#3a2a1a'; ctx.lineWidth = 1.2; ctx.save(); ctx.translate(px + 16, py + 16); ctx.rotate((vert ? Math.PI / 2 : 0) + (k % 2 ? 0.2 : -0.2)); ctx.fillRect(-18, -3 + (k - 1.5) * 4, 36, 5); ctx.strokeRect(-18, -3 + (k - 1.5) * 4, 36, 5); ctx.restore(); }
  }
  fire(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, t: number) {
    const R = r * TS;
    if (r < 1) { ctx.fillStyle = '#3a2a1a'; ctx.fillRect(x - 10, y + 4, 20, 4); ctx.fillRect(x - 3, y - 2, 6, 12); }
    for (let k = 0; k < (r < 1 ? 6 : 16); k++) {
      const a = hash(k, 1, 2) * Math.PI * 2, d = hash(k, 2, 3) * R * 0.8;
      const fx = x + Math.cos(a) * d, fy = y + Math.sin(a) * d;
      const s = 6 + Math.sin(t * 12 + k) * 3 + hash(k, 3, 4) * 6;
      const gr = ctx.createRadialGradient(fx, fy, 0, fx, fy, s); gr.addColorStop(0, 'rgba(255,230,140,0.95)'); gr.addColorStop(0.45, 'rgba(255,120,30,0.75)'); gr.addColorStop(1, 'rgba(120,20,0,0)');
      ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(fx, fy - Math.abs(Math.sin(t * 7 + k)) * 4, s, 0, Math.PI * 2); ctx.fill();
    }
  }

  /* ───────── mapa da região ───────── */
  miniMap() {
    if (this.mini) return this.mini;
    const c = document.createElement('canvas'); c.width = MW; c.height = MH; const g = c.getContext('2d')!; const img = g.createImageData(MW, MH);
    const COL: Record<number, [number, number, number]> = { [T.GRASS]: [52, 66, 43], [T.DIRT]: [91, 74, 54], [T.ROAD]: [40, 41, 43], [T.SIDEWALK]: [90, 88, 82], [T.WOOD]: [110, 82, 58], [T.TILE]: [120, 118, 112], [T.CONCRETE]: [90, 90, 92], [T.WALL]: [30, 26, 24], [T.DOOR]: [140, 100, 60], [T.WINDOW]: [120, 150, 160], [T.WATER]: [30, 58, 70], [T.TREE]: [28, 42, 24], [T.BUSH]: [40, 58, 34], [T.FENCE]: [80, 62, 44], [T.PARKING]: [58, 59, 60], [T.CROPS]: [70, 90, 40], [T.SAND]: [133, 118, 89], [T.FIELD]: [77, 59, 41], [T.CARPET]: [80, 62, 72], [T.BRIDGE]: [80, 64, 46] };
    for (let i = 0; i < MW * MH; i++) { const col = COL[this.m.tiles[i]] ?? [0, 0, 0]; const b = this.m.bld[i] >= 0 && this.m.tiles[i] !== T.WALL ? 0.85 : 1; img.data[i * 4] = col[0] * b; img.data[i * 4 + 1] = col[1] * b; img.data[i * 4 + 2] = col[2] * b; img.data[i * 4 + 3] = 255; }
    g.putImageData(img, 0, 0); this.mini = c; return c;
  }
}

/* aparência de um zumbi a partir da semente */
const lookCache = new Map<number, Look>();
export function zLook(seed: number): Look {
  let l = lookCache.get(seed); if (l) return l;
  const R = (n: number) => hash(seed, n, 11);
  l = { body: R(1) < 0.5 ? 'm' : 'f', skin: Math.floor(R(2) * SKINS.length), hair: Math.floor(R(3) * HAIRS.length), hairStyle: 'curto', beard: R(4) < 0.3, shirt: CLOTHES[Math.floor(R(5) * CLOTHES.length)], pants: CLOTHES[Math.floor(R(6) * CLOTHES.length)] };
  lookCache.set(seed, l); return l;
}
const hasEyes = (p: Player) => p.traits.includes('olhos');
const myopic = (p: Player) => p.traits.includes('miope');
export type { Zed };
