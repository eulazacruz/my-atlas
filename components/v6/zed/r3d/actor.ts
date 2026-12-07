/* Terra Morta 3D — personagem animado (sobrevivente ou zumbi) sobre os corpos-base.
   Roupas, pele e estado de zumbi são pintados no shader a partir de regiões do corpo (pelos ossos). */
import * as THREE from 'three';
import { clone as skClone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { CLOTHES, HAIRS, SKINS, type Look, type ZType } from '@/lib/zed/data';
import type { ZAssets } from './assets';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { LiveRig } from './liverig';
import { PEOPLE_F, PEOPLE_M } from './assets';

export type Look3 = Look;

/* ── regiões do corpo pelo osso dominante ── */
const regionOf = (bone: string) => {
  if (/^(spine|clavicle)/.test(bone)) return 1;
  if (/^upperarm/.test(bone)) return 2;
  if (/^lowerarm/.test(bone)) return 3;
  if (/^(pelvis|thigh)/.test(bone)) return 4;
  if (/^calf/.test(bone)) return 5;
  if (/^(foot|ball)/.test(bone)) return 6;
  return 0;
};
function ensureRegions(mesh: THREE.SkinnedMesh) {
  const g = mesh.geometry; if (g.getAttribute('region')) return;
  const si = g.getAttribute('skinIndex'), sw = g.getAttribute('skinWeight'); const n = si.count; const out = new Float32Array(n);
  const names = mesh.skeleton.bones.map((b) => b.name);
  const acc = new Float32Array(7);
  for (let i = 0; i < n; i++) { acc.fill(0); for (let k = 0; k < 4; k++) acc[regionOf(names[si.getComponent(i, k)] ?? '')] += sw.getComponent(i, k); let best = 0; for (let r = 1; r < 7; r++) if (acc[r] > acc[best]) best = r; out[i] = best; }
  g.setAttribute('region', new THREE.BufferAttribute(out, 1));
}

const GLSL_COMMON = /* glsl */ `
uniform vec3 uSkin; uniform vec3 uShirt; uniform vec3 uPants; uniform vec3 uShoes; uniform float uSleeve; uniform float uLegs; uniform float uZ; uniform float uSeed; uniform float uBlood; uniform float uHit; uniform float uDecay; uniform float uWound;
varying float vReg; varying vec3 vOP;
float zCloth(float r){ float k=floor(r+0.5);
  if(k==1.0||k==4.0||k==6.0) return 1.0;
  if(k==2.0) return step(0.5,uSleeve);
  if(k==3.0) return step(1.5,uSleeve);
  if(k==5.0) return step(1.5,uLegs);
  return 0.0; }
float zh(vec3 p){ return fract(sin(dot(p, vec3(12.9898,78.233,37.719)))*43758.5453); }
float zn(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(mix(zh(i),zh(i+vec3(1,0,0)),f.x),mix(zh(i+vec3(0,1,0)),zh(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(zh(i+vec3(0,0,1)),zh(i+vec3(1,0,1)),f.x),mix(zh(i+vec3(0,1,1)),zh(i+vec3(1,1,1)),f.x),f.y),f.z); }
`;

function bodyMaterial(base: THREE.MeshStandardMaterial) {
  const m = base.clone();
  m.roughness = 0.7; m.metalness = 0;
  const u = {
    uSkin: { value: new THREE.Color(1, 1, 1) }, uShirt: { value: new THREE.Color() }, uPants: { value: new THREE.Color() }, uShoes: { value: new THREE.Color(0.05, 0.04, 0.035) },
    uSleeve: { value: 1 }, uLegs: { value: 2 }, uZ: { value: 0 }, uSeed: { value: 0 }, uBlood: { value: 0 }, uHit: { value: 0 }, uDecay: { value: 0 }, uWound: { value: 0 },
  };
  m.userData.u = u;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\nattribute float region;\n${GLSL_COMMON}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvReg = region; vOP = position;\ntransformed += objectNormal * zCloth(region) * 0.011;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\n${GLSL_COMMON}\nfloat gCl = 0.0;`)
      .replace('#include <map_fragment>', `#include <map_fragment>
  {
    float cl = zCloth(vReg); float k = floor(vReg+0.5);
    vec3 cc = k > 5.5 ? uShoes : (k > 3.5 ? uPants : uShirt);
    float fab = 0.86 + 0.14*zn(vOP*220.0);
    float fold = 0.8 + 0.2*zn(vOP*vec3(10.,26.,10.));
    vec3 skin = diffuseColor.rgb * uSkin;
    if (uZ > 0.5) {
      float l = dot(skin, vec3(0.3,0.59,0.11));
      // 0 = recém-transformado (pálido e roxo), 1 = podre (cinza-esverdeado), 2 = queimado (carbonizado)
      vec3 fresh = vec3(l*1.0, l*0.86, l*0.88) * 0.85;
      vec3 rot = vec3(l*0.82, l*0.95, l*0.7);
      vec3 zs = uDecay < 1.0 ? mix(fresh, rot, uDecay) : mix(rot, vec3(0.05,0.04,0.035), smoothstep(0.35, 0.55, zn(vOP*9.0 + uSeed)) * (uDecay - 1.0));
      skin = mix(skin, zs, 0.9) * (0.42 + 0.22*zn(vOP*18.0 + uSeed));
      // veias escuras e manchas
      skin *= 1.0 - 0.35 * smoothstep(0.62, 0.7, zn(vOP*vec3(40.,60.,40.) + uSeed*5.0)) * (1.0 - cl);
      // feridas abertas: carne viva e úmida
      float wd = smoothstep(0.75, 0.8, zn(vOP*vec3(7.,9.,7.) + uSeed*4.3)) * uWound;
      skin = mix(skin, mix(vec3(0.045,0.004,0.004), vec3(0.12,0.012,0.01), zn(vOP*90.0)), wd);
      float torn = smoothstep(0.6, 0.68, zn(vOP*vec3(8.,5.,8.) + uSeed*3.1));
      cl *= 1.0 - torn;
      cc *= 0.55 + 0.25*zn(vOP*4.0 + uSeed);
      cc = mix(cc, vec3(0.16,0.12,0.08), 0.4*zn(vOP*6.0+uSeed*2.0));
    }
    vec3 col = mix(skin, cc*fab*fold, cl);
    float b = zn(vOP*vec3(16.,10.,16.) + uSeed*1.7) * 0.6 + zn(vOP*5.0 + uSeed) * 0.4;
    col = mix(col, vec3(0.09,0.008,0.01), smoothstep(0.6,0.72,b) * uBlood);
    col = mix(col, vec3(1.0,0.85,0.8), uHit*0.6);
    if (uZ > 0.5) { float wd2 = smoothstep(0.75, 0.8, zn(vOP*vec3(7.,9.,7.) + uSeed*4.3)) * uWound; col = mix(col, mix(vec3(0.045,0.004,0.004), vec3(0.11,0.01,0.01), zn(vOP*90.0)), wd2 * 0.85); }
    diffuseColor.rgb = col; gCl = cl;
  }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.95, gCl);')
      .replace('mapN.xy *= normalScale;', 'mapN.xy *= normalScale * (1.0 - 0.8*gCl);');
  };
  m.customProgramCacheKey = () => 'zbody';
  return m;
}

const lin = (hex: string) => new THREE.Color(hex);
const SKIN_REF = new THREE.Color('#c48a64');
const skinMul = (hex: string) => { const t = lin(hex), r = SKIN_REF; return new THREE.Color(Math.min(1.8, t.r / r.r), Math.min(1.8, t.g / r.g), Math.min(2.2, t.b / r.b)); };

const HAIR_OF: Record<string, (b: 'm' | 'f') => string | null> = {
  curto: (b) => (b === 'm' ? 'Hair_SimpleParted' : 'Hair_BuzzedFemale'), raspado: (b) => (b === 'm' ? 'Hair_Buzzed' : 'Hair_BuzzedFemale'), longo: () => 'Hair_Long', rabo: () => 'Hair_Buns',
  cacheado: (b) => (b === 'm' ? 'Hair_Buzzed' : 'Hair_Long'), 'boné': (b) => (b === 'm' ? 'Hair_Buzzed' : 'Hair_BuzzedFemale'), careca: () => null,
};

/* ── direções da mira (no espaço do personagem: frente = +Z, esquerda = +X) ── */
const AIM: Record<'pistol' | 'rifle' | 'torch', [string, string, THREE.Vector3][]> = {
  torch: [['upperarm_r', 'lowerarm_r', new THREE.Vector3(0.18, -0.62, 0.76)], ['lowerarm_r', 'hand_r', new THREE.Vector3(0.04, -0.1, 1)]],
  pistol: [['upperarm_r', 'lowerarm_r', new THREE.Vector3(0.12, -0.3, 0.95)], ['lowerarm_r', 'hand_r', new THREE.Vector3(0.12, 0.04, 1)], ['upperarm_l', 'lowerarm_l', new THREE.Vector3(0.3, -0.38, 0.87)], ['lowerarm_l', 'hand_l', new THREE.Vector3(-0.45, 0.06, 0.9)]],
  rifle: [['upperarm_r', 'lowerarm_r', new THREE.Vector3(-0.5, -0.8, 0.15)], ['lowerarm_r', 'hand_r', new THREE.Vector3(0.45, 0.35, 0.82)], ['upperarm_l', 'lowerarm_l', new THREE.Vector3(0.22, -0.4, 0.89)], ['lowerarm_l', 'hand_l', new THREE.Vector3(-0.28, 0.12, 0.95)]],
};
const UPPER = /^(spine_02|spine_03|clavicle|upperarm|lowerarm|hand|neck|Head|thumb|index|middle|ring|pinky)/;
const _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), _q1 = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _q3 = new THREE.Quaternion();

const masked = new Map<string, THREE.AnimationClip>();
const upperClip = (c: THREE.AnimationClip) => { let u = masked.get(c.name); if (!u) { u = new THREE.AnimationClip(c.name + '_u', c.duration, c.tracks.filter((t) => UPPER.test(t.name.split('.')[0]))); masked.set(c.name, u); } return u; };

/* ── armas na mão ── */
function meleeMesh(id: string, A: ZAssets): THREE.Object3D {
  const g = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: 0x6b4a2c, roughness: 0.8 }), steel = new THREE.MeshStandardMaterial({ color: 0x9aa1a8, roughness: 0.35, metalness: 0.8 }), dark = new THREE.MeshStandardMaterial({ color: 0x1d1d1f, roughness: 0.6 }), red = new THREE.MeshStandardMaterial({ color: 0x8a2222, roughness: 0.5, metalness: 0.5 });
  const cyl = (r0: number, r1: number, h: number, mat: THREE.Material, y: number) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, h, 8), mat); m.position.y = y; g.add(m); return m; };
  const box = (w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z = 0) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); g.add(m); return m; };
  switch (id) {
    case 'taco': cyl(0.016, 0.034, 0.82, wood, 0.33); break;
    case 'machado': cyl(0.016, 0.016, 0.7, wood, 0.28); box(0.12, 0.1, 0.02, steel, 0.05, 0.58); break;
    case 'facao': cyl(0.016, 0.016, 0.12, dark, 0); box(0.045, 0.45, 0.006, steel, 0, 0.3); break;
    case 'katana': cyl(0.016, 0.016, 0.24, dark, 0.04); box(0.032, 0.7, 0.006, steel, 0, 0.5); break;
    case 'faca': cyl(0.014, 0.014, 0.1, dark, 0); box(0.025, 0.18, 0.004, steel, 0, 0.14); break;
    case 'pecabra': cyl(0.012, 0.012, 0.75, red, 0.28); box(0.08, 0.02, 0.02, red, 0.03, 0.66); break;
    case 'cano': cyl(0.018, 0.018, 0.8, steel, 0.3); break;
    case 'martelo': cyl(0.014, 0.014, 0.32, wood, 0.1); box(0.13, 0.04, 0.04, steel, 0, 0.26); break;
    case 'pa': cyl(0.016, 0.016, 0.9, wood, 0.35); box(0.2, 0.26, 0.012, steel, 0, 0.9); break;
    case 'frigideira': cyl(0.012, 0.012, 0.22, dark, 0.06); { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.1, 0.04, 14), dark); p.position.set(0, 0.3, 0); p.rotation.x = Math.PI / 2; g.add(p); } break;
    case 'lanterna': {
      const alu = new THREE.MeshStandardMaterial({ color: 0x2a2c30, roughness: 0.35, metalness: 0.85 });
      const grip = new THREE.MeshStandardMaterial({ color: 0x141416, roughness: 0.9 });
      cyl(0.016, 0.016, 0.15, grip, 0.0); cyl(0.017, 0.017, 0.02, alu, -0.08); cyl(0.017, 0.026, 0.05, alu, 0.1); cyl(0.027, 0.027, 0.03, alu, 0.14);
      const lens = new THREE.Mesh(new THREE.CircleGeometry(0.024, 16), new THREE.MeshStandardMaterial({ color: 0xfff6d8, emissive: 0xfff1c2, emissiveIntensity: 2.5 })); lens.rotation.x = -Math.PI / 2; lens.position.y = 0.156; g.add(lens);
      break;
    }
    default: return g;
  }
  void A; return g;
}
const GUN2: Record<string, string> = { pistola: 'w_pistola', espingarda: 'w_espingarda', rifle: 'w_rifle' };
const MELEE2: Record<string, [string, number]> = { faca: ['w_faca', 0.1], taco: ['w_taco', 0.345], machado: ['w_machado', 0.33] };
const GUN_NODE: Record<string, string> = { pistola: 'Pistol_1', revolver: 'Revolver_1', espingarda: 'Shotgun_1', rifle: 'SniperRifle_1', fuzil: 'AssaultRifle_1', submetralhadora: 'SubmachineGun_1', cano_serrado: 'Shotgun_SawedOff' };
export const isRifle = (id?: string | null) => !!id && ['espingarda', 'rifle', 'fuzil', 'submetralhadora', 'cano_serrado'].includes(id);

export interface ActorState {
  x: number; y: number; dir: number; speed: number; // tiles/s
  run?: boolean; sneak?: boolean; dead?: boolean; down?: boolean; sleeping?: boolean; busy?: 'work' | 'pickup' | null;
  weapon?: string | null; gun?: boolean; swing?: number; shot?: number; hit?: number; attack?: boolean; crawl?: boolean; burn?: boolean; alert?: boolean;
}

export class Actor {
  root = new THREE.Group(); model: THREE.Object3D; mixer: THREE.AnimationMixer; bones: Record<string, THREE.Bone> = {};
  body: THREE.SkinnedMesh; u: Record<string, THREE.IUniform>; acts = new Map<string, THREE.AnimationAction>();
  base = ''; once: THREE.AnimationAction | null = null; deathPlayed = false; aimW = 0; hairObj: THREE.Object3D[] = []; weaponId: string | null = null; weaponObj: THREE.Object3D | null = null;
  hand: THREE.Group = new THREE.Group(); lastSwing = 0; lastShot = 0; swingT = 0; t = 0; zv = 0; lastHit = 0; wasAlert = false; extra: THREE.Object3D[] = []; key = ''; flash: THREE.Mesh | null = null; flashT = 0; torchW = 0; rig: LiveRig | null = null; rigKey = 'none'; amp: string | null = null; thin = 1; tall = 1; limp = 0;
  constructor(public A: ZAssets, public sex: 'm' | 'f') {
    const src = sex === 'm' ? A.m : A.f;
    this.model = skClone(src.scene);
    this.root.add(this.model);
    let body: THREE.SkinnedMesh | null = null;
    this.model.traverse((n) => {
      if ((n as THREE.Bone).isBone) this.bones[n.name] = n as THREE.Bone;
      const sm = n as THREE.SkinnedMesh;
      if (sm.isSkinnedMesh) {
        sm.castShadow = true; sm.frustumCulled = false;
        if ((sm.material as THREE.Material).name.startsWith('MI_Superhero')) { ensureRegions(sm); sm.material = bodyMaterial(sm.material as THREE.MeshStandardMaterial); body = sm; }
        else sm.material = (sm.material as THREE.Material).clone();
        if ((sm.material as THREE.Material).name === 'MI_Hair_1') sm.userData.brows = true;
      }
    });
    this.body = body!; this.u = (this.body.material as THREE.Material).userData.u;
    this.mixer = new THREE.AnimationMixer(this.model);
    this.bones['hand_r'].add(this.hand);
  }

  /* ── aparência ── */
  setLook(look: Look3, zombie?: { type: ZType; seed: number }) {
    const key = JSON.stringify([look, zombie?.type, zombie?.seed]); if (key === this.key) return; this.key = key;
    { const zs = zombie ? ((zombie.seed * 2654435761) >>> 0) % 100 : 100; const list = look.body === 'f' ? PEOPLE_F : PEOPLE_M;
      let want = '', zt = false;
      if (zombie) { if (look.body === 'f' && zombie.type === 'walker' && zs < 25) want = 'zf2'; else if (zombie.type !== 'armored' && zombie.type !== 'bloated' && zs >= 25 && zs < 80) { want = list[zs % list.length]; zt = true; } }
      else want = look.skin3d === 'classico' ? '' : look.skin3d ?? list[0];
      this.setSkin(want, zt); }
    const u = this.u;
    (u.uSkin.value as THREE.Color).copy(skinMul(SKINS[look.skin] ?? SKINS[2]));
    (u.uShirt.value as THREE.Color).set(look.shirt); (u.uPants.value as THREE.Color).set(look.pants); (u.uShoes.value as THREE.Color).set(look.shoes ?? '#1c1814');
    u.uSleeve.value = look.top === 'regata' ? 0 : look.top === 'manga' || look.top === 'jaqueta' ? 2 : 1;
    u.uLegs.value = look.bottom === 'bermuda' ? 1 : 2;
    for (const bn of ['lowerarm_l', 'lowerarm_r']) this.bones[bn]?.scale.setScalar(1);
    u.uZ.value = zombie ? 1 : 0; u.uSeed.value = zombie ? (zombie.seed % 997) * 0.37 : 0;
    const zr = (n: number) => { const sd = zombie?.seed ?? 0; let h = (sd * 2246822519 + n * 3266489917) | 0; h = Math.imul(h ^ (h >>> 15), 2654435761); return ((h ^ (h >>> 13)) >>> 0) / 4294967296; };
    u.uBlood.value = zombie ? 0.4 + zr(1) * 0.6 : 0;
    u.uDecay.value = !zombie ? 0 : zombie.type === 'runner' ? zr(2) * 0.3 : zr(3) < 0.07 ? 1.6 + zr(4) * 0.4 : 0.25 + zr(2) * 0.75;
    u.uWound.value = zombie ? (zr(5) < 0.55 ? 0.6 + zr(6) * 0.4 : 0) : 0;
    this.amp = zombie && zombie.type !== 'armored' && zombie.type !== 'crawler' && zr(7) < 0.09 ? (zr(8) < 0.5 ? 'lowerarm_l' : 'lowerarm_r') : null;
    this.thin = zombie && zombie.type !== 'bloated' ? 0.86 + zr(9) * 0.2 : 1;
    this.tall = zombie ? 0.93 + zr(10) * 0.13 : 1;
    this.limp = zombie && zombie.type === 'walker' && zr(11) < 0.3 ? 0.5 + zr(12) * 0.5 : 0;
    // cabelo
    for (const h of this.hairObj) h.removeFromParent(); this.hairObj = [];
    for (const e of this.extra) e.removeFromParent(); this.extra = [];
    const hc = new THREE.Color(HAIRS[look.hair] ?? HAIRS[0]);
    const zt = zombie?.type;
    const files: string[] = [];
    const hf = zt === 'armored' ? null : HAIR_OF[look.hairStyle]?.(this.sex) ?? null; if (hf) files.push(hf);
    if (look.beard && this.sex === 'm') files.push('Hair_Beard');
    for (const f of files) this.attachHair(f, zombie ? hc.clone().lerp(new THREE.Color(0.25, 0.25, 0.25), 0.4) : hc);
    // sobrancelhas originais com a cor do cabelo
    this.model.traverse((n) => { if (n.userData.brows) ((n as THREE.Mesh).material as THREE.MeshStandardMaterial).color.copy(hc).multiplyScalar(2.2); });
    // olhos de zumbi
    this.model.traverse((n) => { const m = (n as THREE.Mesh).material as THREE.MeshStandardMaterial; if (m?.name === 'MI_Eyes') m.color.set(zombie ? 0x9a9a78 : 0xffffff); });
    const head = this.bones['Head'];
    if (look.hairStyle === 'boné' && !zombie) {
      const cap = new THREE.Group(); const mat = new THREE.MeshStandardMaterial({ color: new THREE.Color(look.shirt).multiplyScalar(0.7), roughness: 0.9 });
      const dome = new THREE.Mesh(new THREE.SphereGeometry(0.105, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), mat); dome.scale.set(1, 0.75, 1.1);
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.01, 16, 1, false, -Math.PI / 2, Math.PI), mat); brim.position.set(0, 0, 0.07); brim.scale.set(1, 1, 1.1);
      cap.add(dome, brim); this.attachHead(cap, 0.155, 0.015); this.extra.push(cap);
    }
    if (zt === 'armored') {
      const mat = new THREE.MeshStandardMaterial({ color: 0x2b333b, roughness: 0.5, metalness: 0.3 });
      const helm = new THREE.Mesh(new THREE.SphereGeometry(0.125, 16, 10, 0, Math.PI * 2, 0, Math.PI / 1.8), mat); helm.scale.set(1, 0.95, 1.12);
      const visor = new THREE.Mesh(new THREE.SphereGeometry(0.128, 16, 6, -1.1, 2.2, 1.0, 0.5), new THREE.MeshStandardMaterial({ color: 0x111418, roughness: 0.1, metalness: 0.6, transparent: true, opacity: 0.7 }));
      const g = new THREE.Group(); g.add(helm, visor); this.attachHead(g, 0.13, 0.01); this.extra.push(g);
      (u.uShirt.value as THREE.Color).set('#1f2833'); (u.uPants.value as THREE.Color).set('#1a1f26'); u.uSleeve.value = 2;
    }
    const bl = zt === 'bloated' ? 1.18 : this.thin; this.model.scale.set(bl * this.tall, this.tall, bl * this.tall);
    this.zv = zombie ? zombie.seed % 4 === 0 ? 1 : zombie.seed % 4 === 1 ? 2 : 0 : 0;
    void head;
  }
  setSkin(name: string, zombie = false) {
    if (name + zombie === this.rigKey) return; this.rigKey = name + zombie;
    this.rig?.dispose(); this.rig = null;
    const src = name ? this.A.skins?.[name]?.scene : null;
    if (src) { const r = new LiveRig(src, this.model, this.body, zombie); if (r.ok) this.rig = r; else r.dispose(); }
    this.body.visible = !this.rig; for (const h of this.hairObj) h.visible = !this.rig; for (const e of this.extra) e.visible = !this.rig;
  }
  /** prende um objeto num osso, num referencial alinhado ao corpo (frente +Z, esquerda +X, cima +Y) */
  attachBone(bone: string, o: THREE.Object3D, pos: [number, number, number], list: THREE.Object3D[]) {
    const b = this.bones[bone]; if (!b) return; const holder = new THREE.Group(); b.add(holder);
    this.model.updateMatrixWorld(true); const bq = new THREE.Quaternion(); b.getWorldQuaternion(bq); const rq = new THREE.Quaternion(); this.model.getWorldQuaternion(rq);
    holder.quaternion.copy(bq.invert().multiply(rq)); const sc = new THREE.Vector3(); b.getWorldScale(sc); holder.scale.set(1 / sc.x, 1 / sc.y, 1 / sc.z).multiplyScalar(this.model.scale.y);
    o.position.set(...pos); holder.add(o); list.push(holder);
    o.traverse((n) => { if ((n as THREE.Mesh).isMesh) (n as THREE.Mesh).castShadow = true; });
  }
  gearKey = ''; gearObjs: THREE.Object3D[] = [];
  /** equipamento visível: mochila, colete, capacete, coldre e arma longa nas costas */
  setGear(g: { bag?: string | null; vest?: boolean; helmet?: boolean; holster?: boolean; back?: string | null }) {
    const key = JSON.stringify(g); if (key === this.gearKey) return; this.gearKey = key;
    for (const o of this.gearObjs) o.removeFromParent(); this.gearObjs = [];
    const fab = (c: number) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.92 });
    const RB = (w: number, h: number, d: number, r: number, m: THREE.Material, p: [number, number, number], par: THREE.Object3D) => { const me = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, r), m); me.position.set(...p); par.add(me); return me; };
    if (g.vest) {
      const v = new THREE.Group(); const m = fab(0x1d2229);
      RB(0.36, 0.36, 0.05, 0.02, m, [0, 0, 0.15], v); RB(0.36, 0.38, 0.05, 0.02, m, [0, 0.01, -0.13], v);
      for (const x of [-0.1, 0.1]) RB(0.09, 0.1, 0.05, 0.015, fab(0x15181c), [x, -0.1, 0.19], v);
      this.attachBone('spine_03', v, [0, 0.02, 0], this.gearObjs);
    }
    if (g.bag) {
      const col = g.bag === 'mochilamilitar' ? 0x4b5a32 : g.bag === 'mochilagrande' ? 0xa4461e : 0x2a5aa8; const big = g.bag !== 'mochila';
      const b = new THREE.Group(); const m = fab(col);
      RB(0.32, big ? 0.5 : 0.38, 0.17, 0.06, m, [0, big ? -0.02 : 0.02, -0.21], b);
      RB(0.24, 0.16, 0.08, 0.035, m, [0, -0.1, -0.32], b);
      if (g.bag === 'mochilagrande') { const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.36, 14), fab(0x2e5a3a)); roll.rotation.z = Math.PI / 2; roll.position.set(0, -0.3, -0.22); b.add(roll); }
      for (const x of [-0.09, 0.09]) { RB(0.04, 0.3, 0.02, 0.008, fab(0x161616), [x, 0.02, 0.15], b); RB(0.04, 0.02, 0.3, 0.008, fab(0x161616), [x, 0.17, -0.01], b); }
      this.attachBone('spine_03', b, [0, 0.02, 0], this.gearObjs);
    }
    if (g.helmet) {
      const h = new THREE.Mesh(new THREE.SphereGeometry(0.13, 18, 10, 0, Math.PI * 2, 0, Math.PI / 1.85), new THREE.MeshStandardMaterial({ color: 0x3e4a2e, roughness: 0.85 })); h.scale.set(1, 0.9, 1.12);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.128, 0.008, 6, 28), h.material); rim.rotation.x = Math.PI / 2; rim.scale.set(1, 1.12, 1);
      const hg = new THREE.Group(); hg.add(h, rim); const hb = this.bones['Head']; if (hb) { this.attachBone('Head', hg, [0, 0.12, 0.0], this.gearObjs); }
    }
    if (g.holster) {
      const h = new THREE.Group(); RB(0.06, 0.17, 0.11, 0.015, fab(0x14110e), [0, 0, 0], h); RB(0.045, 0.07, 0.04, 0.01, fab(0x0c0c0c), [0, 0.1, -0.03], h);
      this.attachBone('thigh_r', h, [-0.11, -0.08, 0.0], this.gearObjs);
    }
    if (g.back && GUN_NODE[g.back]) {
      const s2 = GUN2[g.back] ? this.A.weap?.scene.getObjectByName(GUN2[g.back]) : null; const src = s2 ?? this.A.guns.scene.getObjectByName(GUN_NODE[g.back]);
      if (src) { const o = src.clone(); o.position.set(0, 0, 0); o.scale.setScalar(s2 ? 1 : 0.12); const w = new THREE.Group(); w.add(o); o.rotation.set(0, 0, 0); w.rotation.set(0, 0, 0.85); this.attachBone('spine_03', w, [0, -0.02, g.bag ? -0.33 : -0.16], this.gearObjs); }
    }
  }
  attachHead(o: THREE.Object3D, up: number, fwd: number) {
    // o osso Head aponta +Y para cima do pescoço; usa a orientação de bind para alinhar com o mundo
    const head = this.bones['Head']; const holder = new THREE.Group(); head.add(holder);
    this.model.updateMatrixWorld(true); const hq = new THREE.Quaternion(); head.getWorldQuaternion(hq); const rq = new THREE.Quaternion(); this.model.getWorldQuaternion(rq);
    holder.quaternion.copy(hq.invert().multiply(rq));
    o.position.set(0, up, fwd); holder.add(o); this.extra.push(holder);
  }
  attachHair(file: string, color: THREE.Color) {
    const g = this.A.hair[file]; if (!g) return;
    const scene = skClone(g.scene);
    scene.traverse((n) => {
      const sm = n as THREE.SkinnedMesh; if (!sm.isSkinnedMesh) return;
      const bones = sm.skeleton.bones.map((b) => this.bones[b.name] ?? b);
      sm.bind(new THREE.Skeleton(bones, sm.skeleton.boneInverses), sm.bindMatrix);
      const m = (sm.material as THREE.MeshStandardMaterial).clone(); m.color.copy(color).multiplyScalar(2.4); m.roughness = 0.8; m.alphaTest = 0.4; m.side = THREE.DoubleSide; sm.material = m;
      sm.castShadow = true; sm.frustumCulled = false;
    });
    // as malhas de cabelo trazem um esqueleto próprio: só adicionamos as malhas
    const meshes: THREE.SkinnedMesh[] = []; scene.traverse((n) => { if ((n as THREE.SkinnedMesh).isSkinnedMesh) meshes.push(n as THREE.SkinnedMesh); });
    for (const sm of meshes) { this.model.add(sm); this.hairObj.push(sm); sm.visible = !this.rig; }
  }

  /* ── arma na mão ── */
  setWeapon(id: string | null) {
    if (id === this.weaponId) return; this.weaponId = id;
    if (this.weaponObj) { this.weaponObj.removeFromParent(); this.weaponObj = null; }
    if (!id) return;
    let o: THREE.Object3D;
    const gn = GUN_NODE[id]; const g2 = GUN2[id] ? this.A.weap?.scene.getObjectByName(GUN2[id]) : null; const m2 = MELEE2[id] ? this.A.weap?.scene.getObjectByName(MELEE2[id][0]) : null;
    if (gn) {
      const src = g2 ?? this.A.guns.scene.getObjectByName(gn); if (!src) return;
      o = src.clone(); o.position.set(0, 0, 0); o.scale.setScalar(g2 ? 1 : isRifle(id) ? 0.13 : 0.11);
      o.rotation.y = -Math.PI / 2; // cano (+X do modelo) para a frente (+Z)
      const holder = new THREE.Group(); holder.add(o); holder.userData.gun = true;
      o = holder;
    } else {
      if (m2) { const c = m2.clone(); c.position.set(0, 0, 0); const w = new THREE.Group(); const inner = new THREE.Group(); inner.add(c); inner.rotation.z = Math.PI / 2; inner.position.y = MELEE2[id][1]; w.add(inner); o = w; }
      else o = meleeMesh(id, this.A);
      const holder = new THREE.Group(); holder.add(o); holder.userData.melee = true; o = holder;
    }
    o.traverse((n) => { if ((n as THREE.Mesh).isMesh) (n as THREE.Mesh).castShadow = true; });
    if (o.userData.gun || o.userData.melee) this.root.add(o); else this.hand.add(o);
    this.weaponObj = o;
  }

  /* ── animação ── */
  act(name: string, upper = false) {
    const k = upper ? name + '_u' : name; let a = this.acts.get(k);
    if (!a) { const c = this.A.clips[name]; if (!c) return null; a = this.mixer.clipAction(upper ? upperClip(c) : c); this.acts.set(k, a); }
    return a;
  }
  setBase(name: string, timeScale = 1, fade = 0.3) {
    const a = this.act(name); if (!a) return;
    a.timeScale += (timeScale - a.timeScale) * 0.15;
    if (this.base === name) return;
    a.timeScale = timeScale;
    const prev = this.base ? this.act(this.base) : null;
    a.reset(); a.setLoop(THREE.LoopRepeat, Infinity); a.clampWhenFinished = false; a.enabled = true; a.setEffectiveWeight(1); a.play();
    if (prev) prev.crossFadeTo(a, fade, false);
    this.base = name;
  }
  playOnce(name: string, upper: boolean, speed = 1) {
    const a = this.act(name, upper); if (!a) return;
    if (this.once && this.once !== a) this.once.fadeOut(0.1);
    a.reset(); a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = false; a.timeScale = speed; a.setEffectiveWeight(upper ? 12 : 1); a.fadeIn(0.06); a.play(); this.once = a;
  }
  die(name: string, instant = false) {
    if (this.deathPlayed) return; this.deathPlayed = true;
    this.mixer.stopAllAction(); this.base = ''; this.once = null;
    const a = this.act(name); if (!a) return;
    a.reset(); a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; a.play();
    if (instant) this.mixer.update(a.getClip().duration);
  }
  revive() { if (!this.deathPlayed) return; this.deathPlayed = false; this.mixer.stopAllAction(); this.base = ''; }

  update(dt: number, s: ActorState, zombie: ZType | null) { this.updateInner(dt, s, zombie); if (this.rig) { this.rig.sync(); this.rig.flash(Math.max(0, s.hit ?? 0)); } }
  updateInner(dt: number, s: ActorState, zombie: ZType | null) {
    this.root.position.set(s.x, 0, s.y);
    const want = Math.PI / 2 - s.dir;
    let d = want - this.root.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d));
    this.root.rotation.y += d * Math.min(1, dt * (zombie ? 8 : 14));
    if (s.dead) { this.die(zombie && this.zv !== 1 ? 'z2_die' : this.sex === 'f' ? 'death_f' : 'death_m'); this.mixer.update(dt); this.u.uHit.value = 0; return; }
    if (this.deathPlayed) this.revive();
    // base
    if (zombie) {
      const v2 = this.zv !== 1; // a maioria usa as animações novas (Mixamo)
      if (s.crawl || zombie === 'crawler') this.setBase('z_crawl', Math.max(0.4, s.speed / 0.5));
      else if (s.down) this.setBase('z_crawl', 0.3);
      else if (s.speed < 0.1) this.setBase(v2 ? (this.zv === 2 ? 'z2_idle2' : 'z2_idle') : 'z_idle');
      else if (s.speed > 2.2) this.setBase(v2 ? 'z2_run' : 'z_run', v2 ? Math.min(1.5, s.speed / 3.4) : Math.min(1.6, s.speed / 3.2));
      else this.setBase(v2 ? 'z2_walk' : 'z_walk', v2 ? Math.max(0.6, s.speed / 0.75) : Math.max(0.5, s.speed / 0.55));
      if (s.attack && (!this.once || !this.once.isRunning())) this.playOnce(v2 ? `z2_atk${1 + Math.floor(Math.random() * 3)}` : 'z_bite', s.speed > 0.2, v2 ? 1.9 : 2.2);
      if ((s.hit ?? 0) > 0.5 && this.lastHit <= 0.5 && v2) this.playOnce('z2_hit', true, 2.4);
      if (s.alert && !this.wasAlert && v2 && Math.random() < 0.35 && (!this.once || !this.once.isRunning())) this.playOnce('z2_scream', true, 1.6);
      this.lastHit = s.hit ?? 0; this.wasAlert = !!s.alert;
    } else {
      const f = this.sex === 'f' ? '_f' : '_m';
      if (s.sleeping) this.setBase('sit', 0.6);
      else if (s.busy && s.speed < 0.1) this.setBase(s.busy, 1);
      else if (s.speed < 0.1) this.setBase('idle' + f);
      else if (s.speed > 3.6 || (s.run && s.speed > 2.9 && this.base === 'run' + f)) this.setBase('run' + f, Math.min(1.5, s.speed / 5));
      else this.setBase('walk' + f, Math.max(0.45, s.speed / (s.sneak ? 1.6 : 1.9)));
      if ((s.swing ?? 0) > this.lastSwing + 0.01 && !s.gun) { this.playOnce('punch', s.speed > 0.1, 1.6); this.swingT = 0.38; }
      this.lastSwing = s.swing ?? 0;
    }
    this.u.uHit.value = Math.max(0, (s.hit ?? 0));
    this.mixer.update(dt);
    if (zombie && !s.dead) {
      if (this.amp) { const b = this.bones[this.amp]; if (b) b.scale.setScalar(0.02); }
      // manco: quadril tomba para um lado e a perna arrasta
      if (this.limp && s.speed > 0.1) { const sp = this.bones['spine_01']; if (sp) sp.rotateZ(0.16 * this.limp); const th = this.bones['thigh_l']; if (th) th.rotateX(-0.25 * this.limp); const pl = this.bones['pelvis']; if (pl) pl.rotateY(Math.sin(this.t * 3.2) * 0.12 * this.limp); }
    }
    // mira procedural
    const aimTarget = s.gun && !s.sleeping && !s.busy ? 1 : 0;
    this.aimW += (aimTarget - this.aimW) * Math.min(1, dt * 10);
    if (this.aimW > 0.01) this.applyAim(isRifle(this.weaponId) ? 'rifle' : 'pistol', this.aimW, (s.shot ?? 0) > 0 ? 1 : 0);
    const torchTarget = this.weaponId === 'lanterna' && !s.sleeping && !s.busy && !s.dead && !s.down ? 1 : 0;
    this.torchW += (torchTarget - this.torchW) * Math.min(1, dt * 8);
    if (this.torchW > 0.01) this.applyAim('torch', this.torchW, 0);
    // arma de fogo segue a mão, mas aponta para onde o personagem mira
    const wo = this.weaponObj;
    if (wo?.userData.gun) {
      this.root.updateMatrixWorld(true);
      const hp = this.bones['hand_r'].getWorldPosition(_v1); this.root.worldToLocal(hp);
      const rifle = isRifle(this.weaponId);
      wo.position.copy(hp).add(_v2.set(rifle ? 0.0 : 0.01, rifle ? 0.02 : 0.03, rifle ? 0.05 : 0.04));
      const hang = _q1.setFromEuler(new THREE.Euler(rifle ? 1.0 : 1.35, 0, 0));
      wo.quaternion.copy(hang).slerp(_q2.identity(), this.aimW);
    }
    // arma branca: segue a mão; em repouso aponta para baixo e à frente, no golpe faz um arco de cima para baixo
    if (wo?.userData.melee && this.weaponId === 'lanterna') {
      // lanterna empunhada à frente, apontando para onde o personagem olha
      this.root.updateMatrixWorld(true);
      const hb = this.bones['hand_r']; hb.updateWorldMatrix(true, false);
      const kb = this.bones['middle_01_r'] ?? hb; kb.updateWorldMatrix(true, false);
      const hp = hb.getWorldPosition(_v1); const kp = kb.getWorldPosition(_v2); hp.lerp(kp, 0.85); this.root.worldToLocal(hp);
      wo.position.copy(hp).add(_v2.set(0, -0.025, 0.01));
      wo.quaternion.setFromUnitVectors(_v1.set(0, 1, 0), _v2.set(0, -0.28, 1).normalize());
    } else if (wo?.userData.melee) {
      this.root.updateMatrixWorld(true);
      const hb = this.bones['hand_r']; hb.updateWorldMatrix(true, false);
      const go = [0, 0.08, -0.02]; const hp = hb.localToWorld(_v1.set(go[0], go[1], go[2])); this.root.worldToLocal(hp);
      wo.position.copy(hp);
      this.swingT = Math.max(0, this.swingT - dt);
      const k = this.swingT > 0 ? 1 - this.swingT / 0.38 : 1;
      const th = this.weaponId === 'lanterna' ? 1.45 : this.swingT > 0 ? -0.5 + k * 2.6 : 2.1 + Math.sin(this.t * 2) * 0.04;
      const axis = _v2.set(-0.18, Math.cos(th), Math.sin(th)).normalize();
      wo.quaternion.setFromUnitVectors(_v1.set(0, 1, 0), axis);
    }
    // mão fechada segurando a arma
    if (wo) { const ax = _v1.set(1, 0, 0); for (const f of ['index', 'middle', 'ring', 'pinky']) for (const j of ['01', '02', '03']) { const b = this.bones[`${f}_${j}_r`]; if (b) b.quaternion.multiply(_q1.setFromAxisAngle(ax, j === '01' ? 1.1 : 1.3)); } const th1 = this.bones['thumb_02_r']; if (th1) th1.quaternion.multiply(_q1.setFromAxisAngle(ax, 0.6)); }
    this.t += dt;
    // clarão do tiro
    if ((s.shot ?? 0) > 0 && this.lastShot <= 0) this.muzzle();
    this.lastShot = s.shot ?? 0;
    if (this.flash) { this.flashT -= dt; this.flash.visible = this.flashT > 0; }
  }
  applyAim(kind: 'pistol' | 'rifle' | 'torch', w: number, recoil: number) {
    this.root.updateMatrixWorld(true);
    const rq = this.root.getWorldQuaternion(_q3);
    for (const [bn, cn, dir] of AIM[kind]) {
      const b = this.bones[bn], c = this.bones[cn]; if (!b || !c) continue;
      b.updateWorldMatrix(true, false); c.updateWorldMatrix(true, false);
      const cur = _v1.setFromMatrixPosition(c.matrixWorld).sub(_v2.setFromMatrixPosition(b.matrixWorld)).normalize();
      const want = _v2.copy(dir).normalize(); if (recoil && bn.startsWith('lowerarm')) want.y += 0.25; want.normalize().applyQuaternion(rq);
      const rot = _q1.setFromUnitVectors(cur, want);
      const wq = b.getWorldQuaternion(_q2).premultiply(rot);
      const pq = b.parent!.getWorldQuaternion(new THREE.Quaternion()).invert();
      const target = pq.multiply(wq);
      b.quaternion.slerp(target, w);
      b.updateWorldMatrix(false, true);
    }
  }
  muzzle() {
    if (!this.weaponObj) return;
    if (!this.flash) {
      this.flash = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
      this.flash.scale.set(1, 1, 2.2);
    }
    const len = isRifle(this.weaponId) ? 0.62 : 0.2;
    this.weaponObj.add(this.flash); this.flash.position.set(0, 0.06, len); this.flashT = 0.06; this.flash.visible = true;
  }
  dispose() { this.mixer.stopAllAction(); this.root.removeFromParent(); }
}

/* aparência de um zumbi a partir da semente */
export function zombieLook(seed: number): Look3 {
  const R = (n: number) => { let h = (seed * 374761393 + n * 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const tops = ['camiseta', 'manga', 'regata', 'jaqueta'] as const;
  const styles = ['curto', 'raspado', 'longo', 'rabo', 'careca', 'curto'] as const;
  const base: Look3 = { body: R(1) < 0.55 ? 'm' : 'f', skin: Math.floor(R(2) * SKINS.length), hair: Math.floor(R(3) * 6), hairStyle: styles[Math.floor(R(7) * styles.length)], beard: R(4) < 0.3, shirt: CLOTHES[Math.floor(R(5) * CLOTHES.length)], pants: CLOTHES[Math.floor(R(6) * CLOTHES.length)], top: tops[Math.floor(R(8) * 4)], bottom: R(9) < 0.2 ? 'bermuda' : 'calca' };
  // profissões de antes do fim: uniformes que contam quem eles eram
  const a = R(20);
  if (a < 0.08) return { ...base, shirt: '#2c3e5c', pants: '#1f2a3d', top: 'manga', bottom: 'calca', shoes: '#0d0d0d' }; // policial
  if (a < 0.15) return { ...base, shirt: '#5fa8a0', pants: '#5fa8a0', top: 'camiseta', bottom: 'calca', shoes: '#dcdcdc' }; // enfermagem
  if (a < 0.2) return { ...base, shirt: '#e8e8e4', pants: '#3a3a3e', top: 'manga', bottom: 'calca' }; // médico/jaleco
  if (a < 0.27) return { ...base, shirt: '#e07a1f', pants: '#2b3440', top: 'camiseta', bottom: 'calca', shoes: '#3a2a1a' }; // operário
  if (a < 0.31) return { ...base, shirt: '#4d5a36', pants: '#4a5233', top: 'manga', bottom: 'calca', shoes: '#1c1a14', hairStyle: 'raspado' }; // soldado
  if (a < 0.36) return { ...base, shirt: '#3b3d42', pants: '#2c2e33', top: 'jaqueta', bottom: 'calca', shoes: '#111' }; // terno
  if (a < 0.42) return { ...base, shirt: '#c9b98f', pants: '#6b5a3c', top: 'regata', bottom: 'bermuda' }; // praia
  return base;
}
