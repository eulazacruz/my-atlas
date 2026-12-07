/* Terra Morta — co-op em tempo real pelo Supabase Realtime (broadcast + presença).
   Quem entra primeiro é o anfitrião: simula os zumbis e manda o estado; o outro manda as próprias ações. */
import type { RealtimeChannel, SupabaseClient } from '@supabase/supabase-js';
import { ZTYPES, type Look, type ZType } from '@/lib/zed/data';
import { newPlayer, zSeed, type Ev, type Player, type World } from '@/lib/zed/sim';
import type { Npc } from '@/lib/zed/people';

const ZT = Object.keys(ZTYPES) as ZType[];
interface PMsg { id: string; name: string; look: Look; x: number; y: number; dir: number; mv: boolean; run: boolean; sn: boolean; fl: boolean; hp: number; dead: boolean; sw: number; sh: number; hand?: string; sl: boolean; st: number; veh?: number[] }

export class ZNet {
  ch: RealtimeChannel | null = null; role: 'host' | 'guest' = 'host'; peer: { id: string; name: string } | null = null;
  acc = { p: 0, z: 0, e: 0, n: 0, nf: 2.5 }; target = new Map<string, { x: number; y: number }>(); ready = false;
  onPeer: (p: { id: string; name: string } | null) => void = () => undefined;
  onRole: (r: 'host' | 'guest') => void = () => undefined;
  onNeedSave: () => void = () => undefined;
  onSaved: () => void = () => undefined;
  constructor(private sb: SupabaseClient, private room: string, private world: World, private me: { id: string; name: string }) {}

  async start(): Promise<'host' | 'guest'> {
    const ch = this.sb.channel(`zed:${this.room}`, { config: { broadcast: { self: false }, presence: { key: this.me.id } } });
    this.ch = ch;
    ch.on('broadcast', { event: 'p' }, ({ payload }) => this.onP(payload as PMsg));
    ch.on('broadcast', { event: 'z' }, ({ payload }) => this.onZ(payload as { z: number[]; gx: number; gy: number }));
    ch.on('broadcast', { event: 'n' }, ({ payload }) => this.onN(payload as { n: (string | number)[] }));
    ch.on('broadcast', { event: 'nf' }, ({ payload }) => this.onNF(payload as { n: Npc[]; story: World['story'] }));
    ch.on('broadcast', { event: 'ev' }, ({ payload }) => { for (const e of (payload as { evs: Ev[] }).evs) this.world.apply(e); });
    ch.on('broadcast', { event: 'need' }, () => { if (this.role === 'host') this.onNeedSave(); });
    ch.on('broadcast', { event: 'saved' }, () => { if (this.role === 'guest') this.onSaved(); });
    ch.on('presence', { event: 'sync' }, () => this.presence());
    await new Promise<void>((res) => ch.subscribe((s) => { if (s === 'SUBSCRIBED') res(); }));
    await ch.track({ pid: this.me.id, name: this.me.name, host: false, at: Date.now() });
    await new Promise((r) => setTimeout(r, 1600));
    const st = ch.presenceState() as Record<string, { pid: string; host: boolean; at: number }[]>;
    const others = Object.values(st).flat().filter((p) => p.pid !== this.me.id);
    const host = others.find((p) => p.host) ?? others.sort((a, b) => a.at - b.at).find((p) => p.at < Date.now() - 1600);
    this.role = host ? 'guest' : 'host';
    await ch.track({ pid: this.me.id, name: this.me.name, host: this.role === 'host', at: Date.now() });
    this.ready = true;
    if (this.role === 'guest') this.send('need', {});
    return this.role;
  }
  stop() { if (this.ch) { this.ch.untrack(); this.sb.removeChannel(this.ch); this.ch = null; } }
  send(event: string, payload: object) { this.ch?.send({ type: 'broadcast', event, payload }); }
  presence() {
    if (!this.ch) return;
    const st = this.ch.presenceState() as Record<string, { pid: string; name: string; host: boolean }[]>;
    const other = Object.values(st).flat().find((p) => p.pid !== this.me.id) ?? null;
    const before = this.peer?.id;
    this.peer = other ? { id: other.pid, name: other.name } : null;
    if (before && !other) {
      this.world.players.delete(before);
      if (this.role === 'guest' && this.ready) { this.role = 'host'; this.world.role = 'host'; this.onRole('host'); this.ch.track({ pid: this.me.id, name: this.me.name, host: true, at: Date.now() }); }
    }
    if (this.peer?.id !== before) this.onPeer(this.peer);
  }

  tick(dt: number) {
    if (!this.ch || !this.ready) return;
    const w = this.world; const p = w.P;
    this.acc.p += dt; this.acc.z += dt; this.acc.e += dt;
    if (this.acc.p > 0.11 && p) {
      this.acc.p = 0;
      const msg: PMsg = { id: p.id, name: p.name, look: p.look, x: +p.x.toFixed(2), y: +p.y.toFixed(2), dir: +p.dir.toFixed(2), mv: p.moving, run: p.run, sn: p.sneak, fl: p.flash, hp: Math.round(p.hp), dead: p.dead, sw: +p.swing.toFixed(2), sh: +p.shot.toFixed(2), hand: p.hand >= 0 ? p.inv[p.hand]?.d : undefined, sl: p.sleeping, st: p.skills.stealth, veh: (() => { const v = p.drive != null ? w.vehicles.get(p.drive) : null; return v ? [v.id, +v.x.toFixed(2), +v.y.toFixed(2), +v.dir.toFixed(2), +v.sp.toFixed(1), Math.round(v.fuel), Math.round(v.hp)] : undefined; })() };
      this.send('p', msg);
    }
    if (this.role === 'host' && this.peer && this.acc.z > 0.14) {
      this.acc.z = 0;
      const g = w.players.get(this.peer.id);
      if (g) {
        const arr: number[] = [];
        for (const z of w.zeds.values()) { if (Math.abs(z.x - g.x) > 30 || Math.abs(z.y - g.y) > 30) continue; arr.push(z.id, Math.round(z.x * 10), Math.round(z.y * 10), Math.round(z.dir * 100), ZT.indexOf(z.type), Math.round(z.hp), (z.down > 0 ? 1 : 0) | (z.stun > 0 ? 2 : 0) | (z.burn > 0 ? 4 : 0) | (z.st !== 'idle' && z.st !== 'bang' ? 8 : 0)); }
        this.send('z', { z: arr, gx: g.x, gy: g.y });
      }
    }
    if (this.role === 'host' && this.peer) {
      this.acc.n += dt; this.acc.nf += dt;
      if (this.acc.n > 0.15) { this.acc.n = 0; const arr: (string | number)[] = []; for (const n of w.npcs.values()) { if (n.dead) continue; arr.push(n.id, Math.round(n.x * 10), Math.round(n.y * 10), Math.round(n.dir * 100), Math.round(n.hp), (n.moving ? 1 : 0) | (n.run ? 2 : 0), +n.swing.toFixed(2), +n.shot.toFixed(2)); } this.send('n', { n: arr }); }
      if (this.acc.nf > 3) { this.acc.nf = 0; this.send('nf', { n: [...w.npcs.values()], story: w.story }); }
    }
    if (this.acc.e > 0.1 && w.out.length) { this.acc.e = 0; const evs = w.out.splice(0, 60); this.send('ev', { evs }); }
    // interpola o outro jogador e (no convidado) os zumbis
    for (const [id, t] of this.target) { const q = w.players.get(id); if (q) { q.x += (t.x - q.x) * Math.min(1, dt * 12); q.y += (t.y - q.y) * Math.min(1, dt * 12); } }
    if (this.role === 'guest') for (const z of w.zeds.values()) if (z.cx !== undefined) { const k = Math.min(1, dt * 9); z.x += (z.cx - z.x) * k; z.y += (z.cy! - z.y) * k; z.stun = Math.max(0, z.stun - dt); }
  }
  onP(m: PMsg) {
    const w = this.world;
    let q = w.players.get(m.id) as (Player & { handDef?: string }) | undefined;
    if (!q) { q = newPlayer(m.id, m.name, m.look, 'desempregado', [], m.x, m.y, w.time); q.inv = []; w.players.set(m.id, q); }
    this.target.set(m.id, { x: m.x, y: m.y });
    if (Math.hypot(q.x - m.x, q.y - m.y) > 4) { q.x = m.x; q.y = m.y; }
    Object.assign(q, { name: m.name, look: m.look, dir: m.dir, moving: m.mv, run: m.run, sneak: m.sn, flash: m.fl, hp: m.hp, dead: m.dead, swing: m.sw, shot: m.sh, sleeping: m.sl, handDef: m.hand });
    q.skills.stealth = m.st;
    q.drive = m.veh ? m.veh[0] : null; if (m.veh) { const [id, x, y, dir, sp, fuel, hp] = m.veh; const v = w.vehicles.get(id); if (v) Object.assign(v, { x, y, dir, sp, fuel, hp, driver: m.id }); }
  }
  onN(m: { n: (string | number)[] }) {
    if (this.role !== 'guest') return;
    for (let i = 0; i < m.n.length; i += 8) {
      const [id, x, y, dir, hp, fl, sw, sh] = m.n.slice(i, i + 8) as [string, number, number, number, number, number, number, number];
      const n = this.world.npcs.get(id); if (!n) continue;
      n.x = x / 10; n.y = y / 10; n.dir = dir / 100; n.hp = hp; n.moving = !!(fl & 1); n.run = !!(fl & 2); n.swing = sw; n.shot = sh;
    }
  }
  onNF(m: { n: Npc[]; story: World['story'] }) {
    if (this.role !== 'guest') return;
    for (const n of m.n) { const o = this.world.npcs.get(n.id); if (o) { const { x, y } = o; Object.assign(o, n, { x, y }); } else this.world.npcs.set(n.id, n); }
    this.world.story = m.story;
  }
  onZ(m: { z: number[]; gx: number; gy: number }) {
    if (this.role !== 'guest') return;
    const w = this.world; const seen = new Set<number>();
    for (let i = 0; i < m.z.length; i += 7) {
      const [id, x, y, dir, t, hp, fl] = m.z.slice(i, i + 7);
      seen.add(id);
      let z = w.zeds.get(id);
      if (!z) {
        z = { id, x: x / 10, y: y / 10, dir: dir / 100, type: ZT[t] ?? 'walker', hp, st: 'idle', tx: 0, ty: 0, target: null, atk: 0, stun: 0, down: 0, seed: zSeed(id, w.m.seed), think: 0, burn: 0, last: 0 };
        w.zeds.set(id, z);
      }
      z.cx = x / 10; z.cy = y / 10; z.dir = dir / 100; z.hp = Math.min(z.hp, hp); if (hp > z.hp) z.hp = hp;
      z.down = fl & 1 ? 0.3 : 0; z.burn = fl & 4 ? 1 : 0; z.st = fl & 8 ? 'chase' : 'idle'; if (fl & 2) z.stun = Math.max(z.stun, 0.15);
    }
    const p = w.P;
    for (const z of [...w.zeds.values()]) if (!seen.has(z.id) && p && Math.abs(z.x - m.gx) < 28 && Math.abs(z.y - m.gy) < 28) w.zeds.delete(z.id);
  }
}
