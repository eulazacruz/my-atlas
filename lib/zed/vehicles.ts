/* Veículos: carros abandonados que dá para ligar (com chave ou ligação direta), abastecer e dirigir. */
import { blocked, hash, idx, inb, MW, type Obj } from './map';
import type { Player, World } from './sim';

export interface Veh { id: number; x: number; y: number; dir: number; sp: number; fuel: number; hp: number; model: string; color: string; driver: string | null; hot?: boolean }
export const MAX_FUEL = 40;
const chunkOf = (x: number, y: number) => Math.floor(y / 16) * 100 + Math.floor(x / 16);

/** comprimento de cada modelo no jogo (metros) e se aceita tinta por cima */
export const CAR_LEN: Record<string, number> = { car_sedan: 3.4, car_muscle: 3.4, car_batido: 3.5, car_bmw: 3.5, car_abandonado: 3.5, car_picape: 3.9, car_muteki: 3.7, car_viatura: 3.7, car_volvo: 3.7, car_hawkins: 3.7, car_ambulancia: 4.1, car_ambjp: 4.0, bus: 10.5 };
export const CAR_TINT = new Set(['car_sedan', 'car_muscle']);
const GENERAL = ['car_sedan', 'car_sedan', 'car_muscle', 'car_batido', 'car_bmw', 'car_abandonado', 'car_picape', 'car_muteki'];
/** escolhe o modelo do carro: viaturas perto da delegacia, ambulâncias perto do hospital (o cenário e o veículo usam a mesma escolha) */
export function carModel(m: { buildings: { x: number; y: number; w: number; h: number; kind: string }[] }, o: { x: number; y: number; type: string }, has: (n: string) => boolean): string {
  const r = (n: number) => hash(o.x, o.y, n + 900);
  if (o.type === 'trator') return 'proc_trator';
  if (o.type !== 'carro') return 'proc_van';
  const near = (k: string) => m.buildings.some((b) => b.kind === k && o.x > b.x - 12 && o.x < b.x + b.w + 12 && o.y > b.y - 12 && o.y < b.y + b.h + 12);
  const pick = (l: string[]) => { const ok = l.filter(has); return ok.length ? ok[Math.floor(r(34) * ok.length)] : null; };
  if (near('policia') && r(35) < 0.75) { const k = pick(['car_viatura', 'car_volvo', 'car_hawkins']); if (k) return k; }
  if (near('hospital') && r(35) < 0.65) { const k = pick(['car_ambulancia', 'car_ambjp']); if (k) return k; }
  if (r(30) < 0.85) { const k = pick(GENERAL); if (k) return k; }
  return 'proc_van';
}
let hasModel: (n: string) => boolean = (n) => n === 'car_sedan' || n === 'car_muscle';
export const setCarModels = (f: (n: string) => boolean) => { hasModel = f; };
function modelOf(o: Obj, w: World) { return carModel(w.m, o, hasModel); }

/** tira o carro do cenário (grade de colisão e desenho) e passa a tratá-lo como veículo */
export function liftCar(w: World, o: Obj, fuel: number): Veh {
  for (let j = o.y; j < o.y + o.h; j++) for (let i = o.x; i < o.x + o.w; i++) if (inb(i, j) && w.m.objAt[idx(i, j)] === o.id) w.m.objAt[idx(i, j)] = -1;
  const r = (n: number) => hash(o.x, o.y, n + 900);
  const dir = (o.rot ? Math.PI / 2 : 0) + (r(7) < 0.5 ? Math.PI : 0);
  const model = modelOf(o, w); let color = o.color ?? '#5c6a73';
  if (CAR_TINT.has(model)) { const tints = [[1, 1, 1], [0.55, 0.6, 0.72], [0.42, 0.42, 0.44], [0.72, 0.66, 0.55], [0.35, 0.42, 0.36], [0.85, 0.85, 0.85]]; const tc = tints[Math.floor(r(32) * tints.length)]; const dirt = 0.7 + r(33) * 0.25; color = '#' + tc.map((c) => Math.round(Math.min(1, c * dirt) * 255).toString(16).padStart(2, '0')).join(''); }
  else if (model.startsWith('car_')) color = '#ffffff';
  const v: Veh = { id: o.id, x: o.x + o.w / 2, y: o.y + o.h / 2, dir, sp: 0, fuel, hp: 100, model, color, driver: null };
  w.dirty.add(chunkOf(o.x, o.y)); w.mapRev++;
  o.x = -50; o.y = -50; o.gas = false;
  w.vehicles.set(v.id, v);
  return v;
}

export function nearVeh(w: World, p: Player, r = 2.2) {
  let best: Veh | null = null, bd = r;
  for (const v of w.vehicles.values()) { if (v.driver && v.driver !== p.id) continue; const d = Math.hypot(v.x - p.x, v.y - p.y); if (d < bd) { bd = d; best = v; } }
  return best;
}

/** tentar entrar e ligar: carro do cenário (obj) ou veículo já solto */
export function tryDrive(w: World, p: Player, objId: number | null, vehId: number | null) {
  let v = vehId !== null ? w.vehicles.get(vehId) ?? null : null;
  if (!v && objId !== null) {
    const o = w.m.objs[objId]; if (!o || (o.type !== 'carro' && o.type !== 'trator')) return;
    const fuel = o.gas ? 6 + hash(o.x, o.y, 5) * 14 : hash(o.x, o.y, 6) < 0.3 ? 1 + hash(o.x, o.y, 8) * 3 : 0;
    // precisa da chave ou de fazer ligação direta
    if (!w.count(p, 'chaves')) {
      p.action = { name: 'Fazendo ligação direta…', t: 0, total: 9 - p.skills.carp * 0.8, key: `hotwire:${objId}:${fuel.toFixed(1)}` };
      w.noise(p.x, p.y, 6); return;
    }
    v = liftCar(w, o, fuel); w.emit({ t: 'veh', v, lift: objId });
  }
  if (!v) return;
  if (v.hp <= 0) return w.say('Este carro está destruído.');
  if (v.fuel <= 0.05) { w.say('Tanque vazio. Abasteça com um galão de gasolina.', '#fbbf24'); return; }
  v.driver = p.id; p.drive = v.id; p.sneak = false; p.flash = false;
  w.sound('engine_start', v.x, v.y); w.noise(v.x, v.y, 16); w.emit({ t: 'veh', v });
  w.say('Motor ligado. O barulho atrai zumbis — dirija com cuidado.', '#fde68a');
}

/** ligação direta concluída: 35% de chance de disparar o alarme */
export function finishHotwire(w: World, p: Player, objId: number, fuel: number) {
  const o = w.m.objs[objId]; if (!o || o.x < 0) return;
  if (Math.random() < 0.35) { w.sound('alarm', o.x + 1, o.y + 0.5, 1); w.noise(o.x + 1, o.y + 0.5, 34); w.say('O alarme disparou! Saia daí ou ligue de novo rápido.', '#ef4444'); }
  const v = liftCar(w, o, fuel); w.emit({ t: 'veh', v, lift: objId });
  if (Math.random() < 0.25 + p.skills.carp * 0.05 + 0.4) { v.hot = true; tryDrive(w, p, null, v.id); } else w.say('Os fios soltaram faísca mas o motor não pegou. Tente de novo.');
}

export function exitCar(w: World, p: Player) {
  const v = p.drive !== undefined && p.drive !== null ? w.vehicles.get(p.drive) : null; p.drive = null;
  if (!v) return;
  v.driver = null; v.sp = 0;
  // sai pelo lado livre
  for (const s of [1, -1, 2, -2]) { const a = v.dir + (Math.abs(s) === 1 ? Math.PI / 2 * s : s > 0 ? 0 : Math.PI); const d = Math.abs(s) === 1 ? 1.3 : 2.6; const x = v.x + Math.cos(a) * d, y = v.y + Math.sin(a) * d; if (!blocked(w.m, Math.floor(x), Math.floor(y), false) && !carBlocks(w, x, y, v.id)) { p.x = x; p.y = y; break; } }
  w.sound('doorClose', v.x, v.y); w.emit({ t: 'veh', v });
}

export function refuel(w: World, p: Player, v: Veh) {
  const it = p.inv.find((x) => x.d === 'gasolina' && x.q > 0); if (!it) return w.say('Precisa de um galão com gasolina.');
  const n = Math.min(it.q, MAX_FUEL - v.fuel); it.q -= n; v.fuel += n; w.emit({ t: 'veh', v });
  w.say(`Abasteceu ${n.toFixed(0)} litros. Tanque: ${Math.round((v.fuel / MAX_FUEL) * 100)}%.`);
}

function carBlocks(w: World, x: number, y: number, self: number) { for (const o of w.vehicles.values()) if (o.id !== self && Math.hypot(o.x - x, o.y - y) < 1.9) return true; return false; }
const solidAt = (w: World, x: number, y: number) => { const i = Math.floor(x), j = Math.floor(y); if (!inb(i, j)) return true; return blocked(w.m, i, j, false); };

/** física de arcade: o joystick aponta para onde o carro deve ir */
export function driveTick(w: World, p: Player, dt: number) {
  const v = p.drive !== undefined && p.drive !== null ? w.vehicles.get(p.drive) : null;
  if (!v || v.driver !== p.id) { p.drive = null; return; }
  const { mx, my, run } = w.input; const mag = Math.min(1, Math.hypot(mx, my));
  let throttle = 0, steer = 0;
  if (mag > 0.2 && v.fuel > 0 && v.hp > 0) {
    const want = Math.atan2(my, mx); let diff = want - v.dir; while (diff > Math.PI) diff -= Math.PI * 2; while (diff < -Math.PI) diff += Math.PI * 2;
    if (Math.abs(diff) > 2.4 && v.sp < 1.5) { throttle = -0.6 * mag; let d2 = want + Math.PI - v.dir; while (d2 > Math.PI) d2 -= Math.PI * 2; while (d2 < -Math.PI) d2 += Math.PI * 2; steer = -Math.max(-1, Math.min(1, d2 * 1.5)); }
    else { throttle = mag * Math.max(0.15, Math.cos(Math.min(Math.abs(diff), 1.4))); steer = Math.max(-1, Math.min(1, diff * 1.6)); }
  }
  const top = run ? 11 : 7.5;
  if (throttle > 0) v.sp = Math.min(top, v.sp + throttle * 6.5 * dt);
  else if (throttle < 0) v.sp = Math.max(-3, v.sp + throttle * 5 * dt);
  else v.sp *= Math.pow(0.35, dt);
  if (Math.abs(v.sp) < 0.05 && throttle === 0) v.sp = 0;
  v.dir += steer * dt * Math.min(2.4, 0.6 + Math.abs(v.sp) * 0.35) * Math.sign(v.sp || 1);
  v.fuel = Math.max(0, v.fuel - Math.abs(v.sp) * dt * 0.035 - (v.sp === 0 ? dt * 0.002 : 0));
  if (v.fuel <= 0 && Math.abs(v.sp) > 0.5) { v.fuel = 0; w.say('Acabou a gasolina.', '#fbbf24'); }
  // movimento com colisão (frente e traseira)
  const step = v.sp * dt; const nx = v.x + Math.cos(v.dir) * step, ny = v.y + Math.sin(v.dir) * step;
  const fx = Math.cos(v.dir) * 1.25, fy = Math.sin(v.dir) * 1.25, sx = -Math.sin(v.dir) * 0.6, sy = Math.cos(v.dir) * 0.6;
  const pts = [[fx + sx, fy + sy], [fx - sx, fy - sy], [-fx + sx, -fy + sy], [-fx - sx, -fy - sy], [fx, fy], [-fx, -fy]];
  const hit = pts.some(([a, b]) => solidAt(w, nx + a, ny + b)) || carBlocks(w, nx, ny, v.id);
  if (hit) {
    if (Math.abs(v.sp) > 3) { const dmg = Math.abs(v.sp) * 2.2; v.hp = Math.max(0, v.hp - dmg); w.sound('bang', v.x, v.y, 1); w.noise(v.x, v.y, 20); w.shakeReq = Math.max(w.shakeReq, Math.min(0.8, Math.abs(v.sp) * 0.07)); p.hp -= Math.max(0, Math.abs(v.sp) - 6) * 1.5; if (v.hp <= 0) w.say('O motor morreu. O carro não anda mais.', '#ef4444'); }
    v.sp *= -0.25;
  } else { v.x = nx; v.y = ny; }
  // atropelar
  if (Math.abs(v.sp) > 2.2) for (const z of [...w.zeds.values()]) {
    const dx = z.x - v.x, dy = z.y - v.y; const along = dx * Math.cos(v.dir) + dy * Math.sin(v.dir), side = -dx * Math.sin(v.dir) + dy * Math.cos(v.dir);
    if (Math.abs(along) < 1.5 && Math.abs(side) < 0.85) {
      const k = Math.sign(v.sp); const dmg = Math.abs(v.sp) * 11;
      w.hitZ(z, dmg, Math.cos(v.dir) * k * 0.9 + side * 0.3, Math.sin(v.dir) * k * 0.9, 1.2, 1.6);
      w.fx.push({ k: 'blood', x: z.x, y: z.y, h: 0.9, dx: Math.cos(v.dir) * k, dy: Math.sin(v.dir) * k, n: 16 });
      w.blood(z.x, z.y, 0.5); w.sound('hit', z.x, z.y, 1); v.hp = Math.max(0, v.hp - 1.5); v.sp *= 0.86; w.hitStop = Math.max(w.hitStop, 0.04); w.shakeReq = Math.max(w.shakeReq, 0.3);
    }
  }
  // zumbis agarrados no carro parado batem na lataria
  if (Math.abs(v.sp) < 1) for (const z of w.zeds.values()) if (Math.hypot(z.x - v.x, z.y - v.y) < 1.6 && z.st === 'chase' && Math.random() < dt * 0.8) { v.hp = Math.max(0, v.hp - 1); w.sound('bang', v.x, v.y, 0.6); }
  // motor faz barulho
  w.engineAcc += dt; if (w.engineAcc > 0.5) { w.engineAcc = 0; w.noise(v.x, v.y, 10 + Math.abs(v.sp) * 1.6, true); }
  p.x = v.x; p.y = v.y; p.dir = v.dir; p.moving = false; p.run = false;
  void MW;
}
