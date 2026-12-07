/* Terra Morta 3D — cena: câmera isométrica que segue o jogador, luz do dia/noite, lanterna, fogo,
   blocos da cidade carregados por perto, telhados que somem quando você entra, personagens e zumbis. */
import * as THREE from 'three';
import { ITEMS } from '@/lib/zed/data';
import { idx, inb, MH, MW, T } from '@/lib/zed/map';
import { lightLevel, type Player, type World } from '@/lib/zed/sim';
import { Actor, isRifle, zombieLook, type Look3 } from './actor';
import type { ZAssets } from './assets';
import { Builder, carve, CH, WALL_H } from './build';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { CAR_LEN } from '@/lib/zed/vehicles';
import { PEOPLE_F, PEOPLE_M } from './assets';

const ELEV = 0.8; // ~46°
const YAW = Math.PI / 4;

interface ChunkRec { g: THREE.Group; doors: Map<number, { o: THREE.Group; k: string }>; wins: Map<number, { o: THREE.Group; k: string }> }
interface ActorRec { a: Actor; seen: number; lx: number; ly: number; sp: number; label?: THREE.Sprite; dying?: number; dx: number; dy: number; moving: boolean }

/* gotas de sangue e faíscas: partículas instanciadas com gravidade */
class Particles {
  max = 500; im: THREE.InstancedMesh; p = new Float32Array(this.max * 3); v = new Float32Array(this.max * 3); life = new Float32Array(this.max); size = new Float32Array(this.max); n = 0; m = new THREE.Matrix4(); c = new THREE.Color();
  constructor(scene: THREE.Scene) {
    const g = new THREE.IcosahedronGeometry(1, 1);
    this.im = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ roughness: 0.35, metalness: 0.1 }), this.max); this.im.count = 0; this.im.frustumCulled = false; scene.add(this.im);
  }
  spawn(x: number, y: number, z: number, dx: number, dz: number, n: number, kind: 'blood' | 'spark') {
    for (let k = 0; k < n; k++) {
      const i = this.n < this.max ? this.n++ : Math.floor(Math.random() * this.max);
      const sp = kind === 'spark' ? 3 + Math.random() * 3 : 1.2 + Math.random() * 3.2;
      const a = Math.atan2(dz, dx) + (Math.random() - 0.5) * (dx || dz ? 1.6 : 6.3);
      this.p[i * 3] = x + (Math.random() - 0.5) * 0.15; this.p[i * 3 + 1] = y + (Math.random() - 0.5) * 0.2; this.p[i * 3 + 2] = z + (Math.random() - 0.5) * 0.15;
      this.v[i * 3] = Math.cos(a) * sp; this.v[i * 3 + 1] = 0.5 + Math.random() * 2.6; this.v[i * 3 + 2] = Math.sin(a) * sp;
      this.life[i] = kind === 'spark' ? 0.25 + Math.random() * 0.2 : 1.6 + Math.random() * 1.2; this.size[i] = kind === 'spark' ? -0.01 : 0.01 + Math.random() * 0.022;
      this.c.set(kind === 'spark' ? 0xffd27a : Math.random() < 0.5 ? 0x5e0606 : 0x7a0c0c); this.im.setColorAt(i, this.c);
    }
    if (this.im.instanceColor) this.im.instanceColor.needsUpdate = true;
  }
  update(dt: number) {
    let j = 0;
    for (let i = 0; i < this.n; i++) {
      this.life[i] -= dt; if (this.life[i] <= 0) continue;
      const o = i * 3; let y = this.p[o + 1];
      if (y > 0.015) { this.v[o + 1] -= 11 * dt; this.p[o] += this.v[o] * dt; y += this.v[o + 1] * dt; this.p[o + 2] += this.v[o + 2] * dt; if (y <= 0.015) { y = 0.015; this.v[o] = this.v[o + 2] = 0; } this.p[o + 1] = y; }
      // compacta o vetor
      if (j !== i) { for (let q = 0; q < 3; q++) { this.p[j * 3 + q] = this.p[o + q]; this.v[j * 3 + q] = this.v[o + q]; } this.life[j] = this.life[i]; this.size[j] = this.size[i]; if (this.im.instanceColor) { this.im.getColorAt(i, this.c); this.im.setColorAt(j, this.c); } }
      const sz = Math.abs(this.size[j]); const ground = this.p[j * 3 + 1] <= 0.016;
      const k = Math.min(1, this.life[j] * 2);
      this.m.makeScale(sz * (ground ? 1.8 : 1) * k, sz * (ground ? 0.25 : 1) * k, sz * (ground ? 1.8 : 1) * k).setPosition(this.p[j * 3], this.p[j * 3 + 1], this.p[j * 3 + 2]);
      this.im.setMatrixAt(j, this.m); j++;
    }
    this.n = j; this.im.count = j; this.im.instanceMatrix.needsUpdate = true; if (this.im.instanceColor) this.im.instanceColor.needsUpdate = true;
    (this.im.material as THREE.MeshStandardMaterial).emissive.setRGB(0, 0, 0);
  }
}

/* chuva: riscos que caem em volta da câmera */
class Rain {
  n: number; geo = new THREE.BufferGeometry(); pos: Float32Array; seg: THREE.LineSegments;
  constructor(scene: THREE.Scene, n: number) {
    this.n = n; this.pos = new Float32Array(n * 6);
    for (let i = 0; i < n; i++) { const x = (Math.random() - 0.5) * 34, y = Math.random() * 16, z = (Math.random() - 0.5) * 34; this.pos.set([x, y, z, x + 0.06, y + 0.55, z + 0.06], i * 6); }
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.seg = new THREE.LineSegments(this.geo, new THREE.LineBasicMaterial({ color: 0xaab8c8, transparent: true, opacity: 0.38, depthWrite: false })); this.seg.frustumCulled = false; scene.add(this.seg);
  }
  update(dt: number, c: THREE.Vector3, amt: number) {
    this.seg.visible = amt > 0.02; if (!this.seg.visible) return;
    const cnt = Math.floor(this.n * Math.min(1, amt)); this.geo.setDrawRange(0, cnt * 2);
    const p = this.pos; const fall = 19 * dt;
    for (let i = 0; i < cnt; i++) {
      const o = i * 6; let x = p[o] - fall * 0.1, y = p[o + 1] - fall, z = p[o + 2] - fall * 0.1;
      if (y < 0 || Math.abs(x - c.x) > 17 || Math.abs(z - c.z) > 17) { x = c.x + (Math.random() - 0.5) * 34; z = c.z + (Math.random() - 0.5) * 34; y = 10 + Math.random() * 6; }
      p[o] = x; p[o + 1] = y; p[o + 2] = z; p[o + 3] = x + 0.06; p[o + 4] = y + 0.55; p[o + 5] = z + 0.06;
    }
    this.geo.attributes.position.needsUpdate = true;
  }
}

export class View3D {
  parts!: Particles; rain!: Rain; bolt = 0; boltCd = 3; vehs = new Map<number, THREE.Object3D>(); driveZoom = 0; pr = 1; prMax = 1; perfT = 0; perfN = 0;
  renderer: THREE.WebGLRenderer; scene = new THREE.Scene(); camera: THREE.PerspectiveCamera;
  sun: THREE.DirectionalLight; hemi: THREE.HemisphereLight; spot: THREE.SpotLight; fill: THREE.PointLight; fireLights: THREE.PointLight[] = [];
  B: Builder; chunks = new Map<number, ChunkRec>(); roofs = new Map<number, THREE.Group>(); pending: number[] = [];
  actors = new Map<string, ActorRec>(); pools: { m: Actor[]; f: Actor[] } = { m: [], f: [] };
  decals: THREE.InstancedMesh; decalN = -1; piles: THREE.InstancedMesh; flames: THREE.InstancedMesh; heli: THREE.Group | null = null;
  dist = 27; shiftPx = 0; curShift = 0; lastBuild = 0; camTarget = new THREE.Vector3(); quality: number; shake = 0; t = 0;
  ray = new THREE.Raycaster(); groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  explored = new Uint8Array(MW * MH);
  constructor(public canvas: HTMLCanvasElement, public w: World, public A: ZAssets, quality = 2) {
    this.quality = quality;
    const r = new THREE.WebGLRenderer({ canvas, antialias: quality >= 2, powerPreference: 'high-performance' });
    r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.05;
    r.shadowMap.enabled = quality >= 1; r.shadowMap.type = quality >= 2 ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
    this.prMax = Math.min(window.devicePixelRatio || 1, quality >= 2 ? 1.75 : quality === 1 ? 1.25 : 1); this.pr = this.prMax; r.setPixelRatio(this.pr);
    this.renderer = r;
    this.camera = new THREE.PerspectiveCamera(30, 1, 0.5, 260);
    this.scene.fog = new THREE.Fog(0x1a1d20, 30, 95);
    this.hemi = new THREE.HemisphereLight(0xcfd8e6, 0x3a3428, 0.9); this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xffeedd, 2.4); this.sun.castShadow = quality >= 1;
    const ss = quality >= 2 ? 2048 : 1024; this.sun.shadow.mapSize.set(ss, ss);
    const sc = this.sun.shadow.camera; sc.left = -30; sc.right = 30; sc.top = 30; sc.bottom = -30; sc.near = 1; sc.far = 120; this.sun.shadow.bias = -0.0006; this.sun.shadow.normalBias = 0.03;
    this.scene.add(this.sun, this.sun.target);
    this.spot = new THREE.SpotLight(0xfff1d6, 0, 17, 0.58, 0.55, 1.3); this.fill = new THREE.PointLight(0xffe9c8, 0, 6.5, 1.6); this.scene.add(this.fill); this.spot.castShadow = quality >= 2; this.spot.shadow.mapSize.set(512, 512); this.spot.shadow.bias = -0.002;
    this.scene.add(this.spot, this.spot.target);
    this.parts = new Particles(this.scene); this.rain = new Rain(this.scene, quality >= 2 ? 2600 : quality >= 1 ? 1600 : 800);
    for (let i = 0; i < (quality >= 2 ? 4 : 2); i++) { const l = new THREE.PointLight(0xff8a3a, 0, 9, 1.4); this.fireLights.push(l); this.scene.add(l); }
    this.B = new Builder(A, w.m, quality);
    // sangue no chão
    const dm = new THREE.MeshStandardMaterial({ map: A.t.splat, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, roughness: 0.4 });
    const dg = new THREE.PlaneGeometry(1, 1); dg.rotateX(-Math.PI / 2);
    this.decals = new THREE.InstancedMesh(dg, dm, 900); this.decals.count = 0; this.decals.renderOrder = 2; this.decals.frustumCulled = false; this.scene.add(this.decals);
    // pilhas de itens
    this.piles = new THREE.InstancedMesh(new THREE.BoxGeometry(0.45, 0.22, 0.35), new THREE.MeshStandardMaterial({ color: 0x7a6440, roughness: 0.9 }), 400); this.piles.count = 0; this.piles.castShadow = true; this.piles.frustumCulled = false; this.scene.add(this.piles);
    // chamas
    const fm = new THREE.MeshBasicMaterial({ map: A.t.flame, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
    const fg = new THREE.PlaneGeometry(0.9, 1.3); fg.translate(0, 0.6, 0);
    this.flames = new THREE.InstancedMesh(fg, fm, 120); this.flames.count = 0; this.flames.frustumCulled = false; this.scene.add(this.flames);
  }

  resize(wd: number, ht: number) { this.renderer.setSize(wd, ht, false); this.camera.aspect = wd / Math.max(1, ht); this.camera.updateProjectionMatrix(); if (!this.zoomed) this.dist = wd > ht ? 21 : 27; }
  zoomed = false;
  zoom(k: number) { this.zoomed = true; this.dist = Math.max(13, Math.min(48, this.dist * k)); }

  /* direção do joystick (tela) → direção no mapa */
  screenToWorldDir(dx: number, dy: number) {
    const fx = -Math.sin(YAW), fz = -Math.cos(YAW); // "para cima" na tela
    const rx = Math.cos(YAW), rz = -Math.sin(YAW);  // "para a direita"
    return { x: dx * rx - dy * fx, y: dx * rz - dy * fz };
  }
  /** ângulo na tela (0 = direita, sentido horário) de um vetor do mapa */
  screenAngle(dx: number, dy: number) {
    const rx = Math.cos(YAW), rz = -Math.sin(YAW), ux = -Math.sin(YAW), uz = -Math.cos(YAW);
    return Math.atan2(-(dx * ux + dy * uz), dx * rx + dy * rz);
  }
  pickGround(clientX: number, clientY: number): { x: number; y: number } | null {
    const rc = this.canvas.getBoundingClientRect();
    const v = new THREE.Vector2(((clientX - rc.left) / rc.width) * 2 - 1, -((clientY - rc.top) / rc.height) * 2 + 1);
    this.ray.setFromCamera(v, this.camera); const p = new THREE.Vector3();
    return this.ray.ray.intersectPlane(this.groundPlane, p) ? { x: p.x, y: p.z } : null;
  }

  /* ── blocos ── */
  key(cx: number, cy: number) { return cy * 100 + cx; }
  updateChunks(px: number, py: number) {
    const R = 2; const pcx = Math.floor(px / CH), pcy = Math.floor(py / CH);
    const want = new Set<number>();
    for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) { const cx = pcx + dx, cy = pcy + dy; if (cx < 0 || cy < 0 || cx * CH >= MW || cy * CH >= MH) continue; if (Math.hypot(dx, dy) > R + 0.5) continue; want.add(this.key(cx, cy)); }
    for (const [k, c] of this.chunks) if (!want.has(k)) { this.disposeGroup(c.g); for (const d of c.doors.values()) this.disposeGroup(d.o); for (const d of c.wins.values()) this.disposeGroup(d.o); this.chunks.delete(k); }
    const missing = [...want].filter((k) => !this.chunks.has(k)).sort((a, b) => Math.hypot((a % 100) - pcx, Math.floor(a / 100) - pcy) - Math.hypot((b % 100) - pcx, Math.floor(b / 100) - pcy));
    // um por quadro (o primeiro de todos de uma vez, para não começar no vazio)
    const n = this.chunks.size === 0 ? missing.length : this.t - this.lastBuild > 0.1 ? Math.min(1, missing.length) : 0;
    if (n) this.lastBuild = this.t;
    for (let i = 0; i < n; i++) this.buildChunk(missing[i]);
    // telhados dos prédios dentro dos blocos
    const keepRoof = new Set<number>();
    for (const b of this.w.m.buildings) { const cx = Math.floor((b.x + b.w / 2) / CH), cy = Math.floor((b.y + b.h / 2) / CH); if (this.chunks.has(this.key(cx, cy)) || (b.prefab !== undefined && Math.hypot(b.x + b.w / 2 - px, b.y + b.h / 2 - py) < 90)) keepRoof.add(b.id); }
    for (const [id, g] of this.roofs) if (!keepRoof.has(id)) { this.disposeGroup(g, !!g.userData.prefab); this.roofs.delete(id); }
    for (const id of keepRoof) if (!this.roofs.has(id)) { const g = this.B.roof(id); this.scene.add(g); this.roofs.set(id, g); }
  }
  buildChunk(k: number) {
    const cx = k % 100, cy = Math.floor(k / 100);
    const g = this.B.chunk(cx, cy); this.scene.add(g);
    const rec: ChunkRec = { g, doors: new Map(), wins: new Map() };
    for (let y = cy * CH; y < cy * CH + CH; y++) for (let x = cx * CH; x < cx * CH + CH; x++) {
      if (!inb(x, y)) continue; const i = idx(x, y); const t = this.w.m.tiles[i];
      if (t === T.DOOR && this.w.m.doors.has(i)) { const ext = [[0, 1], [0, -1], [1, 0], [-1, 0]].some(([a, b]) => inb(x + a, y + b) && this.w.m.bld[idx(x + a, y + b)] < 0); const o = this.B.door(x, y, ext); this.scene.add(o); rec.doors.set(i, { o, k: '' }); }
      if (t === T.WINDOW && this.w.m.wins.has(i)) { const o = this.B.window(x, y); this.scene.add(o); rec.wins.set(i, { o, k: '' }); }
    }
    this.chunks.set(k, rec);
  }
  disposeGroup(g: THREE.Object3D, shared = false) {
    g.removeFromParent();
    if (shared) return;
    g.traverse((n) => { const me = n as THREE.Mesh; if (me.isMesh && !(me as THREE.InstancedMesh).isInstancedMesh) me.geometry?.dispose(); if ((me as THREE.InstancedMesh).isInstancedMesh) (me as THREE.InstancedMesh).dispose(); });
  }
  syncDoors() {
    const m = this.w.m;
    for (const c of this.chunks.values()) {
      for (const [i, d] of c.doors) {
        const s = m.doors.get(i); if (!s) continue; const k = `${s.open ? 1 : 0}${s.broken ? 1 : 0}${s.bar}`; if (k === d.k) continue; d.k = k;
        const hinge = d.o.userData.hinge as THREE.Group; hinge.visible = !s.broken; hinge.rotation.y = s.open ? -Math.PI / 2 * 0.92 : 0;
        this.B.planks(d.o.userData.bars, s.broken ? 0 : s.bar, 0.3, 2.0);
      }
      for (const [i, wd] of c.wins) {
        const s = m.wins.get(i); if (!s) continue; const k = `${s.broken ? 1 : 0}${s.bar}`; if (k === wd.k) continue; wd.k = k;
        (wd.o.userData.glass as THREE.Mesh).visible = !s.broken; this.B.planks(wd.o.userData.bars, s.bar, 0.95, 2.05);
      }
    }
  }

  /* ── personagens ── */
  getActor(key: string, sex: 'm' | 'f') {
    let r = this.actors.get(key);
    if (r && r.a.sex !== sex) { this.release(key); r = undefined; }
    if (!r) { const a = this.pools[sex].pop() ?? new Actor(this.A, sex); a.key = ''; a.revive(); a.root.visible = true; this.scene.add(a.root); r = { a, seen: 0, lx: NaN, ly: NaN, sp: 0, dx: NaN, dy: NaN, moving: false }; this.actors.set(key, r); }
    return r;
  }
  release(key: string) {
    const r = this.actors.get(key); if (!r) return; this.actors.delete(key);
    r.a.root.removeFromParent(); r.a.setWeapon(null); r.a.mixer.stopAllAction(); r.a.base = ''; r.a.once = null; r.a.deathPlayed = false;
    if (r.label) { r.label.removeFromParent(); (r.label.material as THREE.SpriteMaterial).map?.dispose(); r.label.material.dispose(); }
    if (this.pools[r.a.sex].length < 30) this.pools[r.a.sex].push(r.a);
  }
  label(text: string, color = '#f3f4f6') {
    const c = document.createElement('canvas'); c.width = 256; c.height = 64; const g = c.getContext('2d')!;
    g.font = 'bold 30px system-ui'; g.textAlign = 'center'; g.fillStyle = 'rgba(0,0,0,0.65)'; g.fillText(text, 129, 42); g.fillStyle = color; g.fillText(text, 128, 40);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true })); s.scale.set(2, 0.5, 1); s.renderOrder = 10; return s;
  }

  visibleFn(me: Player, light: number) {
    const w = this.w;
    const visR = (light > 0.5 ? 26 : 7 + light * 8) * (me.traits.includes('olhos') ? 1.25 : 1) * (me.traits.includes('miope') ? 0.8 : 1);
    const fires = [...w.fires.values()];
    return (x: number, y: number) => {
      const d = Math.hypot(x - me.x, y - me.y); if (d < 1.8) return true;
      const a = Math.atan2(y - me.y, x - me.x);
      const flashOk = me.flash && d < 18 && Math.abs(Math.atan2(Math.sin(a - me.dir), Math.cos(a - me.dir))) < 0.5;
      const fireOk = fires.some((f) => Math.hypot(f.x - x, f.y - y) < 5);
      if (d > visR && !flashOk && !fireOk) return false;
      return w.los(me.x, me.y, x, y);
    };
  }

  makeVeh(v: { model: string; color: string }) {
    const g = new THREE.Group(); const md = this.B.models[v.model]; const tint = new THREE.Color(v.color);
    if (md) {
      const inner = new THREE.Group(); for (const pt of md.parts) { const mat = (pt.mat as THREE.MeshStandardMaterial).clone(); if ('color' in mat) mat.color.multiply(tint); const me = new THREE.Mesh(pt.geo, mat); me.castShadow = true; me.receiveShadow = true; inner.add(me); }
      const k = (CAR_LEN[v.model] ?? 3.4) / Math.max(md.size.x, md.size.z); inner.scale.setScalar(k); if (md.size.z > md.size.x) inner.rotation.y = Math.PI / 2; g.add(inner);
    } else {
      const body = new THREE.MeshStandardMaterial({ color: tint, roughness: 0.55, metalness: 0.3 }), dark = new THREE.MeshStandardMaterial({ color: 0x111214, roughness: 0.2, metalness: 0.4 }), tire = new THREE.MeshStandardMaterial({ color: 0x151515, roughness: 0.9 });
      const tr = v.model === 'proc_trator';
      const b = new THREE.Mesh(new RoundedBoxGeometry(tr ? 2.4 : 4.2, tr ? 1.0 : 1.5, tr ? 1.4 : 1.8, 2, 0.12), body); b.position.y = tr ? 0.9 : 1.05; g.add(b);
      const w2 = new THREE.Mesh(new RoundedBoxGeometry(tr ? 1.0 : 2.6, tr ? 1.0 : 0.6, tr ? 1.2 : 1.82, 2, 0.08), dark); w2.position.set(tr ? -0.5 : -0.3, tr ? 1.9 : 1.55, 0); g.add(w2);
      for (const [x, z, r] of (tr ? [[0.8, 0.75, 0.45], [0.8, -0.75, 0.45], [-0.8, 0.75, 0.75], [-0.8, -0.75, 0.75]] : [[1.35, 0.9, 0.38], [1.35, -0.9, 0.38], [-1.35, 0.9, 0.38], [-1.35, -0.9, 0.38]]) as [number, number, number][]) { const t = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.3, 14), tire); t.rotation.x = Math.PI / 2; t.position.set(x, r, z); g.add(t); }
      g.traverse((n) => { if ((n as THREE.Mesh).isMesh) (n as THREE.Mesh).castShadow = true; });
    }
    this.scene.add(g); return g;
  }
  updateVehicles(me: Player) {
    const seen = new Set<number>();
    for (const v of this.w.vehicles.values()) {
      if (Math.hypot(v.x - me.x, v.y - me.y) > 70) continue; seen.add(v.id);
      let o = this.vehs.get(v.id); if (!o) { o = this.makeVeh(v); this.vehs.set(v.id, o); }
      o.position.set(v.x, 0.02, v.y); o.rotation.y = -v.dir;
    }
    for (const [id, o] of this.vehs) if (!seen.has(id)) { o.removeFromParent(); this.vehs.delete(id); }
  }
  frame(dt: number) {
    this.t += dt;
    // resolução adaptativa: se o celular não aguenta, reduz a nitidez antes de perder fluidez
    this.perfT += dt; this.perfN++;
    if (this.perfT > 2.5) { const avg = this.perfT / this.perfN; this.perfT = 0; this.perfN = 0; const np = avg > 0.034 ? Math.max(0.55, this.pr - 0.15) : avg < 0.02 ? Math.min(this.prMax, this.pr + 0.1) : this.pr; if (Math.abs(np - this.pr) > 0.01) { this.pr = np; this.renderer.setPixelRatio(np); const sz = this.renderer.getSize(new THREE.Vector2()); this.renderer.setSize(sz.x, sz.y, false); } }
    const w = this.w; const me = w.P; if (!me) return;
    const light = lightLevel(w.time);
    // câmera
    const tgt = new THREE.Vector3(me.x, 0.9, me.y);
    this.camTarget.lerp(tgt, Math.min(1, dt * 6)); if (this.camTarget.distanceTo(tgt) > 8) this.camTarget.copy(tgt);
    this.driveZoom += ((me.drive != null ? 7 : 0) - this.driveZoom) * Math.min(1, dt * 2); const dist = this.dist + this.driveZoom;
    const ch = Math.cos(ELEV) * dist, cv = Math.sin(ELEV) * dist;
    const off = new THREE.Vector3(Math.sin(YAW) * ch, cv, Math.cos(YAW) * ch);
    this.camera.position.copy(this.camTarget).add(off);
    if (w.shakeReq > 0) { this.shake = Math.max(this.shake, w.shakeReq); w.shakeReq = 0; }
    if (w.fx.length) { for (const f of w.fx) if (Math.hypot(f.x - me.x, f.y - me.y) < 30) this.parts.spawn(f.x, f.h, f.y, f.dx, f.dy, f.n, f.k); w.fx.length = 0; }
    this.parts.update(dt);
    if (this.shake > 0) { this.shake = Math.max(0, this.shake - dt * 3); this.camera.position.x += (Math.random() - 0.5) * this.shake * 0.3; this.camera.position.y += (Math.random() - 0.5) * this.shake * 0.3; }
    this.camera.lookAt(this.camTarget);
    this.curShift += (this.shiftPx - this.curShift) * Math.min(1, dt * 8);
    { const sz = this.renderer.getSize(new THREE.Vector2()); if (Math.abs(this.curShift) > 0.5) this.camera.setViewOffset(sz.x, sz.y, this.curShift, 0, sz.x, sz.y); else this.camera.clearViewOffset(); }
    // recorte e telhados
    const myB = w.m.bld[idx(Math.floor(me.x), Math.floor(me.y))];
    const inside = myB >= 0 && w.m.buildings[myB]?.prefab === undefined;
    carve.uPl.value.set(me.x, 0, me.y); carve.uCd.value.set(Math.sin(YAW), Math.cos(YAW)).normalize(); carve.uCr.value = inside ? 3.2 : 2.0; carve.uIn.value = inside ? 1 : 0;
    for (const [id, g] of this.roofs) g.visible = !(id === myB && inside);
    if (w.dirty.size) { for (const k of w.dirty) if (this.chunks.has(k)) { const c = this.chunks.get(k)!; this.disposeGroup(c.g); for (const d of c.doors.values()) this.disposeGroup(d.o); for (const d of c.wins.values()) this.disposeGroup(d.o); this.chunks.delete(k); this.buildChunk(k); } w.dirty.clear(); }
    this.updateChunks(me.x, me.y);
    this.updateGhost(); this.updateMarker();
    this.syncDoors();
    // luz do dia
    const night = 1 - light;
    const h = ((w.time / 60) % 24); const sunA = ((h - 6) / 12) * Math.PI; const up = Math.max(0.15, Math.sin(Math.min(Math.PI, Math.max(0, sunA))));
    this.sun.position.set(me.x - Math.cos(sunA) * 26 + 8, 10 + up * 40, me.y + 22); this.sun.target.position.set(me.x, 0, me.y);
    this.sun.intensity = 0.25 + light * 2.4; this.sun.color.setHSL(light > 0.6 ? 0.1 : 0.6, light > 0.6 ? 0.25 : 0.35, light > 0.6 ? 0.92 : 0.75);
    this.hemi.intensity = 0.1 + light * 0.8; this.hemi.color.setHSL(0.6, 0.25 + night * 0.3, 0.6 + light * 0.25);
    const W = w.weather();
    this.sun.intensity *= 1 - W.cloud * 0.6; this.hemi.intensity *= 1 - W.cloud * 0.25;
    // relâmpagos na tempestade
    if (W.storm > 0.5) { this.boltCd -= dt; if (this.boltCd <= 0) { this.boltCd = 6 + Math.random() * 14; this.bolt = 0.35; w.sound('thunder', me.x + (Math.random() - 0.5) * 40, me.y + (Math.random() - 0.5) * 40, 1); } }
    if (this.bolt > 0) { this.bolt -= dt; const f = this.bolt > 0.25 || (this.bolt > 0.1 && this.bolt < 0.16) ? 1 : 0; this.hemi.intensity += f * 2.4; this.sun.intensity += f * 2; }
    const fogc = new THREE.Color().setHSL(0.6, 0.12 + W.fog * 0.05, (0.04 + light * 0.32) * (1 - W.cloud * 0.25) + W.fog * light * 0.12); (this.scene.fog as THREE.Fog).color.copy(fogc); (this.scene.fog as THREE.Fog).near = (20 + light * 25) * (1 - W.fog * 0.8); (this.scene.fog as THREE.Fog).far = (60 + light * 60) * (1 - W.fog * 0.68);
    this.rain.update(dt, this.camTarget, inside ? 0 : W.rain);
    this.renderer.setClearColor(fogc);
    // lanterna
    this.updateVehicles(me);
    const myVeh = me.drive != null ? w.vehicles.get(me.drive) : null;
    if (myVeh && light < 0.6) {
      const fx = Math.cos(myVeh.dir), fz = Math.sin(myVeh.dir);
      this.spot.position.set(myVeh.x + fx * 1.9, 0.9, myVeh.y + fz * 1.9); this.spot.target.position.set(myVeh.x + fx * 12, 0, myVeh.y + fz * 12); this.spot.intensity = 90; this.spot.distance = 26;
      this.fill.position.set(myVeh.x + fx * 3.5, 1.2, myVeh.y + fz * 3.5); this.fill.intensity = 2.5;
    } else if (me.flash) { this.spot.distance = 17;
      const fx = Math.cos(me.dir), fz = Math.sin(me.dir);
      this.spot.position.set(me.x + fx * 0.35, 1.25, me.y + fz * 0.35); this.spot.target.position.set(me.x + fx * 6, 0.2, me.y + fz * 6); this.spot.intensity = 55 + Math.random() * 2;
      // luz rebatida: clareia o cômodo em volta, principalmente dentro de casa
      this.fill.position.set(me.x + fx * 1.6, 1.4, me.y + fz * 1.6); this.fill.intensity = (inside ? 3.2 : 1.6) * (1 - light * 0.7);
    } else { this.spot.intensity = 0; this.fill.intensity = 0; }
    // fogo
    const fires = [...w.fires.values()].sort((a, b) => Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y));
    this.fireLights.forEach((l, i) => { const f = fires[i]; if (!f || Math.hypot(f.x - me.x, f.y - me.y) > 40) { l.intensity = 0; return; } l.position.set(f.x, 1.2, f.y); l.intensity = (f.camp ? 6 : 12) * (0.85 + Math.sin(this.t * 13 + i) * 0.1 + Math.random() * 0.08); });
    {
      const dm = new THREE.Matrix4(); let n = 0; const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, YAW, 0));
      for (const f of fires) { if (Math.hypot(f.x - me.x, f.y - me.y) > 45) continue; const k = f.camp ? 3 : 9; for (let j = 0; j < k && n < 120; j++) { const a = j * 2.4 + f.x, rr = f.camp ? 0.15 : f.r * 0.7 * ((j * 0.37) % 1); const s = (f.camp ? 0.7 : 1.2) * (0.75 + Math.sin(this.t * 9 + j * 1.7) * 0.25); dm.compose(new THREE.Vector3(f.x + Math.cos(a) * rr, 0.05, f.y + Math.sin(a) * rr), q, new THREE.Vector3(s, s * (1 + Math.sin(this.t * 14 + j) * 0.15), s)); this.flames.setMatrixAt(n++, dm); } }
      for (const z of w.zeds.values()) if (z.burn > 0 && n < 120 && Math.hypot(z.x - me.x, z.y - me.y) < 40) { dm.compose(new THREE.Vector3(z.x, 0.4, z.y), q, new THREE.Vector3(0.9, 1.1, 0.9)); this.flames.setMatrixAt(n++, dm); }
      this.flames.count = n; this.flames.instanceMatrix.needsUpdate = true;
    }
    // sangue
    if (this.decalN !== w.decals.length + (w.decals[0]?.k ?? 0)) {
      this.decalN = w.decals.length + (w.decals[0]?.k ?? 0); const dm = new THREE.Matrix4(); let n = 0;
      for (const d of w.decals) { if (n >= 900) break; const s = d.r * 2.4; const yy = this.floorY(d.x, d.y) + 0.012; dm.compose(new THREE.Vector3(d.x, yy, d.y), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), d.k), new THREE.Vector3(s, 1, s)); this.decals.setMatrixAt(n++, dm); }
      this.decals.count = n; this.decals.instanceMatrix.needsUpdate = true;
    }
    // personagens
    const vis = this.visibleFn(me, light); const seen = new Set<string>();
    const near = (x: number, y: number, r = 42) => Math.abs(x - me.x) < r && Math.abs(y - me.y) < r;
    for (const p of w.players.values()) {
      if (!near(p.x, p.y, 60)) continue; const key = 'p' + p.id; seen.add(key);
      const r = this.getActor(key, p.look.body);
      r.a.setLook(p.look as Look3); r.a.root.visible = p.drive == null;
      { const has = (d: string) => p.inv.some((i, k) => i.d === d && (k === p.bag || p.wear.includes(k))); const handD = p.hand >= 0 ? p.inv[p.hand]?.d : null;
        const long = p.inv.find((i, k) => k !== p.hand && isRifle(i.d))?.d ?? null; const pistol = p.inv.some((i, k) => k !== p.hand && (i.d === 'pistola' || i.d === 'revolver'));
        r.a.setGear({ bag: p.bag >= 0 ? p.inv[p.bag]?.d ?? null : null, vest: has('colete'), helmet: has('capacete'), holster: pistol || handD === 'pistola' || handD === 'revolver', back: long }); }
      const it = p.hand >= 0 ? p.inv[p.hand] : null; const wep = it?.d ?? null; const def = wep ? ITEMS[wep] : null;
      r.a.setWeapon(wep && (def?.cat === 'gun' || def?.cat === 'melee') ? wep : p.flash ? 'lanterna' : null);
      const sm = this.smooth(r, p.x, p.y, dt, p.id === w.me); const sp = sm.sp;
      r.a.update(dt, { x: sm.x, y: sm.y, dir: p.dir, speed: sp, run: p.run, sneak: p.sneak, dead: p.dead, sleeping: p.sleeping, busy: p.action ? (/Barric|Martel|Constr|Prega/.test(p.action.name) ? 'work' : 'pickup') : null, weapon: wep, gun: def?.cat === 'gun', swing: p.swing, shot: p.shot }, null);
      r.a.root.position.y = this.floorY(sm.x, sm.y);
      if (p.id !== w.me && !r.label) { r.label = this.label(p.name); r.a.root.add(r.label); r.label.position.set(0, 2.25, 0); }
      if (p.id === w.me && p.shot > 0 && def && isRifle(wep)) this.shake = Math.max(this.shake, 0.4);
    }
    for (const n of w.npcs.values()) {
      if (n.dead || !near(n.x, n.y, 50)) continue;
      if (n.fac === 'hostil' && !vis(n.x, n.y)) continue;
      const key = 'n' + n.id; seen.add(key);
      const r = this.getActor(key, n.look.body);
      { const h = Math.abs([...n.id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 7)); const l = n.look.body === 'f' ? PEOPLE_F : [...PEOPLE_M, 'alan']; r.a.setLook(n.look.skin3d ? n.look : { ...n.look, skin3d: l[h % l.length] }); }
      r.a.setGear({ bag: n.fac === 'grupo' || n.fac === 'hostil' ? (n.id.length % 3 === 0 ? 'mochilamilitar' : n.id.length % 3 === 1 ? 'mochila' : null) : null, vest: n.fac === 'hostil' && n.id.length % 2 === 0 });
      const def = n.weapon ? ITEMS[n.weapon] : null; r.a.setWeapon(n.weapon);
      const sm = this.smooth(r, n.x, n.y, dt);
      r.a.update(dt, { x: sm.x, y: sm.y, dir: n.dir, speed: sm.sp, run: n.run, weapon: n.weapon, gun: def?.cat === 'gun' && (!!n.target || n.shot > 0), swing: n.swing, shot: n.shot }, null);
      r.a.root.position.y = this.floorY(sm.x, sm.y);
      const col = n.fac === 'grupo' ? '#86efac' : n.fac === 'hostil' ? '#fca5a5' : '#f3f4f6';
      if (!r.label || r.label.userData.c !== col + n.name) { if (r.label) { r.label.removeFromParent(); r.label.material.dispose(); } r.label = this.label(n.name, col); r.label.userData.c = col + n.name; r.a.root.add(r.label); r.label.position.set(0, 2.25, 0); }
    }
    let animated = 0;
    for (const z of w.zeds.values()) {
      if (z.hp <= 0 || !near(z.x, z.y)) continue;
      const visible = vis(z.x, z.y); const key = 'z' + z.id;
      const has = this.actors.get(key);
      if (!visible && !has) continue;
      const lk = zombieLook(z.seed);
      const r = this.getActor(key, lk.body); seen.add(key);
      r.seen = visible ? Math.min(1, r.seen + dt * 4) : Math.max(0, r.seen - dt * 2.5);
      r.a.root.visible = r.seen > 0.02;
      if (!r.a.root.visible) continue;
      r.a.setLook(lk, { type: z.type, seed: z.seed });
      const sm = this.smooth(r, z.x, z.y, dt); const sp = sm.sp;
      animated++; r.a.root.visible = r.seen > 0.02 && animated < 70;
      const tgt = z.target ? w.players.get(z.target) : null;
      const attacking = !!tgt && Math.hypot(tgt.x - z.x, tgt.y - z.y) < 1.3 && z.st === 'chase';
      r.a.update(dt, { x: sm.x, y: sm.y, dir: z.dir, speed: z.stun > 0 ? 0 : sp, down: z.down > 0, crawl: z.type === 'crawler', attack: attacking || z.st === 'bang', alert: z.st === 'chase', hit: z.stun > 0 ? Math.min(1, z.stun * 3) : 0 }, z.type);
      r.a.root.position.y = this.floorY(sm.x, sm.y);
    }
    // corpos (perto) com a pose da morte
    let corpses = 0;
    for (const p of w.piles.values()) {
      if (!p.corpse || corpses > 14 || !near(p.x, p.y, 26)) continue;
      const key = 'c' + p.id; corpses++; seen.add(key);
      const isZ = p.corpse.type !== 'p'; const lk = p.corpse.lk ?? zombieLook(p.corpse.look);
      const r = this.getActor(key, lk.body);
      if (!r.a.deathPlayed) {
        r.a.setLook(lk, isZ ? { type: p.corpse.type as never, seed: p.corpse.look } : undefined);
        // se o zumbi acabou de cair aqui, aproveita a animação de morte
        let fresh = false; for (const [k2, o] of this.actors) if (k2.startsWith('z') && !w.zeds.has(Number(k2.slice(1))) && Math.hypot(o.a.root.position.x - p.x, o.a.root.position.z - p.y) < 1.2) { fresh = true; this.release(k2); break; }
        r.a.update(0, { x: p.x, y: p.y, dir: p.corpse.dir, speed: 0, dead: true }, isZ ? (p.corpse.type as never) : null);
        r.a.root.rotation.y = Math.PI / 2 - p.corpse.dir;
        if (!fresh) r.a.mixer.update(5);
      }
      r.a.update(dt, { x: p.x, y: p.y, dir: p.corpse.dir, speed: 0, dead: true }, null);
      r.a.root.position.y = this.floorY(p.x, p.y);
    }
    for (const k of [...this.actors.keys()]) if (!seen.has(k)) this.release(k);
    // pilhas de itens
    { const dm = new THREE.Matrix4(); let n = 0; for (const p of w.piles.values()) { if (p.corpse || !p.items.length || n >= 400 || !near(p.x, p.y, 40)) continue; dm.compose(new THREE.Vector3(p.x, this.floorY(p.x, p.y) + 0.11, p.y), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), (p.x * 7) % 6), new THREE.Vector3(1, 1, 1)); this.piles.setMatrixAt(n++, dm); } this.piles.count = n; this.piles.instanceMatrix.needsUpdate = true; }
    // helicóptero
    this.updateHeli();
    // explorado
    for (let j = -10; j <= 10; j++) for (let i = -10; i <= 10; i++) { const x = Math.floor(me.x) + i, y = Math.floor(me.y) + j; if (inb(x, y)) this.explored[idx(x, y)] = 1; }
    this.renderer.render(this.scene, this.camera);
  }
  ghost: { x: number; y: number; ok: boolean } | null = null; ghostMesh: THREE.Mesh | null = null;
  marker: { x: number; y: number } | null = null; markerObj: THREE.Group | null = null;
  updateGhost() {
    if (!this.ghost) { if (this.ghostMesh) this.ghostMesh.visible = false; return; }
    if (!this.ghostMesh) { this.ghostMesh = new THREE.Mesh(new THREE.BoxGeometry(0.98, 1.6, 0.98), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.35, depthWrite: false })); this.ghostMesh.renderOrder = 5; this.scene.add(this.ghostMesh); }
    this.ghostMesh.visible = true; this.ghostMesh.position.set(this.ghost.x + 0.5, 0.8, this.ghost.y + 0.5);
    (this.ghostMesh.material as THREE.MeshBasicMaterial).color.set(this.ghost.ok ? 0x4ade80 : 0xef4444);
  }
  updateMarker() {
    if (!this.marker) { if (this.markerObj) this.markerObj.visible = false; return; }
    if (!this.markerObj) {
      const g = new THREE.Group();
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.5, 14, 16, 1, true), new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
      beam.position.y = 7; g.add(beam);
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.8, 1.05, 32), new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.7, depthWrite: false, side: THREE.DoubleSide })); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.15; g.add(ring); g.userData.ring = ring;
      this.markerObj = g; this.scene.add(g);
    }
    this.markerObj.visible = true; this.markerObj.position.set(this.marker.x, 0, this.marker.y);
    const s = 1 + Math.sin(this.t * 3) * 0.12; (this.markerObj.userData.ring as THREE.Mesh).scale.set(s, s, s);
  }
  /** posição exibida suavizada (zumbis e o par chegam em saltos pela rede) e velocidade com histerese */
  smooth(r: ActorRec, x: number, y: number, dt: number, snap = false) {
    if (Number.isNaN(r.dx) || snap || Math.hypot(x - r.dx, y - r.dy) > 3) { r.dx = x; r.dy = y; }
    else { const k = 1 - Math.exp(-dt * 14); r.dx += (x - r.dx) * k; r.dy += (y - r.dy) * k; }
    if (!Number.isNaN(r.lx) && dt > 0) { const v = Math.min(9, Math.hypot(r.dx - r.lx, r.dy - r.ly) / dt); r.sp += (v - r.sp) * Math.min(1, dt * 6); }
    r.lx = r.dx; r.ly = r.dy;
    if (r.moving ? r.sp < 0.12 : r.sp > 0.3) r.moving = !r.moving;
    return { x: r.dx, y: r.dy, sp: r.moving ? Math.max(r.sp, 0.3) : 0 };
  }
  floorY(x: number, y: number) {
    const xi = Math.floor(x), yi = Math.floor(y); if (!inb(xi, yi)) return 0;
    const t = this.w.m.tiles[idx(xi, yi)];
    return t === T.SIDEWALK ? 0.12 : t === T.WOOD || t === T.TILE || t === T.CARPET || t === T.CONCRETE || t === T.DOOR || t === T.WINDOW ? 0.08 : t === T.BRIDGE ? 0.15 : t === T.WATER ? -0.45 : 0;
  }
  updateHeli() {
    const hl = this.w.heli; if (!hl) { if (this.heli) this.heli.visible = false; return; }
    const tt = (this.w.time - hl.at) / 30; if (tt < 0 || tt > 1) { if (this.heli) this.heli.visible = false; return; }
    if (!this.heli) {
      const g = new THREE.Group(); const m = new THREE.MeshStandardMaterial({ color: 0x2f3a2c, roughness: 0.6, metalness: 0.3 });
      const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.9, 2.6, 4, 10), m); body.rotation.z = Math.PI / 2; g.add(body);
      const tail = new THREE.Mesh(new THREE.BoxGeometry(4, 0.3, 0.3), m); tail.position.set(-3, 0.3, 0); g.add(tail);
      const rotor = new THREE.Mesh(new THREE.BoxGeometry(9, 0.05, 0.3), new THREE.MeshStandardMaterial({ color: 0x111111 })); rotor.position.y = 1.1; g.add(rotor); g.userData.rotor = rotor;
      g.traverse((n) => { if ((n as THREE.Mesh).isMesh) (n as THREE.Mesh).castShadow = true; }); this.heli = g; this.scene.add(g);
    }
    this.heli.visible = true; const x = hl.x0 + (hl.x1 - hl.x0) * tt, y = hl.y0 + (hl.y1 - hl.y0) * tt;
    this.heli.position.set(x, 18, y); this.heli.rotation.y = -Math.atan2(hl.y1 - hl.y0, hl.x1 - hl.x0); (this.heli.userData.rotor as THREE.Mesh).rotation.y = this.t * 30;
  }
  dispose() {
    for (const k of [...this.actors.keys()]) this.release(k);
    this.scene.traverse((n) => { const me = n as THREE.Mesh; if (me.isMesh) me.geometry?.dispose(); });
    this.renderer.dispose();
  }
}
export { WALL_H };
