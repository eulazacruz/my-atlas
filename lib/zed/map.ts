/* Terra Morta — gerador do mapa. Determinístico pela semente: os dois celulares geram exatamente a mesma cidade. */

export const TS = 32; // pixels por tile
export const MW = 224, MH = 224;

export enum T { GRASS, DIRT, ROAD, SIDEWALK, WOOD, TILE, CONCRETE, WALL, DOOR, WINDOW, WATER, TREE, BUSH, FENCE, PARKING, CROPS, SAND, FIELD, CARPET, BRIDGE, WOODWALL }
export const SOLID = new Set<number>([T.WALL, T.WATER, T.TREE, T.FENCE, T.WOODWALL]);
export const OPAQUE = new Set<number>([T.WALL, T.TREE, T.WOODWALL]);

export function rng(seed: number) {
  let a = seed >>> 0;
  const f = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  return {
    f, int: (a0: number, b: number) => a0 + Math.floor(f() * (b - a0 + 1)), pick: <X,>(arr: readonly X[]) => arr[Math.floor(f() * arr.length)],
    chance: (p: number) => f() < p,
  };
}
export const hash = (x: number, y: number, s = 0) => { let h = (x * 374761393 + y * 668265263 + s * 2147483647) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
function vnoise(x: number, y: number, s: number) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const sm = (t: number) => t * t * (3 - 2 * t);
  const a = hash(xi, yi, s), b = hash(xi + 1, yi, s), c = hash(xi, yi + 1, s), d = hash(xi + 1, yi + 1, s);
  const u = sm(xf), v = sm(yf);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export const fbm = (x: number, y: number, s: number) => vnoise(x, y, s) * 0.6 + vnoise(x * 2.1, y * 2.1, s + 7) * 0.3 + vnoise(x * 4.3, y * 4.3, s + 13) * 0.1;

export type ObjType = 'geladeira' | 'armario' | 'fogao' | 'pia' | 'mesa' | 'cadeira' | 'cama' | 'guarda' | 'comoda' | 'vaso' | 'pia_b' | 'banheira' | 'sofa' | 'tv' | 'estante' | 'prateleira' | 'balcao' | 'caixa' | 'bomba' | 'carro' | 'poco' | 'banco' | 'altar' | 'maca' | 'armario_med' | 'armario_pol' | 'mesa_escritorio' | 'carteira' | 'feno' | 'trator' | 'lixeira' | 'fogueira' | 'bau' | 'cama_imp' | 'coletor' | 'horta' | 'estacas' | 'onibus';
export interface Obj { id: number; x: number; y: number; w: number; h: number; type: ObjType; loot?: string; solid: boolean; color?: string; rot?: number; water?: boolean; fire?: boolean; gas?: boolean; bed?: boolean; wood?: boolean; grow?: number; built?: boolean }
export interface Building { id: number; x: number; y: number; w: number; h: number; kind: string; name: string; roof: string; prefab?: number; rot?: number }
/** prédios prontos do kit da cidade (largura x profundidade em tiles) */
export const PREFABS: { name: string; w: number; h: number; src: 'city' | 'ruins'; label?: string }[] = [
  { name: 'Building_Large_2', w: 21, h: 17, src: 'city' }, { name: 'Building_Medium_2_001', w: 15, h: 13, src: 'city' }, { name: 'Building_Small_1', w: 13, h: 15, src: 'city' },
  // prédios abandonados (vinish.dev, CC BY 4.0)
  { name: 'abandoned-factory', w: 22, h: 15, src: 'ruins', label: 'Fábrica abandonada' }, { name: 'abandoned-apartment-block', w: 15, h: 13, src: 'ruins', label: 'Conjunto residencial' },
  { name: 'abandoned-school', w: 21, h: 15, src: 'ruins', label: 'Colégio fechado' }, { name: 'derelict-warehouse', w: 17, h: 18, src: 'ruins', label: 'Armazém em ruínas' },
  { name: 'abandoned-gas-station', w: 17, h: 12, src: 'ruins', label: 'Posto abandonado' }, { name: 'abandoned-diner', w: 16, h: 9, src: 'ruins', label: 'Lanchonete da Estrada' },
  { name: 'abandoned-storefront', w: 9, h: 14, src: 'ruins', label: 'Loja saqueada' }, { name: 'collapsed-shack', w: 8, h: 6, src: 'ruins', label: 'Barraco desabado' },
  { name: 'boarded-up-house', w: 11, h: 12, src: 'ruins', label: 'Casa lacrada' },
];
const V3_ORDER = [0, 3, 4, 1, 5, 6, 2, 7, 8];
/** grade de colisão de cada prédio pronto (gerada a partir do modelo 3D): '#' parede, '.' livre */
const PREFAB_GRID: Record<string, string[]> = { 'Building_Large_2': ["#####################", "#...................#", "#...................#", "#...................#", "#...................#", "#...................#", "#...................#", "#...................#", "#...................#", "#...................#", "#...................#", "#...................#", "#...................#", "#...................#", "#...................#", "#...................#", "#########.###########"], 'Building_Medium_2_001': ["###############", "#.............#", "#.............#", "#.............#", "#.............#", "#.............#", "#.............#", "#.............#", "#.............#", "#.............#", "#.............#", "#.............#", "#######.#######"], 'Building_Small_1': ["#############", "#############", "#############", "#############", "#############", "#############", "#############", "#############", "#############", "#############", "#############", "#############", "#############", "......###....", "......#.#...."], 'abandoned-factory': ["###################...", "##................####", "##................####", "##................#.##", "##................#...", "##................#...", "##................#...", "##................#...", "##................#...", "##................#...", "##................#...", "###################...", "###################...", "......................", "......................"], 'abandoned-apartment-block': ["###############", "#.............#", "#.............#", "#.............#", "#.............#", "#.............#", "#.............#", "#.............#", "#.............#", "#.............#", "###############", "...............", "..............."], 'abandoned-school': ["#####################", "#####################", "#####################", "#####################", "#####################", "#####################", "#####################", "#####################", "#####################", "#####################", "#####################", ".#.####.########..##.", "........#...#........", "........#...#........", "................#...."], 'derelict-warehouse': [".................", "#################", "#...............#", "#...............#", "#...............#", "#...............#", "#...............#", "#...............#", "#...............#", "#...............#", "#...............#", "#...............#", "#...............#", "#################", "..###............", "..###............", "..###............", "...##............"], 'abandoned-gas-station': [".......#.........", "..######.........", "..##...#.........", "..##...#.........", "..#######.....#..", "..#######.....#..", "........##...#...", ".................", ".......###....#..", ".......##...###..", ".................", "...............#."], 'abandoned-diner': ["...#############", "...#############", "...#..........##", "...#..........##", "...#..........##", "...#############", "...############.", ".#..............", ".#.............."], 'abandoned-storefront': ["#########", "#########", "#.......#", "#.......#", "#.......#", "#.......#", "#.......#", "#.......#", "#.......#", "#.......#", "#########", ".###.####", "##.......", "##......."], 'collapsed-shack': [".#####..", "##...#..", "##...#..", ".#####..", ".#####..", "........"], 'boarded-up-house': ["...........", ".##########", ".##########", ".#.......##", ".#.......##", ".#.......##", ".#.......##", ".#.......##", ".##########", "..########.", "...........", ".##..###..."] };
/** porta de entrada (primeira coordenada vira porta; as seguintes viram piso) e piso interno, para os prédios que dá para entrar */
const PREFAB_DOOR: Record<string, { door: [number, number][]; floor: number }> = {
  'collapsed-shack': { door: [[2, 4]], floor: 4 }, 'boarded-up-house': { door: [[5, 9], [5, 8]], floor: 4 },
  'abandoned-diner': { door: [[15, 3], [14, 3]], floor: 5 }, 'abandoned-storefront': { door: [[4, 10]], floor: 5 },
};
/** ocupa o terreno do prédio pronto: paredes onde o modelo tem parede, calçada em volta e piso por dentro */
function stampPrefab(pf: { name: string; w: number; h: number }, x: number, y: number, id: number, set: (i: number, j: number, t: number) => void, bld: Int16Array | Int32Array | number[], doors: Map<number, DoorState>, locked: boolean) {
  const g = PREFAB_GRID[pf.name];
  if (!g) { for (let j = y; j < y + pf.h; j++) for (let i = x; i < x + pf.w; i++) { set(i, j, T.WALL); bld[idx(i, j)] = id; } return [] as [number, number][]; }
  // o que é alcançável a partir da borda é área externa; o resto é interior
  const out = new Set<number>(); const q: [number, number][] = [];
  for (let j = 0; j < pf.h; j++) for (let i = 0; i < pf.w; i++) if ((i === 0 || j === 0 || i === pf.w - 1 || j === pf.h - 1) && g[j][i] === '.') { out.add(j * pf.w + i); q.push([i, j]); }
  while (q.length) { const [i, j] = q.pop()!; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const ni = i + a, nj = j + b; if (ni < 0 || nj < 0 || ni >= pf.w || nj >= pf.h || g[nj][ni] !== '.' || out.has(nj * pf.w + ni)) continue; out.add(nj * pf.w + ni); q.push([ni, nj]); } }
  const D = PREFAB_DOOR[pf.name]; const inner: [number, number][] = [];
  for (let j = 0; j < pf.h; j++) for (let i = 0; i < pf.w; i++) {
    const X = x + i, Y = y + j; bld[idx(X, Y)] = id;
    if (g[j][i] === '#') set(X, Y, T.WALL);
    else if (out.has(j * pf.w + i)) set(X, Y, T.CONCRETE);
    else if (D) { set(X, Y, D.floor); inner.push([X, Y]); } else set(X, Y, T.WALL);
  }
  if (D) D.door.forEach(([i, j], k) => { if (k === 0) { set(x + i, y + j, T.DOOR); doors.set(idx(x + i, y + j), { open: false, locked, hp: 90, bar: 0 }); } else { set(x + i, y + j, D.floor); inner.push([x + i, y + j]); } });
  return inner;
}
export interface DoorState { open: boolean; locked: boolean; hp: number; bar: number; bhp?: number; broken?: boolean }
export interface WinState { broken: boolean; bar: number; hp: number; bhp?: number }
export interface Zone { x: number; y: number; w: number; h: number; name: string }

export interface GameMap {
  seed: number; tiles: Uint8Array; bld: Int16Array; objAt: Int32Array; objs: Obj[]; buildings: Building[]; zones: Zone[];
  doors: Map<number, DoorState>; wins: Map<number, WinState>; spawns: { x: number; y: number; w: number }[]; start: { x: number; y: number };
}
export const idx = (x: number, y: number) => y * MW + x;
export const inb = (x: number, y: number) => x >= 0 && y >= 0 && x < MW && y < MH;

const ROOFS = ['#3d3532', '#4a3b33', '#2f3438', '#45403a', '#3a2f2f', '#353a33', '#514338'];
const CAR = ['#5c6a73', '#7a2f2b', '#2c3e50', '#8b8b83', '#3b4d3a', '#a3967a', '#1f1f22', '#6e5a3e'];
const STREETS = ['Rua das Palmeiras', 'Rua São José', 'Av. Brasil', 'Rua do Sol', 'Rua da Paz', 'Rua Esperança', 'Rua 7 de Setembro', 'Rua Boa Vista'];

export function generate(seed: number, ver = 1): GameMap {
  const R = rng(seed);
  const tiles = new Uint8Array(MW * MH).fill(T.GRASS);
  const bld = new Int16Array(MW * MH).fill(-1);
  const objAt = new Int32Array(MW * MH).fill(-1);
  const objs: Obj[] = []; const buildings: Building[] = []; const zones: Zone[] = [];
  const doors = new Map<number, DoorState>(); const wins = new Map<number, WinState>();
  const spawns: { x: number; y: number; w: number }[] = [];
  const set = (x: number, y: number, t: number) => { if (inb(x, y)) tiles[idx(x, y)] = t; };
  const get = (x: number, y: number) => (inb(x, y) ? tiles[idx(x, y)] : T.WALL);
  const rect = (x: number, y: number, w: number, h: number, t: number) => { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) set(i, j, t); };
  const free = (x: number, y: number, w: number, h: number) => { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) { if (!inb(i, j) || objAt[idx(i, j)] >= 0) return false; } return true; };
  const addObj = (o: Omit<Obj, 'id'>) => { const id = objs.length; objs.push({ ...o, id }); for (let j = o.y; j < o.y + o.h; j++) for (let i = o.x; i < o.x + o.w; i++) if (inb(i, j)) objAt[idx(i, j)] = id; return id; };

  /* ── terreno: mata, campos, lago e rio ── */
  for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
    const n = fbm(x / 22, y / 22, seed);
    const far = Math.max(Math.abs(x - 132) / 70, Math.abs(y - 112) / 82);
    if (far > 1 && n > 0.47) set(x, y, hash(x, y, seed + 3) < 0.55 ? T.TREE : hash(x, y, seed + 4) < 0.3 ? T.BUSH : T.GRASS);
    else if (far > 0.95 && n > 0.62) set(x, y, T.TREE);
    if (hash(x, y, seed + 9) < 0.012 && tiles[idx(x, y)] === T.GRASS) set(x, y, T.BUSH);
  }
  // rio sinuoso a oeste
  for (let y = 0; y < MH; y++) {
    const cx = 26 + Math.sin(y / 17 + seed) * 6 + (fbm(0, y / 9, seed + 21) - 0.5) * 8;
    for (let x = Math.floor(cx - 6); x <= cx + 6; x++) { const d = Math.abs(x - cx); if (d < 3.2) set(x, y, T.WATER); else if (d < 4.6) set(x, y, T.SAND); else if (get(x, y) === T.TREE) set(x, y, T.GRASS); }
  }
  // lago a sudeste
  const lx = 190 + R.int(-6, 6), ly = 196 + R.int(-4, 4);
  for (let y = ly - 14; y < ly + 14; y++) for (let x = lx - 18; x < lx + 18; x++) {
    const d = Math.hypot((x - lx) / 16, (y - ly) / 11) + (fbm(x / 5, y / 5, seed + 5) - 0.5) * 0.35;
    if (d < 0.85) set(x, y, T.WATER); else if (d < 1) set(x, y, T.SAND);
  }
  zones.push({ x: 0, y: 0, w: 46, h: MH, name: 'Rio Paraíba' }, { x: lx - 18, y: ly - 14, w: 36, h: 28, name: 'Lagoa Escura' });

  /* ── cidade: grade de ruas ── */
  const X0 = 66, X1 = 208, Y0 = 26, Y1 = 196;
  const vRoads: number[] = []; const hRoads: number[] = [];
  for (let x = X0; x <= X1; x += 28) vRoads.push(x);
  for (let y = Y0; y <= Y1; y += 24) hRoads.push(y);
  const road = (x: number, y: number, w: number, h: number) => { rect(x - 1, y - 1, w + 2, h + 2, T.SIDEWALK); rect(x, y, w, h, T.ROAD); };
  for (const x of vRoads) road(x, Y0, 3, Y1 - Y0 + 3);
  for (const y of hRoads) road(X0, y, X1 - X0 + 3, 3);
  // rodovia que vem do oeste, cruza o rio por uma ponte e atravessa a cidade
  const hy = hRoads[3];
  for (let x = 0; x < X0; x++) { for (let k = 0; k < 3; k++) { const t0 = get(x, hy + k); set(x, hy + k, t0 === T.WATER || t0 === T.SAND ? T.BRIDGE : T.ROAD); } if (get(x, hy - 1) !== T.WATER) set(x, hy - 1, T.DIRT); if (get(x, hy + 3) !== T.WATER) set(x, hy + 3, T.DIRT); }
  for (let x = X1 + 3; x < MW; x++) rect(x, hy, 1, 3, T.ROAD);
  // estradas de terra para as fazendas
  const dirtRoad = (x0: number, y0: number, x1: number, y1: number) => {
    let x = x0, y = y0;
    while (x !== x1 || y !== y1) { for (let k = 0; k < 2; k++) { const t0 = get(x, y + k); if (t0 !== T.WATER && t0 !== T.ROAD) set(x, y + k, T.DIRT); const t1 = get(x + k, y); if (t1 !== T.WATER && t1 !== T.ROAD) set(x + k, y, T.DIRT); } if (x !== x1) x += Math.sign(x1 - x); else y += Math.sign(y1 - y); }
  };
  zones.push({ x: X0, y: Y0, w: X1 - X0, h: Y1 - Y0, name: 'Nova Esperança' });

  /* ── construção de prédios ── */
  const makeBuilding = (x: number, y: number, w: number, h: number, kind: string, name: string, door: 'n' | 's' | 'e' | 'w', floor: number) => {
    const id = buildings.length;
    buildings.push({ id, x, y, w, h, kind, name, roof: R.pick(ROOFS) });
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) { set(i, j, floor); bld[idx(i, j)] = id; }
    for (let i = x; i < x + w; i++) { set(i, y, T.WALL); set(i, y + h - 1, T.WALL); }
    for (let j = y; j < y + h; j++) { set(x, j, T.WALL); set(x + w - 1, j, T.WALL); }
    const placeDoor = (dx: number, dy: number, locked: boolean) => { set(dx, dy, T.DOOR); doors.set(idx(dx, dy), { open: false, locked, hp: 100, bar: 0 }); };
    // porta da frente
    const df = door === 'n' ? [x + Math.floor(w / 2), y] : door === 's' ? [x + Math.floor(w / 2), y + h - 1] : door === 'w' ? [x, y + Math.floor(h / 2)] : [x + w - 1, y + Math.floor(h / 2)];
    placeDoor(df[0], df[1], R.chance(0.35));
    // porta dos fundos em casas e prédios grandes
    if (w * h > 70 && R.chance(0.75)) {
      const db = door === 'n' ? [x + 2 + R.int(0, w - 5), y + h - 1] : door === 's' ? [x + 2 + R.int(0, w - 5), y] : door === 'w' ? [x + w - 1, y + 2 + R.int(0, h - 5)] : [x, y + 2 + R.int(0, h - 5)];
      placeDoor(db[0], db[1], R.chance(0.5));
    }
    // janelas
    const isCorner = (i: number, j: number) => (i === x || i === x + w - 1) && (j === y || j === y + h - 1);
    const winGap = kind === 'galpao' ? 6 : 3;
    for (let i = x + 2; i < x + w - 2; i += winGap) for (const j of [y, y + h - 1]) if (get(i, j) === T.WALL && get(i - 1, j) === T.WALL && get(i + 1, j) === T.WALL && !isCorner(i, j)) { set(i, j, T.WINDOW); wins.set(idx(i, j), { broken: R.chance(0.12), bar: 0, hp: 25 }); }
    for (let j = y + 2; j < y + h - 2; j += winGap) for (const i of [x, x + w - 1]) if (get(i, j) === T.WALL && get(i, j - 1) === T.WALL && get(i, j + 1) === T.WALL) { set(i, j, T.WINDOW); wins.set(idx(i, j), { broken: R.chance(0.12), bar: 0, hp: 25 }); }
    return { id, df };
  };

  // divide o interior em cômodos (BSP)
  type Room = { x: number; y: number; w: number; h: number };
  const split = (r: Room, min: number, depth: number, out: Room[], bid: number) => {
    const canV = r.w >= min * 2 + 1, canH = r.h >= min * 2 + 1;
    if (depth <= 0 || (!canV && !canH) || (r.w * r.h < min * min * 2.2 && depth < 3)) { out.push(r); return; }
    const vert = canV && (!canH || r.w > r.h ? true : R.chance(0.3));
    if (vert) {
      const sx = r.x + R.int(min, r.w - min - 1);
      for (let j = r.y; j < r.y + r.h; j++) set(sx, j, T.WALL);
      const dy = r.y + R.int(0, r.h - 1); set(sx, dy, T.DOOR); doors.set(idx(sx, dy), { open: R.chance(0.6), locked: false, hp: 70, bar: 0 });
      split({ x: r.x, y: r.y, w: sx - r.x, h: r.h }, min, depth - 1, out, bid); split({ x: sx + 1, y: r.y, w: r.x + r.w - sx - 1, h: r.h }, min, depth - 1, out, bid);
    } else {
      const sy = r.y + R.int(min, r.h - min - 1);
      for (let i = r.x; i < r.x + r.w; i++) set(i, sy, T.WALL);
      const dx = r.x + R.int(0, r.w - 1); set(dx, sy, T.DOOR); doors.set(idx(dx, sy), { open: R.chance(0.6), locked: false, hp: 70, bar: 0 });
      split({ x: r.x, y: r.y, w: r.w, h: sy - r.y }, min, depth - 1, out, bid); split({ x: r.x, y: sy + 1, w: r.w, h: r.y + r.h - sy - 1 }, min, depth - 1, out, bid);
    }
  };
  // tiles livres encostados na parede, longe de portas
  const nearDoor = (i: number, j: number) => [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]].some(([a, b]) => get(i + a, j + b) === T.DOOR);
  const wallSpots = (r: Room) => {
    const s: [number, number][] = [];
    for (let j = r.y; j < r.y + r.h; j++) for (let i = r.x; i < r.x + r.w; i++) {
      const t0 = get(i, j); if (t0 === T.WALL || t0 === T.DOOR || t0 === T.WINDOW) continue;
      const wall = [get(i - 1, j), get(i + 1, j), get(i, j - 1), get(i, j + 1)].some((q) => q === T.WALL || q === T.WINDOW);
      if (wall && !nearDoor(i, j) && objAt[idx(i, j)] < 0) s.push([i, j]);
    }
    return s;
  };
  const putAt = (r: Room, type: ObjType, w: number, h: number, extra: Partial<Obj> = {}) => {
    const spots = wallSpots(r);
    for (let tries = 0; tries < 30 && spots.length; tries++) {
      const [i, j] = spots[Math.floor(R.f() * spots.length)];
      const ww = R.chance(0.5) ? w : h, hh = ww === w ? h : w;
      if (i + ww > r.x + r.w || j + hh > r.y + r.h) continue;
      if (!free(i, j, ww, hh)) continue;
      let bad = false; for (let b = j; b < j + hh; b++) for (let a = i; a < i + ww; a++) { if (nearDoor(a, b) || get(a, b) === T.WALL || get(a, b) === T.DOOR) bad = true; }
      if (bad) continue;
      return addObj({ x: i, y: j, w: ww, h: hh, type, solid: true, ...extra });
    }
    return -1;
  };

  const furnishHouse = (b: { x: number; y: number; w: number; h: number }, bid: number) => {
    const rooms: Room[] = [];
    split({ x: b.x + 1, y: b.y + 1, w: b.w - 2, h: b.h - 2 }, 3, 3, rooms, bid);
    rooms.sort((a, c) => c.w * c.h - a.w * a.h);
    rooms.forEach((r, k) => {
      const kind = k === 0 ? 'sala' : k === 1 ? 'cozinha' : k === rooms.length - 1 && rooms.length > 3 ? 'banheiro' : 'quarto';
      const fl = kind === 'cozinha' || kind === 'banheiro' ? T.TILE : kind === 'quarto' ? T.CARPET : T.WOOD;
      for (let j = r.y; j < r.y + r.h; j++) for (let i = r.x; i < r.x + r.w; i++) if (get(i, j) !== T.WALL && get(i, j) !== T.DOOR) set(i, j, fl);
      if (kind === 'cozinha') { putAt(r, 'geladeira', 1, 1, { loot: 'geladeira' }); putAt(r, 'armario', 2, 1, { loot: 'armario_cozinha', wood: true }); putAt(r, 'fogao', 1, 1, { fire: true }); putAt(r, 'pia', 1, 1, { water: true, loot: 'armario_cozinha' }); if (r.w > 4 && r.h > 4 && free(r.x + 2, r.y + 2, 2, 1)) addObj({ x: r.x + 2, y: r.y + 2, w: 2, h: 1, type: 'mesa', solid: true, wood: true }); }
      if (kind === 'quarto') { putAt(r, 'cama', 2, 1, { bed: true, color: R.pick(['#6d5a7a', '#5a6d7a', '#7a5a5a', '#5f6a55']) }); putAt(r, 'guarda', 2, 1, { loot: 'guarda_roupa', wood: true }); putAt(r, 'comoda', 1, 1, { loot: 'comoda', wood: true }); }
      if (kind === 'banheiro') { putAt(r, 'vaso', 1, 1, { water: true }); putAt(r, 'pia_b', 1, 1, { water: true, loot: 'banheiro' }); putAt(r, 'banheira', 2, 1, {}); }
      if (kind === 'sala') { putAt(r, 'sofa', 2, 1, { color: R.pick(['#5a4636', '#3e4a52', '#5b3d3d', '#4b5a45']), wood: true }); putAt(r, 'tv', 1, 1, {}); putAt(r, 'estante', 2, 1, { loot: 'estante', wood: true }); }
      if (R.chance(0.35)) spawns.push({ x: r.x + r.w / 2, y: r.y + r.h / 2, w: 1 });
    });
  };

  const storeShelves = (b: { x: number; y: number; w: number; h: number }, loot: string, counter = true) => {
    for (let i = b.x + 2; i < b.x + b.w - 2; i += 3) {
      const y0 = b.y + 3, len = b.h - 6;
      if (len < 2) continue;
      if (free(i, y0, 1, len)) addObj({ x: i, y: y0, w: 1, h: len, type: 'prateleira', loot, solid: true });
    }
    if (counter && free(b.x + 1, b.y + b.h - 3, 2, 1)) addObj({ x: b.x + 1, y: b.y + b.h - 3, w: 2, h: 1, type: 'balcao', loot: 'posto', solid: true });
  };

  /* ── quarteirões ── */
  const cx = (vRoads[Math.floor(vRoads.length / 2)] + vRoads[Math.floor(vRoads.length / 2) - 1]) / 2;
  const cy = (hRoads[3] + hRoads[2]) / 2;
  const specials = ['mercado', 'farmacia', 'policia', 'hospital', 'armas', 'ferragens', 'escola', 'igreja', 'mercado', 'galpao', 'galpao', 'farmacia'];
  const blocks: { x: number; y: number; w: number; h: number; d: number }[] = [];
  for (let a = 0; a < vRoads.length - 1; a++) for (let c = 0; c < hRoads.length - 1; c++) {
    const x = vRoads[a] + 5, y = hRoads[c] + 5, w = vRoads[a + 1] - vRoads[a] - 6, h = hRoads[c + 1] - hRoads[c] - 6;
    blocks.push({ x, y, w, h, d: Math.hypot(x + w / 2 - cx, y + h / 2 - cy) });
  }
  blocks.sort((p, q) => p.d - q.d);
  let si = 0; let street = 0; let prefabs = 0; const prefabInner: [number, string, [number, number][]][] = [];
  const PREDIOS = ['Edifício Atlântico', 'Hotel Central', 'Edifício São Paulo', 'Banco do Povo', 'Edifício Aurora', 'Prédio da Prefeitura', 'Edifício Esperança'];
  for (const bk of blocks) {
    const special = si < specials.length && (bk.d < 70 || R.chance(0.15)) ? specials[si++] : null;
    if (special) {
      const kind = special;
      const NAMES: Record<string, string> = { mercado: 'Mercado Bom Preço', farmacia: 'Farmácia Popular', policia: 'Delegacia de Polícia', hospital: 'Hospital Municipal', armas: 'Casa de Caça e Pesca', ferragens: 'Ferragens Silva', escola: 'Escola Estadual', igreja: 'Igreja Matriz', galpao: 'Galpão Industrial' };
      const w = kind === 'hospital' || kind === 'galpao' || kind === 'escola' ? bk.w - 2 : Math.min(bk.w - 2, 16 + R.int(0, 4));
      const h = kind === 'hospital' || kind === 'escola' ? bk.h - 2 : Math.min(bk.h - 2, 12 + R.int(0, 3));
      const x = bk.x + 1, y = bk.y + Math.floor((bk.h - h) / 2);
      const floor = kind === 'galpao' ? T.CONCRETE : kind === 'igreja' ? T.WOOD : T.TILE;
      const { id, df } = makeBuilding(x, y, w, h, kind, NAMES[kind], 'w', floor);
      // estacionamento ao lado
      for (let j = bk.y; j < bk.y + bk.h; j++) for (let i = x + w; i < bk.x + bk.w; i++) if (bld[idx(i, j)] < 0) set(i, j, T.PARKING);
      const inner = { x: x + 1, y: y + 1, w: w - 2, h: h - 2 };
      if (kind === 'mercado') storeShelves({ x, y, w, h }, 'mercado');
      else if (kind === 'farmacia') storeShelves({ x, y, w, h }, 'farmacia');
      else if (kind === 'armas') storeShelves({ x, y, w, h }, 'armas');
      else if (kind === 'ferragens') storeShelves({ x, y, w, h }, 'ferragens');
      else if (kind === 'galpao') { for (let k = 0; k < (w * h) / 14; k++) { const i = inner.x + R.int(1, inner.w - 3), j = inner.y + R.int(1, inner.h - 3); if (free(i, j, 2, 2)) addObj({ x: i, y: j, w: 2, h: 2, type: 'caixa', loot: 'caixa', solid: true, wood: true }); } }
      else if (kind === 'igreja') { for (let j = inner.y + 2; j < inner.y + inner.h - 3; j += 2) { if (free(inner.x + 2, j, Math.floor(inner.w / 2) - 2, 1)) addObj({ x: inner.x + 2, y: j, w: Math.floor(inner.w / 2) - 2, h: 1, type: 'banco', solid: true, wood: true }); const x2 = inner.x + Math.floor(inner.w / 2) + 1; if (free(x2, j, Math.floor(inner.w / 2) - 2, 1)) addObj({ x: x2, y: j, w: Math.floor(inner.w / 2) - 2, h: 1, type: 'banco', solid: true, wood: true }); } addObj({ x: inner.x + inner.w - 2, y: inner.y + Math.floor(inner.h / 2) - 1, w: 1, h: 2, type: 'altar', solid: true, loot: 'igreja' }); }
      else {
        const rooms: Room[] = []; split(inner, 4, 3, rooms, id);
        for (const r of rooms) {
          if (kind === 'hospital') { for (let k = 0; k < 3; k++) putAt(r, 'maca', 2, 1, { bed: true }); putAt(r, 'armario_med', 1, 1, { loot: 'hospital' }); putAt(r, 'pia_b', 1, 1, { water: true, loot: 'banheiro' }); spawns.push({ x: r.x + r.w / 2, y: r.y + r.h / 2, w: 3 }); }
          if (kind === 'policia') { putAt(r, 'armario_pol', 1, 1, { loot: 'policia' }); putAt(r, 'mesa_escritorio', 2, 1, { loot: 'comoda' }); spawns.push({ x: r.x + r.w / 2, y: r.y + r.h / 2, w: 2 }); }
          if (kind === 'escola') { for (let j = r.y + 1; j < r.y + r.h - 1; j += 2) for (let i = r.x + 1; i < r.x + r.w - 1; i += 2) if (free(i, j, 1, 1) && !nearDoor(i, j)) addObj({ x: i, y: j, w: 1, h: 1, type: 'carteira', solid: true, wood: true }); putAt(r, 'armario', 2, 1, { loot: 'escola' }); }
        }
      }
      for (let k = 0; k < (kind === 'hospital' ? 14 : kind === 'policia' ? 8 : 5); k++) spawns.push({ x: x + 2 + R.f() * (w - 4), y: y + 2 + R.f() * (h - 4), w: 1 });
      spawns.push({ x: df[0] - 2, y: df[1], w: 3 });
      continue;
    }
    // centro (mapa v2): prédios altos fechados
    if (ver >= 2 && prefabs < (ver >= 3 ? 9 : 7) && bk.d < (ver >= 3 ? 95 : 80) && hash(bk.x, bk.y, seed + 41) < 0.7) {
      const k = ver >= 3 ? V3_ORDER[prefabs % V3_ORDER.length] : prefabs % 3; const pf = PREFABS[k]; prefabs++;
      rect(bk.x - 1, bk.y - 1, bk.w + 2, bk.h + 2, T.SIDEWALK);
      const x = bk.x + Math.floor((bk.w - pf.w) / 2), y = bk.y + Math.floor((bk.h - pf.h) / 2);
      const id = buildings.length;
      buildings.push({ id, x, y, w: pf.w, h: pf.h, kind: 'predio', name: pf.label ?? PREDIOS[(prefabs - 1) % PREDIOS.length], roof: '#333', prefab: k, rot: 0 });
      if (ver >= 3) prefabInner.push([id, pf.name, stampPrefab(pf, x, y, id, set, bld, doors, hash(x, y, 3) < 0.25)]); else for (let j = y; j < y + pf.h; j++) for (let i = x; i < x + pf.w; i++) { set(i, j, T.WALL); bld[idx(i, j)] = id; }
      for (let q = 0; q < 4; q++) spawns.push({ x: bk.x + R.f() * bk.w, y: q % 2 ? bk.y - 0.5 : bk.y + bk.h + 0.5, w: 2 });
      continue;
    }
    // bairro residencial: lotes com casas
    const cols = Math.max(1, Math.floor(bk.w / 12)), rows = Math.max(1, Math.floor(bk.h / 9));
    const lw = Math.floor(bk.w / cols), lh = Math.floor(bk.h / rows);
    for (let a = 0; a < cols; a++) for (let c = 0; c < rows; c++) {
      const x0 = bk.x + a * lw, y0 = bk.y + c * lh;
      if (ver >= 3 && lw >= 9 && lh >= 7 && R.chance(0.07)) { // barraco desabado
        const pf = PREFABS[10]; const x = x0 + Math.floor((lw - pf.w) / 2), y = y0 + Math.floor((lh - pf.h) / 2); const id = buildings.length;
        buildings.push({ id, x, y, w: pf.w, h: pf.h, kind: 'predio', name: pf.label!, roof: '#333', prefab: 10, rot: 0 });
        prefabInner.push([id, pf.name, stampPrefab(pf, x, y, id, set, bld, doors, false)]);
        continue;
      }
      if (R.chance(0.08)) { // terreno baldio / pracinha
        for (let k = 0; k < 4; k++) { const i = x0 + R.int(1, lw - 2), j = y0 + R.int(1, lh - 2); if (get(i, j) === T.GRASS) set(i, j, R.chance(0.5) ? T.TREE : T.BUSH); }
        continue;
      }
      const w = Math.max(7, lw - R.int(2, 4)), h = Math.max(6, lh - R.int(1, 3));
      const x = x0 + Math.floor((lw - w) / 2), y = y0 + Math.floor((lh - h) / 2);
      const side: 'n' | 's' = c === 0 ? 'n' : 's';
      const { id } = makeBuilding(x, y, w, h, 'casa', `Casa · ${STREETS[street++ % STREETS.length]}, ${R.int(10, 990)}`, side, T.WOOD);
      furnishHouse({ x, y, w, h }, id);
      // quintal: cerca baixa nos fundos, arbustos
      if (R.chance(0.5)) for (let i = x0; i < x0 + lw; i++) { const j = side === 'n' ? y0 + lh - 1 : y0; if (get(i, j) === T.GRASS) set(i, j, T.FENCE); }
      if (R.chance(0.6)) { const i = x0 + R.int(0, lw - 1), j = y0 + R.int(0, lh - 1); if (get(i, j) === T.GRASS) set(i, j, T.TREE); }
      if (R.chance(0.3)) { const i = x0 + R.int(0, lw - 1), j = y0 + R.int(0, lh - 1); if (get(i, j) === T.GRASS && free(i, j, 1, 1)) addObj({ x: i, y: j, w: 1, h: 1, type: 'lixeira', solid: true, loot: 'caixa' }); }
    }
  }

  /* ── posto de gasolina na entrada da cidade ── */
  {
    const x = X0 - 16, y = hy - 12;
    rect(x - 1, y - 1, 15, 11, T.PARKING);
    makeBuilding(x, y, 7, 6, 'posto', 'Posto Estrela', 'e', T.TILE);
    addObj({ x: x + 1, y: y + 1, w: 2, h: 1, type: 'prateleira', loot: 'posto', solid: true });
    addObj({ x: x + 4, y: y + 3, w: 1, h: 2, type: 'balcao', loot: 'posto', solid: true });
    for (const [i, j] of [[x + 9, y + 2], [x + 11, y + 2], [x + 9, y + 6], [x + 11, y + 6]]) addObj({ x: i, y: j, w: 1, h: 1, type: 'bomba', solid: true, gas: true });
    zones.push({ x: x - 1, y: y - 1, w: 15, h: 11, name: 'Posto Estrela' });
    spawns.push({ x: x + 8, y: y + 4, w: 3 });
  }

  /* ── fazendas ── */
  const farm = (fx: number, fy: number, name: string) => {
    rect(fx, fy, 30, 22, T.GRASS);
    for (let i = fx; i < fx + 30; i++) { set(i, fy, T.FENCE); set(i, fy + 21, T.FENCE); }
    for (let j = fy; j < fy + 22; j++) { set(fx, j, T.FENCE); set(fx + 29, j, T.FENCE); }
    set(fx + 14, fy + 21, T.DIRT); set(fx + 15, fy + 21, T.DIRT);
    const { id } = makeBuilding(fx + 3, fy + 3, 11, 8, 'casa', `Sede da ${name}`, 's', T.WOOD);
    furnishHouse({ x: fx + 3, y: fy + 3, w: 11, h: 8 }, id);
    const g = makeBuilding(fx + 18, fy + 2, 9, 8, 'galpao', `Celeiro da ${name}`, 's', T.DIRT);
    for (let k = 0; k < 4; k++) { const i = fx + 19 + R.int(0, 5), j = fy + 3 + R.int(0, 4); if (free(i, j, 1, 1)) addObj({ x: i, y: j, w: 1, h: 1, type: k < 2 ? 'feno' : 'caixa', loot: k < 2 ? undefined : 'fazenda', solid: true, wood: true }); }
    void g;
    for (let j = fy + 13; j < fy + 20; j++) for (let i = fx + 2; i < fx + 27; i++) set(i, j, (j - fy) % 2 ? T.CROPS : T.FIELD);
    addObj({ x: fx + 15, y: fy + 11, w: 1, h: 1, type: 'poco', solid: true, water: true });
    if (R.chance(0.7)) addObj({ x: fx + 22, y: fy + 11, w: 2, h: 1, type: 'trator', solid: true, loot: 'porta_malas', color: '#7a3b22' });
    zones.push({ x: fx, y: fy, w: 30, h: 22, name });
    spawns.push({ x: fx + 15, y: fy + 15, w: 2 });
    return [fx + 14, fy + 22] as const;
  };
  const f1 = farm(48, 4, 'Fazenda Santa Rita');
  dirtRoad(f1[0], f1[1], vRoads[0] - 1, hRoads[0] + 1);
  const f2 = farm(40, MH - 30, 'Sítio Boa Sorte');
  dirtRoad(f2[0], f2[1] - 22, vRoads[0] - 1, hRoads[hRoads.length - 1] + 1);
  const f3 = farm(MW - 44, 2, 'Fazenda Três Irmãos');
  dirtRoad(f3[0], f3[1], vRoads[vRoads.length - 1] + 1, hRoads[0] - 2);

  /* ── acampamento militar abandonado (muito loot e muitos zumbis blindados) ── */
  {
    const x = MW - 30, y = MH - 52;
    rect(x, y, 24, 18, T.DIRT);
    for (let i = x; i < x + 24; i++) { set(i, y, T.FENCE); set(i, y + 17, T.FENCE); }
    for (let j = y; j < y + 18; j++) { set(x, j, T.FENCE); set(x + 23, j, T.FENCE); }
    set(x, y + 9, T.DIRT); set(x, y + 8, T.DIRT);
    makeBuilding(x + 3, y + 3, 9, 6, 'policia', 'Barracão do Exército', 'w', T.CONCRETE);
    addObj({ x: x + 5, y: y + 4, w: 1, h: 1, type: 'armario_pol', loot: 'policia', solid: true });
    addObj({ x: x + 8, y: y + 4, w: 1, h: 1, type: 'armario_pol', loot: 'armas', solid: true });
    for (let k = 0; k < 5; k++) addObj({ x: x + 14 + (k % 3) * 3, y: y + 4 + Math.floor(k / 3) * 5, w: 2, h: 2, type: 'caixa', loot: k % 2 ? 'policia' : 'caixa', solid: true });
    zones.push({ x, y, w: 24, h: 18, name: 'Posto Militar' });
    for (let k = 0; k < 6; k++) spawns.push({ x: x + 4 + R.f() * 16, y: y + 4 + R.f() * 10, w: 4 });
    dirtRoad(x, y + 8, vRoads[vRoads.length - 1] + 3, y + 8);
  }

  /* ── carros abandonados nas ruas ── */
  for (let k = 0; k < 120; k++) {
    const vert = R.chance(0.5);
    const x = vert ? R.pick(vRoads) + R.int(0, 1) : R.int(X0, X1), y = vert ? R.int(Y0, Y1) : R.pick(hRoads) + R.int(0, 1);
    const w = vert ? 1 : 2, h = vert ? 2 : 1;
    let ok = true; for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) if (get(i, j) !== T.ROAD || objAt[idx(i, j)] >= 0) ok = false;
    if (ok) addObj({ x, y, w, h, type: 'carro', solid: true, loot: 'porta_malas', color: R.pick(CAR), rot: vert ? 1 : 0, gas: R.chance(0.4) });
    if (ok && R.chance(0.3)) spawns.push({ x: x + 1, y: y + 1, w: 1 });
  }
  // ônibus abandonados atravessados nas avenidas (sem usar o sorteio principal, para não mudar o resto do mapa)
  if (ver >= 3) {
    let placed = 0;
    for (let k = 0; k < 40 && placed < 5; k++) {
      const vert = hash(k, 7, seed + 91) < 0.5; const rr = hash(k, 8, seed + 91);
      const L = 10, W2 = 2;
      const x = vert ? vRoads[Math.floor(hash(k, 9, seed + 91) * vRoads.length)] + (rr < 0.5 ? 0 : 1) : X0 + 4 + Math.floor(rr * (X1 - X0 - 16));
      const y = vert ? Y0 + 4 + Math.floor(hash(k, 10, seed + 91) * (Y1 - Y0 - 16)) : hRoads[Math.floor(hash(k, 9, seed + 91) * hRoads.length)] + (hash(k, 11, seed + 91) < 0.5 ? 0 : 1);
      const w = vert ? W2 : L, h = vert ? L : W2;
      let ok = true; for (let j = y - 1; j < y + h + 1 && ok; j++) for (let i = x; i < x + w && ok; i++) { const t0 = get(i, j); if ((j >= y && j < y + h && t0 !== T.ROAD) || objAt[idx(i, j)] >= 0) ok = false; }
      if (!ok) continue;
      addObj({ x, y, w, h, type: 'onibus', solid: true, loot: 'porta_malas', rot: vert ? 1 : 0, color: ['#c9b46a', '#d8d4c8', '#6f8fa8', '#b85a3c'][placed % 4] });
      for (let q = 0; q < 3; q++) spawns.push({ x: x + w / 2 + (hash(k, q, 5) - 0.5) * 4, y: y + h / 2 + (hash(q, k, 6) - 0.5) * 4, w: 2 });
      placed++;
    }
  }
  // móveis com coisas dentro dos prédios prontos onde dá para entrar (no fim, para não mexer na numeração dos outros objetos)
  for (const [bid, name, inner] of prefabInner) {
    const want: [string, string][] = name === 'abandoned-diner' ? [['geladeira', 'geladeira'], ['balcao', 'mercado'], ['armario', 'armario_cozinha']] : name === 'abandoned-storefront' ? [['prateleira', 'mercado'], ['prateleira', 'mercado'], ['balcao', 'caixa']] : name === 'boarded-up-house' ? [['guarda', 'guarda_roupa'], ['comoda', 'comoda'], ['armario', 'armario_cozinha'], ['estante', 'estante']] : [['comoda', 'caixa'], ['estante', 'estante']];
    const free = (i: number, j: number) => inner.some(([a, b]) => a === i && b === j) && objAt[idx(i, j)] < 0 && ![[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => get(i + a, j + b) === T.DOOR);
    const wallNext = (i: number, j: number) => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => get(i + a, j + b) === T.WALL);
    let k = 0;
    for (const [type, loot] of want) {
      for (let tries = 0; tries < 40; tries++) {
        const c = inner[Math.floor(hash(bid, k * 41 + tries, seed + 77) * inner.length)]; if (!c) break; const [i, j] = c;
        const two = type === 'guarda' || type === 'balcao' || type === 'prateleira'; const hor = !(free(i, j + 1) && !free(i + 1, j));
        const w = two && hor ? 2 : 1, h = two && !hor ? 2 : 1;
        let ok = wallNext(i, j); for (let b = j; b < j + h && ok; b++) for (let a = i; a < i + w && ok; a++) if (!free(a, b)) ok = false;
        if (!ok) continue; addObj({ x: i, y: j, w, h, type: type as ObjType, solid: true, loot }); break;
      }
      k++;
    }
    void bid;
  }
  // zumbis nas ruas e na mata
  for (let k = 0; k < 160; k++) spawns.push({ x: R.int(X0, X1), y: R.int(Y0, Y1), w: 1 });
  for (let k = 0; k < 40; k++) spawns.push({ x: R.int(46, MW - 2), y: R.int(2, MH - 2), w: 1 });

  /* ── toda porta precisa de passagem livre dos dois lados ── */
  {
    const wl = (t: number) => t === T.WALL || t === T.WINDOW || t === T.DOOR;
    const perim = (i: number, j: number) => { const b = bld[idx(i, j)]; if (b < 0) return false; const B = buildings[b]; return i === B.x || j === B.y || i === B.x + B.w - 1 || j === B.y + B.h - 1; };
    const FLOORS = new Set<number>([T.WOOD, T.TILE, T.CARPET, T.CONCRETE, T.DIRT]);
    const passOf = (i: number, j: number): [number, number][] | null => {
      const ew = wl(get(i - 1, j)) && wl(get(i + 1, j)), ns = wl(get(i, j - 1)) && wl(get(i, j + 1));
      const cost = (a: [number, number][]) => a.reduce((s, [x, y]) => s + (perim(x, y) && wl(get(x, y)) ? 10 : wl(get(x, y)) ? 1 : 0), 0);
      const A: [number, number][] = [[i, j - 1], [i, j + 1]], B: [number, number][] = [[i - 1, j], [i + 1, j]];
      if (ew && !ns) return A; if (ns && !ew) return B; if (ew && ns) return cost(A) <= cost(B) ? A : B; return null;
    };
    const doorPass = new Set<number>();
    const doorList = [...doors.keys()].map((k) => [k % MW, Math.floor(k / MW)] as [number, number]);
    for (const [i, j] of doorList) {
      const ps = passOf(i, j); if (!ps) continue;
      for (const [x, y] of ps) {
        const t = get(x, y);
        if ((t === T.WALL || t === T.WINDOW) && !perim(x, y) && bld[idx(x, y)] >= 0) {
          const bx = x + (x - i), by = y + (y - j); const tb = get(bx, by);
          set(x, y, FLOORS.has(tb) ? tb : get(i, j) === T.DOOR && FLOORS.has(get(2 * i - x, 2 * j - y)) ? get(2 * i - x, 2 * j - y) : T.WOOD); wins.delete(idx(x, y));
        } else if (t === T.TREE || t === T.BUSH || t === T.FENCE) set(x, y, T.GRASS);
        else if (t === T.WATER) set(x, y, T.SAND);
        doorPass.add(idx(x, y));
      }
    }
    const blocked = (i: number, j: number) => !inb(i, j) || SOLID.has(get(i, j)) || get(i, j) === T.DOOR || objAt[idx(i, j)] >= 0 || doorPass.has(idx(i, j));
    for (const k of doorPass) {
      const oid = objAt[k]; if (oid < 0) continue; const o = objs[oid];
      for (let j = o.y; j < o.y + o.h; j++) for (let i = o.x; i < o.x + o.w; i++) if (inb(i, j) && objAt[idx(i, j)] === oid) objAt[idx(i, j)] = -1;
      const b0 = bld[k]; let best: [number, number] | null = null;
      for (let r = 1; r <= 6 && !best; r++) for (let dy = -r; dy <= r && !best; dy++) for (let dx = -r; dx <= r && !best; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const nx = o.x + dx, ny = o.y + dy; let ok = true;
        for (let j = ny; j < ny + o.h && ok; j++) for (let i = nx; i < nx + o.w && ok; i++) if (blocked(i, j) || bld[idx(i, j)] !== b0) ok = false;
        if (ok) best = [nx, ny];
      }
      if (best) { o.x = best[0]; o.y = best[1]; for (let j = o.y; j < o.y + o.h; j++) for (let i = o.x; i < o.x + o.w; i++) objAt[idx(i, j)] = oid; }
      else { o.x = -50; o.y = -50; o.loot = undefined; o.solid = false; }
    }
  }

  // ponto de partida: uma casa num bairro afastado do centro
  const houses = buildings.filter((b) => b.kind === 'casa');
  houses.sort((a, b) => Math.hypot(b.x - cx, b.y - cy) - Math.hypot(a.x - cx, a.y - cy));
  const home = houses[R.int(0, Math.min(6, houses.length - 1))];
  let start = { x: home.x + home.w / 2, y: home.y + home.h / 2 };
  for (let j = home.y + 1; j < home.y + home.h - 1; j++) for (let i = home.x + 1; i < home.x + home.w - 1; i++) if (!SOLID.has(get(i, j)) && get(i, j) !== T.DOOR && objAt[idx(i, j)] < 0) { start = { x: i + 0.5, y: j + 0.5 }; j = 9999; break; }
  // a casa inicial é segura
  for (let s = spawns.length - 1; s >= 0; s--) { const p = spawns[s]; if (p.x >= home.x - 6 && p.x <= home.x + home.w + 6 && p.y >= home.y - 6 && p.y <= home.y + home.h + 6) spawns.splice(s, 1); }
  home.name = 'Sua casa';
  zones.push({ x: home.x, y: home.y, w: home.w, h: home.h, name: 'Sua casa' });

  return { seed, tiles, bld, objAt, objs, buildings, zones, doors, wins, spawns, start };
}

export function zoneName(m: GameMap, x: number, y: number) {
  for (let i = m.zones.length - 1; i >= 0; i--) { const z = m.zones[i]; if (x >= z.x && y >= z.y && x < z.x + z.w && y < z.y + z.h) return z.name; }
  const b = m.bld[idx(Math.floor(x), Math.floor(y))];
  if (b >= 0) return m.buildings[b].name;
  return x < 46 ? 'Beira do rio' : 'Mata fechada';
}

/** Este tile bloqueia o movimento? (portas e janelas dependem do estado) */
export function blocked(m: GameMap, x: number, y: number, forZombie = false) {
  if (!inb(x, y)) return true;
  const i = idx(x, y), t = m.tiles[i];
  if (SOLID.has(t)) return true;
  if (t === T.DOOR) { const d = m.doors.get(i); return !d || !d.open; }
  if (t === T.WINDOW) { const w = m.wins.get(i); return !w || !w.broken || w.bar > 0 || !forZombie; }
  const o = m.objAt[i];
  return o >= 0 && m.objs[o].solid;
}
export function opaque(m: GameMap, x: number, y: number) {
  if (!inb(x, y)) return true;
  const i = idx(x, y), t = m.tiles[i];
  if (OPAQUE.has(t)) return true;
  if (t === T.DOOR) { const d = m.doors.get(i); return !d || !d.open; }
  if (t === T.WINDOW) { const w = m.wins.get(i); return !!w && w.bar >= 3; }
  return false;
}
