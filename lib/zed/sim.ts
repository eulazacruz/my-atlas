/* Terra Morta — simulação: jogadores, zumbis, combate, ferimentos, fome/sede/sono, tempo e eventos de rede. */
import { applyBuild, BUILDS, buildWhy, canPlace, killNpc, newStory, populatePeople, raiders, removeBuild, storyTick, updateNpcs, type Built, type Npc, type StoryState } from './people';
import { questTick, type Quest } from './quests';
import { driveTick, finishHotwire, type Veh } from './vehicles';
import { weatherAt, type Weather } from './weather';
import { tutTick, type Tut } from './tutorial';
import { DEFAULT_LOOK, ITEMS, LOOT, PROFS, RECIPES, TRAITS, ZTYPES, type Look, type Recipe, type Skills, type ZType } from './data';
import { blocked, generate, hash, idx, inb, MH, MW, opaque, rng, T, zoneName, type DoorState, type GameMap, type WinState } from './map';

export interface Item { d: string; q: number; dur?: number; ammo?: number; bat?: number; born?: number }
export type WoundKind = 'scratch' | 'cut' | 'bite';
export interface Wound { kind: WoundKind; heal: number; band: boolean; dirty: number; clean: boolean; inf: boolean }
export interface Player {
  id: string; name: string; look: Look; prof: string; traits: string[]; skills: Skills; xp: Record<string, number>;
  x: number; y: number; dir: number; moving: boolean; run: boolean; sneak: boolean; flash: boolean;
  hp: number; food: number; water: number; energy: number; stam: number; sick: number; pain: number; zinf: number; panic: number;
  wounds: Wound[]; inv: Item[]; hand: number; bag: number; wear: number[];
  kills: number; born: number; dead: boolean; sleeping: boolean; swing: number; cd: number; grab: number; shot: number;
  action: null | { name: string; t: number; total: number; key: string };
  drive?: number | null; wet?: number; cold?: number; dist?: number; cause?: string; lastHurt?: { by: 'zumbi' | 'humano'; t: number };
}
export interface Zed { id: number; x: number; y: number; dir: number; type: ZType; hp: number; st: 'idle' | 'wander' | 'chase' | 'invest' | 'bang' | 'climb'; tx: number; ty: number; target: string | null; atk: number; stun: number; down: number; seed: number; think: number; burn: number; last: number; cx?: number; cy?: number; ct?: number }
export interface Pile { id: string; x: number; y: number; items: Item[]; corpse?: { look: number; type: ZType | 'p'; dir: number; name?: string; lk?: Look } }
export interface Fire { id: string; x: number; y: number; r: number; until: number; camp?: boolean }
export interface Decal { x: number; y: number; r: number; k: number }
export interface Msg { text: string; t: number; color?: string }

export type Ev =
  | { t: 'veh'; v: Veh; lift?: number } | { t: 'quests'; q: Quest[] } | { t: 'door'; i: number; s: DoorState } | { t: 'win'; i: number; s: WinState }
  | { t: 'cont'; id: number; items: Item[] } | { t: 'pile'; p: Pile } | { t: 'pileDel'; id: string }
  | { t: 'fire'; f: Fire } | { t: 'noise'; x: number; y: number; r: number } | { t: 'blood'; x: number; y: number; r: number }
  | { t: 'hit'; z: number; dmg: number; kx: number; ky: number; stun: number; down: number; fire?: boolean } | { t: 'zatk'; pid: string; dmg: number; wound: WoundKind | null; zx: number; zy: number }
  | { t: 'zdie'; z: number; pile: Pile } | { t: 'time'; v: number } | { t: 'heli'; x0: number; y0: number; x1: number; y1: number; at: number }
  | { t: 'say'; text: string } | { t: 'npc'; n: Npc } | { t: 'story'; s: StoryState } | { t: 'build'; b: Built } | { t: 'unbuild'; i: number }
  | { t: 'patk'; pid: string; dmg: number } | { t: 'nhit'; id: string; dmg: number };

export const zSeed = (id: number, seed: number) => Math.floor(hash(id, 7, seed) * 1e6);
export const START_TIME = 7 * 60; // dia 1, 7h
export const GAME_MIN_PER_SEC = 0.5; // 1 hora de jogo = 2 minutos reais
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const ang = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export function newPlayer(id: string, name: string, look: Look, prof: string, traits: string[], x: number, y: number, now: number): Player {
  const p = PROFS.find((q) => q.id === prof) ?? PROFS[0];
  const skills: Skills = { melee: 0, guns: 0, carp: 0, aid: 0, stealth: 0, fitness: 0, cook: 0, ...p.skills };
  const inv: Item[] = [{ d: 'agua', q: 1 }, { d: 'barra', q: 1 }, ...p.items.map(([d, q]) => ({ d, q: q ?? 1, dur: ITEMS[d].dur, bat: ITEMS[d].battery }))];
  return {
    id, name, look, prof, traits, skills, xp: {}, x, y, dir: 0, moving: false, run: false, sneak: false, flash: false,
    hp: 100, food: 90, water: 85, energy: 90, stam: 100, sick: 0, pain: 0, zinf: 0, panic: 0, wounds: [], inv, hand: -1, bag: -1, wear: [],
    kills: 0, born: now, dead: false, sleeping: false, swing: 0, cd: 0, grab: 0, shot: 0, action: null,
  };
}
export const hasTrait = (p: Player, t: string) => p.traits.includes(t);
export const invWeight = (p: Player) => p.inv.reduce((s, it) => s + (ITEMS[it.d]?.w ?? 0) * (ITEMS[it.d]?.stack ? it.q : 1), 0);
export const capacity = (p: Player) => {
  let c = 12 + (p.bag >= 0 ? ITEMS[p.inv[p.bag]?.d]?.cap ?? 0 : 0);
  if (hasTrait(p, 'organizado')) c *= 1.3; if (hasTrait(p, 'forte')) c += 4; if (hasTrait(p, 'fraco')) c -= 3;
  return c;
};
export const armorOf = (p: Player) => Math.min(0.75, p.wear.reduce((s, i) => s + (ITEMS[p.inv[i]?.d]?.armor ?? 0), 0));
export function lightLevel(time: number) {
  const h = (time / 60) % 24;
  if (h >= 7 && h < 18) return 1;
  if (h >= 18 && h < 20.5) return 1 - (h - 18) / 2.5 * 0.85;
  if (h >= 4.5 && h < 7) return 0.15 + (h - 4.5) / 2.5 * 0.85;
  return 0.15;
}
export const dayOf = (time: number) => Math.floor(time / 1440) + 1;
export const clock = (time: number) => { const m = Math.floor(time % 1440); return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };

export function rollLoot(table: string, seed: number): Item[] {
  const L = LOOT[table]; if (!L) return [];
  const R = rng(seed);
  if (R.f() < L.empty) return [];
  const n = R.int(L.rolls[0], L.rolls[1]);
  const tot = L.items.reduce((s, x) => s + x[1], 0);
  const out: Item[] = [];
  for (let k = 0; k < n; k++) {
    let r = R.f() * tot; let pick = L.items[0];
    for (const x of L.items) { r -= x[1]; if (r <= 0) { pick = x; break; } }
    const def = ITEMS[pick[0]]; if (!def) continue;
    const q = pick[2] ? R.int(pick[2], pick[3] ?? pick[2]) : 1;
    const ex = def.stack ? out.find((o) => o.d === def.id) : null;
    if (ex) ex.q += q; else out.push({ d: def.id, q, dur: def.dur ? Math.round(def.dur * (0.4 + R.f() * 0.6)) : undefined, ammo: def.mag ? R.int(0, def.mag) : undefined, bat: def.battery ? R.int(20, 100) : undefined, born: def.spoil ? 0 : undefined });
  }
  return out;
}

/* ═════════════════ Mundo ═════════════════ */
export class World {
  m: GameMap; time = START_TIME; players = new Map<string, Player>(); me: string; role: 'host' | 'guest' | 'solo';
  zeds = new Map<number, Zed>(); nextZ = 1; cont = new Map<number, Item[]>(); piles = new Map<string, Pile>(); fires = new Map<string, Fire>();
  quests: Quest[] = []; vehicles = new Map<number, Veh>(); engineAcc = 0; siegeDay = -1; recentKills: number[] = [];
  tut: Tut | null = null; tutFlags = { opened: 0, bar: 0 };
  fx: { k: 'blood' | 'spark'; x: number; y: number; h: number; dx: number; dy: number; n: number }[] = []; hitStop = 0; shakeReq = 0;
  decals: Decal[] = []; msgs: Msg[] = []; noises: { x: number; y: number; r: number }[] = []; out: Ev[] = []; sounds: { k: string; x: number; y: number; v: number }[] = [];
  flow = new Map<string, { ox: number; oy: number; d: Int16Array; at: number; px: number; py: number }>();
  heli: { x0: number; y0: number; x1: number; y1: number; at: number } | null = null; heliDone = false;
  respawnAcc = 0; lastHour = 0; dirtyChunks = new Set<number>(); kills = 0;
  npcs = new Map<string, Npc>(); story: StoryState = newStory(); built: Built[] = []; wallHp = new Map<number, number>(); mapRev = 0; dirty = new Set<number>(); storyAcc = 0;
  constructor(seed: number, me: string, role: 'host' | 'guest' | 'solo', mapv = 1) {
    this.m = generate(seed, mapv); this.me = me; this.role = role;
  }
  get P() { return this.players.get(this.me)!; }
  emit(e: Ev) { if (this.role !== 'solo') this.out.push(e); }
  say(text: string, color?: string) { this.msgs.push({ text, t: 5, color }); if (this.msgs.length > 6) this.msgs.shift(); }
  sound(k: string, x: number, y: number, v = 1) { this.sounds.push({ k, x, y, v }); }
  weather(): Weather { return weatherAt(this.time, this.m.seed); }
  noise(x: number, y: number, r: number, local = true) { r *= 1 - this.weather().rain * 0.35; this.noises.push({ x, y, r }); if (local && this.role === 'guest') this.emit({ t: 'noise', x, y, r }); }
  blood(x: number, y: number, r: number, send = true) {
    this.decals.push({ x, y, r, k: Math.floor(hash(Math.floor(x * 10), Math.floor(y * 10), 3) * 1000) });
    if (this.decals.length > 900) this.decals.splice(0, 100);
    if (send) this.emit({ t: 'blood', x, y, r });
  }

  /* ── população inicial (anfitrião/solo) ── */
  populate() {
    populatePeople(this);
    const R = rng(this.m.seed + 99);
    const types = Object.entries(ZTYPES) as [ZType, (typeof ZTYPES)[ZType]][];
    const tot = types.reduce((s, [, t]) => s + t.weight, 0);
    for (const s of this.m.spawns) {
      const n = Math.max(1, Math.round(s.w * (0.6 + R.f() * 1.6)));
      for (let k = 0; k < n; k++) {
        let r = R.f() * tot; let ty: ZType = 'walker';
        for (const [id, t] of types) { r -= t.weight; if (r <= 0) { ty = id; break; } }
        const z = this.spawnZ(s.x + (R.f() - 0.5) * 3, s.y + (R.f() - 0.5) * 3, ty);
        if (!z) continue;
      }
    }
  }
  spawnZ(x: number, y: number, type: ZType, id?: number): Zed | null {
    if (!inb(Math.floor(x), Math.floor(y)) || blocked(this.m, Math.floor(x), Math.floor(y), true)) return null;
    const zid = id ?? this.nextZ++;
    if (id && id >= this.nextZ) this.nextZ = id + 1;
    const z: Zed = { id: zid, x, y, dir: hash(zid, 1, 2) * Math.PI * 2, type, hp: ZTYPES[type].hp, st: 'idle', tx: x, ty: y, target: null, atk: 0, stun: 0, down: type === 'crawler' ? 0 : 0, seed: zSeed(zid, this.m.seed), think: hash(zid, 3, 1) * 3, burn: 0, last: 0 };
    this.zeds.set(zid, z);
    return z;
  }

  /* ── contêineres ── */
  contents(objId: number): Item[] {
    let c = this.cont.get(objId);
    if (!c) { const o = this.m.objs[objId]; c = o?.loot ? rollLoot(o.loot, this.m.seed * 31 + objId * 7919) : []; this.cont.set(objId, c); }
    return c;
  }
  setContents(objId: number, items: Item[]) { this.cont.set(objId, items); this.emit({ t: 'cont', id: objId, items }); }
  setPile(p: Pile, send = true) { if (!p.items.length && !p.corpse) { this.piles.delete(p.id); if (send) this.emit({ t: 'pileDel', id: p.id }); return; } this.piles.set(p.id, p); if (send) this.emit({ t: 'pile', p }); }
  pileAt(x: number, y: number) {
    let best: Pile | null = null, bd = 1.3;
    for (const p of this.piles.values()) { const d = Math.hypot(p.x - x, p.y - y); if (d < bd) { bd = d; best = p; } }
    return best;
  }
  drop(p: Player, k: number, q?: number) {
    const it = p.inv[k]; if (!it) return;
    const n = q ?? it.q;
    let pile = [...this.piles.values()].find((g) => !g.corpse && Math.hypot(g.x - p.x, g.y - p.y) < 0.8);
    if (!pile) pile = { id: `g${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`, x: p.x, y: p.y, items: [] };
    const one = { ...it, q: n };
    if (ITEMS[it.d]?.stack) { const ex = pile.items.find((x) => x.d === it.d); if (ex) ex.q += n; else pile.items.push(one); } else pile.items.push(one);
    this.takeFromInv(p, k, n);
    this.setPile({ ...pile, items: [...pile.items] });
  }
  takeFromInv(p: Player, k: number, n = 1) {
    const it = p.inv[k]; if (!it) return;
    if (ITEMS[it.d]?.stack && it.q > n) { it.q -= n; return; }
    p.inv.splice(k, 1);
    const fix = (i: number) => (i === k ? -1 : i > k ? i - 1 : i);
    p.hand = fix(p.hand); p.bag = fix(p.bag); p.wear = p.wear.map(fix).filter((i) => i >= 0);
  }
  addToInv(p: Player, it: Item) {
    const def = ITEMS[it.d];
    if (def?.stack) { const ex = p.inv.find((x) => x.d === it.d); if (ex) { ex.q += it.q; return; } }
    p.inv.push({ ...it });
  }
  count(p: Player, d: string) { return p.inv.filter((x) => x.d === d).reduce((s, x) => s + (ITEMS[d]?.stack ? x.q : 1), 0); }
  consume(p: Player, d: string, n: number) {
    for (let k = p.inv.length - 1; k >= 0 && n > 0; k--) if (p.inv[k].d === d) { const take = ITEMS[d]?.stack ? Math.min(n, p.inv[k].q) : 1; this.takeFromInv(p, k, take); n -= take; }
  }

  /* ── portas e janelas ── */
  setDoor(i: number, s: DoorState) { this.m.doors.set(i, s); this.emit({ t: 'door', i, s }); }
  setWin(i: number, s: WinState) { this.m.wins.set(i, s); this.emit({ t: 'win', i, s }); }

  /* ── aplicar eventos recebidos ── */
  apply(e: Ev) {
    switch (e.t) {
      case 'door': this.m.doors.set(e.i, e.s); break;
      case 'win': this.m.wins.set(e.i, e.s); break;
      case 'cont': this.cont.set(e.id, e.items); break;
      case 'pile': this.piles.set(e.p.id, e.p); break;
      case 'pileDel': this.piles.delete(e.id); break;
      case 'fire': this.fires.set(e.f.id, e.f); this.sound('fire', e.f.x, e.f.y); break;
      case 'noise': this.noises.push({ x: e.x, y: e.y, r: e.r }); break;
      case 'blood': this.blood(e.x, e.y, e.r, false); this.fx.push({ k: 'blood', x: e.x, y: e.y, h: 1.2, dx: 0, dy: 0, n: 8 }); break;
      case 'time': if (Math.abs(this.time - e.v) > 2) this.time = e.v; break;
      case 'heli': this.heli = e; this.say('Você ouve um helicóptero se aproximando…', '#fbbf24'); break;
      case 'say': this.say(e.text); break;
      case 'hit': { const z = this.zeds.get(e.z); if (z && this.role !== 'guest') this.damageZ(z, e.dmg, e.kx, e.ky, e.stun, e.down, e.fire); break; }
      case 'zdie': { this.zeds.delete(e.z); this.piles.set(e.pile.id, e.pile); this.blood(e.pile.x, e.pile.y, 0.6, false); break; }
      case 'zatk': { const p = this.players.get(e.pid); if (p && e.pid === this.me) this.hurt(p, e.dmg, e.wound, e.zx, e.zy); break; }
      case 'patk': { const p = this.players.get(e.pid); if (p && e.pid === this.me) this.hurt(p, e.dmg, Math.random() < 0.4 ? 'cut' : null, p.x, p.y, true); break; }
      case 'npc': { const o = this.npcs.get(e.n.id); if (o && this.role === 'guest') { const { x, y } = o; Object.assign(o, e.n, { x, y }); } else if (o) { const { x, y, dir } = o; Object.assign(o, e.n, this.role === 'host' ? { x, y, dir } : {}); } else this.npcs.set(e.n.id, { ...e.n }); break; }
      case 'story': this.story = { ...e.s }; break;
      case 'quests': this.quests = e.q.map((q) => ({ ...q })); break;
      case 'veh': { if (e.lift !== undefined) { const o = this.m.objs[e.lift]; if (o && o.x >= 0) { for (let j = o.y; j < o.y + o.h; j++) for (let i = o.x; i < o.x + o.w; i++) if (inb(i, j) && this.m.objAt[idx(i, j)] === o.id) this.m.objAt[idx(i, j)] = -1; this.dirty.add(Math.floor(o.y / 16) * 100 + Math.floor(o.x / 16)); this.mapRev++; o.x = -50; o.y = -50; } } const cur = this.vehicles.get(e.v.id); if (cur && cur.driver === this.me && e.v.driver !== this.me) break; this.vehicles.set(e.v.id, { ...e.v }); break; }
      case 'build': if (!this.built.some((b) => b.x === e.b.x && b.y === e.b.y)) { this.built.push(e.b); applyBuild(this, e.b); } break;
      case 'unbuild': removeBuild(this, e.i); break;
      case 'nhit': { const n = this.npcs.get(e.id); if (n && this.role !== 'guest') this.hurtNpc(n, e.dmg, true); break; }
    }
  }

  /* ═════════ tick ═════════ */
  update(dt: number) {
    const sleeping = this.role === 'solo' && this.P?.sleeping;
    const speed = sleeping ? 20 : 1;
    if (this.role !== 'guest') this.time += dt * GAME_MIN_PER_SEC * speed;
    else this.time += dt * GAME_MIN_PER_SEC;
    for (const m of this.msgs) m.t -= dt; this.msgs = this.msgs.filter((m) => m.t > 0);
    const p = this.P;
    if (p && !p.dead) { const ox = p.x, oy = p.y; this.updatePlayer(p, dt, speed); const dd = Math.hypot(p.x - ox, p.y - oy); if (dd < 2) p.dist = (p.dist ?? 0) + dd; if (this.tut) tutTick(this, p); }
    if (this.role !== 'guest') {
      this.updateZeds(dt * (sleeping ? 1 : 1)); this.director(dt * speed); updateNpcs(this, dt);
      this.storyAcc += dt; if (this.storyAcc > 1) { this.storyAcc = 0; storyTick(this); questTick(this); }
    }
    this.updateFires(dt);
    this.noises = [];
  }

  /* ── jogador local ── */
  input = { mx: 0, my: 0, run: false, aim: null as number | null };
  updatePlayer(p: Player, dt: number, speed: number) {
    const gh = (dt * GAME_MIN_PER_SEC * speed) / 60; // horas de jogo
    // metabolismo
    const fam = hasTrait(p, 'faminto') ? 1.35 : 1;
    p.food = clamp(p.food - gh * 4.2 * fam * (p.sleeping ? 0.5 : 1), 0, 100);
    p.water = clamp(p.water - gh * 5.5 * (p.sleeping ? 0.5 : 1), 0, 100);
    p.energy = clamp(p.energy + (p.sleeping ? gh * (hasTrait(p, 'sono') ? 16 : 12) : -gh * 4), 0, 100);
    if (p.sleeping && p.energy >= 99) { p.sleeping = false; this.say('Você acordou descansado.'); }
    if (p.food <= 0) p.hp -= gh * 2.5; if (p.water <= 0) p.hp -= gh * 4;
    if (p.sick > 0) { p.sick = Math.max(0, p.sick - gh * 6); if (p.sick > 40) p.hp -= gh * 1.5; }
    p.pain = Math.max(0, p.pain - gh * 8);
    // clima: chuva molha, noite e vento esfriam; casa, fogo e jaqueta esquentam
    {
      const W = this.weather(); const t0 = this.m.tiles[idx(Math.floor(p.x), Math.floor(p.y))];
      const inside = this.m.bld[idx(Math.floor(p.x), Math.floor(p.y))] >= 0 && t0 !== T.WALL;
      const fire = [...this.fires.values()].some((f) => Math.hypot(f.x - p.x, f.y - p.y) < 3.2);
      const warm = p.wear.reduce((a, k) => a + (p.inv[k]?.d === 'jaqueta' ? 28 : p.inv[k]?.d === 'colete' ? 8 : 0), 0) + (p.bag >= 0 ? 4 : 0);
      let wet = p.wet ?? 0;
      if (W.rain > 0.05 && !inside) wet += gh * W.rain * 70; else wet -= gh * (fire ? 90 : inside ? 22 : 9);
      p.wet = wet = clamp(wet, 0, 100);
      const night = 1 - lightLevel(this.time);
      const target = clamp(night * 42 + wet * 0.45 + W.storm * 12 + W.cloud * 6 - warm - (inside ? 26 : 0) - (fire ? 70 : 0) - (p.moving && p.run ? 8 : 0), 0, 100);
      const before = p.cold ?? 0; const cold = before + (target - before) * Math.min(1, gh * 0.9); p.cold = cold;
      if (cold > 50) p.energy = clamp(p.energy - gh * 3, 0, 100);
      if (cold > 78) { p.hp -= gh * 1.6; if (before <= 78) this.say('Você está congelando. Entre em casa, acenda uma fogueira ou vista algo quente.', '#93c5fd'); }
      else if (cold > 55 && before <= 55) this.say('Está frio. Seu corpo começa a tremer.', '#93c5fd');
      if (wet > 60 && cold > 55 && p.sick < 30 && hash(Math.floor(this.time / 30), 4, 9) < gh * 30) { p.sick = Math.max(p.sick, 45); this.say('Molhado e com frio, você pegou uma gripe.', '#f59e0b'); }
    }
    // ferimentos
    let bleed = 0;
    for (const w of p.wounds) {
      if (!w.band) bleed += w.kind === 'bite' ? 0.9 : w.kind === 'cut' ? 0.6 : 0.2;
      w.heal -= gh * (1 + p.skills.aid * 0.05) * (w.band ? 1 : 0.3);
      if (w.band) { w.dirty += gh; if (w.dirty > 14 && !w.clean && !w.inf && hash(Math.floor(this.time), w.kind.length, 1) < 0.02) { w.inf = true; this.say('Uma ferida infeccionou. Use antibiótico e desinfetante.', '#f97316'); } }
      if (w.inf) p.hp -= gh * 1.2;
    }
    p.wounds = p.wounds.filter((w) => w.heal > 0 || w.kind === 'bite');
    p.hp -= bleed * dt * 0.6;
    if (bleed > 0 && Math.random() < dt * bleed * 1.5) this.blood(p.x + (Math.random() - 0.5) * 0.4, p.y + (Math.random() - 0.5) * 0.4, 0.12 + Math.random() * 0.1);
    // regeneração lenta
    if (!bleed && p.food > 30 && p.water > 30 && p.hp < 100 && !p.zinf) p.hp = Math.min(100, p.hp + gh * (p.sleeping ? 6 : 2));
    // infecção zumbi
    if (p.zinf > 0) {
      const before = p.zinf; p.zinf += gh;
      if (before < 12 && p.zinf >= 12) this.say('Você está com febre e muito enjoo…', '#ef4444');
      if (before < 28 && p.zinf >= 28) this.say('A febre piora. Sua visão escurece.', '#ef4444');
      if (p.zinf > 24) p.hp -= gh * 2.4;
      if (p.zinf >= 40) p.hp = 0;
    }
    if (p.hp <= 0 && !p.dead) { this.killPlayer(p); return; }
    p.cd = Math.max(0, p.cd - dt); p.swing = Math.max(0, p.swing - dt); p.shot = Math.max(0, p.shot - dt); p.grab = Math.max(0, p.grab - dt);
    // ação em andamento (barricar, cuidar de ferida…)
    if (p.action) { p.action.t += dt; if (p.action.t >= p.action.total) { const a = p.action; p.action = null; this.finishAction(p, a.key); } }
    if (p.sleeping) { p.moving = false; return; }
    if (p.drive !== undefined && p.drive !== null) { driveTick(this, p, dt); return; }
    // movimento
    const { mx, my } = this.input;
    const mag = Math.hypot(mx, my);
    p.moving = mag > 0.15 && !p.action;
    const load = invWeight(p) / capacity(p);
    p.run = this.input.run && p.moving && p.stam > 3 && !p.sneak;
    let sp = p.sneak ? 1.45 : p.run ? 4.3 + p.skills.fitness * 0.12 : 2.5;
    if (hasTrait(p, 'veloz')) sp *= 1.12; if (hasTrait(p, 'lento')) sp *= 0.88;
    if (load > 1) sp *= Math.max(0.45, 1.6 - load * 0.6);
    if (p.hp < 40) sp *= 0.85; if (p.energy < 15) sp *= 0.85; if (p.grab > 0) sp *= 0.45;
    if (p.wounds.some((w) => !w.band && w.kind !== 'scratch')) sp *= 0.9;
    p.stam = clamp(p.stam + (p.run ? -dt * (14 - p.skills.fitness * 1.5) : dt * (p.moving ? 6 : 11)), 0, 100);
    if (p.moving) {
      const k = Math.min(1, mag);
      const vx = (mx / mag) * sp * k * dt, vy = (my / mag) * sp * k * dt;
      this.moveCircle(p, vx, vy, 0.28, false);
      if (this.input.aim === null) p.dir = Math.atan2(my, mx);
      const nr = p.sneak ? 0 : p.run ? 7 : hasTrait(p, 'barulhento') ? 4 : 2.5;
      if (nr && Math.random() < dt * 3) this.noise(p.x, p.y, nr * (1 - p.skills.stealth * 0.1));
    }
    if (this.input.aim !== null) p.dir = this.input.aim;
  }
  moveCircle(o: { x: number; y: number }, vx: number, vy: number, r: number, zombie: boolean) {
    const tryAxis = (dx: number, dy: number) => {
      const nx = o.x + dx, ny = o.y + dy;
      for (const [ox, oy] of [[-r, -r], [r, -r], [-r, r], [r, r], [0, -r], [0, r], [-r, 0], [r, 0]]) if (blocked(this.m, Math.floor(nx + ox), Math.floor(ny + oy), zombie)) return false;
      o.x = nx; o.y = ny; return true;
    };
    if (!tryAxis(vx, vy)) { tryAxis(vx, 0); tryAxis(0, vy); }
  }
  killPlayer(p: Player) {
    if (!p.cause) {
      const recent = p.lastHurt && this.time - p.lastHurt.t < 6;
      p.cause = p.zinf >= 39 ? 'A infecção da mordida venceu' : recent ? (p.lastHurt!.by === 'humano' ? 'Morto por sobreviventes' : 'Devorado pelos zumbis') : p.wounds.some((w) => !w.band) ? 'Sangrou até a morte' : p.water <= 0 ? 'Morreu de sede' : p.food <= 0 ? 'Morreu de fome' : (p.cold ?? 0) > 78 ? 'Hipotermia' : p.wounds.some((w) => w.inf) ? 'Ferida infeccionada' : p.sick > 40 ? 'Doença' : 'Ferimentos';
    }
    p.dead = true; p.hp = 0; p.sleeping = false;
    this.say(`${p.name} morreu. Dias sobrevividos: ${Math.max(1, Math.floor((this.time - p.born) / 1440) + 1)}.`, '#ef4444');
    this.blood(p.x, p.y, 0.9);
    // os itens ficam no chão; e o corpo se levanta…
    const pile: Pile = { id: `p${p.id}${Math.floor(this.time)}`, x: p.x, y: p.y, items: p.inv.map((i) => ({ ...i })) };
    this.setPile(pile);
    p.inv = []; p.hand = -1; p.bag = -1; p.wear = [];
    if (this.role !== 'guest') { const z = this.spawnZ(p.x + 0.3, p.y, 'runner'); if (z) z.seed = 777; }
  }

  /* ── ataque ── */
  attack() {
    const p = this.P; if (!p || p.dead || p.cd > 0 || p.action || p.sleeping) return;
    const it = p.hand >= 0 ? p.inv[p.hand] : null; const def = it ? ITEMS[it.d] : null;
    if (def?.cat === 'gun') return this.shoot(p, it!, def);
    if (def?.id === 'molotov' || def?.id === 'pedra') return this.throwItem(p, p.hand);
    const melee = def?.cat === 'melee' ? def : null;
    const stamCost = melee?.stam ?? 5;
    const tired = p.stam < 10;
    p.cd = (melee?.cd ?? 0.55) * (tired ? 1.6 : 1); p.swing = 0.25; p.stam = Math.max(0, p.stam - stamCost);
    const range = (melee?.range ?? 0.8) + 0.45;
    let dmg = (melee?.dmg ?? 9) * (1 + p.skills.melee * 0.09) * (hasTrait(p, 'forte') ? 1.3 : 1) * (hasTrait(p, 'fraco') ? 0.75 : 1) * (tired ? 0.6 : 1);
    const crowd = [...this.zeds.values()].filter((z) => Math.hypot(z.x - p.x, z.y - p.y) < 4).length;
    if (hasTrait(p, 'medroso') && crowd > 2) dmg *= 0.75;
    this.noise(p.x, p.y, melee?.noise ?? 3);
    this.sound(melee ? 'swing' : 'shove', p.x, p.y);
    // alvos no arco à frente (só os 2 mais próximos com arma, 1 com soco)
    const hits = [...this.zeds.values()].filter((z) => { const d = Math.hypot(z.x - p.x, z.y - p.y); if (d > range + (z.type === 'bloated' ? 0.2 : 0)) return false; return Math.abs(ang(Math.atan2(z.y - p.y, z.x - p.x) - p.dir)) < 1.0; })
      .sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y)).slice(0, melee?.twoHand ? 2 : 1);
    for (const z of hits) {
      const crit = Math.random() < 0.08 + p.skills.melee * 0.03;
      const d = dmg * (crit ? 2.6 : 1) * (0.85 + Math.random() * 0.3) * (1 - ZTYPES[z.type].armor * (crit ? 0.3 : 1));
      const kb = (melee ? ((melee.w ?? 1) > 1.4 ? 0.6 : 0.4) : 0.6) * (crit ? 1.5 : 1);
      const kx = Math.cos(p.dir) * kb, ky = Math.sin(p.dir) * kb;
      const down = !melee ? (Math.random() < 0.3 ? 1.6 : 0) : (melee.w ?? 1) > 1.4 && Math.random() < 0.35 ? 1.5 : 0;
      this.hitZ(z, d, kx, ky, crit ? 0.8 : 0.5, down);
      if (crit) this.say('Golpe certeiro na cabeça!', '#fca5a5');
      const sharp = melee && /faca|facao|katana|machado/.test(melee.id);
      this.fx.push({ k: 'blood', x: z.x, y: z.y, h: crit ? 1.55 : 1.25, dx: Math.cos(p.dir), dy: Math.sin(p.dir), n: (sharp ? 18 : 10) * (crit ? 2 : 1) + (z.hp <= 0 ? 14 : 0) });
      if (z.type === 'armored' && !crit) this.fx.push({ k: 'spark', x: z.x, y: z.y, h: 1.6, dx: Math.cos(p.dir), dy: Math.sin(p.dir), n: 8 });
      this.hitStop = Math.max(this.hitStop, crit || z.hp <= 0 ? 0.11 : melee ? 0.06 : 0.035); this.shakeReq = Math.max(this.shakeReq, crit ? 0.5 : melee ? 0.25 : 0.12);
      this.blood(z.x + kx, z.y + ky, 0.25 + Math.random() * 0.2);
      this.sound(melee ? 'hit' : 'shove', z.x, z.y);
    }
    if (!hits.length) {
      const nh = [...this.npcs.values()].filter((n) => !n.dead && n.fac !== 'grupo' && Math.hypot(n.x - p.x, n.y - p.y) < range && Math.abs(ang(Math.atan2(n.y - p.y, n.x - p.x) - p.dir)) < 0.9).sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0];
      if (nh) { this.hurtNpc(nh, dmg * (0.85 + Math.random() * 0.3), true); this.sound('hit', nh.x, nh.y); }
    }
    if (hits.length && melee && it) { it.dur = (it.dur ?? melee.dur ?? 50) - 1; if ((it.dur ?? 0) <= 0) { this.say(`${melee.name} quebrou!`, '#f97316'); this.takeFromInv(p, p.hand); } }
    if (hits.length) this.gainXp(p, 'melee', 1);
  }
  shoot(p: Player, it: Item, def: (typeof ITEMS)[string]) {
    if (!it.ammo) { this.say('Sem munição. Recarregue (R).'); this.sound('click', p.x, p.y); p.cd = 0.3; return; }
    it.ammo -= 1; p.cd = def.cd ?? 0.5; p.shot = 0.08;
    this.noise(p.x, p.y, def.noise ?? 40); this.sound(def.id === 'espingarda' || def.id === 'cano_serrado' ? 'shotgun' : def.id === 'rifle' || def.id === 'fuzil' ? 'rifle' : 'gun', p.x, p.y);
    // mira assistida: puxa para o zumbi mais próximo do centro da mira
    let dir = p.dir; let best = 0.28;
    for (const z of [...this.zeds.values(), ...[...this.npcs.values()].filter((n) => !n.dead && n.fac === 'hostil')]) { const d = Math.hypot(z.x - p.x, z.y - p.y); if (d > (def.range ?? 12)) continue; const a = Math.abs(ang(Math.atan2(z.y - p.y, z.x - p.x) - p.dir)); if (a < best && this.los(p.x, p.y, z.x, z.y)) { best = a; dir = Math.atan2(z.y - p.y, z.x - p.x); } }
    const pellets = def.pellets ?? 1;
    const skill = p.skills.guns;
    for (let k = 0; k < pellets; k++) {
      const spread = (def.spread ?? 0.05) * (1.4 - skill * 0.15) * (p.moving ? 1.5 : 1);
      const a = dir + (Math.random() - 0.5) * spread * 2;
      const nh = this.rayNpc(p.x, p.y, a, def.range ?? 12);
      const hit = this.ray(p.x, p.y, a, def.range ?? 12);
      if (nh && (!hit || Math.hypot(nh.x - p.x, nh.y - p.y) < Math.hypot(hit.x - p.x, hit.y - p.y))) { this.hurtNpc(nh, (def.dmg ?? 40) * 0.8, true); continue; }
      if (hit) {
        const crit = Math.random() < 0.12 + skill * 0.05;
        const d = (def.dmg ?? 40) * (crit ? 2.5 : 1) * (1 - ZTYPES[hit.type].armor * 0.3);
        const kb = pellets > 1 ? 0.18 : (def.dmg ?? 40) > 60 ? 0.5 : 0.28;
        this.hitZ(hit, d, Math.cos(a) * kb, Math.sin(a) * kb, crit ? 0.6 : 0.3, pellets > 1 && Math.hypot(hit.x - p.x, hit.y - p.y) < 3 && Math.random() < 0.25 ? 1.2 : 0);
        this.fx.push({ k: 'blood', x: hit.x, y: hit.y, h: crit ? 1.6 : 1.1 + Math.random() * 0.4, dx: Math.cos(a), dy: Math.sin(a), n: crit ? 22 : pellets > 1 ? 5 : 10 });
        if (crit || hit.hp <= 0) this.hitStop = Math.max(this.hitStop, 0.05);
        this.blood(hit.x + Math.cos(a) * 0.4, hit.y + Math.sin(a) * 0.4, 0.3);
      }
    }
    this.gainXp(p, 'guns', 1);
  }
  ray(x: number, y: number, a: number, range: number): Zed | null {
    const cs = Math.cos(a), sn = Math.sin(a);
    for (let d = 0.4; d < range; d += 0.15) {
      const px = x + cs * d, py = y + sn * d;
      if (opaque(this.m, Math.floor(px), Math.floor(py))) return null;
      for (const z of this.zeds.values()) if (Math.abs(z.x - px) < 0.45 && Math.abs(z.y - py) < 0.45 && Math.hypot(z.x - px, z.y - py) < (z.type === 'crawler' ? 0.3 : 0.38)) return z;
    }
    return null;
  }
  rayNpc(x: number, y: number, a: number, range: number): Npc | null {
    const cs = Math.cos(a), sn = Math.sin(a);
    for (let d = 0.4; d < range; d += 0.15) {
      const px = x + cs * d, py = y + sn * d;
      if (opaque(this.m, Math.floor(px), Math.floor(py))) return null;
      for (const n of this.npcs.values()) if (!n.dead && n.fac !== 'grupo' && Math.hypot(n.x - px, n.y - py) < 0.4) return n;
    }
    return null;
  }
  los(x0: number, y0: number, x1: number, y1: number) {
    const d = Math.hypot(x1 - x0, y1 - y0); const n = Math.ceil(d / 0.4);
    for (let k = 1; k < n; k++) { const t = k / n; if (opaque(this.m, Math.floor(x0 + (x1 - x0) * t), Math.floor(y0 + (y1 - y0) * t))) return false; }
    return true;
  }
  reload() {
    const p = this.P; if (!p || p.hand < 0) return;
    const it = p.inv[p.hand]; const def = ITEMS[it.d]; if (def.cat !== 'gun' || !def.ammo) return;
    const have = this.count(p, def.ammo); const need = (def.mag ?? 6) - (it.ammo ?? 0);
    if (!have) { this.say(`Sem ${ITEMS[def.ammo].name}.`); return; }
    if (need <= 0) return;
    p.action = { name: 'Recarregando…', t: 0, total: 1.6 - p.skills.guns * 0.15, key: 'reload' };
  }
  throwItem(p: Player, k: number) {
    const it = p.inv[k]; if (!it) return;
    const d = 6, x = p.x + Math.cos(p.dir) * d, y = p.y + Math.sin(p.dir) * d;
    let tx = p.x, ty = p.y;
    for (let s = 0.5; s <= d; s += 0.25) { const nx = p.x + Math.cos(p.dir) * s, ny = p.y + Math.sin(p.dir) * s; if (opaque(this.m, Math.floor(nx), Math.floor(ny)) || blocked(this.m, Math.floor(nx), Math.floor(ny), true)) break; tx = nx; ty = ny; }
    void x; void y;
    this.takeFromInv(p, k); p.cd = 0.8;
    if (it.d === 'molotov') {
      const f: Fire = { id: `f${Date.now().toString(36)}`, x: tx, y: ty, r: 2.2, until: this.time + 25 };
      this.fires.set(f.id, f); this.emit({ t: 'fire', f }); this.sound('glass', tx, ty); this.sound('fire', tx, ty); this.noise(tx, ty, 25);
    } else { this.sound('glass', tx, ty); this.noise(tx, ty, 22); this.say('A garrafa se espatifa longe. Os zumbis vão atrás do barulho.'); }
  }
  hitZ(z: Zed, dmg: number, kx: number, ky: number, stun: number, down: number, fire = false) {
    if (this.role === 'guest') {
      // aplica localmente (resposta imediata) e avisa o anfitrião, que decide
      z.hp -= dmg; z.x += kx; z.y += ky; z.stun = stun; if (down) z.down = down;
      this.emit({ t: 'hit', z: z.id, dmg, kx, ky, stun, down, fire });
      if (z.hp <= 0) { this.P.kills++; this.kills++; }
      return;
    }
    const killed = this.damageZ(z, dmg, kx, ky, stun, down, fire);
    if (killed) { this.P.kills++; this.kills++; }
  }
  damageZ(z: Zed, dmg: number, kx: number, ky: number, stun: number, down: number, fire?: boolean) {
    z.hp -= dmg; this.moveCircle(z, kx, ky, 0.25, true); z.stun = Math.max(z.stun, stun); if (down) z.down = Math.max(z.down, down);
    if (fire) z.burn = 8;
    if (z.st === 'idle' || z.st === 'wander') { z.st = 'invest'; z.tx = z.x - kx * 6; z.ty = z.y - ky * 6; }
    if (z.hp <= 0) {
      this.zeds.delete(z.id);
      const loot = rollLoot(z.type === 'armored' ? 'corpo_policia' : 'corpo', z.seed + z.id);
      const pile: Pile = { id: `z${z.id}`, x: z.x, y: z.y, items: loot, corpse: { look: z.seed, type: z.type, dir: z.dir } };
      this.piles.set(pile.id, pile);
      this.blood(z.x, z.y, z.type === 'bloated' ? 1.1 : 0.55, false);
      this.emit({ t: 'zdie', z: z.id, pile });
      this.sound('die', z.x, z.y);
      // corpos demais pesam: remove os mais antigos
      const corpses = [...this.piles.values()].filter((q) => q.corpse && !q.items.length);
      if (corpses.length > 260) for (const c of corpses.slice(0, 40)) this.piles.delete(c.id);
      return true;
    }
    return false;
  }

  /* ── alvos genéricos (zumbis, jogadores e pessoas) ── */
  targetPos(key: string): { x: number; y: number; dead: boolean } | null {
    if (key.startsWith('z:')) { const z = this.zeds.get(Number(key.slice(2))); return z ? { x: z.x, y: z.y, dead: z.hp <= 0 } : null; }
    if (key.startsWith('n:')) { const n = this.npcs.get(key.slice(2)); return n ? { x: n.x, y: n.y, dead: n.dead } : null; }
    const p = this.players.get(key.startsWith('p:') ? key.slice(2) : key); return p ? { x: p.x, y: p.y, dead: p.dead } : null;
  }
  hitTarget(key: string, dmg: number, by: Npc) {
    if (key.startsWith('z:')) { const z = this.zeds.get(Number(key.slice(2))); if (z) { this.damageZ(z, dmg, Math.cos(by.dir) * 0.25, Math.sin(by.dir) * 0.25, 0.3, 0); this.blood(z.x, z.y, 0.25); this.sound('hit', z.x, z.y); } return; }
    if (key.startsWith('n:')) { const n = this.npcs.get(key.slice(2)); if (n) this.hurtNpc(n, dmg, false); return; }
    const pid = key.startsWith('p:') ? key.slice(2) : key; const p = this.players.get(pid); if (!p) return;
    if (pid === this.me) this.hurt(p, dmg, Math.random() < 0.4 ? 'cut' : null, by.x, by.y, true); else this.emit({ t: 'patk', pid, dmg });
  }
  hurtNpc(n: Npc, dmg: number, byPlayer: boolean) {
    if (n.dead) return;
    if (this.role === 'guest' && byPlayer) { n.hp -= dmg; this.emit({ t: 'nhit', id: n.id, dmg }); this.blood(n.x, n.y, 0.25, false); return; }
    n.hp -= dmg; this.blood(n.x, n.y, 0.25); this.sound('hurt', n.x, n.y);
    if (byPlayer && n.fac === 'neutro' && !n.stay) { n.fac = 'hostil'; n.trust = 0; this.say(`${n.name} agora é seu inimigo.`, '#f97316'); this.emit({ t: 'npc', n }); }
    if (byPlayer && n.fac === 'grupo') { n.trust -= 15; this.say(`Cuidado! Você acertou ${n.name}.`, '#f97316'); }
    if (n.hp <= 0) killNpc(this, n, false);
  }
  /* ── construção ── */
  build(id: string, x: number, y: number) {
    const p = this.P; const def = BUILDS.find((b) => b.id === id); if (!p || !def) return;
    const why = buildWhy(this, p, def); if (why) return this.say(why);
    if (!canPlace(this, x, y)) return this.say('Não dá para construir aí.');
    p.action = { name: `Construindo ${def.name.toLowerCase()}…`, t: 0, total: def.time - p.skills.carp * 0.3, key: `build:${id}:${x},${y}` };
    this.noise(p.x, p.y, 10);
  }
  unbuild(i: number) { const p = this.P; p.action = { name: 'Desmontando…', t: 0, total: 3, key: `unbuild:${i}` }; this.noise(p.x, p.y, 8); }
  openObj(id: number) {
    this.tutFlags.opened++;
    const home = this.m.buildings.find((b) => b.name === 'Sua casa'); const o = this.m.objs[id];
    if (home && o && o.x >= home.x && o.y >= home.y && o.x < home.x + home.w && o.y < home.y + home.h && !this.story.flags.lootHome) { this.story.flags.lootHome = 1; this.emit({ t: 'story', s: this.story }); }
  }
  harvest(id: number) {
    const o = this.m.objs[id]; const p = this.P; if (!o || o.type !== 'horta') return;
    if ((o.grow ?? 0) <= 0) { if (!this.count(p, 'sementes')) return this.say('Precisa de sementes para plantar.'); this.consume(p, 'sementes', 1); o.grow = this.time; this.dirty.add(Math.floor(o.y / 16) * 100 + Math.floor(o.x / 16)); this.mapRev++; return this.say('Sementes plantadas. Volte em um dia.'); }
    if (this.time - (o.grow ?? 0) < 1440) return this.say(`Ainda não está pronto (${Math.ceil((1440 - (this.time - (o.grow ?? 0))) / 60)}h).`);
    this.addToInv(p, { d: 'milho', q: 3, born: this.time }); this.addToInv(p, { d: 'maca', q: 2, born: this.time }); o.grow = 0; this.mapRev++; this.dirty.add(Math.floor(o.y / 16) * 100 + Math.floor(o.x / 16));
    this.gainXp(p, 'cook', 2); this.say('Colheita: 3 milhos e 2 maçãs. Plante de novo com sementes.');
  }

  /* ── ferimentos no jogador ── */
  hurt(p: Player, dmg: number, wound: WoundKind | null, zx: number, zy: number, human = false) {
    if (p.dead) return;
    const armor = armorOf(p);
    if (p.sleeping) { p.sleeping = false; this.say('Você acordou com um zumbi em cima de você!', '#ef4444'); }
    p.hp -= dmg * (1 - armor * 0.6);
    p.grab = 0.6; p.lastHurt = { by: human ? 'humano' : 'zumbi', t: this.time };
    if (p.id === this.me) { this.shakeReq = Math.max(this.shakeReq, 0.55); const a = Math.atan2(p.y - zy, p.x - zx); this.fx.push({ k: 'blood', x: p.x, y: p.y, h: 1.3, dx: Math.cos(a), dy: Math.sin(a), n: wound ? 9 : 4 }); }
    this.sound('hurt', p.x, p.y);
    this.blood(p.x, p.y, 0.2);
    if (wound) {
      let w = wound;
      if (Math.random() < armor) w = 'scratch';
      if (hasTrait(p, 'resistente') && w !== 'bite' && Math.random() < 0.35) return;
      p.wounds.push({ kind: w, heal: w === 'scratch' ? 10 : w === 'cut' ? 24 : 999, band: false, dirty: 0, clean: false, inf: false });
      const chance = w === 'bite' ? 1 : w === 'cut' ? 0.22 : 0.06;
      if (!p.zinf && !human && Math.random() < chance) p.zinf = 0.01;
      if (w === 'bite' && !human) this.sound('bite', p.x, p.y);
      this.say(human ? (w === 'cut' ? 'Você foi ferido!' : 'Você levou um golpe.') : w === 'bite' ? 'Você foi MORDIDO.' : w === 'cut' ? 'Você levou um corte profundo.' : 'Você levou um arranhão.', w === 'bite' ? '#ef4444' : '#f97316');
    }
    void zx; void zy;
  }

  /* ── zumbis (anfitrião) ── */
  updateZeds(dt: number) {
    const alive = [...this.players.values()].filter((p) => !p.dead);
    const light = lightLevel(this.time); const W0 = this.weather();
    for (const p of alive) this.ensureFlow(p);
    const people = [...this.npcs.values()].filter((n) => !n.dead);
    // grade espacial para separar zumbis
    const grid = new Map<number, Zed[]>();
    for (const z of this.zeds.values()) { const k = Math.floor(z.x / 2) * 1000 + Math.floor(z.y / 2); const a = grid.get(k); if (a) a.push(z); else grid.set(k, [z]); }
    for (const z of this.zeds.values()) {
      const T0 = ZTYPES[z.type];
      // distância ao jogador mais próximo
      let near: Player | null = null, nd = 1e9;
      for (const p of alive) { const d = Math.hypot(p.x - z.x, p.y - z.y); if (d < nd) { nd = d; near = p; } }
      for (const n of people) { const d = Math.hypot(n.x - z.x, n.y - z.y); if (d < nd) nd = d; }
      if (nd > 55) { z.think -= dt; if (z.think < 0) { z.think = 3 + Math.random() * 4; if (Math.random() < 0.3) { z.st = 'wander'; z.tx = z.x + (Math.random() - 0.5) * 10; z.ty = z.y + (Math.random() - 0.5) * 10; } } if (z.st === 'wander') this.stepZ(z, z.tx, z.ty, 0.3 * dt); continue; }
      if (z.burn > 0) { z.burn -= dt; z.hp -= dt * 14; if (z.hp <= 0) { this.damageZ(z, 1, 0, 0, 0, 0); continue; } }
      if (z.stun > 0) { z.stun -= dt; continue; }
      if (z.down > 0) { z.down -= dt; continue; }
      z.atk = Math.max(0, z.atk - dt);
      // percepção
      z.think -= dt;
      if (z.think <= 0) {
        z.think = 0.25 + Math.random() * 0.25;
        let seen: Player | null = null; let seenD = 1e9;
        for (const p of [...alive].sort((a, b) => Math.hypot(a.x - z.x, a.y - z.y) - Math.hypot(b.x - z.x, b.y - z.y))) {
          const d = Math.hypot(p.x - z.x, p.y - z.y);
          let sight = (light > 0.5 ? 13 : p.flash ? 11 : 5.5) * T0.sight * (1 - W0.fog * 0.45 - W0.rain * 0.15);
          if (p.sneak) sight *= 0.55; sight *= 1 - p.skills.stealth * 0.08;
          const inCone = Math.abs(ang(Math.atan2(p.y - z.y, p.x - z.x) - z.dir)) < 1.25 || z.st === 'chase';
          if ((d < sight && inCone) || d < 2.2) { if (d < seenD && this.los(z.x, z.y, p.x, p.y)) { seen = p; seenD = d; break; } }
        }
        let seenN: Npc | null = null;
        if (!seen) for (const n of people) { const d = Math.hypot(n.x - z.x, n.y - z.y); const sight = (light > 0.5 ? 12 : 5) * T0.sight; if ((d < sight || d < 2) && this.los(z.x, z.y, n.x, n.y)) { seenN = n; break; } }
        if (seen) { if (z.st !== 'chase') { const scream = Math.random() < 0.45; this.sound(scream ? 'zscream' : 'groan', z.x, z.y, 0.8); if (scream) for (const o of this.zeds.values()) if (o !== z && (o.st === 'idle' || o.st === 'wander') && Math.hypot(o.x - z.x, o.y - z.y) < 10) { o.st = 'invest'; o.tx = seen.x; o.ty = seen.y; } } z.st = 'chase'; z.target = seen.id; z.tx = seen.x; z.ty = seen.y; z.last = 6; }
        else if (seenN) { z.st = 'chase'; z.target = `n:${seenN.id}`; z.tx = seenN.x; z.ty = seenN.y; z.last = 6; }
        else if (z.st === 'chase') { z.last -= 0.4; if (z.last <= 0) { z.st = 'invest'; } }
        for (const n of this.noises) { const d = Math.hypot(n.x - z.x, n.y - z.y); if (d < n.r && z.st !== 'chase') { z.st = 'invest'; z.tx = n.x + (Math.random() - 0.5) * 2; z.ty = n.y + (Math.random() - 0.5) * 2; } }
        if (z.st === 'idle' && Math.random() < 0.08) { z.st = 'wander'; z.tx = z.x + (Math.random() - 0.5) * 8; z.ty = z.y + (Math.random() - 0.5) * 8; }
        if (Math.random() < 0.01) this.sound('groan', z.x, z.y, 0.5);
      }
      const oi = this.m.objAt[idx(Math.floor(z.x), Math.floor(z.y))]; const spike = oi >= 0 && this.m.objs[oi].type === 'estacas';
      if (spike) { z.hp -= dt * 12; if (z.hp <= 0) { this.damageZ(z, 1, 0, 0, 0, 0); continue; } }
      const sp = T0.speed * (z.type === 'walker' ? 0.82 + ((z.seed * 7919) % 37) / 37 * 0.34 : 1) * (z.type === 'runner' && light < 0.5 ? 1.15 : 1) * (z.burn > 0 ? 1.3 : 1) * (spike ? 0.4 : 1);
      if (z.st === 'chase' && z.target?.startsWith('n:')) {
        const n = this.npcs.get(z.target.slice(2));
        if (!n || n.dead) { z.st = 'idle'; z.target = null; continue; }
        const d = Math.hypot(n.x - z.x, n.y - z.y);
        if (d < 0.8) { z.dir = Math.atan2(n.y - z.y, n.x - z.x); if (z.atk <= 0) { z.atk = 1.3 + Math.random() * 0.5; if (Math.random() < 0.55) { this.hurtNpc(n, (5 + Math.random() * 6) * T0.dmg, false); if (Math.random() < 0.12 && !n.zinf) { n.zinf = 0.01; this.say(`${n.name} foi mordido!`, '#ef4444'); } } } continue; }
        this.stepZ(z, n.x, n.y, sp * dt);
      } else if (z.st === 'chase' && z.target) {
        const p = this.players.get(z.target);
        if (!p || p.dead) { z.st = 'idle'; z.target = null; continue; }
        const d = Math.hypot(p.x - z.x, p.y - z.y);
        z.tx = p.x; z.ty = p.y;
        if (d < 0.78) {
          z.dir = Math.atan2(p.y - z.y, p.x - z.x);
          if (z.atk <= 0) {
            z.atk = 1.25 + Math.random() * 0.5;
            if (p.drive !== undefined && p.drive !== null) { const v = this.vehicles.get(p.drive); if (v) { v.hp = Math.max(0, v.hp - 1.5); this.sound('bang', v.x, v.y, 0.7); } continue; }
            const hitChance = p.sleeping ? 1 : 0.62 - (p.stam > 50 ? 0.05 : 0);
            if (Math.random() < hitChance) {
              const r = Math.random(); const wound: WoundKind | null = r < 0.42 ? 'scratch' : r < 0.62 ? 'cut' : r < 0.74 ? 'bite' : null;
              const dmg = (4 + Math.random() * 6) * T0.dmg;
              if (p.id === this.me) this.hurt(p, dmg, wound, z.x, z.y);
              else this.emit({ t: 'zatk', pid: p.id, dmg, wound, zx: z.x, zy: z.y });
            }
          }
          continue;
        }
        this.followFlow(z, p, sp * dt);
      } else if (z.st === 'invest' || z.st === 'wander') {
        const d = Math.hypot(z.tx - z.x, z.ty - z.y);
        if (d < 0.6) { z.st = 'idle'; continue; }
        this.stepZ(z, z.tx, z.ty, (z.st === 'wander' ? 0.35 : sp * 0.85) * dt);
      }
      // separação
      const k = Math.floor(z.x / 2) * 1000 + Math.floor(z.y / 2);
      for (const dk of [0, 1, -1, 1000, -1000]) for (const o of grid.get(k + dk) ?? []) {
        if (o === z) continue; const dx = z.x - o.x, dy = z.y - o.y; const d = Math.hypot(dx, dy);
        if (d > 0 && d < 0.55) { const push = (0.55 - d) * 0.5; this.moveCircle(z, (dx / d) * push, (dy / d) * push, 0.25, true); }
      }
    }
  }
  stepZ(z: Zed, tx: number, ty: number, step: number) {
    const a = Math.atan2(ty - z.y, tx - z.x);
    z.dir = a + Math.sin(performance.now() / 600 + z.seed) * 0.15;
    const nx = z.x + Math.cos(a) * step, ny = z.y + Math.sin(a) * step;
    const tile = idx(Math.floor(nx), Math.floor(ny));
    if (this.obstacle(z, tile, step)) return;
    const bx = z.x, by = z.y;
    this.moveCircle(z, Math.cos(a) * step, Math.sin(a) * step, 0.25, true);
    if (Math.abs(z.x - bx) + Math.abs(z.y - by) < step * 0.2 && z.st !== 'chase') { z.st = 'idle'; }
  }
  /** Porta fechada ou janela no caminho: bater até quebrar (ou pular a janela quebrada). */
  obstacle(z: Zed, i: number, step: number) {
    const t = this.m.tiles[i];
    if (t === T.WOODWALL) {
      const hp = (this.wallHp.get(i) ?? 220) - step * 5 * (z.type === 'bloated' ? 2 : 1); this.wallHp.set(i, hp);
      if (Math.random() < 0.05) this.sound('bang', i % MW, Math.floor(i / MW));
      if (hp <= 0) { this.sound('woodbreak', i % MW, Math.floor(i / MW)); removeBuild(this, i); this.emit({ t: 'unbuild', i }); this.say('Um muro de tábuas caiu!', '#f97316'); }
      return true;
    }
    if (t === T.DOOR) {
      const d = this.m.doors.get(i); if (!d || d.open) return false;
      z.st = z.st === 'chase' ? 'chase' : 'bang';
      if (Math.random() < 0.05) { this.sound('bang', i % MW, Math.floor(i / MW)); this.noise(i % MW, Math.floor(i / MW), 10); }
      const dmg = step * 6 * (z.type === 'bloated' ? 2 : 1);
      if (d.bar > 0) { d.bhp = (d.bhp ?? 50) - dmg; if (d.bhp <= 0) { d.bar -= 1; d.bhp = 50; this.sound('woodbreak', i % MW, Math.floor(i / MW)); this.setDoor(i, { ...d }); } }
      else { d.hp -= dmg; if (d.hp <= 0) { this.sound('woodbreak', i % MW, Math.floor(i / MW)); this.setDoor(i, { ...d, hp: 0, open: true, broken: true, locked: false }); } }
      return true;
    }
    if (t === T.WINDOW) {
      const w = this.m.wins.get(i); if (!w) return false;
      if (w.bar > 0) { w.bhp = (w.bhp ?? 50) - step * 6; if (Math.random() < 0.04) this.sound('bang', i % MW, Math.floor(i / MW)); if (w.bhp <= 0) { w.bar -= 1; w.bhp = 50; this.sound('woodbreak', i % MW, Math.floor(i / MW)); this.setWin(i, { ...w }); } return true; }
      if (!w.broken) { w.hp -= step * 8; if (w.hp <= 0) { this.sound('glass', i % MW, Math.floor(i / MW)); this.noise(i % MW, Math.floor(i / MW), 14); this.setWin(i, { ...w, broken: true, hp: 0 }); } return true; }
    }
    return false;
  }
  ensureFlow(p: Player) {
    const px = Math.floor(p.x), py = Math.floor(p.y);
    const f = this.flow.get(p.id);
    if (f && f.px === px && f.py === py && performance.now() - f.at < 1500) return;
    const R = 40, S = R * 2 + 1, ox = px - R, oy = py - R;
    const d = f && f.d.length === S * S ? f.d : new Int16Array(S * S);
    d.fill(-1);
    const q = new Int32Array(S * S); let qh = 0, qt = 0;
    const put = (x: number, y: number, v: number) => { const i = (y - oy) * S + (x - ox); d[i] = v; q[qt++] = i; };
    put(px, py, 0);
    while (qh < qt) {
      const i = q[qh++]; const x = ox + (i % S), y = oy + Math.floor(i / S); const v = d[i];
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + a, ny = y + b; if (nx < ox || ny < oy || nx >= ox + S || ny >= oy + S || !inb(nx, ny)) continue;
        const j = (ny - oy) * S + (nx - ox); if (d[j] >= 0) continue;
        const t = this.m.tiles[idx(nx, ny)];
        const passable = t === T.DOOR || t === T.WINDOW || t === T.WOODWALL || !blocked(this.m, nx, ny, true);
        if (!passable) continue;
        put(nx, ny, v + 1);
      }
    }
    this.flow.set(p.id, { ox, oy, d, at: performance.now(), px, py });
  }
  followFlow(z: Zed, p: Player, step: number) {
    const f = this.flow.get(p.id);
    const direct = () => this.stepZ(z, p.x, p.y, step);
    if (!f || this.los(z.x, z.y, p.x, p.y) && Math.hypot(p.x - z.x, p.y - z.y) < 6) return direct();
    const S = 81; const zx = Math.floor(z.x) - f.ox, zy = Math.floor(z.y) - f.oy;
    if (zx < 0 || zy < 0 || zx >= S || zy >= S) return direct();
    const cur = f.d[zy * S + zx]; if (cur < 0) return direct();
    let bx = 0, by = 0, bv = cur;
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = zx + a, ny = zy + b; if (nx < 0 || ny < 0 || nx >= S || ny >= S) continue; const v = f.d[ny * S + nx]; if (v >= 0 && v < bv) { bv = v; bx = a; by = b; } }
    if (bv === cur) return direct();
    this.stepZ(z, Math.floor(z.x) + bx + 0.5, Math.floor(z.y) + by + 0.5, step);
  }

  /* ── diretor: repovoar, helicóptero, sincronizar tempo ── */
  syncAcc = 0;
  director(dt: number) {
    this.syncAcc += dt; if (this.syncAcc > 5 && this.role === 'host') { this.syncAcc = 0; this.emit({ t: 'time', v: this.time }); }
    const hour = Math.floor(this.time / 60);
    if (hour !== this.lastHour) {
      this.lastHour = hour;
      const day = dayOf(this.time);
      const target = 520 + day * 25;
      const alive = [...this.players.values()].filter((p) => !p.dead);
      // diretor invisível: dá trégua a quem está mal e aperta quem está indo bem demais
      const weak = alive.length > 0 && alive.every((p) => p.hp < 35 || p.zinf > 20);
      const kills = alive.reduce((a, p) => a + p.kills, 0); this.recentKills.push(kills); if (this.recentKills.length > 24) this.recentKills.shift();
      const strong = alive.some((p) => p.hp > 80 && p.food > 50 && p.water > 50) && kills - (this.recentKills[0] ?? kills) > 25;
      if (strong && Math.random() < 0.12 && this.role !== 'guest') { const p0 = alive[Math.floor(Math.random() * alive.length)]; const n = this.hordeAt(p0.x, p0.y, 7 + day, 26, 34); if (n) this.say('Gemidos em coro ao longe… um grupo grande vem na sua direção.', '#f97316'); }
      // cerco noturno à base (a partir do 3º dia, de madrugada)
      const hh = hour % 24;
      if (day >= 3 && hh >= 1 && hh <= 3 && this.siegeDay !== day && !weak && this.role !== 'guest') {
        const base = this.baseCenter();
        if (base && Math.random() < 0.55) { this.siegeDay = day; const n = this.hordeAt(base.x, base.y, Math.min(42, 10 + day * 2), 30, 40); if (n) { this.sound('zscream', base.x, base.y, 1); this.say('🧟 Uma horda está cercando a sua base! Segure as barricadas até o amanhecer.', '#ef4444'); } }
      }
      if (hh === 7 && this.siegeDay === day) { this.siegeDay = -2; this.say('O sol nasceu e a horda se dispersou. Confira as barricadas e conserte o que quebrou.', '#86efac'); }
      if (this.zeds.size < target && !weak) {
        for (let k = 0; k < 12; k++) {
          const s = this.m.spawns[Math.floor(Math.random() * this.m.spawns.length)];
          if (alive.some((p) => Math.hypot(p.x - s.x, p.y - s.y) < 35)) continue;
          this.spawnZ(s.x + (Math.random() - 0.5) * 3, s.y + (Math.random() - 0.5) * 3, Math.random() < 0.1 ? 'runner' : Math.random() < 0.1 ? 'crawler' : 'walker');
        }
      }
      // alarme de carro disparando por perto: chama os mortos para lá
      if (Math.random() < 0.12) { const p0 = [...this.players.values()].find((q) => !q.dead); if (p0) { const cars = this.m.objs.filter((o) => o.type === 'carro' && Math.hypot(o.x - p0.x, o.y - p0.y) > 14 && Math.hypot(o.x - p0.x, o.y - p0.y) < 45); const car = cars[Math.floor(Math.random() * cars.length)]; if (car) { this.sound('alarm', car.x + 1, car.y + 0.5, 1); this.noise(car.x + 1, car.y + 0.5, 34); this.say('Um alarme de carro disparou por perto…', '#fbbf24'); } } }
      if (day >= 4 && Math.random() < 0.04 && [...this.npcs.values()].filter((n) => n.role === 'saqueador' && !n.dead).length < 6) raiders(this);
      // helicóptero entre o dia 2 e o 4
      if (!this.heliDone && day >= 2 && day <= 4 && Math.random() < 0.06 && this.story.ch < 5) {
        this.heliDone = true;
        const p = [...this.players.values()].find((q) => !q.dead) ?? this.P;
        const e: Ev = { t: 'heli', x0: -10, y0: p.y + (Math.random() - 0.5) * 30, x1: MW + 10, y1: p.y + (Math.random() - 0.5) * 30, at: this.time };
        this.heli = e as never; this.emit(e); this.say('Você ouve um helicóptero se aproximando…', '#fbbf24');
      }
    }
    if (this.heli) {
      const t = (this.time - this.heli.at) / 30; // 30 min de jogo para cruzar o mapa
      if (t > 1) this.heli = null;
      else { const x = this.heli.x0 + (this.heli.x1 - this.heli.x0) * t, y = this.heli.y0 + (this.heli.y1 - this.heli.y0) * t; if (Math.random() < dt * 2) this.noise(x, y, 34); }
    }
  }
  /** centro da base: estruturas construídas ou portas/janelas barricadas perto dos jogadores */
  baseCenter(): { x: number; y: number } | null {
    if (this.built.length >= 3) { const x = this.built.reduce((a, b) => a + b.x, 0) / this.built.length, y = this.built.reduce((a, b) => a + b.y, 0) / this.built.length; return { x: x + 0.5, y: y + 0.5 }; }
    for (const p of this.players.values()) { if (p.dead) continue; let n = 0; for (const [i, d] of this.m.doors) if (d.bar > 0 && Math.hypot(i % MW - p.x, Math.floor(i / MW) - p.y) < 10) n++; for (const [i, w] of this.m.wins) if (w.bar > 0 && Math.hypot(i % MW - p.x, Math.floor(i / MW) - p.y) < 10) n++; if (n >= 2) return { x: p.x, y: p.y }; }
    return null;
  }
  /** cria uma horda num anel em volta do alvo, já andando na direção dele */
  hordeAt(x: number, y: number, n: number, r0: number, r1: number) {
    let made = 0;
    for (let k = 0; k < n * 4 && made < n; k++) {
      const a = Math.random() * Math.PI * 2, d = r0 + Math.random() * (r1 - r0);
      const z = this.spawnZ(x + Math.cos(a) * d, y + Math.sin(a) * d, Math.random() < 0.15 ? 'runner' : Math.random() < 0.06 ? 'bloated' : 'walker');
      if (z) { z.st = 'invest'; z.tx = x + (Math.random() - 0.5) * 3; z.ty = y + (Math.random() - 0.5) * 3; made++; }
    }
    return made;
  }
  updateFires(dt: number) {
    for (const f of [...this.fires.values()]) {
      if (this.time > f.until) { this.fires.delete(f.id); continue; }
      if (f.camp) continue;
      if (this.role !== 'guest') for (const z of this.zeds.values()) if (Math.hypot(z.x - f.x, z.y - f.y) < f.r) { z.burn = 8; }
      const p = this.P; if (p && !p.dead && Math.hypot(p.x - f.x, p.y - f.y) < f.r) { p.hp -= dt * 9; if (Math.random() < dt) this.say('Você está queimando!', '#f97316'); }
    }
  }

  /* ── XP ── */
  gainXp(p: Player, sk: keyof Skills, n: number) {
    p.xp[sk] = (p.xp[sk] ?? 0) + n;
    const need = (p.skills[sk] + 1) * 30;
    if (p.xp[sk] >= need && p.skills[sk] < 10) { p.xp[sk] -= need; p.skills[sk] += 1; this.say(`Habilidade melhorou: ${SKILL_NAMES[sk]} nível ${p.skills[sk]}`, '#86efac'); }
  }

  /* ── interações ── */
  nearby(p: Player) {
    const fx = p.x + Math.cos(p.dir) * 0.8, fy = p.y + Math.sin(p.dir) * 0.8;
    const out: { kind: 'door' | 'win' | 'obj' | 'pile' | 'water' | 'npc' | 'wall'; i: number; d: number; label: string; id?: string }[] = [];
    for (let j = Math.floor(p.y) - 2; j <= Math.floor(p.y) + 2; j++) for (let i = Math.floor(p.x) - 2; i <= Math.floor(p.x) + 2; i++) {
      if (!inb(i, j)) continue;
      const k = idx(i, j), t = this.m.tiles[k];
      const d = Math.min(Math.hypot(i + 0.5 - fx, j + 0.5 - fy), Math.hypot(i + 0.5 - p.x, j + 0.5 - p.y) + 0.3);
      if (d > 1.5) continue;
      if (t === T.DOOR) out.push({ kind: 'door', i: k, d, label: 'Porta' });
      if (t === T.WINDOW) out.push({ kind: 'win', i: k, d, label: 'Janela' });
      if (t === T.WOODWALL && d < 1.3) out.push({ kind: 'wall', i: k, d, label: 'Muro' });
      if (t === T.WATER && d < 1.4) out.push({ kind: 'water', i: k, d, label: 'Água do rio' });
      const o = this.m.objAt[k];
      if (o >= 0 && !out.some((x) => x.kind === 'obj' && x.i === o)) out.push({ kind: 'obj', i: o, d, label: OBJ_NAMES[this.m.objs[o].type] ?? this.m.objs[o].type });
    }
    for (const n of this.npcs.values()) { if (n.dead || n.fac === 'hostil') continue; const d = Math.hypot(n.x - p.x, n.y - p.y); if (d < 1.9) out.push({ kind: 'npc', i: 0, id: n.id, d: d - 0.4, label: n.name }); }
    for (const g of this.piles.values()) { const d = Math.hypot(g.x - p.x, g.y - p.y); if (d < 1.4 && (g.items.length || !g.corpse)) out.push({ kind: 'pile', i: 0, id: g.id, d: d - 0.2, label: g.corpse ? 'Corpo' : 'Itens no chão' }); }
    return out.sort((a, b) => a.d - b.d);
  }
  toggleDoor(i: number) {
    const p = this.P; const d = this.m.doors.get(i); if (!d) return;
    if (d.broken) { this.say('A porta foi arrombada e não fecha mais.'); return; }
    if (d.bar > 0) { this.say('A porta está barricada. Remova as tábuas primeiro.'); return; }
    if (!d.open && d.locked) {
      if (this.count(p, 'pecabra')) { p.action = { name: 'Arrombando com o pé de cabra…', t: 0, total: 3, key: `pry:${i}` }; this.noise(p.x, p.y, 9); }
      else { this.say('Trancada. Chute (barulho) ou use um pé de cabra.'); d.hp -= 18; this.noise(p.x, p.y, 14); this.sound('bang', p.x, p.y); if (d.hp <= 0) { this.sound('woodbreak', p.x, p.y); this.setDoor(i, { ...d, open: true, broken: true, locked: false, hp: 0 }); } else this.setDoor(i, { ...d }); }
      return;
    }
    // não fecha em cima de alguém
    const x = i % MW, y = Math.floor(i / MW);
    if (d.open && [...this.zeds.values(), ...this.players.values()].some((o) => Math.floor(o.x) === x && Math.floor(o.y) === y)) return;
    this.setDoor(i, { ...d, open: !d.open }); this.sound(d.open ? 'doorClose' : !d.broken && Math.random() < 0.3 ? 'creak' : 'door', x, y); this.noise(x, y, 3);
  }
  smashWindow(i: number) {
    const p = this.P; const w = this.m.wins.get(i); if (!w || w.broken) return;
    this.setWin(i, { ...w, broken: true, hp: 0 }); this.sound('glass', i % MW, Math.floor(i / MW)); this.noise(p.x, p.y, 14);
    if (p.hand < 0 && Math.random() < 0.6) this.hurt(p, 6, 'cut', p.x, p.y);
  }
  climbWindow(i: number) {
    const p = this.P; const w = this.m.wins.get(i); if (!w) return;
    if (!w.broken) { this.say('A janela está fechada. Quebre o vidro primeiro (faz barulho).'); return; }
    if (w.bar > 0) { this.say('Está barricada.'); return; }
    const wx = (i % MW) + 0.5, wy = Math.floor(i / MW) + 0.5;
    const vert = this.m.tiles[idx(i % MW, Math.floor(i / MW) - 1)] === T.WALL || this.m.tiles[idx(i % MW, Math.floor(i / MW) + 1)] === T.WALL;
    const tx = vert ? wx + (p.x < wx ? 1 : -1) : wx, ty = vert ? wy : wy + (p.y < wy ? 1 : -1);
    if (blocked(this.m, Math.floor(tx), Math.floor(ty))) return;
    p.action = { name: 'Pulando a janela…', t: 0, total: 1.1, key: `climb:${tx}:${ty}` };
    if (Math.random() < 0.15) this.hurt(p, 3, 'scratch', p.x, p.y);
  }
  barricade(kind: 'door' | 'win', i: number) {
    const p = this.P;
    if (!this.count(p, 'martelo')) return this.say('Precisa de um martelo.');
    if (this.count(p, 'tabua') < 1 || this.count(p, 'pregos') < 2) return this.say('Precisa de 1 tábua e 2 pregos.');
    const s = kind === 'door' ? this.m.doors.get(i) : this.m.wins.get(i); if (!s) return;
    if (kind === 'door' && (s as DoorState).open) return this.say('Feche a porta antes.');
    if (s.bar >= 4) return this.say('Já está no máximo de tábuas.');
    p.action = { name: 'Pregando tábua…', t: 0, total: 3 - p.skills.carp * 0.25, key: `bar:${kind}:${i}` };
    this.noise(p.x, p.y, 10);
  }
  unbarricade(kind: 'door' | 'win', i: number) {
    const p = this.P;
    if (!this.count(p, 'martelo') && !this.count(p, 'pecabra')) return this.say('Precisa de martelo ou pé de cabra.');
    p.action = { name: 'Tirando a tábua…', t: 0, total: 2.5, key: `unbar:${kind}:${i}` };
  }
  finishAction(p: Player, key: string) {
    const [k, a, b] = key.split(':');
    if (k === 'reload') {
      const it = p.inv[p.hand]; if (!it) return; const def = ITEMS[it.d]; if (!def.ammo) return;
      const need = (def.mag ?? 6) - (it.ammo ?? 0); const have = this.count(p, def.ammo); const n = Math.min(need, have);
      this.consume(p, def.ammo, n); it.ammo = (it.ammo ?? 0) + n; this.sound('reload', p.x, p.y);
    }
    if (k === 'hotwire') finishHotwire(this, p, Number(a), Number(b));
    if (k === 'pry') { const i = Number(a); const d = this.m.doors.get(i); if (d) { this.setDoor(i, { ...d, locked: false, open: true }); this.sound('wood', p.x, p.y); } }
    if (k === 'climb') { p.x = Number(a); p.y = Number(b); }
    if (k === 'bar') {
      const i = Number(b); const s = a === 'door' ? this.m.doors.get(i) : this.m.wins.get(i); if (!s) return;
      this.consume(p, 'tabua', 1); this.consume(p, 'pregos', 2);
      const ns = { ...s, bar: s.bar + 1, bhp: 50 + p.skills.carp * 10 };
      if (a === 'door') this.setDoor(i, ns as DoorState); else this.setWin(i, ns as WinState);
      this.sound('hammer', p.x, p.y); this.gainXp(p, 'carp', 3); this.tutFlags.bar++;
    }
    if (k === 'unbar') {
      const i = Number(b); const s = a === 'door' ? this.m.doors.get(i) : this.m.wins.get(i); if (!s || !s.bar) return;
      const ns = { ...s, bar: s.bar - 1 };
      if (a === 'door') this.setDoor(i, ns as DoorState); else this.setWin(i, ns as WinState);
      this.addToInv(p, { d: 'tabua', q: 1 }); if (Math.random() < 0.6) this.addToInv(p, { d: 'pregos', q: 1 });
    }
    if (k === 'craft') this.doCraft(p, a);
    if (k === 'build') {
      const def = BUILDS.find((d) => d.id === a); const [x, y] = b.split(',').map(Number); if (!def || buildWhy(this, p, def) || !canPlace(this, x, y)) return;
      for (const [d, n] of def.needs) this.consume(p, d, n);
      const bt: Built = { k: a, x, y }; this.built.push(bt); applyBuild(this, bt); this.emit({ t: 'build', b: bt });
      this.sound('hammer', p.x, p.y); this.gainXp(p, 'carp', 4); this.say(`Construído: ${def.name}`, '#86efac');
    }
    if (k === 'unbuild') { const i = Number(a); const bt = this.built.find((q) => idx(q.x, q.y) === i); if (bt) { const def = BUILDS.find((d) => d.id === bt.k); for (const [d, n] of def?.needs ?? []) if (d === 'tabua' || d === 'trapo') this.addToInv(p, { d, q: Math.max(1, Math.floor(n / 2)) }); removeBuild(this, i); this.emit({ t: 'unbuild', i }); } }
    if (k === 'bandage') this.doBandage(p, Number(a), b);
    if (k === 'fill') { const n = Number(a); for (let q = 0; q < n; q++) { const e = p.inv.findIndex((x) => x.d === 'garrafavazia'); if (e < 0) break; this.takeFromInv(p, e); this.addToInv(p, { d: b === 'rio' ? 'aguasuja' : 'agua', q: 1 }); } this.say('Garrafas cheias.'); }
    if (k === 'gas') { const it = p.inv.find((x) => x.d === 'gasolina'); if (it) { it.q = 10; this.say('Galão cheio.'); } }
  }

  /* ── consumo, medicina e criação ── */
  use(k: number) {
    const p = this.P; const it = p.inv[k]; if (!it || p.dead) return;
    const def = ITEMS[it.d];
    if (def.cat === 'food') {
      if (it.d === 'feijao' && !this.count(p, 'abridor') && !this.count(p, 'faca') && !this.count(p, 'facao')) return this.say('Precisa de abridor de latas ou faca.');
      const rotten = def.spoil && it.born !== undefined && (this.time - it.born) / 1440 > def.spoil;
      p.food = clamp(p.food + (def.hunger ?? 0) * (p.skills.cook > 2 ? 1.15 : 1), 0, 100); p.water = clamp(p.water + (def.thirst ?? 0), 0, 100);
      if (def.sick && p.skills.cook < 3) p.sick += def.sick; if (rotten) { p.sick += 35; this.say('Estava estragado… você não se sente bem.', '#f97316'); }
      this.takeFromInv(p, k); this.sound('eat', p.x, p.y); return;
    }
    if (def.cat === 'drink') {
      p.water = clamp(p.water + (def.thirst ?? 0), 0, 100); p.food = clamp(p.food + (def.hunger ?? 0), 0, 100);
      if (def.fatigue) p.energy = clamp(p.energy - def.fatigue, 0, 100); if (def.sick) p.sick += def.sick;
      const bottle = it.d === 'agua' || it.d === 'aguasuja';
      this.takeFromInv(p, k); if (bottle) this.addToInv(p, { d: 'garrafavazia', q: 1 }); this.sound('drink', p.x, p.y); return;
    }
    if (def.cat === 'med') {
      if (def.pain) { p.pain = 0; p.hp = Math.min(100, p.hp + (def.heal ?? 0)); this.takeFromInv(p, k, 1); return this.say('Analgésico tomado. A dor alivia.'); }
      if (def.antibio) { p.wounds.forEach((w) => (w.inf = false)); this.takeFromInv(p, k, 1); return this.say('Antibiótico tomado. A infecção das feridas vai passar.'); }
      if (it.d === 'tala') { p.hp = Math.min(100, p.hp + 10); this.takeFromInv(p, k); return; }
      const w = p.wounds.findIndex((x) => !x.band || (def.disinfect && !x.clean));
      if (w < 0) return this.say('Nenhuma ferida para tratar.');
      p.action = { name: 'Tratando a ferida…', t: 0, total: 2.2 - p.skills.aid * 0.2, key: `bandage:${w}:${it.d}` };
      return;
    }
    if (def.cat === 'misc' && it.d === 'livro') { p.panic = 0; p.energy = Math.max(0, p.energy - 3); this.say('Você lê algumas páginas e a mente acalma.'); return; }
    if (def.cat === 'misc' && it.d === 'radio') { this.say(RADIO[Math.floor(Math.random() * RADIO.length)], '#a5b4fc'); return; }
    if (def.cat === 'light') { p.flash = !p.flash; if (p.flash && (it.bat ?? 0) <= 0) { const b = p.inv.findIndex((x) => x.d === 'pilha'); if (b >= 0) { it.bat = 100; this.takeFromInv(p, b, 1); } else { p.flash = false; return this.say('A lanterna está sem pilhas.'); } } return; }
    if (def.cat === 'bag') { p.bag = p.bag === k ? -1 : k; return this.say(p.bag === k ? `${def.name} nas costas.` : 'Mochila guardada.'); }
    if (def.cat === 'wear') { p.wear = p.wear.includes(k) ? p.wear.filter((x) => x !== k) : [...p.wear, k]; return; }
    if (def.cat === 'melee' || def.cat === 'gun' || it.d === 'molotov' || it.d === 'pedra') { p.hand = p.hand === k ? -1 : k; if (p.hand === k) this.sound('equip', p.x, p.y, 0.5); return; }
  }
  doBandage(p: Player, w: number, d: string) {
    const wound = p.wounds[w]; const k = p.inv.findIndex((x) => x.d === d); if (!wound || k < 0) return;
    const def = ITEMS[d];
    if (def.stopBleed) { wound.band = true; wound.dirty = d === 'pano' && !wound.clean ? 8 : 0; }
    if (def.disinfect) { wound.clean = true; wound.inf = false; }
    if (def.heal) p.hp = Math.min(100, p.hp + def.heal);
    if (def.uses && def.cat === 'med' && !def.stack) { const it = p.inv[k]; it.q -= 1; if (it.q <= 0 || d === 'kit') this.takeFromInv(p, k); } else this.takeFromInv(p, k, 1);
    this.gainXp(p, 'aid', 2); this.sound('bandage', p.x, p.y);
  }
  canCraft(p: Player, r: Recipe): string | null {
    for (const [d, n] of r.needs) if (this.count(p, d) < n) return `Falta: ${ITEMS[d].name}`;
    for (const t of r.tools ?? []) if (!t.split('|').some((x) => this.count(p, x))) return `Falta: ${t.split('|').map((x) => ITEMS[x].name).join(' ou ')}`;
    if (r.fire && !this.fireNear(p)) return 'Precisa estar perto do fogo (fogueira ou fogão com energia)';
    if (r.id === 'tabua' && !this.woodNear(p)) return 'Fique ao lado de um móvel de madeira';
    return null;
  }
  fireNear(p: Player) {
    if ([...this.fires.values()].some((f) => Math.hypot(f.x - p.x, f.y - p.y) < 2.2)) return true;
    const day = dayOf(this.time);
    return day <= 6 && this.nearby(p).some((n) => n.kind === 'obj' && this.m.objs[n.i].fire);
  }
  woodNear(p: Player) { return this.nearby(p).find((n) => n.kind === 'obj' && this.m.objs[n.i].wood); }
  craft(id: string) { const p = this.P; const r = RECIPES.find((x) => x.id === id); if (!r) return; const why = this.canCraft(p, r); if (why) return this.say(why); p.action = { name: `${r.name}…`, t: 0, total: r.time - (r.skill ? p.skills[r.skill] * 0.2 : 0), key: `craft:${id}` }; }
  doCraft(p: Player, id: string) {
    const r = RECIPES.find((x) => x.id === id); if (!r || this.canCraft(p, r)) return;
    for (const [d, n] of r.needs) this.consume(p, d, n);
    if (id === 'molotov') { const g = p.inv.find((x) => x.d === 'gasolina'); if (g) { g.q -= 1; if (g.q <= 0) this.takeFromInv(p, p.inv.indexOf(g)); } }
    if (id === 'fogueira') {
      const f: Fire = { id: `c${Date.now().toString(36)}`, x: p.x + Math.cos(p.dir), y: p.y + Math.sin(p.dir), r: 1, until: this.time + 240, camp: true };
      this.fires.set(f.id, f); this.emit({ t: 'fire', f });
      const m = p.inv.find((x) => x.d === 'fosforo' || x.d === 'isqueiro'); if (m) { m.q -= 1; if (m.q <= 0) this.takeFromInv(p, p.inv.indexOf(m)); }
      return this.say('Fogueira acesa. Dá para cozinhar e ferver água.');
    }
    if (id === 'tabua') { const w = this.woodNear(p); if (w) { const o = this.m.objs[w.i]; o.wood = false; } }
    const [d, n] = r.out; if (d) this.addToInv(p, { d, q: n, born: ITEMS[d].spoil ? this.time : undefined });
    if (r.skill) this.gainXp(p, r.skill, 2);
    this.say(`Feito: ${ITEMS[d]?.name ?? r.name}`);
  }
  sleep() {
    const p = this.P;
    const danger = [...this.zeds.values()].some((z) => Math.hypot(z.x - p.x, z.y - p.y) < 14 && (z.st === 'chase' || this.los(z.x, z.y, p.x, p.y)));
    if (danger) return this.say('Não dá para dormir com zumbis por perto.');
    if (p.energy > 75) return this.say('Você não está com sono.');
    p.sleeping = true; this.say(this.role === 'solo' ? 'Você dorme… (o tempo passa mais rápido)' : 'Você dorme… seu par vigia.');
  }
  fillWater(src: 'torneira' | 'rio' | 'poco') {
    const p = this.P;
    if (src === 'poco') src = 'torneira' as never; else if (src === 'torneira' && dayOf(this.time) > 8) return this.say('A água da rua foi cortada. Procure um poço ou o rio.');
    const n = this.count(p, 'garrafavazia');
    if (src === 'torneira' || src === 'rio') { p.water = Math.min(100, p.water + (src === 'rio' ? 20 : 40)); if (src === 'rio') p.sick += 12; this.sound('drink', p.x, p.y); }
    if (n) p.action = { name: 'Enchendo garrafas…', t: 0, total: 1 + n * 0.5, key: `fill:${n}:${src}` };
    else this.say(src === 'rio' ? 'Você bebeu direto do rio. Arriscado…' : 'Você bebeu água.');
  }
  fillGas() { const p = this.P; if (!this.count(p, 'gasolina')) return this.say('Precisa de um galão vazio.'); if (dayOf(this.time) > 10) return this.say('As bombas pararam (sem energia).'); p.action = { name: 'Enchendo o galão…', t: 0, total: 3, key: 'gas' }; }

  /* ── salvar / carregar ── */
  snapshot() {
    const doors: [number, number, number, number, number, number][] = []; for (const [i, d] of this.m.doors) doors.push([i, d.open ? 1 : 0, d.locked ? 1 : 0, Math.round(d.hp), d.bar, d.broken ? 1 : 0]);
    const wins: [number, number, number, number][] = []; for (const [i, w] of this.m.wins) wins.push([i, w.broken ? 1 : 0, w.bar, Math.round(w.hp)]);
    const zeds: number[][] = []; for (const z of this.zeds.values()) zeds.push([z.id, Math.round(z.x * 10), Math.round(z.y * 10), Object.keys(ZTYPES).indexOf(z.type), Math.round(z.hp)]);
    return { v: 1, seed: this.m.seed, time: this.time, doors, wins, cont: Object.fromEntries(this.cont), piles: [...this.piles.values()].slice(-400), fires: [...this.fires.values()].filter((f) => f.camp), zeds, decals: this.decals.slice(-300), heliDone: this.heliDone, nextZ: this.nextZ, wood: this.m.objs.filter((o) => o.wood === false).map((o) => o.id), npcs: [...this.npcs.values()], story: this.story, built: this.built, grow: this.m.objs.filter((o) => o.type === 'horta').map((o) => [o.id, o.grow ?? 0]), tut: this.tut, veh: [...this.vehicles.values()], quests: this.quests };
  }
  restore(s: ReturnType<World['snapshot']>, withZeds: boolean) {
    this.time = s.time; this.heliDone = s.heliDone; this.nextZ = s.nextZ ?? this.nextZ;
    for (const [i, o, l, hp, bar, br] of s.doors) this.m.doors.set(i, { open: !!o, locked: !!l, hp, bar, broken: !!br });
    for (const [i, b, bar, hp] of s.wins) this.m.wins.set(i, { broken: !!b, bar, hp });
    this.cont = new Map(Object.entries(s.cont).map(([k, v]) => [Number(k), v as Item[]]));
    this.piles = new Map((s.piles as Pile[]).map((p) => [p.id, p]));
    this.fires = new Map((s.fires as Fire[]).map((f) => [f.id, f]));
    this.decals = s.decals ?? [];
    for (const id of s.wood ?? []) if (this.m.objs[id]) this.m.objs[id].wood = false;
    this.built = []; for (const b of (s.built ?? []) as Built[]) { const nb = { k: b.k, x: b.x, y: b.y }; this.built.push(nb); applyBuild(this, nb); }
    for (const [id, g] of (s.grow ?? []) as [number, number][]) { const o = this.m.objs.find((q) => q.type === 'horta' && q.id === id); if (o) o.grow = g; }
    for (const v of ((s as { veh?: Veh[] }).veh ?? [])) { const o = this.m.objs[v.id]; if (o && o.x >= 0) { for (let j = o.y; j < o.y + o.h; j++) for (let i = o.x; i < o.x + o.w; i++) if (inb(i, j) && this.m.objAt[idx(i, j)] === o.id) this.m.objAt[idx(i, j)] = -1; o.x = -50; o.y = -50; } this.vehicles.set(v.id, { ...v, driver: null, sp: 0 }); }
    this.quests = ((s as { quests?: Quest[] }).quests ?? []).map((q) => ({ ...q }));
    if ((s as { tut?: Tut | null }).tut !== undefined) this.tut = (s as { tut?: Tut | null }).tut ?? null;
    if (s.story) this.story = { ...newStory(), ...(s.story as StoryState) };
    if (s.npcs) { this.npcs = new Map((s.npcs as Npc[]).map((n) => [n.id, n])); } else if (this.role !== 'guest') populatePeople(this);
    if (withZeds) { this.zeds.clear(); const types = Object.keys(ZTYPES) as ZType[]; for (const [id, x, y, t, hp] of s.zeds) { const z = this.spawnZ(x / 10, y / 10, types[t] ?? 'walker', id); if (z) z.hp = hp; } }
  }
  zone(p: Player) { return zoneName(this.m, p.x, p.y); }
}

export const SKILL_NAMES: Record<keyof Skills, string> = { melee: 'Combate corpo a corpo', guns: 'Armas de fogo', carp: 'Carpintaria', aid: 'Primeiros socorros', stealth: 'Furtividade', fitness: 'Condicionamento', cook: 'Culinária' };
export const OBJ_NAMES: Record<string, string> = { geladeira: 'Geladeira', armario: 'Armário', fogao: 'Fogão', pia: 'Pia da cozinha', mesa: 'Mesa', cadeira: 'Cadeira', cama: 'Cama', guarda: 'Guarda-roupa', comoda: 'Cômoda', vaso: 'Vaso sanitário', pia_b: 'Pia do banheiro', banheira: 'Banheira', sofa: 'Sofá', tv: 'Televisão', estante: 'Estante', prateleira: 'Prateleira', balcao: 'Balcão', caixa: 'Caixote', bomba: 'Bomba de combustível', carro: 'Carro abandonado', onibus: 'Ônibus abandonado', poco: 'Poço', banco: 'Banco da igreja', altar: 'Altar', maca: 'Maca hospitalar', armario_med: 'Armário de remédios', armario_pol: 'Armário de armas', mesa_escritorio: 'Escrivaninha', carteira: 'Carteira escolar', feno: 'Fardo de feno', trator: 'Trator', lixeira: 'Lixeira', fogueira: 'Fogueira' };
const RADIO = [
  '📻 “…aqui é a rádio comunitária… se alguém estiver ouvindo, evitem o centro da cidade…”',
  '📻 “…o hospital foi tomado. Repito: não vão ao hospital…”',
  '📻 “…as bombas do posto ainda funcionam por alguns dias. Encham os galões…”',
  '📻 “…a água vai ser cortada em breve. Guardem garrafas…”',
  '📻 (chiado)… “…barricadas nas janelas do térreo… eles não sobem escadas…”',
  '📻 “…o barulho atrai. Não atirem a não ser que seja preciso…”',
  '📻 (só chiado)',
  '📻 “…posto militar a leste da cidade… abandonado… muita munição, muitos deles…”',
];
export { DEFAULT_LOOK, TRAITS };
