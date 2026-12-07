/* Pele viva: um modelo com esqueleto Mixamo copia, a cada quadro, a pose do esqueleto do jogo (que continua invisível por baixo).
   Assim o personagem novo herda todas as animações, mira, armas e equipamentos sem precisar redirecionar arquivos. */
import * as THREE from 'three';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';

const MAP: Record<string, string> = { Hips: 'pelvis', Spine: 'spine_01', Spine1: 'spine_02', Spine2: 'spine_03', Neck: 'neck_01', Head: 'Head' };
for (const [s, t] of [['Left', 'l'], ['Right', 'r']]) {
  Object.assign(MAP, { [s + 'Shoulder']: 'clavicle_' + t, [s + 'Arm']: 'upperarm_' + t, [s + 'ForeArm']: 'lowerarm_' + t, [s + 'Hand']: 'hand_' + t, [s + 'UpLeg']: 'thigh_' + t, [s + 'Leg']: 'calf_' + t, [s + 'Foot']: 'foot_' + t, [s + 'ToeBase']: 'ball_' + t });
  for (let k = 1; k <= 3; k++) for (const [a, b] of [['Thumb', 'thumb'], ['Index', 'index'], ['Middle', 'middle'], ['Ring', 'ring'], ['Pinky', 'pinky']]) MAP[`${s}Hand${a}${k}`] = `${b}_0${k}_${t}`;
}
// esqueleto simples (17 ossos) dos personagens novos
Object.assign(MAP, { Chest: 'spine_03' });
for (const [s, t] of [['L', 'l'], ['R', 'r']]) Object.assign(MAP, { [`UpperArm_${s}`]: 'upperarm_' + t, [`LowerArm_${s}`]: 'lowerarm_' + t, [`Hand_${s}`]: 'hand_' + t, [`UpperLeg_${s}`]: 'thigh_' + t, [`LowerLeg_${s}`]: 'calf_' + t, [`Foot_${s}`]: 'foot_' + t });
/** "mixamorig:LeftArm_12" → "LeftArm" */
const clean = (n: string) => n.replace(/^mixamorig[:_]?/, '').replace(/_\d+$/, '');
const findSkinned = (o: THREE.Object3D) => { let r: THREE.SkinnedMesh | null = null; o.traverse((n) => { if (!r && (n as THREE.SkinnedMesh).isSkinnedMesh) r = n as THREE.SkinnedMesh; }); return r as THREE.SkinnedMesh | null; };

/** pose atual (de repouso) de cada osso no referencial de `frame` */
function restIn(sk: THREE.SkinnedMesh, frame: THREE.Object3D) {
  const out = new Map<THREE.Bone, { q: THREE.Quaternion; p: THREE.Vector3 }>();
  frame.updateMatrixWorld(true); const inv = new THREE.Matrix4().copy(frame.matrixWorld).invert();
  for (const b of sk.skeleton.bones) { const m = b.matrixWorld.clone().premultiply(inv); const p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(); m.decompose(p, q, s); out.set(b, { q, p }); }
  return out;
}
/** pose de bind de cada osso no referencial de `frame` */
function bindIn(sk: THREE.SkinnedMesh, frame: THREE.Object3D) {
  const out = new Map<THREE.Bone, { q: THREE.Quaternion; p: THREE.Vector3 }>();
  frame.updateMatrixWorld(true); const inv = new THREE.Matrix4().copy(frame.matrixWorld).invert();
  sk.skeleton.bones.forEach((b, i) => { const m = new THREE.Matrix4().copy(sk.skeleton.boneInverses[i]).invert().premultiply(sk.bindMatrixInverse).premultiply(sk.matrixWorld).premultiply(inv); const p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(); m.decompose(p, q, s); out.set(b, { q, p }); });
  return out;
}

export class LiveRig {
  root = new THREE.Group(); mats: THREE.MeshStandardMaterial[] = [];
  private pairs: { t: THREE.Bone; s: THREE.Bone; d: THREE.Quaternion }[] = [];
  private hip: { t: THREE.Bone; s: THREE.Bone; sp: THREE.Vector3; tp: THREE.Vector3; k: number } | null = null;
  private frame: THREE.Object3D;
  ok = false;
  constructor(src: THREE.Object3D, frame: THREE.Object3D, sourceSkinned: THREE.SkinnedMesh, zombie = false) {
    this.frame = frame;
    const model = SkeletonUtils.clone(src); this.root.add(model); frame.add(this.root);
    model.traverse((n) => { const me = n as THREE.Mesh; if (!me.isMesh) return; me.castShadow = true; me.frustumCulled = false; const ms = (Array.isArray(me.material) ? me.material : [me.material]).map((m) => { const c = (m as THREE.MeshStandardMaterial).clone(); this.mats.push(c);
      // zumbi: pele acinzentada e esverdeada, roupa encardida
      if (zombie && c.color) { if (/skin|face|body/i.test(c.name)) c.color.multiply(new THREE.Color(0.62, 0.7, 0.55)); else c.color.multiplyScalar(0.62); c.roughness = Math.min(1, (c.roughness ?? 0.8) + 0.15); }
      return c; }); me.material = Array.isArray(me.material) ? ms : ms[0]; });
    const tSk = findSkinned(model); if (!tSk) return;
    const sBones = new Map(sourceSkinned.skeleton.bones.map((b) => [b.name, b]));
    let sB = bindIn(sourceSkinned, frame); let tB = restIn(tSk, frame);
    // altura e direção: o modelo novo é girado e escalado para coincidir com o do jogo
    const tByName = new Map<string, THREE.Bone>(); for (const b of tSk.skeleton.bones) { const ue = MAP[clean(b.name)]; if (ue) { tByName.set(ue, b); tByName.set(clean(b.name), b); } }
    for (const [a, b] of [['LeftUpLeg', 'thigh_l'], ['RightUpLeg', 'thigh_r'], ['Head', 'Head'], ['Hips', 'pelvis'], ['LeftFoot', 'foot_l']]) if (!tByName.has(a) && tByName.has(b)) tByName.set(a, tByName.get(b)!);
    const g = (m: Map<THREE.Bone, { p: THREE.Vector3 }>, b?: THREE.Bone) => (b ? m.get(b)?.p : undefined);
    const sl = g(sB, sBones.get('thigh_l')), sr = g(sB, sBones.get('thigh_r')), tl = g(tB, tByName.get('LeftUpLeg')), tr = g(tB, tByName.get('RightUpLeg'));
    const sh = g(sB, sBones.get('Head')), shp = g(sB, sBones.get('pelvis')), th = g(tB, tByName.get('Head')), thp = g(tB, tByName.get('Hips'));
    if (!sl || !sr || !tl || !tr || !sh || !shp || !th || !thp) return;
    const yaw = Math.atan2(sr.x - sl.x, sr.z - sl.z) - Math.atan2(tr.x - tl.x, tr.z - tl.z);
    const sf = g(sB, sBones.get('foot_l')), tf = g(tB, tByName.get('LeftFoot')); if (!sf || !tf) return;
    const k = (sh.y - sf.y) / Math.max(1e-6, th.y - tf.y); // mesma altura entre cabeça e pé
    this.root.rotation.y = -yaw; this.root.scale.setScalar(k); this.root.updateMatrixWorld(true);
    tB = restIn(tSk, frame);
    { const th2 = tB.get(tByName.get('Hips')!)!.p, tf2 = tB.get(tByName.get('LeftFoot')!)!.p; this.root.position.set(shp.x - th2.x, sf.y - tf2.y, shp.z - th2.z); this.root.updateMatrixWorld(true); }
    tB = restIn(tSk, frame); sB = bindIn(sourceSkinned, frame);
    // ossos em ordem de hierarquia
    const order: THREE.Bone[] = []; tSk.skeleton.bones[0].parent?.traverse((n) => { if ((n as THREE.Bone).isBone) order.push(n as THREE.Bone); });
    const corr = new Map<THREE.Bone, THREE.Quaternion>();
    for (const t of order) {
      const sn = MAP[clean(t.name)]; const s = sn ? sBones.get(sn) : undefined; const tb = tB.get(t), sb = s ? sB.get(s) : undefined;
      if (!s || !tb || !sb) continue;
      // alinha a direção do osso do modelo com a do esqueleto do jogo na pose de repouso (corrige pose em T × pose em A)
      let C: THREE.Quaternion | undefined;
      const tc = t.children.find((c) => (c as THREE.Bone).isBone && MAP[clean(c.name)] && sBones.get(MAP[clean(c.name)])) as THREE.Bone | undefined;
      if (tc && !['pelvis', 'Head'].includes(sn!)) { const sc = sBones.get(MAP[clean(tc.name)])!; const tp = tB.get(tc)?.p, sp = sB.get(sc)?.p; if (tp && sp) { const dt = tp.clone().sub(tb.p).normalize(), ds = sp.clone().sub(sb.p).normalize(); if (dt.lengthSq() > 0.5 && ds.lengthSq() > 0.5) C = new THREE.Quaternion().setFromUnitVectors(dt, ds); } }
      if (!C) { let p = t.parent; while (p && !corr.has(p as THREE.Bone)) p = p.parent; C = p ? corr.get(p as THREE.Bone)!.clone() : new THREE.Quaternion(); }
      corr.set(t, C);
      // delta: rotação atual da fonte × inversa da bind da fonte × (correção × bind do alvo)
      this.pairs.push({ t, s, d: sb.q.clone().invert().multiply(C).multiply(tb.q) });
      if (MAP[clean(t.name)] === 'pelvis') this.hip = { t, s, sp: sb.p.clone(), tp: tb.p.clone(), k: 1 };
    }
    this.ok = this.pairs.length > 10;
  }
  private q = new THREE.Quaternion(); private fq = new THREE.Quaternion(); private pq = new THREE.Quaternion(); private v = new THREE.Vector3();
  sync() {
    if (!this.ok) return;
    this.frame.updateMatrixWorld(true); this.frame.getWorldQuaternion(this.fq); this.fq.invert();
    if (this.hip) {
      const h = this.hip; h.s.getWorldPosition(this.v); this.frame.worldToLocal(this.v);
      const want = h.tp.clone().add(this.v.sub(h.sp).multiplyScalar(h.k));
      this.frame.localToWorld(want); h.t.parent!.worldToLocal(want); h.t.position.copy(want);
    }
    for (const { t, s, d } of this.pairs) {
      s.getWorldQuaternion(this.q); this.q.premultiply(this.fq).multiply(d); // alvo no referencial do personagem
      t.parent!.getWorldQuaternion(this.pq); this.pq.premultiply(this.fq);
      t.quaternion.copy(this.pq.invert().multiply(this.q)); t.updateMatrixWorld(true);
    }
  }
  flash(v: number) { for (const m of this.mats) if (m.emissive) m.emissive.setRGB(v * 0.6, v * 0.45, v * 0.4); }
  dispose() { this.root.removeFromParent(); }
}
