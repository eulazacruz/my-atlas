/* Terra Morta 3D — monta a cidade a partir do mapa em blocos (16x16 tiles = 16x16 m):
   chão, paredes finas com tijolo/reboco, janelas, portas, telhados, móveis, carros, árvores e os prédios do centro. */
import * as THREE from 'three';
import { hash, idx, inb, MH, MW, PREFABS, T, type GameMap, type Obj } from '@/lib/zed/map';
import type { ZAssets } from './assets';
import { buildProps } from './props';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { carModel, CAR_LEN, CAR_TINT, setCarModels } from '@/lib/zed/vehicles';

export const CH = 16;
export const WALL_H = 2.7;
const WT = 0.2;

/* ── recorte: o que fica entre a câmera e o jogador some ── */
export const carve = { uPl: { value: new THREE.Vector3() }, uCd: { value: new THREE.Vector2(0.7, 0.7) }, uCr: { value: 2.2 }, uIn: { value: 0 } };
export function patchCarve(m: THREE.Material, key = '', wall = false) {
  if (m.userData.carved) return m; m.userData.carved = true;
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    prev?.call(m, sh, r);
    Object.assign(sh.uniforms, carve);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;')
      .replace('#include <project_vertex>', '#include <project_vertex>\n{ vec4 wp = vec4(transformed,1.0);\n#ifdef USE_INSTANCING\n wp = instanceMatrix*wp;\n#endif\n vWP = (modelMatrix*wp).xyz; }');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP; uniform vec3 uPl; uniform vec2 uCd; uniform float uCr; uniform float uIn;')
      .replace('void main() {', `void main() {
  { vec2 d = vWP.xz - uPl.xz; float al = dot(d, uCd); float pr = length(d - al*uCd);
    float h = vWP.y - uPl.y;
    float r = uCr + max(al,0.0)*0.35;
    if (h > ${wall ? '0.6' : '1.05'} && al > ${wall ? '-0.8' : '0.45'} && !(uIn > 0.5 && ${wall ? 'true' : 'false'}) && al < 40.0 && pr < r) { float e = smoothstep(r, r-0.22, pr); float dd = fract(52.9829189*fract(dot(gl_FragCoord.xy, vec2(0.06711056,0.00583715)))); if (dd < e) discard; }
    ${wall ? 'if (uIn > 0.5 && h > 1.25 && length(d) < 16.0) discard;' : ''} }`);
  };
  const k0 = m.customProgramCacheKey?.bind(m);
  m.customProgramCacheKey = () => (k0 ? k0() : '') + 'carve' + key + (wall ? 'w' : '');
  return m;
}

/* ── construtor de geometria com UV em metros ── */
class GB {
  p: number[] = []; n: number[] = []; uv: number[] = []; c: number[] = []; i: number[] = [];
  quad(a: number[], b: number[], c: number[], d: number[], nx: number, ny: number, nz: number, uvs: number[], col = [1, 1, 1]) {
    const o = this.p.length / 3;
    this.p.push(...a, ...b, ...c, ...d); for (let k = 0; k < 4; k++) { this.n.push(nx, ny, nz); this.c.push(col[0], col[1], col[2]); }
    this.uv.push(...uvs); this.i.push(o, o + 1, o + 2, o, o + 2, o + 3);
  }
  tri(a: number[], b: number[], c: number[], nx: number, ny: number, nz: number, uvs: number[], col = [1, 1, 1]) {
    const o = this.p.length / 3; this.p.push(...a, ...b, ...c); for (let k = 0; k < 3; k++) { this.n.push(nx, ny, nz); this.c.push(col[0], col[1], col[2]); } this.uv.push(...uvs); this.i.push(o, o + 1, o + 2);
  }
  /** caixa alinhada aos eixos; s = escala do UV (metros por repetição); faces: função que escolhe se cada face é desenhada */
  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, s = 1, col = [1, 1, 1], skip?: (f: string) => boolean) {
    const u = (v: number) => v / s;
    if (!skip?.('py')) this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], 0, 1, 0, [u(x0), u(z1), u(x1), u(z1), u(x1), u(z0), u(x0), u(z0)], col);
    if (!skip?.('ny')) this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], 0, -1, 0, [u(x0), u(z0), u(x1), u(z0), u(x1), u(z1), u(x0), u(z1)], col);
    if (!skip?.('pz')) this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], 0, 0, 1, [u(x0), u(y0), u(x1), u(y0), u(x1), u(y1), u(x0), u(y1)], col);
    if (!skip?.('nz')) this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], 0, 0, -1, [u(-x1), u(y0), u(-x0), u(y0), u(-x0), u(y1), u(-x1), u(y1)], col);
    if (!skip?.('px')) this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], 1, 0, 0, [u(-z1), u(y0), u(-z0), u(y0), u(-z0), u(y1), u(-z1), u(y1)], col);
    if (!skip?.('nx')) this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], -1, 0, 0, [u(z0), u(y0), u(z1), u(y0), u(z1), u(y1), u(z0), u(y1)], col);
  }
  geo() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setIndex(this.i);
    g.computeBoundingSphere(); return g;
  }
  get empty() { return this.i.length === 0; }
}
class Bag { m = new Map<string, GB>(); get(k: string) { let g = this.m.get(k); if (!g) { g = new GB(); this.m.set(k, g); } return g; } }

const hex = (h: string) => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };
const PAINTS = ['#c9b99a', '#b8c2b0', '#c4a98f', '#d2c8b4', '#9fb0b8', '#c7a2a0', '#b9b09a', '#a7b39a'];
const INTERIOR = ['#cfc6b3', '#c2c9bf', '#d4c4ae', '#bfb8ae', '#c9bfa4'];

export class Builder {
  mats: Record<string, THREE.Material> = {};
  trees: { name: string; parts: { geo: THREE.BufferGeometry; mat: THREE.Material; mtx: THREE.Matrix4 }[] }[] = [];
  bushGeo: THREE.BufferGeometry; leafMat: THREE.Material;
  doorProto: THREE.Object3D | null; prefabs: (THREE.Object3D | null)[];
  models: Record<string, { parts: { geo: THREE.BufferGeometry; mat: THREE.Material; mtx: THREE.Matrix4 }[]; size: THREE.Vector3 }> = {};
  cur: Map<string, { m: THREE.Matrix4; c?: THREE.Color }[]> | null = null;
  constructor(public A: ZAssets, public m: GameMap, public quality: number) {
    const t = A.t; const WALLK = ['brick', 'paint', 'plaster', 'metalwall', 'trim', 'roof'];
    const std = (o: THREE.MeshStandardMaterialParameters, key: string) => { const mm = new THREE.MeshStandardMaterial({ roughness: 0.92, metalness: 0, vertexColors: true, ...o }); if (WALLK.includes(key)) { mm.side = THREE.DoubleSide; patchCarve(mm, key, true); } this.mats[key] = mm; return mm; };
    const rep = (tx: THREE.Texture) => tx;
    std({ map: rep(t.grass) }, 'grass'); std({ map: t.dirt }, 'dirt'); std({ map: t.sand }, 'sand'); std({ map: t.field }, 'field');
    std({ map: t.asphalt, roughness: 0.85 }, 'asphalt'); std({ map: t.concrete, normalMap: t.concrete_n }, 'sidewalk');
    std({ map: t.wood, roughness: 0.7 }, 'wood'); std({ map: t.marble, roughness: 0.4 }, 'tile'); std({ map: t.carpet }, 'carpet'); std({ map: t.concrete }, 'concrete');
    std({ map: t.brick, normalMap: t.brick_n }, 'brick'); std({ map: t.plaster }, 'paint'); std({ map: t.plaster }, 'plaster'); std({ map: t.metal }, 'metalwall');
    std({ map: t.roof, normalMap: t.roof_n, roughness: 0.8 }, 'roof'); std({ map: t.trim }, 'trim'); std({ map: t.planks, color: 0x9a8a78 }, 'planks');
    std({ color: 0xffffff, roughness: 0.55 }, 'solid'); std({ color: 0xffffff, roughness: 0.35, metalness: 0.5 }, 'carpaint'); std({ color: 0x0c0f12, roughness: 0.15, metalness: 0.4 }, 'glassdark');
    std({ color: 0xffffff, roughness: 0.9 }, 'fabric');
    this.mats.water = patchCarve(new THREE.MeshStandardMaterial({ color: 0x1b2e33, roughness: 0.12, metalness: 0.35, transparent: true, opacity: 0.88 }), 'water');
    const lines = new THREE.MeshStandardMaterial({ map: t.lines, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, roughness: 0.8 }); this.mats.lines = lines;
    this.mats.glass = patchCarve(new THREE.MeshStandardMaterial({ color: 0x9fb8c4, roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.35, depthWrite: false }), 'glass', true);
    // árvores (cada tipo com suas partes)
    for (const node of A.trees.scene.children) {
      const parts: { geo: THREE.BufferGeometry; mat: THREE.Material; mtx: THREE.Matrix4 }[] = [];
      node.updateMatrixWorld(true);
      node.traverse((n) => { const me = n as THREE.Mesh; if (!me.isMesh) return; const mat = (me.material as THREE.MeshStandardMaterial).clone(); if (mat.name.includes('Leaves')) { mat.color.set(mat.name.includes('Pine') ? 0x58664a : 0x6f7650); mat.alphaTest = 0.5; } else mat.color.set(0x8a8078); patchCarve(mat, 'tree' + mat.name); parts.push({ geo: me.geometry, mat, mtx: me.matrixWorld.clone() }); });
      this.trees.push({ name: node.name, parts });
    }
    const leafSrc = this.trees.find((x) => x.name.includes('Tree_1'))?.parts.find((p) => (p.mat as THREE.Material).name.includes('Leaves'));
    this.leafMat = leafSrc ? (leafSrc.mat as THREE.Material).clone() : new THREE.MeshStandardMaterial({ color: 0x3a4a2a });
    (this.leafMat as THREE.MeshStandardMaterial).color?.set(0x6a7a4c); patchCarve(this.leafMat, 'bush');
    const bg = new THREE.IcosahedronGeometry(0.55, 1); const pa = bg.getAttribute('position'); for (let i = 0; i < pa.count; i++) { const s = 0.8 + hash(i, 3, 9) * 0.4; pa.setXYZ(i, pa.getX(i) * s, Math.max(-0.1, pa.getY(i) * s * 0.8) + 0.4, pa.getZ(i) * s); } bg.computeVertexNormals(); this.bushGeo = bg;
    const propRoot = new THREE.Group(); for (const [k, o] of Object.entries(buildProps())) { o.name = k; propRoot.add(o); }
    for (const root of [A.furn?.scene, A.cars?.scene, propRoot]) if (root) for (const node of root.children) {
      node.updateMatrixWorld(true);
      // junta as peças do mesmo material numa só geometria (menos chamadas de desenho)
      const by = new Map<THREE.Material, THREE.BufferGeometry[]>();
      node.traverse((n) => { const me = n as THREE.Mesh; if (!me.isMesh) return; const ms = Array.isArray(me.material) ? me.material : [me.material]; let geo = me.geometry.clone(); for (const [an, at] of Object.entries(geo.attributes)) if (!((at as THREE.BufferAttribute).array instanceof Float32Array)) { const src = at as THREE.BufferAttribute; const f = new Float32Array(src.count * src.itemSize); for (let i = 0; i < src.count; i++) for (let c = 0; c < src.itemSize; c++) f[i * src.itemSize + c] = src.getComponent(i, c); geo.setAttribute(an, new THREE.BufferAttribute(f, src.itemSize)); } geo.applyMatrix4(me.matrixWorld); if (geo.index) geo = geo.toNonIndexed(); for (const a of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv'].includes(a)) geo.deleteAttribute(a); if (!geo.attributes.uv) geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 2), 2)); let l = by.get(ms[0]); if (!l) { l = []; by.set(ms[0], l); } l.push(geo); });
      const parts: { geo: THREE.BufferGeometry; mat: THREE.Material; mtx: THREE.Matrix4 }[] = [];
      for (const [mat, geos] of by) { const geo = geos.length > 1 ? mergeGeometries(geos, false) : geos[0]; if (!geo) continue; parts.push({ geo, mat: patchCarve(mat.clone(), 'mdl' + node.name + mat.name + parts.length), mtx: new THREE.Matrix4() }); }
      this.models[node.name] = { parts, size: new THREE.Box3().setFromObject(node).getSize(new THREE.Vector3()) };
    }
    setCarModels((n) => !!this.models[n]);
    this.doorProto = A.city.scene.getObjectByName('Door_1') ?? null;
    this.prefabs = PREFABS.map((p) => (p.src === 'ruins' ? A.ruins?.scene : A.city.scene)?.getObjectByName(p.name) ?? null);
    for (const pf of this.prefabs) pf?.traverse((n) => { const me = n as THREE.Mesh; if (me.isMesh) { const ms = Array.isArray(me.material) ? me.material : [me.material]; ms.forEach((x) => { x.side = THREE.DoubleSide; patchCarve(x, 'pf' + x.name); }); } });
  }

  t(x: number, y: number) { return inb(x, y) ? this.m.tiles[idx(x, y)] : T.GRASS; }
  prefabTile(x: number, y: number) { if (!inb(x, y)) return false; const b = this.m.bld[idx(x, y)]; return b >= 0 && this.m.buildings[b].prefab !== undefined; }
  isWallish(x: number, y: number) { const t = this.t(x, y); if (t === T.DOOR && inb(x, y) && this.m.bld[idx(x, y)] < 0) return false; return (t === T.WALL || t === T.WINDOW || t === T.DOOR) && !this.prefabTile(x, y); }
  floorFor(x: number, y: number): number {
    const t = this.t(x, y);
    if (t === T.DOOR || t === T.WINDOW || t === T.WALL) { for (const [a, b] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) { const n = this.t(x + a, y + b); if (n === T.WOOD || n === T.TILE || n === T.CONCRETE || n === T.CARPET) return n; } return T.SIDEWALK; }
    if (t === T.TREE || t === T.BUSH || t === T.FENCE) return T.GRASS;
    return t;
  }
  extMat(bid: number): [string, number[]] {
    const b = this.m.buildings[bid]; if (!b) return ['brick', [1, 1, 1]];
    if (b.kind === 'galpao') return ['metalwall', [0.85, 0.85, 0.82]];
    if (b.kind === 'policia' || b.kind === 'hospital' || b.kind === 'escola') return ['paint', hex(b.kind === 'hospital' ? '#d8d6cf' : b.kind === 'policia' ? '#a9b3bd' : '#d4c49a')];
    const h = hash(b.x, b.y, 17); if (h < 0.45) return ['brick', [1, 1, 1]];
    return ['paint', hex(PAINTS[Math.floor(hash(b.x, b.y, 18) * PAINTS.length)])];
  }

  /* ── bloco estático ── */
  chunk(cx: number, cy: number) {
    const bag = new Bag(); const grp = new THREE.Group(); grp.name = `chunk${cx},${cy}`;
    const x0 = cx * CH, y0 = cy * CH;
    const treeMtx: THREE.Matrix4[][] = this.trees.map(() => []); const bushMtx: THREE.Matrix4[] = [];
    const H = (tt: number) => (tt === T.SIDEWALK ? 0.12 : tt === T.WOOD || tt === T.TILE || tt === T.CARPET || tt === T.CONCRETE ? 0.08 : tt === T.WATER ? -0.3 : tt === T.BRIDGE ? 0.15 : 0);
    const KEY: Record<number, string> = { [T.GRASS]: 'grass', [T.DIRT]: 'dirt', [T.ROAD]: 'asphalt', [T.SIDEWALK]: 'sidewalk', [T.WOOD]: 'wood', [T.TILE]: 'tile', [T.CONCRETE]: 'concrete', [T.WATER]: 'water', [T.PARKING]: 'asphalt', [T.CROPS]: 'field', [T.SAND]: 'sand', [T.FIELD]: 'field', [T.CARPET]: 'carpet', [T.BRIDGE]: 'planks' };
    for (let y = y0; y < y0 + CH; y++) for (let x = x0; x < x0 + CH; x++) {
      if (!inb(x, y)) continue;
      const t = this.t(x, y);
      if (this.prefabTile(x, y)) continue;
      const ft = this.floorFor(x, y); const h = H(ft);
      const k = KEY[ft] ?? 'grass';
      const tint = ft === T.PARKING ? [1.15, 1.15, 1.15] : ft === T.GRASS ? (() => { const v = 0.85 + hash(Math.floor(x / 4), Math.floor(y / 4), 5) * 0.3; return [v, v, v * 0.95]; })() : [1, 1, 1];
      const s = k === 'asphalt' || k === 'sidewalk' ? 3 : k === 'tile' ? 1.5 : k === 'wood' ? 2 : 4;
      bag.get(k).quad([x, h, y + 1], [x + 1, h, y + 1], [x + 1, h, y], [x, h, y], 0, 1, 0, [x / s, (y + 1) / s, (x + 1) / s, (y + 1) / s, (x + 1) / s, y / s, x / s, y / s], tint);
      // degraus (calçada, pisos, margens)
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy; if (!inb(nx, ny)) continue;
        const nh = this.prefabTile(nx, ny) ? h : H(this.floorFor(nx, ny)); if (nh >= h) continue;
        const sk = ft === T.WATER ? 'sand' : k === 'grass' || k === 'field' ? 'dirt' : k === 'wood' || k === 'carpet' || k === 'tile' ? 'concrete' : k;
        const g = bag.get(sk);
        if (dx === 1) g.quad([x + 1, nh, y + 1], [x + 1, nh, y], [x + 1, h, y], [x + 1, h, y + 1], 1, 0, 0, [0, nh, 1, nh, 1, h, 0, h]);
        if (dx === -1) g.quad([x, nh, y], [x, nh, y + 1], [x, h, y + 1], [x, h, y], -1, 0, 0, [0, nh, 1, nh, 1, h, 0, h]);
        if (dy === 1) g.quad([x, nh, y + 1], [x + 1, nh, y + 1], [x + 1, h, y + 1], [x, h, y + 1], 0, 0, 1, [0, nh, 1, nh, 1, h, 0, h]);
        if (dy === -1) g.quad([x + 1, nh, y], [x, nh, y], [x, h, y], [x + 1, h, y], 0, 0, -1, [0, nh, 1, nh, 1, h, 0, h]);
      }
      // água: leito
      if (ft === T.WATER) bag.get('dirt').quad([x, -0.9, y + 1], [x + 1, -0.9, y + 1], [x + 1, -0.9, y], [x, -0.9, y], 0, 1, 0, [0, 1, 1, 1, 1, 0, 0, 0], [0.4, 0.4, 0.4]);
      // faixa amarela no meio das ruas
      if (t === T.ROAD) {
        const vMid = this.t(x - 1, y) === T.ROAD && this.t(x + 1, y) === T.ROAD && this.t(x - 2, y) !== T.ROAD;
        const hMid = this.t(x, y - 1) === T.ROAD && this.t(x, y + 1) === T.ROAD && this.t(x, y - 2) !== T.ROAD;
        if (vMid !== hMid) { const e = 0.01; const g = bag.get('lines'); if (vMid) g.quad([x, e, y + 1], [x + 1, e, y + 1], [x + 1, e, y], [x, e, y], 0, 1, 0, [0, 1, 1, 1, 1, 0, 0, 0]); else g.quad([x, e, y + 1], [x + 1, e, y + 1], [x + 1, e, y], [x, e, y], 0, 1, 0, [0, 0, 0, 1, 1, 1, 1, 0]); }
      }
      // paredes
      if (this.isWallish(x, y)) this.wall(bag, x, y, t);
      // vegetação, cercas
      const r = (n: number) => hash(x, y, n + 300);
      if (t === T.TREE) {
        const pick = r(1); const names = this.trees.map((q) => q.name);
        const want = pick < 0.34 ? (r(2) < 0.5 ? 't_DeadTree_1' : r(2) < 0.8 ? 't_DeadTree_3' : 't_DeadBirch_1') : pick < 0.62 ? (r(3) < 0.5 ? 't_Pine_1' : 't_Pine_3') : ['t_Tree_1', 't_Tree_3', 't_Tree_5'][Math.floor(r(4) * 3)];
        const ti = Math.max(0, names.indexOf(want)); const sc = (want.includes('Pine') ? 0.42 : 0.5) + r(5) * 0.25;
        treeMtx[ti].push(new THREE.Matrix4().compose(new THREE.Vector3(x + 0.5 + (r(6) - 0.5) * 0.4, 0, y + 0.5 + (r(7) - 0.5) * 0.4), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), r(8) * 6.28), new THREE.Vector3(sc, sc * (0.9 + r(9) * 0.25), sc)));
      }
      if (t === T.BUSH) { const sc = 0.8 + r(1) * 0.6; bushMtx.push(new THREE.Matrix4().compose(new THREE.Vector3(x + 0.5, 0, y + 0.5), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), r(2) * 6), new THREE.Vector3(sc, sc * 0.9, sc))); }
      if (t === T.FENCE) {
        const g = bag.get('planks'); const hz = this.t(x - 1, y) === T.FENCE || this.t(x + 1, y) === T.FENCE, vt = this.t(x, y - 1) === T.FENCE || this.t(x, y + 1) === T.FENCE;
        g.box(x + 0.44, 0, y + 0.44, x + 0.56, 1.15, y + 0.56, 1);
        for (const yy of [0.35, 0.85]) { if (hz || !vt) g.box(x, yy, y + 0.47, x + 1, yy + 0.12, y + 0.53, 1); if (vt) g.box(x + 0.47, yy, y, x + 0.53, yy + 0.12, y + 1, 1); }
      }
      if (t === T.WOODWALL) {
        const g = bag.get('planks'); const nb = (a: number, b: number) => { const q = this.t(a, b); return q === T.WOODWALL || q === T.DOOR; };
        g.box(x + 0.36, 0, y + 0.36, x + 0.64, 2.3, y + 0.64, 1, [0.8, 0.72, 0.62]);
        const E = nb(x + 1, y), Wn = nb(x - 1, y), S = nb(x, y + 1), N = nb(x, y - 1);
        const arm = (a0: number, z0: number, a1: number, z1: number) => { for (const yy of [0, 0.55, 1.1, 1.65]) g.box(a0, yy + 0.02, z0, a1, yy + 0.52, z1, 1, [0.72 + (yy % 2) * 0.05, 0.64, 0.55]); };
        if (E) arm(x + 0.64, y + 0.42, x + 1, y + 0.58); if (Wn) arm(x, y + 0.42, x + 0.36, y + 0.58);
        if (S) arm(x + 0.42, y + 0.64, x + 0.58, y + 1); if (N) arm(x + 0.42, y, x + 0.58, y + 0.36);
        if (!E && !Wn && !S && !N) arm(x + 0.1, y + 0.42, x + 0.9, y + 0.58);
      }
      if (t === T.CROPS && r(11) < 0.9) { const g = bag.get('solid'); for (let k2 = 0; k2 < 3; k2++) { const px = x + 0.2 + k2 * 0.3, pz = y + 0.5 + (r(k2) - 0.5) * 0.3, hh = 0.5 + r(k2 + 4) * 0.5; g.box(px - 0.04, 0, pz - 0.04, px + 0.04, hh, pz + 0.04, 1, r(k2 + 8) < 0.3 ? [0.42, 0.4, 0.18] : [0.22, 0.32, 0.12]); } }
    }
    // móveis e carros que começam neste bloco
    this.cur = new Map();
    for (const o of this.m.objs) if (o.x >= x0 && o.x < x0 + CH && o.y >= y0 && o.y < y0 + CH) this.obj(bag, o);
    // malhas
    for (const [k, g] of bag.m) {
      if (g.empty) continue; const me = new THREE.Mesh(g.geo(), this.mats[k] ?? this.mats.solid);
      me.receiveShadow = true; me.castShadow = !['grass', 'dirt', 'asphalt', 'sand', 'field', 'water', 'lines', 'sidewalk', 'wood', 'tile', 'carpet', 'concrete', 'planks'].includes(k) || k === 'planks';
      if (k === 'lines') me.renderOrder = 1;
      grp.add(me);
    }
    this.trees.forEach((tr, i) => {
      const list = treeMtx[i]; if (!list.length) return;
      for (const part of tr.parts) { const im = new THREE.InstancedMesh(part.geo, part.mat, list.length); list.forEach((mt, j) => im.setMatrixAt(j, mt.clone().multiply(part.mtx))); im.castShadow = true; im.receiveShadow = this.quality > 1; im.computeBoundingSphere(); grp.add(im); }
    });
    for (const [name, list] of this.cur) {
      const md = this.models[name]; if (!md || !list.length) continue;
      for (const part of md.parts) { const im = new THREE.InstancedMesh(part.geo, part.mat, list.length); list.forEach((it, j) => { im.setMatrixAt(j, it.m.clone().multiply(part.mtx)); if (it.c) im.setColorAt(j, it.c); }); im.castShadow = true; im.receiveShadow = true; im.computeBoundingSphere(); grp.add(im); }
    }
    this.cur = null;
    if (bushMtx.length) { const im = new THREE.InstancedMesh(this.bushGeo, this.leafMat, bushMtx.length); bushMtx.forEach((mt, j) => im.setMatrixAt(j, mt)); im.castShadow = true; im.computeBoundingSphere(); grp.add(im); }
    return grp;
  }

  wall(bag: Bag, x: number, y: number, t: number) {
    const bid = this.m.bld[idx(x, y)];
    const [ek, ec] = this.extMat(bid >= 0 ? bid : -1);
    const ic = hex(INTERIOR[Math.floor(hash(bid, 3, 9) * INTERIOR.length)] ?? INTERIOR[0]);
    const cx = x + 0.5, cz = y + 0.5, hw = WT / 2;
    const side = (sx: number, sy: number): [string, number[]] => { const ins = inb(sx, sy) && this.m.bld[idx(sx, sy)] >= 0 && !this.isWallish(sx, sy); return ins ? ['plaster', ic] : [ek, ec]; };
    const E = this.isWallish(x + 1, y), W = this.isWallish(x - 1, y), S = this.isWallish(x, y + 1), N = this.isWallish(x, y - 1);
    const spans: [number, number][] = t === T.WINDOW ? [[0, 0.9], [2.1, WALL_H]] : t === T.DOOR ? [[2.2, WALL_H]] : [[0, WALL_H]];
    const piece = (ax0: number, az0: number, ax1: number, az1: number) => {
      for (const [y0, y1] of spans) {
        // cada face com o material do lado para onde olha
        const faces: [string, [number, number]][] = [['pz', [x, y + 1]], ['nz', [x, y - 1]], ['px', [x + 1, y]], ['nx', [x - 1, y]]];
        for (const [f, [sx, sy]] of faces) {
          const [k, c] = side(sx, sy); const s = k === 'brick' ? 2 : 2.5;
          bag.get(k).box(ax0, y0, az0, ax1, y1, az1, s, c, (ff) => ff !== f);
        }
        bag.get('trim').box(ax0, y0, az0, ax1, y1, az1, 1, [0.5, 0.48, 0.45], (ff) => !(ff === 'py' && y1 >= WALL_H - 0.01) && !(ff === 'ny' && y0 > 0.01));
      }
    };
    const horiz = (E || W) && !(N || S) ? true : (N || S) && !(E || W) ? false : null;
    if (t !== T.WALL) {
      // porta/janela: vão inteiro na direção da parede
      if (horiz === false) piece(cx - hw, y, cx + hw, y + 1); else piece(x, cz - hw, x + 1, cz + hw);
      // rodapé/peitoril de janela em madeira
      if (t === T.WINDOW) { const g = bag.get('trim'); if (horiz === false) g.box(cx - hw - 0.05, 0.88, y, cx + hw + 0.05, 0.94, y + 1, 1, [0.75, 0.72, 0.66]); else g.box(x, 0.88, cz - hw - 0.05, x + 1, 0.94, cz + hw + 0.05, 1, [0.75, 0.72, 0.66]); }
      return;
    }
    piece(cx - hw, cz - hw, cx + hw, cz + hw);
    if (E) piece(cx + hw, cz - hw, x + 1, cz + hw);
    if (W) piece(x, cz - hw, cx - hw, cz + hw);
    if (S) piece(cx - hw, cz + hw, cx + hw, y + 1);
    if (N) piece(cx - hw, y, cx + hw, cz - hw);
  }

  /** coloca um modelo pronto no lugar do objeto: a frente vira para longe da parede */
  place(name: string, o: Obj, front: [number, number] | null, fit: 'uniform' | 'stretch', opt: { y?: number; yaw?: number; len?: number; color?: THREE.Color; cx?: number; cz?: number } = {}) {
    const md = this.models[name]; if (!md || !this.cur) return false;
    const W = o.w, D = o.h;
    let yaw = opt.yaw ?? 0;
    if (front) { // lado com parede
      const wallAt = (x: number, y: number) => { const t = this.t(x, y); return t === T.WALL || t === T.WINDOW || t === T.DOOR; };
      let n = 0, sth = 0, w = 0, e = 0;
      for (let i = o.x; i < o.x + W; i++) { if (wallAt(i, o.y - 1)) n++; if (wallAt(i, o.y + D)) sth++; }
      for (let j = o.y; j < o.y + D; j++) { if (wallAt(o.x - 1, j)) w++; if (wallAt(o.x + W, j)) e++; }
      const hor = W >= D;
      let d: [number, number];
      if (name === 'f_cama') d = hor ? (w >= e ? [1, 0] : [-1, 0]) : n >= sth ? [0, 1] : [0, -1];
      else if (hor) d = n >= sth ? [0, 1] : [0, -1]; else d = w >= e ? [1, 0] : [-1, 0];
      yaw = Math.atan2(d[0], d[1]) - Math.atan2(front[0], front[1]);
    }
    const q = Math.round(yaw / (Math.PI / 2)); const swap = Math.abs(q) % 2 === 1;
    const sx = md.size.x, sz = md.size.z; const tw = (swap ? D : W) - 0.1, td = (swap ? W : D) - 0.1;
    let kx = tw / sx, kz = td / sz, ky = 1;
    if (opt.len) { const k = opt.len / Math.max(sx, sz); kx = kz = ky = k; }
    else if (fit === 'uniform') { const k = Math.min(kx, kz, 1.15); kx = kz = ky = k; }
    else { kx = Math.min(kx, 1.6); kz = Math.min(kz, 1.6); ky = Math.min(1.1, Math.sqrt(kx * kz)); }
    const m = new THREE.Matrix4().compose(new THREE.Vector3(opt.cx ?? o.x + W / 2, opt.y ?? 0.08, opt.cz ?? o.y + D / 2), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw), new THREE.Vector3(kx, ky, kz));
    let list = this.cur.get(name); if (!list) { list = []; this.cur.set(name, list); } list.push({ m, c: opt.color });
    return true;
  }

  /* ── móveis / objetos ── */
  obj(bag: Bag, o: Obj) {
    const r = (n: number) => hash(o.x, o.y, n + 900);
    const X = o.x, Z = o.y, W = o.w, D = o.h; const hor = W >= D;
    const B = (k: string, a: number, b: number, c: number, d: number, e: number, f: number, col = [1, 1, 1], s = 1) => bag.get(k).box(X + a, b, Z + c, X + d, e, Z + f, s, col);
    const fl = 0.08; const C = (h: string) => hex(h);
    const MODEL: Partial<Record<string, [string, [number, number] | null, 'uniform' | 'stretch']>> = { geladeira: ['f_geladeira', [0, 1], 'uniform'], fogao: ['f_fogao', [0, 1], 'uniform'], cama: ['f_cama', [1, 0], 'stretch'], sofa: ['f_sofa', [1, 0], 'stretch'], estante: ['f_estante', [0, 1], 'stretch'], mesa: ['f_mesa', null, 'stretch'],
      vaso: ['p_vaso', [0, 1], 'uniform'], pia_b: ['p_pia_b', [0, 1], 'uniform'], pia: ['p_pia', [0, 1], 'uniform'], armario: ['p_armario', [0, 1], 'stretch'], guarda: ['p_guarda', [0, 1], 'stretch'], comoda: ['p_comoda', [0, 1], 'uniform'], banheira: ['p_banheira', [0, 1], 'stretch'], tv: ['p_tv', [0, 1], 'uniform'], balcao: ['p_balcao', [0, 1], 'stretch'], maca: ['p_maca', [0, 1], 'stretch'], armario_med: ['p_armario_med', [0, 1], 'uniform'], armario_pol: ['p_armario_pol', [0, 1], 'uniform'], mesa_escritorio: ['p_mesa_escritorio', [0, 1], 'stretch'], lixeira: ['p_lixeira', null, 'uniform'] };
    if (o.type === 'prateleira' && this.models.p_prat0 && this.cur) { const hor = W >= D; const n = Math.max(1, Math.round(hor ? W : D)); for (let k = 0; k < n; k++) this.place(k % 2 ? 'p_prat1' : 'p_prat0', o, null, 'uniform', { len: 0.98, yaw: hor ? 0 : Math.PI / 2, cx: hor ? o.x + k + 0.5 : o.x + W / 2, cz: hor ? o.y + D / 2 : o.y + k + 0.5 }); return; }
    const mm = MODEL[o.type];
    if (mm && this.place(mm[0], o, mm[1], mm[2], o.type === 'mesa' ? { yaw: W >= D ? Math.PI / 2 : 0 } : {})) {
      if (o.type === 'mesa') { const hor2 = W >= D; for (const sgn of [-1, 1]) this.place('f_cadeira', o, null, 'uniform', { len: 0.95, yaw: hor2 ? (sgn > 0 ? Math.PI : 0) : (sgn > 0 ? -Math.PI / 2 : Math.PI / 2), cx: hor2 ? o.x + W / 2 : o.x + W / 2 + sgn * 0.75, cz: hor2 ? o.y + D / 2 + sgn * 0.75 : o.y + D / 2 }); }
      return;
    }
    switch (o.type) {
      case 'geladeira': B('solid', 0.1, fl, 0.1, 0.9, 1.85, 0.9, C('#d9d8d2')); B('solid', 0.2, 1.2, 0.88, 0.25, 1.6, 0.93, C('#888')); break;
      case 'fogao': B('solid', 0.08, fl, 0.08, 0.92, 0.9, 0.92, C('#d4d2cc')); B('solid', 0.1, 0.9, 0.1, 0.9, 0.93, 0.9, C('#202020')); break;
      case 'pia': case 'pia_b': B('solid', 0.06, fl, 0.06, 0.94, 0.88, 0.94, C(o.type === 'pia' ? '#7a5d42' : '#e2e0da')); B('solid', 0.2, 0.86, 0.2, 0.8, 0.9, 0.8, C('#9aa3a8')); break;
      case 'armario': case 'guarda': case 'comoda': case 'estante': case 'mesa_escritorio': {
        const h = o.type === 'guarda' ? 1.9 : o.type === 'estante' ? 1.8 : o.type === 'comoda' ? 0.9 : o.type === 'mesa_escritorio' ? 0.76 : 0.9;
        B('wood', 0.05, fl, 0.05, W - 0.05, h, D - 0.05, C('#8a6a4c'), 1);
        if (o.type === 'estante') for (let k = 0; k < 4; k++) for (let j = 0; j < Math.max(W, D) * 4; j++) { const c = [[0.5, 0.2, 0.2], [0.2, 0.3, 0.5], [0.5, 0.5, 0.2], [0.25, 0.45, 0.25]][(j + k) % 4]; if (hor) B('solid', 0.1 + j * 0.23, 0.2 + k * 0.42, D - 0.07, 0.28 + j * 0.23, 0.48 + k * 0.42, D - 0.02, c); else B('solid', W - 0.07, 0.2 + k * 0.42, 0.1 + j * 0.23, W - 0.02, 0.48 + k * 0.42, 0.28 + j * 0.23, c); }
        break;
      }
      case 'mesa': case 'balcao': { const h = o.type === 'balcao' ? 1.05 : 0.76; B('wood', 0.05, h - 0.06, 0.05, W - 0.05, h, D - 0.05, C(o.type === 'balcao' ? '#5a4c40' : '#7a5a3c')); if (o.type === 'balcao') B('solid', 0.1, fl, 0.1, W - 0.1, h - 0.06, D - 0.1, C('#5a5048')); else for (const [a, b] of [[0.1, 0.1], [W - 0.16, 0.1], [0.1, D - 0.16], [W - 0.16, D - 0.16]]) B('wood', a, fl, b, a + 0.06, h - 0.06, b + 0.06, C('#6a4a30')); break; }
      case 'cama': case 'maca': {
        const c = C(o.color ?? '#5a6d7a');
        B(o.type === 'maca' ? 'solid' : 'wood', 0.05, fl, 0.05, W - 0.05, 0.4, D - 0.05, o.type === 'maca' ? C('#b8bcbf') : C('#6a4a30'));
        B('fabric', 0.08, 0.4, 0.08, W - 0.08, 0.55, D - 0.08, C('#e8e2d4'));
        if (hor) { B('fabric', 0.5, 0.55, 0.06, W - 0.06, 0.6, D - 0.06, c); B('fabric', 0.1, 0.55, 0.15, 0.45, 0.66, D - 0.15, C('#f2eee4')); } else { B('fabric', 0.06, 0.55, 0.5, W - 0.06, 0.6, D - 0.06, c); B('fabric', 0.15, 0.55, 0.1, W - 0.15, 0.66, 0.45, C('#f2eee4')); }
        if (r(1) < 0.35) B('fabric', W * 0.3, 0.605, D * 0.3, W * 0.6, 0.615, D * 0.6, C('#4a0608'));
        break;
      }
      case 'sofa': { const c = C(o.color ?? '#5a4636'); B('fabric', 0.05, fl, 0.05, W - 0.05, 0.45, D - 0.05, c); if (hor) B('fabric', 0.05, 0.45, 0.05, W - 0.05, 0.9, 0.3, c); else B('fabric', 0.05, 0.45, 0.05, 0.3, 0.9, D - 0.05, c); break; }
      case 'tv': B('solid', 0.15, fl, 0.3, 0.85, 0.5, 0.7, C('#3a2c22')); B('glassdark', 0.12, 0.5, 0.45, 0.88, 1.0, 0.52); break;
      case 'vaso': B('solid', 0.3, fl, 0.25, 0.7, 0.45, 0.8, C('#eceae4')); B('solid', 0.3, 0.45, 0.6, 0.7, 0.85, 0.8, C('#eceae4')); break;
      case 'banheira': B('solid', 0.05, fl, 0.05, W - 0.05, 0.55, D - 0.05, C('#e6e4de')); B('water', 0.15, 0.4, 0.15, W - 0.15, 0.56, D - 0.15); break;
      case 'prateleira': {
        B('metalwall', 0.1, fl, 0.1, W - 0.1, 1.9, D - 0.1, C('#7c8288'), 2);
        for (let k = 0; k < 4; k++) for (let j = 0; j < Math.max(W, D) * 3; j++) { if (r(k * 20 + j) < 0.4) continue; const c = [[0.6, 0.28, 0.2], [0.2, 0.4, 0.6], [0.65, 0.6, 0.25], [0.3, 0.55, 0.3], [0.75, 0.75, 0.72]][Math.floor(r(k * 7 + j + 50) * 5)]; const a = 0.12 + j * 0.31; if (hor) { B('solid', a, 0.3 + k * 0.42, -0.02, a + 0.22, 0.55 + k * 0.42, 0.12, c); B('solid', a, 0.3 + k * 0.42, D - 0.12, a + 0.22, 0.55 + k * 0.42, D + 0.02, c); } else { B('solid', -0.02, 0.3 + k * 0.42, a, 0.12, 0.55 + k * 0.42, a + 0.22, c); B('solid', W - 0.12, 0.3 + k * 0.42, a, W + 0.02, 0.55 + k * 0.42, a + 0.22, c); } }
        break;
      }
      case 'caixa': B('planks', 0.1, 0, 0.1, W - 0.1, Math.min(W, D) * 0.45, D - 0.1, C('#a88a60'), 1); break;
      case 'feno': B('solid', 0.05, 0, 0.05, W - 0.05, 0.7, D - 0.05, C('#a8904a')); break;
      case 'lixeira': B('solid', 0.2, 0, 0.2, 0.8, 1.0, 0.8, C('#2e3a30')); break;
      case 'bomba': B('solid', 0.25, 0.1, 0.3, 0.75, 1.6, 0.7, C('#8a2a24')); B('solid', 0.3, 1.1, 0.68, 0.7, 1.4, 0.72, C('#ddd')); B('concrete', 0, 0, 0, 1, 0.1, 1); break;
      case 'poco': B('concrete', 0.05, 0, 0.05, 0.95, 0.7, 0.95, C('#8a857c'), 1); B('water', 0.15, 0.4, 0.15, 0.85, 0.71, 0.85); B('wood', 0.05, 0.7, 0.45, 0.1, 1.9, 0.55); B('wood', 0.9, 0.7, 0.45, 0.95, 1.9, 0.55); B('roof', -0.1, 1.9, 0.1, 1.1, 2.0, 0.9); break;
      case 'banco': case 'carteira': { const h = o.type === 'banco' ? 0.45 : 0.72; B('wood', 0.05, h - 0.05, 0.1, W - 0.05, h, D - 0.1, C('#6a4a30')); B('wood', 0.1, 0, 0.2, 0.18, h - 0.05, D - 0.2, C('#5a3c26')); B('wood', W - 0.18, 0, 0.2, W - 0.1, h - 0.05, D - 0.2, C('#5a3c26')); if (o.type === 'banco') B('wood', 0.05, h, D - 0.2, W - 0.05, 0.95, D - 0.1, C('#6a4a30')); break; }
      case 'altar': B('solid', 0.1, fl, 0.1, W - 0.1, 1.0, D - 0.1, C('#e0d8c4')); B('solid', W / 2 - 0.04, 1.0, D / 2 - 0.04, W / 2 + 0.04, 1.6, D / 2 + 0.04, C('#9a7a32')); B('solid', W / 2 - 0.04, 1.35, D / 2 - 0.25, W / 2 + 0.04, 1.43, D / 2 + 0.25, C('#9a7a32')); break;
      case 'armario_med': B('solid', 0.1, fl, 0.1, 0.9, 1.8, 0.9, C('#e0e0da')); B('solid', 0.45, 1.2, 0.88, 0.55, 1.5, 0.92, C('#b22')); break;
      case 'armario_pol': B('metalwall', 0.1, fl, 0.1, 0.9, 1.9, 0.9, C('#4a5560'), 1); break;
      case 'carro': case 'trator': this.car(bag, o, r); break;
      case 'onibus': {
        const md = this.models['bus'];
        if (md && this.cur) {
          const yaw = (o.rot ? Math.PI / 2 : 0) + (r(7) < 0.5 ? Math.PI : 0) + (r(8) - 0.5) * 0.12;
          const c = new THREE.Color(o.color ?? '#c9b46a').multiplyScalar(1.15);
          const m = new THREE.Matrix4().compose(new THREE.Vector3(o.x + o.w / 2, 0.02, o.y + o.h / 2), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -yaw), new THREE.Vector3(1, 1, 1));
          let list = this.cur.get('bus'); if (!list) { list = []; this.cur.set('bus', list); } list.push({ m, c });
        } else bag.get('solid').box(o.x + 0.1, 0.3, o.y + 0.1, o.x + o.w - 0.1, 2.6, o.y + o.h - 0.1, 1, [0.6, 0.55, 0.4]);
        break;
      }
      case 'bau': B('planks', 0.12, 0, 0.2, 0.88, 0.55, 0.8, C('#a07850'), 1); B('solid', 0.1, 0.55, 0.18, 0.9, 0.62, 0.82, C('#5a4028')); B('solid', 0.45, 0.35, 0.79, 0.55, 0.48, 0.83, C('#888')); break;
      case 'cama_imp': B('planks', 0.05, 0, 0.1, 0.95, 0.3, 0.9, C('#9a8060'), 1); B('fabric', 0.1, 0.3, 0.15, 0.9, 0.42, 0.85, C('#6a5a4a')); B('fabric', 0.15, 0.42, 0.2, 0.4, 0.5, 0.8, C('#d8d0c0')); break;
      case 'coletor': B('planks', 0.2, 0, 0.2, 0.8, 0.7, 0.8, C('#8a7050'), 1); B('water', 0.25, 0.55, 0.25, 0.75, 0.71, 0.75); B('fabric', 0.05, 1.3, 0.05, 0.95, 1.33, 0.95, C('#5a6a7a')); for (const [a, b] of [[0.05, 0.05], [0.88, 0.05], [0.05, 0.88], [0.88, 0.88]]) B('wood', a, 0, b, a + 0.07, 1.3, b + 0.07, C('#6a4a30')); break;
      case 'horta': { B('dirt', 0, 0, 0, 1, 0.12, 1, C('#5a4030'), 1); const g = (o.grow ?? 0) > 0; if (g) for (let k = 0; k < 6; k++) { const a = 0.15 + (k % 3) * 0.32, b = 0.25 + Math.floor(k / 3) * 0.45; B('solid', a, 0.12, b, a + 0.08, 0.5 + r(k) * 0.3, b + 0.08, C('#3a6a2a')); } break; }
      case 'estacas': for (let k = 0; k < 5; k++) { const a = 0.1 + k * 0.18; bag.get('wood').quad([X + a, 0, Z + 0.35], [X + a + 0.1, 0, Z + 0.35], [X + a + 0.05, 0.75, Z + 0.5], [X + a + 0.05, 0.75, Z + 0.5], 0, 0.5, -0.8, [0, 0, 1, 0, 0.5, 1, 0.5, 1], C('#8a6a48')); bag.get('wood').quad([X + a + 0.1, 0, Z + 0.65], [X + a, 0, Z + 0.65], [X + a + 0.05, 0.75, Z + 0.5], [X + a + 0.05, 0.75, Z + 0.5], 0, 0.5, 0.8, [0, 0, 1, 0, 0.5, 1, 0.5, 1], C('#8a6a48')); } B('wood', 0, 0.15, 0.45, 1, 0.25, 0.55, C('#6a4a30')); break;
    }
  }
  car(bag: Bag, o: Obj, r: (n: number) => number) {
    if (o.type === 'carro') {
      const name = carModel(this.m, o, (n) => !!this.models[n]); const md = this.models[name];
      if (md && this.cur) {
        const yaw = (o.rot ? Math.PI / 2 : 0) + (r(7) < 0.5 ? Math.PI : 0) + (r(8) - 0.5) * 0.3 + (md.size.z > md.size.x ? Math.PI / 2 : 0);
        const k = (CAR_LEN[name] ?? 3.4) / Math.max(md.size.x, md.size.z);
        const tints = [[1, 1, 1], [0.55, 0.6, 0.72], [0.42, 0.42, 0.44], [0.72, 0.66, 0.55], [0.35, 0.42, 0.36], [0.85, 0.85, 0.85]];
        const tc = tints[Math.floor(r(32) * tints.length)]; const dirt = 0.7 + r(33) * 0.25;
        const m = new THREE.Matrix4().compose(new THREE.Vector3(o.x + o.w / 2, 0.02, o.y + o.h / 2), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -yaw), new THREE.Vector3(k, k, k));
        let list = this.cur.get(name); if (!list) { list = []; this.cur.set(name, list); } list.push({ m, c: CAR_TINT.has(name) ? new THREE.Color(tc[0] * dirt, tc[1] * dirt, tc[2] * dirt) : new THREE.Color(dirt + 0.1, dirt + 0.1, dirt + 0.1) });
        if (r(12) < 0.25) bag.get('solid').box(o.x + o.w / 2 - 0.5, 0.01, o.y + o.h / 2 - 0.4, o.x + o.w / 2 + 0.3, 0.015, o.y + o.h / 2 + 0.3, 1, [0.08, 0.06, 0.05]);
        return;
      }
    }
    // carro desenhado em espaço local e girado
    const local = new Bag();
    const paint = hex(o.color ?? '#555'); const dk = [0.05, 0.05, 0.05];
    const g = local.get('carpaint'), gl = local.get('glassdark'), s = local.get('solid');
    if (o.type === 'trator') { g.box(-0.7, 0.45, -0.4, 0.6, 1.0, 0.4, 1, paint); g.box(-0.1, 1.0, -0.38, 0.5, 1.9, 0.38, 1, paint); gl.box(-0.08, 1.3, -0.39, 0.48, 1.8, 0.39); for (const [a, rr] of [[-0.55, 0.32], [0.45, 0.6]]) for (const z of [-0.5, 0.5]) s.box(a - rr, 0, z - 0.12, a + rr, rr * 2, z + 0.12, 1, dk); }
    else {
      // carroceria com capô e porta-malas mais baixos que a cabine
      const L2 = 1.55, W2 = 0.78; const kind = r(20);
      const isTruck = kind < 0.2, isVan = kind > 0.85;
      g.box(-L2, 0.3, -W2, L2, 0.78, W2, 1, paint);
      if (isTruck) { g.box(0.1, 0.78, -W2 * 0.95, L2 * 0.62, 1.45, W2 * 0.95, 1, paint); gl.box(L2 * 0.61, 0.85, -W2 * 0.85, L2 * 0.63, 1.38, W2 * 0.85); gl.box(0.15, 0.95, -W2 * 0.96, L2 * 0.58, 1.35, W2 * 0.96); s.box(-L2, 0.78, -W2, -L2 + 0.06, 1.05, W2, 1, paint); s.box(-L2, 0.78, -W2, 0.1, 1.05, -W2 + 0.06, 1, paint); s.box(-L2, 0.78, W2 - 0.06, 0.1, 1.05, W2, 1, paint); }
      else if (isVan) { g.box(-L2, 0.78, -W2 * 0.96, L2 * 0.55, 1.7, W2 * 0.96, 1, paint); gl.box(L2 * 0.54, 0.95, -W2 * 0.85, L2 * 0.56, 1.55, W2 * 0.85); gl.box(L2 * 0.1, 1.05, -W2 * 0.97, L2 * 0.5, 1.5, W2 * 0.97); }
      else {
        // cabine inclinada: para-brisa e vidro traseiro em rampa
        const fz = W2 * 0.9, y0 = 0.78, y1 = 1.32, xb = -L2 * 0.5, xf = L2 * 0.32, ib = 0.35, iff = 0.42;
        const col = paint;
        g.quad([xb, y0, fz], [xf, y0, fz], [xf - iff, y1, fz], [xb + ib, y1, fz], 0, 0, 1, [0, 0, 1, 0, 1, 1, 0, 1], col);
        g.quad([xf, y0, -fz], [xb, y0, -fz], [xb + ib, y1, -fz], [xf - iff, y1, -fz], 0, 0, -1, [0, 0, 1, 0, 1, 1, 0, 1], col);
        g.quad([xb + ib, y1, fz], [xf - iff, y1, fz], [xf - iff, y1, -fz], [xb + ib, y1, -fz], 0, 1, 0, [0, 0, 1, 0, 1, 1, 0, 1], col);
        gl.quad([xf, y0, fz], [xf, y0, -fz], [xf - iff, y1, -fz], [xf - iff, y1, fz], 0.8, 0.6, 0, [0, 0, 1, 0, 1, 1, 0, 1]);
        gl.quad([xb, y0, -fz], [xb, y0, fz], [xb + ib, y1, fz], [xb + ib, y1, -fz], -0.8, 0.6, 0, [0, 0, 1, 0, 1, 1, 0, 1]);
        gl.quad([xb + 0.12, y0 + 0.05, fz + 0.005], [xf - 0.1, y0 + 0.05, fz + 0.005], [xf - iff, y1 - 0.05, fz + 0.005], [xb + ib + 0.02, y1 - 0.05, fz + 0.005], 0, 0, 1, [0, 0, 1, 0, 1, 1, 0, 1]);
        gl.quad([xf - 0.1, y0 + 0.05, -fz - 0.005], [xb + 0.12, y0 + 0.05, -fz - 0.005], [xb + ib + 0.02, y1 - 0.05, -fz - 0.005], [xf - iff, y1 - 0.05, -fz - 0.005], 0, 0, -1, [0, 0, 1, 0, 1, 1, 0, 1]);
      }
      s.box(L2 - 0.02, 0.36, -W2 * 0.85, L2 + 0.04, 0.5, W2 * 0.85, 1, [0.12, 0.12, 0.12]); s.box(-L2 - 0.04, 0.36, -W2 * 0.85, -L2 + 0.02, 0.5, W2 * 0.85, 1, [0.12, 0.12, 0.12]);
      s.box(L2, 0.56, -W2 * 0.82, L2 + 0.02, 0.68, -W2 * 0.5, 1, [0.9, 0.9, 0.8]); s.box(L2, 0.56, W2 * 0.5, L2 + 0.02, 0.68, W2 * 0.82, 1, [0.9, 0.9, 0.8]);
      s.box(-L2 - 0.02, 0.58, -W2 * 0.82, -L2, 0.7, -W2 * 0.55, 1, [0.5, 0.05, 0.05]); s.box(-L2 - 0.02, 0.58, W2 * 0.55, -L2, 0.7, W2 * 0.82, 1, [0.5, 0.05, 0.05]);
      for (const a of [-L2 * 0.62, L2 * 0.64]) for (const z of [-W2, W2]) s.box(a - 0.3, 0, z - 0.1, a + 0.3, 0.6, z + 0.1, 1, dk);
      if (r(12) < 0.35) s.box(-0.3, 0.785, -0.3, 0.3, 0.79, 0.3, 1, [0.25, 0.01, 0.02]);
      if (r(13) < 0.3) gl.box(L2 * 0.2, 0.79, -0.2, L2 * 0.6, 0.8, 0.25);
    }
    const yaw = (o.rot ? Math.PI / 2 : 0) + (r(7) < 0.5 ? Math.PI : 0) + (r(8) - 0.5) * 0.3;
    const cx = o.x + o.w / 2, cz = o.y + o.h / 2; const cs = Math.cos(yaw), sn = Math.sin(yaw);
    for (const [k, gb] of local.m) {
      const dst = bag.get(k); const off = dst.p.length / 3;
      for (let i = 0; i < gb.p.length; i += 3) { const x = gb.p[i], y = gb.p[i + 1], z = gb.p[i + 2]; dst.p.push(cx + x * cs - z * sn, y, cz + x * sn + z * cs); const nx = gb.n[i], nz = gb.n[i + 2]; dst.n.push(nx * cs - nz * sn, gb.n[i + 1], nx * sn + nz * cs); }
      dst.uv.push(...gb.uv); dst.c.push(...gb.c); for (const ii of gb.i) dst.i.push(ii + off);
    }
  }

  /* ── telhado de um prédio ── */
  roof(bid: number) {
    const b = this.m.buildings[bid]; const grp = new THREE.Group(); grp.name = 'roof' + bid;
    if (b.prefab !== undefined) {
      const src = this.prefabs[b.prefab]; if (!src) return grp;
      const o = src.clone(); const bb = new THREE.Box3().setFromObject(src);
      o.position.set(b.x + b.w / 2 - (bb.min.x + bb.max.x) / 2, 0, b.y + b.h - bb.max.z);
      o.traverse((n) => { const me = n as THREE.Mesh; if (me.isMesh) { me.castShadow = true; me.receiveShadow = true; } });
      grp.add(o); grp.userData.prefab = true; return grp;
    }
    const bag = new Bag(); const y0 = WALL_H; const ov = 0.35;
    const x0 = b.x - ov, x1 = b.x + b.w + ov, z0 = b.y - ov, z1 = b.y + b.h + ov;
    const flat = b.kind !== 'casa' && b.kind !== 'igreja';
    const [ek, ec] = this.extMat(bid);
    if (flat) {
      bag.get('concrete').box(b.x, y0, b.y, b.x + b.w, y0 + 0.15, b.y + b.h, 3, [0.55, 0.55, 0.55]);
      const g = bag.get(ek); const t2 = 0.25, ph = 0.6;
      g.box(b.x, y0, b.y, b.x + b.w, y0 + ph, b.y + t2, 2, ec); g.box(b.x, y0, b.y + b.h - t2, b.x + b.w, y0 + ph, b.y + b.h, 2, ec);
      g.box(b.x, y0, b.y, b.x + t2, y0 + ph, b.y + b.h, 2, ec); g.box(b.x + b.w - t2, y0, b.y, b.x + b.w, y0 + ph, b.y + b.h, 2, ec);
      const r = (n: number) => hash(bid, n, 77); const s = bag.get('solid');
      for (let k = 0; k < 2; k++) { const ax = b.x + 1.5 + r(k) * (b.w - 3), az = b.y + 1.5 + r(k + 5) * (b.h - 3); s.box(ax - 0.5, y0 + 0.15, az - 0.4, ax + 0.5, y0 + 0.9, az + 0.4, 1, [0.32, 0.33, 0.34]); }
    } else {
      const along = b.w >= b.h; const rh = Math.min(2.2, (along ? b.h : b.w) * 0.32); const g = bag.get('roof'); const col = [0.85, 0.8, 0.78];
      if (along) {
        const zm = (z0 + z1) / 2, L = Math.hypot(zm - z0, rh); const nzy = (z1 - zm) / L, nzz = rh / L;
        g.quad([x0, y0, z1], [x1, y0, z1], [x1, y0 + rh, zm], [x0, y0 + rh, zm], 0, nzy, nzz, [x0 / 2, 0, x1 / 2, 0, x1 / 2, L / 2, x0 / 2, L / 2], col);
        g.quad([x1, y0, z0], [x0, y0, z0], [x0, y0 + rh, zm], [x1, y0 + rh, zm], 0, nzy, -nzz, [x1 / 2, 0, x0 / 2, 0, x0 / 2, L / 2, x1 / 2, L / 2], col);
        const w = bag.get(ek === 'brick' ? 'brick' : 'paint'); w.tri([b.x, y0, b.y + b.h], [b.x, y0, b.y], [b.x, y0 + rh * 0.95, zm], -1, 0, 0, [0, 0, 1, 0, 0.5, 0.5], ec); w.tri([b.x + b.w, y0, b.y], [b.x + b.w, y0, b.y + b.h], [b.x + b.w, y0 + rh * 0.95, zm], 1, 0, 0, [0, 0, 1, 0, 0.5, 0.5], ec);
        g.quad([x0, y0 - 0.02, z0], [x1, y0 - 0.02, z0], [x1, y0 - 0.02, z1], [x0, y0 - 0.02, z1], 0, -1, 0, [0, 0, 1, 0, 1, 1, 0, 1], [0.3, 0.3, 0.3]);
      } else {
        const xm = (x0 + x1) / 2, L = Math.hypot(xm - x0, rh); const nx = rh / L, ny = (x1 - xm) / L;
        g.quad([x1, y0, z1], [x1, y0, z0], [xm, y0 + rh, z0], [xm, y0 + rh, z1], nx, ny, 0, [z1 / 2, 0, z0 / 2, 0, z0 / 2, L / 2, z1 / 2, L / 2], col);
        g.quad([x0, y0, z0], [x0, y0, z1], [xm, y0 + rh, z1], [xm, y0 + rh, z0], -nx, ny, 0, [z0 / 2, 0, z1 / 2, 0, z1 / 2, L / 2, z0 / 2, L / 2], col);
        const w = bag.get(ek === 'brick' ? 'brick' : 'paint'); w.tri([b.x, y0, b.y], [b.x + b.w, y0, b.y], [xm, y0 + rh * 0.95, b.y], 0, 0, -1, [0, 0, 1, 0, 0.5, 0.5], ec); w.tri([b.x + b.w, y0, b.y + b.h], [b.x, y0, b.y + b.h], [xm, y0 + rh * 0.95, b.y + b.h], 0, 0, 1, [0, 0, 1, 0, 0.5, 0.5], ec);
        g.quad([x0, y0 - 0.02, z0], [x1, y0 - 0.02, z0], [x1, y0 - 0.02, z1], [x0, y0 - 0.02, z1], 0, -1, 0, [0, 0, 1, 0, 1, 1, 0, 1], [0.3, 0.3, 0.3]);
      }
      // chaminé
      if (hash(bid, 4, 4) < 0.5) bag.get('brick').box(b.x + b.w * 0.7, y0 + 0.5, b.y + b.h * 0.3, b.x + b.w * 0.7 + 0.5, y0 + rh + 0.8, b.y + b.h * 0.3 + 0.5, 2);
    }
    for (const [k, gb] of bag.m) { const me = new THREE.Mesh(gb.geo(), this.mats[k]); me.castShadow = true; me.receiveShadow = true; grp.add(me); }
    return grp;
  }

  /* ── porta (folha que gira) ── */
  doorParts: { geo: THREE.BufferGeometry; mat: THREE.Material }[][] | null = null;
  /** folha de porta de madeira com almofadas e maçaneta (externa mais escura) */
  doorLeaf(exterior: boolean) {
    if (!this.doorParts) {
      const mk = (base: string) => { const cv = document.createElement('canvas'); cv.width = 128; cv.height = 256; const c = cv.getContext('2d')!; c.fillStyle = base; c.fillRect(0, 0, 128, 256); for (let i = 0; i < 40; i++) { c.strokeStyle = `rgba(30,15,5,${0.08 + Math.random() * 0.18})`; c.lineWidth = 1 + Math.random() * 2; c.beginPath(); const x = Math.random() * 128; c.moveTo(x, 0); c.bezierCurveTo(x + Math.random() * 8 - 4, 90, x + Math.random() * 8 - 4, 170, x + Math.random() * 6 - 3, 256); c.stroke(); } for (let i = 0; i < 500; i++) { c.fillStyle = `rgba(0,0,0,${Math.random() * 0.08})`; c.fillRect(Math.random() * 128, Math.random() * 256, 2, 2); } const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return patchCarve(new THREE.MeshStandardMaterial({ map: t, roughness: 0.7 }), 'door' + base, false); };
      const knob = patchCarve(new THREE.MeshStandardMaterial({ color: 0xb8a070, roughness: 0.3, metalness: 0.85 }), 'doorknob', false);
      this.doorParts = ['#7a5232', '#a98a62'].map((base) => {
        const mat = mk(base); const parts: THREE.BufferGeometry[] = [];
        const slab = new THREE.BoxGeometry(0.96, 2.12, 0.05); slab.translate(-0.5, 1.07, 0); parts.push(slab);
        for (const [y, h] of [[0.32, 0.62], [1.12, 0.85]] as const) for (const x of [-0.72, -0.28]) for (const z of [0.028, -0.028]) { const b = new THREE.BoxGeometry(0.3, h, 0.012); b.translate(x, y + h / 2, z); parts.push(b); }
        const merged = mergeGeometries(parts.map((g) => g.toNonIndexed()), false)!;
        const k = new THREE.SphereGeometry(0.035, 10, 8); const k2 = k.clone(); k.translate(-0.88, 1.0, 0.06); k2.translate(-0.88, 1.0, -0.06);
        return [{ geo: merged, mat }, { geo: mergeGeometries([k.toNonIndexed(), k2.toNonIndexed()], false)!, mat: knob }];
      });
    }
    const g = new THREE.Group(); for (const p of this.doorParts[exterior ? 0 : 1]) g.add(new THREE.Mesh(p.geo, p.mat)); return g;
  }
  door(x: number, y: number, exterior: boolean) {
    const ww = (a: number, b: number) => this.isWallish(a, b) || this.t(a, b) === T.WOODWALL || (this.prefabTile(a, b) && this.t(a, b) === T.WALL);
    const along = ww(x - 1, y) || ww(x + 1, y) || !(ww(x, y - 1) || ww(x, y + 1));
    const pivot = new THREE.Group();
    if (along) pivot.position.set(x + 1, 0.0, y + 0.5); else { pivot.position.set(x + 0.5, 0, y + 1); pivot.rotation.y = -Math.PI / 2; }
    const leaf = this.doorLeaf(exterior);
    leaf.traverse((n) => { if ((n as THREE.Mesh).isMesh) { (n as THREE.Mesh).castShadow = true; } });
    const hinge = new THREE.Group(); hinge.add(leaf); pivot.add(hinge); pivot.userData.hinge = hinge;
    const bars = new THREE.Group(); bars.position.x = -0.5; pivot.add(bars); pivot.userData.bars = bars;
    pivot.userData.base = pivot.rotation.y;
    return pivot;
  }
  window(x: number, y: number) {
    const along = this.isWallish(x - 1, y) || this.isWallish(x + 1, y);
    const g = new THREE.Group(); g.position.set(x + 0.5, 0, y + 0.5); if (!along) g.rotation.y = Math.PI / 2;
    const glass = new THREE.Mesh(new THREE.BoxGeometry(1, 1.2, 0.02), this.mats.glass); glass.position.y = 1.5; g.add(glass); g.userData.glass = glass;
    const bars = new THREE.Group(); g.add(bars); g.userData.bars = bars;
    return g;
  }
  planks(group: THREE.Group, n: number, y0: number, y1: number) {
    group.clear();
    for (let k = 0; k < n; k++) { const p = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.16, 0.04), this.mats.planks); p.position.set(0, y0 + ((k + 0.5) / 4) * (y1 - y0), 0.14); p.rotation.z = (k % 2 ? 0.22 : -0.2); p.castShadow = true; group.add(p); }
  }
}
export { MW, MH };
