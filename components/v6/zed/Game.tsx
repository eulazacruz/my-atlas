'use client';
/* Terra Morta — tela do jogo: loop, controles (toque e teclado), HUD, inventário, saque, criação, saúde e mapa. */
import { AnimatePresence, motion } from 'framer-motion';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ITEMS, PROFS, RECIPES, ZTYPES } from '@/lib/zed/data';
import { idx, MH, MW, T, TS } from '@/lib/zed/map';
import { BUILDS, buildWhy, canPlace, CHAPTERS, ENDINGS, storyAct, storyActions, talk, talkAct } from '@/lib/zed/people';
import { armorOf, capacity, clock, dayOf, invWeight, lightLevel, OBJ_NAMES, SKILL_NAMES, World, type Item, type Player } from '@/lib/zed/sim';
import { cn } from '@/lib/utils';
import { ZAudio } from './audio';
import type { ZNet } from './net';
import { Renderer } from './render';
import { loadZedAssets } from './r3d/assets';
import type { View3D } from './r3d/view';
import { ItemIcon } from './ItemIcon';
import { WEATHER_ICON, WEATHER_LABEL, type WeatherKind } from '@/lib/zed/weather';
import { TUT_STEPS } from '@/lib/zed/tutorial';
import { exitCar, MAX_FUEL, nearVeh, refuel, tryDrive } from '@/lib/zed/vehicles';
import { questGoal } from '@/lib/zed/quests';

type Panel = null | 'inv' | 'craft' | 'health' | 'map' | 'menu' | 'talk' | 'build' | 'group' | 'story';
type Loot = null | { kind: 'obj'; id: number } | { kind: 'pile'; id: string };
interface Hud { hp: number; food: number; water: number; energy: number; stam: number; time: number; zone: string; action: { name: string; p: number } | null; msgs: { text: string; color?: string }[]; hand: string | null; ammo: string | null; bleeding: boolean; wounds: number; zinf: number; sick: number; load: number; sneak: boolean; flash: boolean; hasLight: boolean; sleeping: boolean; dead: boolean; kills: number; days: number; peer: { name: string; hp: number; dist: number; ang: number; dead: boolean } | null; acts: { label: string; key: string }[]; near: number; goal: { text: string; dist: number | null; ang: number } | null; wet: number; cold: number; wx: string; dist: number; cause: string; tut: number }

export function GameView({ world, net, onSave, onExit, onDead }: { world: World; net: ZNet | null; onSave: (final?: boolean) => void; onExit: () => void; onDead: (p: Player) => void }) {
  const cv = useRef<HTMLCanvasElement>(null);
  const cv3 = useRef<HTMLCanvasElement>(null);
  const R = useMemo(() => new Renderer(world), [world]);
  const v3 = useRef<View3D | null>(null);
  const [load3, setLoad3] = useState<number | 'fail' | 'ok'>(0);
  const [quality, setQuality] = useState(() => { const touchDev = typeof window !== 'undefined' && ('ontouchstart' in window || navigator.maxTouchPoints > 0); try { return Number(localStorage.getItem('zed:q') ?? (touchDev ? '1' : '2')); } catch { return touchDev ? 1 : 2; } });
  useEffect(() => {
    if (quality < 0) { setLoad3('fail'); return; }
    let alive = true; let view: View3D | null = null;
    (async () => {
      try {
        const A = await loadZedAssets((p) => alive && setLoad3(p));
        const { View3D } = await import('./r3d/view');
        if (!alive || !cv3.current) return;
        view = new View3D(cv3.current, world, A, quality);
        R.explored = view.explored; v3.current = view; setLoad3('ok');
      } catch (e) { console.error(e); if (alive) setLoad3('fail'); }
    })();
    return () => { alive = false; v3.current = null; view?.dispose(); };
  }, [world, R, quality]);
  /* paisagem e tela cheia enquanto joga */
  useEffect(() => {
    let native = false;
    (async () => { try { const { isNative, AtlasNative } = await import('@/lib/native'); if (isNative()) { native = true; await AtlasNative.setOrientation({ mode: 'landscape', immersive: true }); } } catch { /* sem nativo */ } })();
    return () => { (async () => { try { const { isNative, AtlasNative } = await import('@/lib/native'); if (isNative()) await AtlasNative.setOrientation({ mode: 'portrait', immersive: false }); else { try { screen.orientation?.unlock?.(); } catch { /* */ } if (document.fullscreenElement) await document.exitFullscreen(); } } catch { /* */ } })(); void native; };
  }, []);
  const triedLandscape = useRef(false);
  const wantLandscape = () => {
    if (triedLandscape.current) return; triedLandscape.current = true;
    (async () => { try { const { isNative } = await import('@/lib/native'); if (isNative()) return; if (!touch.current) return; await document.documentElement.requestFullscreen?.(); await (screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> }).lock?.('landscape'); } catch { /* navegador não deixa */ } })();
  };
  const toWorld = (dx: number, dy: number) => (v3.current ? v3.current.screenToWorldDir(dx, dy) : { x: dx, y: dy });
  const audio = useMemo(() => new ZAudio(), []);
  const [hud, setHud] = useState<Hud | null>(null);
  const [panel, setPanel] = useState<Panel>(null);
  const [loot, setLoot] = useState<Loot>(null);
  const [tick, setTick] = useState(0);
  const [talkId, setTalkId] = useState<string | null>(null);
  const [talkReply, setTalkReply] = useState('');
  const [placing, setPlacing] = useState<string | null>(null);
  const placingRef = useRef<string | null>(null); placingRef.current = placing;
  const [storySeen, setStorySeen] = useState(-1);
  const storySeenRef = useRef(-1); storySeenRef.current = storySeen;
  const autoRun = useRef(false);
  const stepAcc = useRef(0); const moodAcc = useRef(0); const lastChase = useRef(0); const cues = useRef<{ id: number; ang: number; e: string; t: number }[]>([]); const cueId = useRef(0);
  const touch = useRef(typeof window !== 'undefined' && ('ontouchstart' in window || navigator.maxTouchPoints > 0));
  const keys = useRef(new Set<string>());
  const attackHeld = useRef(false);
  const runToggle = useRef(false);
  const deadShown = useRef(false);
  const refresh = () => setTick((n) => n + 1);

  /* ── ações de contexto ── */
  const actionsFor = useCallback((p: Player) => {
    const out: { label: string; key: string }[] = [];
    const seen = new Set<string>();
    if (p.drive != null) { const v = world.vehicles.get(p.drive); out.push({ label: `🚪 Sair do carro${v ? ` · ⛽ ${Math.round((v.fuel / MAX_FUEL) * 100)}%` : ''}`, key: 'exit' }); if (v && world.count(p, 'gasolina')) out.push({ label: '⛽ Abastecer', key: `refuel:${v.id}` }); return out; }
    { const v = nearVeh(world, p); if (v) { out.push({ label: v.hp <= 0 ? '🚗 Carro destruído' : `🚗 Dirigir · ⛽ ${Math.round((v.fuel / MAX_FUEL) * 100)}%`, key: `drive:veh:${v.id}` }, { label: 'Abrir porta-malas', key: `obj:${v.id}` }); if (world.count(p, 'gasolina')) out.push({ label: '⛽ Abastecer', key: `refuel:${v.id}` }); } }
    for (const n of world.nearby(p).slice(0, 4)) {
      const add = (label: string, key: string) => { if (!seen.has(key) && out.length < 5) { seen.add(key); out.push({ label, key }); } };
      if (n.kind === 'door') { const d = world.m.doors.get(n.i); if (!d) continue; if (!d.broken && !d.bar) add(d.open ? 'Fechar porta' : d.locked ? 'Porta trancada…' : 'Abrir porta', `door:${n.i}`); if (!d.open && !d.broken && d.bar < 4) add(`Barricar porta (${d.bar}/4)`, `bar:door:${n.i}`); if (d.bar) add('Tirar tábua', `unbar:door:${n.i}`); }
      if (n.kind === 'win') { const w = world.m.wins.get(n.i); if (!w) continue; if (!w.broken && !w.bar) add('Quebrar vidro', `smash:${n.i}`); if (w.broken && !w.bar) add('Pular janela', `climb:${n.i}`); if (w.bar < 4) add(`Barricar janela (${w.bar}/4)`, `bar:win:${n.i}`); if (w.bar) add('Tirar tábua', `unbar:win:${n.i}`); }
      if (n.kind === 'water') add('Beber / encher no rio', 'fill:rio');
      if (n.kind === 'npc' && n.id) { const q = world.npcs.get(n.id); if (q) add(`💬 Falar com ${q.name}`, `talk:${n.id}`); }
      if (n.kind === 'wall') add('🔨 Desmontar muro', `unbuild:${n.i}`);
      if (n.kind === 'pile') add(n.label === 'Corpo' ? 'Revistar corpo' : 'Ver itens no chão', `pile:${n.id}`);
      if (n.kind === 'obj') {
        const o = world.m.objs[n.i];
        if (o.loot) add(`Abrir ${OBJ_NAMES[o.type]?.toLowerCase() ?? 'móvel'}`, `obj:${n.i}`);
        if (o.water) add(o.type === 'poco' || o.type === 'coletor' ? 'Tirar água' : 'Beber / encher água', o.type === 'poco' || o.type === 'coletor' ? 'fill:poco' : 'fill:torneira');
        if (o.type === 'horta') add((o.grow ?? 0) > 0 ? (world.time - (o.grow ?? 0) >= 1440 ? '🌽 Colher horta' : '🌱 Ver horta') : '🌱 Plantar sementes', `harvest:${n.i}`);
        if (o.built) add('🔨 Desmontar', `unbuild:${o.y * 224 + o.x}`);
        if (o.bed) add('Dormir', 'sleep');
        if (o.gas) add('Encher galão de gasolina', 'gas');
        if (o.type === 'carro' || o.type === 'trator') add(world.count(p, 'chaves') ? '🔑 Ligar o carro' : '🔧 Ligação direta', `drive:obj:${n.i}`);
      }
    }
    for (const a of storyActions(world, p)) out.unshift(a);
    return out.slice(0, 6);
  }, [world]);
  const doAct = (key: string) => {
    const p = world.P; if (!p || p.dead) return;
    audio.init();
    const [k, a, b] = key.split(':');
    if (k === 'door') world.toggleDoor(Number(a));
    if (k === 'bar') world.barricade(a as 'door' | 'win', Number(b));
    if (k === 'unbar') world.unbarricade(a as 'door' | 'win', Number(b));
    if (k === 'smash') world.smashWindow(Number(a));
    if (k === 'climb') world.climbWindow(Number(a));
    if (k === 'fill') world.fillWater(a === 'rio' ? 'rio' : a === 'poco' ? 'poco' : 'torneira');
    if (k === 'talk') { setTalkId(a); setTalkReply(''); setPanel('talk'); }
    if (k === 'unbuild') world.unbuild(Number(a));
    if (k === 'harvest') world.harvest(Number(a));
    if (k === 'story') { storyAct(world, a); refresh(); }
    if (k === 'sleep') world.sleep();
    if (k === 'gas') world.fillGas();
    if (k === 'drive') { tryDrive(world, p, a === 'obj' ? Number(b) : null, a === 'veh' ? Number(b) : null); refresh(); }
    if (k === 'exit') { exitCar(world, p); refresh(); }
    if (k === 'refuel') { const v = world.vehicles.get(Number(a)); if (v) refuel(world, p, v); refresh(); }
    if (k === 'obj') { world.openObj(Number(a)); setLoot({ kind: 'obj', id: Number(a) }); setPanel('inv'); }
    if (k === 'pile') { setLoot({ kind: 'pile', id: a }); setPanel('inv'); }
  };

  useEffect(() => { (window as unknown as { __zed?: World }).__zed = world; }, [world]);
  /* ── loop ── */
  useEffect(() => {
    let raf = 0, last = performance.now(), hudAcc = 0, saveAcc = 0;
    const loop = () => {
      const now = performance.now(); const dt = Math.min(0.05, (now - last) / 1000); last = now;
      const p = world.P;
      // entrada por teclado
      if (p && !touch.current) {
        const k = keys.current; let mx = 0, my = 0;
        if (k.has('w') || k.has('arrowup')) my -= 1; if (k.has('s') || k.has('arrowdown')) my += 1; if (k.has('a') || k.has('arrowleft')) mx -= 1; if (k.has('d') || k.has('arrowright')) mx += 1;
        const wv = toWorld(mx, my); world.input.mx = wv.x; world.input.my = wv.y; world.input.run = k.has('shift');
      }
      if (touch.current) world.input.run = runToggle.current || autoRun.current;
      if (attackHeld.current && p && !p.dead) {
        if (touch.current && p.cd <= 0) { let best: { a: number; d: number } | null = null; for (const z of world.zeds.values()) { const d = Math.hypot(z.x - p.x, z.y - p.y); if (d < 2.4 && (!best || d < best.d)) best = { a: Math.atan2(z.y - p.y, z.x - p.x), d }; } if (best) p.dir = best.a; }
        world.attack();
      }
      const storyOpen = storySeenRef.current !== world.story.show && ((world.story.show >= 0 && world.story.show < CHAPTERS.length) || (world.story.show === 99 && !!world.story.ended));
      if ((load3 === 'ok' || load3 === 'fail') && !(storyOpen && world.role === 'solo')) { let sdt = dt; if (world.hitStop > 0) { world.hitStop -= dt; sdt = dt * 0.12; } world.update(sdt); }
      net?.tick(dt);
      // sons
      if (p) { moodAcc.current += dt; if (moodAcc.current > 0.5) { moodAcc.current = 0; let ch = 0; for (const z of world.zeds.values()) if (z.st === 'chase' && z.target === p.id && Math.hypot(z.x - p.x, z.y - p.y) < 22) ch++; const now = performance.now(); if (ch > 0) lastChase.current = now; const night = lightLevel(world.time) < 0.3; audio.music.set(p.dead ? 'none' : ch >= 5 || (ch >= 2 && p.hp < 35) ? 'terror' : ch > 0 || now - lastChase.current < 12000 ? 'tensao' : 'calma'); void night; } audio.music.tick(dt); { const v = p.drive != null ? world.vehicles.get(p.drive) : null; audio.setEngine(v ? Math.abs(v.sp) : -1); } if (moodAcc.current === 0) { const t0 = world.m.tiles[idx(Math.floor(p.x), Math.floor(p.y))]; audio.setRain(world.weather().rain * (world.m.bld[idx(Math.floor(p.x), Math.floor(p.y))] >= 0 && t0 !== T.WALL ? 0.45 : 1)); } }
      if (p) { const CUE: Record<string, string> = { gun: '💥', shotgun: '💥', rifle: '💥', alarm: '🚨', zscream: '🧟', groan: '🧟', glass: '🪟', bang: '🚪', woodbreak: '🪵', bite: '🩸', thunder: '⚡' }; for (const s of world.sounds) { const e = CUE[s.k]; const d = Math.hypot(s.x - p.x, s.y - p.y); if (e && d > 3 && d < (s.k === 'groan' ? 14 : 45) && !cues.current.some((c) => c.e === e && c.t > 1)) cues.current.push({ id: cueId.current++, ang: v3.current ? v3.current.screenAngle(s.x - p.x, s.y - p.y) : Math.atan2(s.y - p.y, s.x - p.x), e, t: 1.8 }); } for (const c of cues.current) c.t -= dt; cues.current = cues.current.filter((c) => c.t > 0).slice(-6); }
      if (p) for (const s of world.sounds) { const d = Math.hypot(s.x - p.x, s.y - p.y); audio.play(s.k, s.v * Math.max(0, 1 - d / (s.k === 'gun' || s.k === 'shotgun' || s.k === 'rifle' ? 70 : s.k === 'alarm' ? 60 : s.k === 'thunder' ? 200 : 26))); }
      world.sounds = [];
      // passos do jogador conforme o chão
      if (p && p.moving && !p.dead) {
        stepAcc.current += dt; const iv = p.run ? 0.31 : p.sneak ? 0.62 : 0.46;
        if (stepAcc.current > iv) { stepAcc.current = 0; const t = world.m.tiles[idx(Math.floor(p.x), Math.floor(p.y))]; const surf = t === T.WOOD ? 'wood' : t === T.BRIDGE ? 'metal' : t === T.CARPET ? 'carpet' : t === T.DIRT || t === T.SAND || t === T.PARKING ? 'gravel' : t === T.FIELD || t === T.CROPS || ((t === T.GRASS || t === T.DIRT) && world.weather().rain > 0.4) ? 'mud' : t === T.GRASS ? 'grass' : 'concrete'; audio.play(`step_${surf}`, p.sneak ? 0.12 : p.run ? 0.42 : 0.28); }
      }
      const c = cv.current; const v = v3.current; const c3 = cv3.current;
      if (v && c3) {
        const W = c3.clientWidth, H = c3.clientHeight;
        if (v.renderer.domElement.width !== Math.round(W * v.renderer.getPixelRatio())) v.resize(W, H);
        v.shiftPx = panel && panel !== 'menu' && W > H ? Math.min(W * (loot ? 0.37 : 0.27), loot ? 360 : 235) : 0;
        { const me = world.P; const b = placingRef.current; if (me && b) { const gx = Math.floor(me.x + Math.cos(me.dir) * 1.3), gy = Math.floor(me.y + Math.sin(me.dir) * 1.3); v.ghost = { x: gx, y: gy, ok: canPlace(world, gx, gy) }; } else v.ghost = null; }
        { const ch = CHAPTERS[world.story.ch]; const g = ch?.goals.find((q) => !world.story.goals[q.id] && q.where); v.marker = world.story.ended ? null : g?.where?.(world) ?? null; }
        v.frame(dt);
      } else if (c && load3 === 'fail') {
        const dpr = Math.min(2, window.devicePixelRatio || 1); const W = c.clientWidth, H = c.clientHeight;
        if (c.width !== Math.round(W * dpr)) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }
        const g = c.getContext('2d')!; g.setTransform(dpr, 0, 0, dpr, 0, 0);
        R.draw(g, W, H, now / 1000, {});
      }
      hudAcc += dt; saveAcc += dt;
      if (hudAcc > 0.15 && p) {
        hudAcc = 0;
        const hand = p.hand >= 0 ? p.inv[p.hand] : null; const hd = hand ? ITEMS[hand.d] : null;
        const peerId = net?.peer?.id; const q = peerId ? world.players.get(peerId) : null;
        setHud({
          hp: p.hp, food: p.food, water: p.water, energy: p.energy, stam: p.stam, time: world.time, zone: world.zone(p), action: p.action ? { name: p.action.name, p: p.action.t / p.action.total } : null,
          msgs: world.msgs.map((m) => ({ text: m.text, color: m.color })), hand: hd ? `${hd.icon} ${hd.name}` : null, ammo: hd?.cat === 'gun' ? `${hand?.ammo ?? 0}/${hd.mag} · ${world.count(p, hd.ammo!)}` : hd?.dur ? `${Math.max(0, Math.round(((hand?.dur ?? 0) / hd.dur) * 100))}%` : null,
          bleeding: p.wounds.some((w) => !w.band), wounds: p.wounds.length, zinf: p.zinf, sick: p.sick, load: invWeight(p) / capacity(p), sneak: p.sneak, flash: p.flash, hasLight: p.inv.some((i) => i.d === 'lanterna'), sleeping: p.sleeping, dead: p.dead, kills: p.kills, days: Math.floor((world.time - p.born) / 1440) + 1, wet: p.wet ?? 0, cold: p.cold ?? 0, wx: world.weather().kind, dist: p.dist ?? 0, cause: p.cause ?? '', tut: world.tut && !world.tut.done ? world.tut.s : -1,
          peer: q ? { name: q.name, hp: q.hp, dist: Math.hypot(q.x - p.x, q.y - p.y), ang: v3.current ? v3.current.screenAngle(q.x - p.x, q.y - p.y) : Math.atan2(q.y - p.y, q.x - p.x), dead: q.dead } : null,
          goal: (() => { const ch = CHAPTERS[world.story.ch]; const g = ch && !world.story.ended ? ch.goals.find((q) => !world.story.goals[q.id]) : undefined; if (!g) { const q = world.quests.find((x) => x.accepted && !x.done); if (!q) return null; const qg = questGoal(world, q); return { text: `🎯 ${qg.text}`, dist: qg.x !== undefined ? Math.hypot(qg.x - p.x, qg.y! - p.y) : null, ang: qg.x !== undefined ? (v3.current ? v3.current.screenAngle(qg.x - p.x, qg.y! - p.y) : Math.atan2(qg.y! - p.y, qg.x - p.x)) : 0 }; } const wpt = g.where?.(world); return { text: g.text, dist: wpt ? Math.hypot(wpt.x - p.x, wpt.y - p.y) : null, ang: wpt ? (v3.current ? v3.current.screenAngle(wpt.x - p.x, wpt.y - p.y) : Math.atan2(wpt.y - p.y, wpt.x - p.x)) : 0 }; })(),
          acts: actionsFor(p), near: [...world.zeds.values()].filter((z) => Math.hypot(z.x - p.x, z.y - p.y) < 8).length,
        });
        if (p.dead && !deadShown.current) { deadShown.current = true; onSave(); setTimeout(() => onDead(p), 2500); }
        if (p.flash) { const l = p.inv.find((i) => i.d === 'lanterna' && (i.bat ?? 0) > 0); if (l) { l.bat = Math.max(0, (l.bat ?? 0) - 0.15 * 0.15); if (!l.bat) { p.flash = false; world.say('A pilha da lanterna acabou.'); } } }
      }
      if (saveAcc > 45) { saveAcc = 0; onSave(); }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); };
  }, [world, net, R, audio, actionsFor, onSave, onDead, load3, panel, loot]);
  useEffect(() => () => audio.stop(), [audio]);

  /* ── teclado e mouse ── */
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase(); keys.current.add(k); audio.init();
      if (['tab', ' '].includes(k)) e.preventDefault();
      if (k === ' ') world.attack();
      if (k === 'e' && hud?.acts[0]) doAct(hud.acts[0].key);
      if (k === 'r') world.reload();
      if (k === 'f') toggleFlash();
      if (k === 'c') { const p = world.P; if (p) p.sneak = !p.sneak; }
      if (k === 'i' || k === 'tab') { setLoot(null); setPanel((x) => (x === 'inv' ? null : 'inv')); }
      if (k === 'm') setPanel((x) => (x === 'map' ? null : 'map'));
      if (k === 'escape') setPanel((x) => (x ? null : 'menu'));
    };
    const up = (e: KeyboardEvent) => keys.current.delete(e.key.toLowerCase());
    window.addEventListener('keydown', down); window.addEventListener('keyup', up);
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); };
  }); // eslint-disable-line react-hooks/exhaustive-deps
  const toggleFlash = () => { const p = world.P; if (!p) return; let k = p.inv.findIndex((i) => i.d === 'lanterna' && (i.bat ?? 0) > 0); if (k < 0) k = p.inv.findIndex((i) => i.d === 'lanterna'); if (k >= 0) world.use(k); refresh(); };
  const onMouse = (e: React.PointerEvent) => {
    if (touch.current || e.pointerType === 'touch') return;
    const v = v3.current; const p = world.P;
    if (v && p) { const g = v.pickGround(e.clientX, e.clientY); if (g) world.input.aim = Math.atan2(g.y - p.y, g.x - p.x); return; }
    const c = cv.current!; const r = c.getBoundingClientRect(); world.input.aim = Math.atan2(e.clientY - r.top - r.height / 2, e.clientX - r.left - r.width / 2);
  };

  /* ── joystick ── */
  const joy = useRef<{ id: number; x: number; y: number } | null>(null);
  const [stick, setStick] = useState<{ x: number; y: number; dx: number; dy: number } | null>(null);
  const jStart = (e: React.PointerEvent) => { if (e.pointerType === 'mouse') { audio.init(); world.attack(); return; } touch.current = true; audio.init(); world.input.aim = null; joy.current = { id: e.pointerId, x: e.clientX, y: e.clientY }; setStick({ x: e.clientX, y: e.clientY, dx: 0, dy: 0 }); (e.target as Element).setPointerCapture(e.pointerId); };
  const jMove = (e: React.PointerEvent) => { if (e.pointerType === 'mouse') return onMouse(e); const j = joy.current; if (!j || j.id !== e.pointerId) return; let dx = e.clientX - j.x, dy = e.clientY - j.y; const d = Math.hypot(dx, dy); const max = 55; if (d > max) { dx = (dx / d) * max; dy = (dy / d) * max; } autoRun.current = Math.hypot(dx, dy) >= max * 0.97 && d > max * 1.25; const wv = toWorld(dx / max, dy / max); world.input.mx = wv.x; world.input.my = wv.y; setStick({ x: j.x, y: j.y, dx, dy }); };
  const jEnd = (e?: React.PointerEvent) => { if (e && joy.current && e.pointerId !== joy.current.id) return; joy.current = null; autoRun.current = false; world.input.mx = 0; world.input.my = 0; setStick(null); };

  const p = world.P;
  const hand = p && p.hand >= 0 ? p.inv[p.hand] : null;
  const quick = p ? p.inv.map((it, k) => [it, k] as const).filter(([it]) => { const d = ITEMS[it.d]; return d && (d.cat === 'melee' || d.cat === 'gun' || d.cat === 'light' || it.d === 'molotov' || it.d === 'pedra'); }).slice(0, 5) : [];
  const closePanel = () => { setPanel(null); setLoot(null); };
  const TABS = [['inv', '🎒', 'Itens'], ['build', '🏗️', 'Construir'], ['group', '👥', 'Grupo'], ['story', '📜', 'História'], ['craft', '🔨', 'Criar'], ['health', '❤️', 'Saúde'], ['map', '🗺️', 'Mapa']] as const;
  const ui = (
    <div className="fixed inset-0 z-[200] select-none overflow-hidden bg-black text-white" style={{ touchAction: 'none' }} onPointerDownCapture={wantLandscape}>
      <canvas ref={cv} className={cn('absolute inset-0 h-full w-full', load3 !== 'fail' && 'hidden')} style={{ filter: 'saturate(0.72) contrast(1.06)' }} onPointerMove={onMouse} onPointerDown={(e) => { if (e.pointerType === 'mouse') { audio.init(); world.attack(); } }} />
      <canvas ref={cv3} className={cn('absolute inset-0 h-full w-full', load3 === 'fail' && 'hidden')} style={{ filter: 'saturate(0.82) contrast(1.05)' }} onPointerMove={onMouse} onWheel={(e) => v3.current?.zoom(e.deltaY > 0 ? 1.1 : 0.9)} onPointerDown={(e) => { if (e.pointerType === 'mouse') { audio.init(); world.attack(); } }} />
      {typeof load3 === 'number' && (
        <div className="absolute inset-0 z-20 grid place-items-center bg-[#0b0c0a]">
          <div className="w-64 text-center">
            <p className="text-[22px] font-black tracking-tight">TERRA MORTA</p>
            <p className="mt-1 text-[12.5px] text-white/55">{load3 < 0.05 ? 'Preparando a cidade…' : 'Baixando modelos 3D (só na primeira vez)…'}</p>
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-amber-500 transition-all" style={{ width: `${Math.round(load3 * 100)}%` }} /></div>
            <button onClick={() => setQuality(-1)} className="mt-4 text-[12px] text-white/40 underline">Jogar na versão 2D</button>
          </div>
        </div>
      )}
      {/* toque: metade esquerda = joystick */}
      <div className="absolute bottom-0 left-0 top-[22%] w-[45%]" onPointerDown={jStart} onPointerMove={jMove} onPointerUp={jEnd} onPointerCancel={jEnd} />
      {stick && <div className="pointer-events-none absolute" style={{ left: stick.x - 56, top: stick.y - 56 }}><div className="h-28 w-28 rounded-full border border-white/20 bg-white/[0.04]" /><div className="absolute h-12 w-12 rounded-full bg-white/30 shadow-lg" style={{ left: 32 + stick.dx * 0.9, top: 32 + stick.dy * 0.9 }} /></div>}

      {hud && (
        <>
          {/* topo esquerdo: hora e lugar */}
          <div className="pointer-events-none absolute left-[max(10px,env(safe-area-inset-left))] top-[max(8px,env(safe-area-inset-top))] text-shadow">
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-white/60">Dia {dayOf(hud.time)} · {clock(hud.time)} {lightLevel(hud.time) < 0.5 ? '🌙' : '☀️'}</p>
            <p className="text-[14px] font-bold leading-tight">{hud.zone}</p>
            {hud.peer && <p className="mt-0.5 text-[11.5px] text-white/70"><span style={{ display: 'inline-block', transform: `rotate(${hud.peer.ang}rad)` }}>➤</span> {hud.peer.name} · {hud.peer.dead ? 'morto' : `${Math.round(hud.peer.dist)}m · ${Math.round(hud.peer.hp)}%`}</p>}
            {hud.goal && <p className="mt-1 max-w-[300px] rounded-lg bg-black/45 px-2 py-1 text-[12px] font-semibold leading-snug text-amber-200">📜 {hud.goal.text}{hud.goal.dist !== null && <span className="ml-1 text-white/70"><span style={{ display: 'inline-block', transform: `rotate(${hud.goal.ang}rad)` }}>➤</span> {Math.round(hud.goal.dist)}m</span>}</p>}
            <div className="mt-1 flex max-w-[260px] flex-wrap gap-1">
              {hud.food < 35 && <Mood t={hud.food < 12 ? 'Faminto' : 'Fome'} e="🍖" bad={hud.food < 12} />}
              {hud.water < 35 && <Mood t={hud.water < 12 ? 'Desidratado' : 'Sede'} e="💧" bad={hud.water < 12} />}
              {hud.energy < 30 && <Mood t={hud.energy < 10 ? 'Exausto' : 'Cansado'} e="😩" bad={hud.energy < 10} />}
              {hud.bleeding && <Mood t="Sangrando" e="🩸" bad />}
              {hud.wounds > 0 && !hud.bleeding && <Mood t="Ferido" e="🩹" />}
              {hud.zinf > 12 && <Mood t="Febre" e="🤒" bad />}
              {hud.sick > 30 && <Mood t="Enjoado" e="🤢" />}
              {hud.load > 1 && <Mood t="Pesado" e="🎒" bad={hud.load > 1.4} />}
              {hud.near >= 5 && <Mood t="Pânico" e="😱" bad />}
              {hud.wet > 30 && <Mood t="Molhado" e="💧" bad={hud.wet > 70} />}
              {hud.cold > 55 && <Mood t={hud.cold > 78 ? 'Congelando' : 'Com frio'} e="🥶" bad />}
              {WEATHER_ICON[hud.wx as WeatherKind] && <Mood t={WEATHER_LABEL[hud.wx as WeatherKind]} e={WEATHER_ICON[hud.wx as WeatherKind]} />}
            </div>
          </div>
          {/* topo direito: vida, fôlego e botões */}
          <div className="absolute right-[max(10px,env(safe-area-inset-right))] top-[max(8px,env(safe-area-inset-top))] flex items-start gap-2">
            <div className="mt-1 flex flex-col items-end gap-1"><Bar v={hud.hp} c="#dc2626" label="❤" /><Bar v={hud.stam} c="#e5e7eb" label="⚡" /></div>
            {load3 === 'ok' && <div className="flex flex-col gap-1"><Mini onClick={() => v3.current?.zoom(0.85)}>＋</Mini><Mini onClick={() => v3.current?.zoom(1.18)}>－</Mini></div>}
            <div className="flex flex-col gap-1"><Mini onClick={() => setPanel(panel === 'map' ? null : 'map')}>🗺️</Mini><Mini onClick={() => setPanel(panel === 'menu' ? null : 'menu')}>⏸</Mini></div>
          </div>
          {/* mensagens */}
          <div className="pointer-events-none absolute left-1/2 top-[max(10px,env(safe-area-inset-top))] w-[46%] max-w-md -translate-x-1/2 space-y-0.5 text-center">
            {hud.msgs.map((m, i) => <p key={i} className="text-shadow text-[13px] font-semibold" style={{ color: m.color ?? '#e5e7eb' }}>{m.text}</p>)}
          </div>
          {hud.action && <div className="pointer-events-none absolute left-1/2 top-[56%] w-52 -translate-x-1/2 text-center"><p className="text-shadow text-[12.5px] font-semibold">{hud.action.name}</p><div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/15"><div className="h-full bg-amber-400" style={{ width: `${Math.min(100, hud.action.p * 100)}%` }} /></div></div>}
          {hud.sleeping && <div className="absolute inset-0 grid place-items-center bg-black/70"><div className="text-center"><p className="text-[26px] font-bold">Dormindo… 💤</p><p className="mt-1 text-white/60">Energia {Math.round(hud.energy)}%</p><button onClick={() => { const q = world.P; if (q) q.sleeping = false; }} className="mt-4 rounded-full bg-white/15 px-6 py-2.5 font-semibold">Acordar</button></div></div>}
          {hud.dead && <div className="absolute inset-0 grid place-items-center bg-[#2a0000]/80"><div className="text-center"><p className="text-[13px] font-semibold uppercase tracking-[0.25em] text-white/50">Foi assim que você morreu</p><p className="mt-1 text-[38px] font-black tracking-tight text-red-500">{hud.cause || 'Você morreu'}</p><div className="mx-auto mt-3 grid max-w-[360px] grid-cols-3 gap-2">{([['Dias', String(hud.days)], ['Zumbis', String(hud.kills)], ['Andou', hud.dist > 1000 ? `${(hud.dist / 1000).toFixed(1)} km` : `${Math.round(hud.dist)} m`]] as const).map(([k, v]) => <div key={k} className="rounded-2xl bg-white/[0.07] py-2"><p className="text-[22px] font-black">{v}</p><p className="text-[11px] uppercase tracking-wider text-white/50">{k}</p></div>)}</div><p className="mt-1 text-[13px] text-white/40">…e agora vaga pela cidade como um deles.</p></div></div>}

          {hud.tut >= 0 && !hud.dead && (
            <div className="pointer-events-auto absolute left-1/2 top-[max(10px,env(safe-area-inset-top))] z-[5] w-[min(380px,60vw)] -translate-x-1/2 rounded-2xl bg-black/75 p-3 ring-1 ring-amber-400/40 backdrop-blur-sm portrait:top-[150px] portrait:w-[86vw]">
              <div className="flex items-center gap-2"><span className="rounded-full bg-amber-500 px-2 py-0.5 text-[10.5px] font-black uppercase text-black">Tutorial {hud.tut + 1}/{TUT_STEPS.length}</span><p className="text-[13.5px] font-bold">{TUT_STEPS[hud.tut].title}</p><button {...pd(() => { if (world.tut) world.tut.done = true; refresh(); })} className="ml-auto text-[11px] text-white/45 underline">pular</button></div>
              <p className="mt-1 text-[12.5px] leading-snug text-white/80">{TUT_STEPS[hud.tut].text}</p>
            </div>
          )}
          {/* pistas visuais de som: de onde vem o barulho */}
          {cues.current.map((c) => <span key={c.id} className="pointer-events-none absolute left-1/2 top-1/2 text-[20px]" style={{ transform: `translate(-50%,-50%) translate(${Math.cos(c.ang) * 130}px, ${Math.sin(c.ang) * 130}px)`, opacity: Math.min(1, c.t) }}>{c.e}</span>)}
          {/* barra rápida de itens (centro, embaixo) */}
          {p && (
            <div className="absolute bottom-[max(8px,env(safe-area-inset-bottom))] left-1/2 flex -translate-x-1/2 items-end gap-1.5 portrait:bottom-[112px]">
              {quick.map(([it, k]) => { const d = ITEMS[it.d]; const on = p.hand === k || (d.cat === 'light' && p.flash); return (
                <button key={k} {...pd(() => { audio.init(); if (d.cat === 'light') toggleFlash(); else world.use(k); refresh(); })} className={cn('relative grid h-12 w-12 place-items-center rounded-2xl text-[22px] ring-1 backdrop-blur-[2px] active:scale-95', on ? 'bg-amber-500/90 ring-amber-200' : 'bg-black/55 ring-white/15')}>
                  <ItemIcon id={it.d} size={42} fallback={d.icon} />
                  {d.cat === 'gun' && <span className="absolute -bottom-1 rounded-full bg-black/80 px-1 text-[9.5px] font-bold leading-4 text-white">{it.ammo ?? 0}</span>}
                  {d.dur && it.dur !== undefined && <span className="absolute bottom-1 left-1.5 right-1.5 h-[3px] overflow-hidden rounded-full bg-black/60"><span className="block h-full bg-emerald-400" style={{ width: `${Math.max(0, (it.dur / d.dur) * 100)}%` }} /></span>}
                </button>); })}
              <button {...pd(() => { setLoot(null); setPanel(panel === 'inv' ? null : 'inv'); })} className={cn('grid h-12 w-12 place-items-center rounded-2xl text-[22px] ring-1 active:scale-95', panel === 'inv' ? 'bg-amber-500/90 ring-amber-200' : 'bg-black/55 ring-white/15')}>🎒</button>
            </div>
          )}
          {!hud.hand && touch.current && !stick && <p className="pointer-events-none absolute bottom-[max(14px,env(safe-area-inset-bottom))] left-[max(14px,env(safe-area-inset-left))] text-[11px] text-white/35">Arraste aqui para andar</p>}

          {/* direita, embaixo: ações e combate */}
          <div className="absolute bottom-[max(10px,env(safe-area-inset-bottom))] right-[max(10px,env(safe-area-inset-right))] flex items-end gap-2">
            <div className="flex max-w-[210px] flex-col items-end gap-1.5">
              {hud.acts.map((a) => <button key={a.key} {...pd(() => { audio.init(); doAct(a.key); })} className="rounded-full bg-black/65 px-3.5 py-2 text-[12.5px] font-semibold ring-1 ring-amber-400/45 active:bg-amber-500 active:text-black">{a.label}</button>)}
              <div className="flex gap-1.5">
                {hud.ammo?.includes('/') && <Btn onClick={() => world.reload()}>🔄</Btn>}
                <Btn on={hud.sneak} onClick={() => { const q = world.P; if (q) { q.sneak = !q.sneak; runToggle.current = false; } refresh(); }}>🥷</Btn>
                <Btn on={runToggle.current} onClick={() => { runToggle.current = !runToggle.current; const q = world.P; if (q) q.sneak = false; refresh(); }}>🏃</Btn>
              </div>
            </div>
            <div className="flex flex-col items-center gap-1">
              {hud.hand && <p className="text-shadow max-w-[96px] truncate text-center text-[10.5px] font-semibold text-white/80">{hud.hand.split(' ').slice(1).join(' ')}{hud.ammo ? ` · ${hud.ammo}` : ''}</p>}
              <button onPointerDown={(e) => { e.preventDefault(); audio.init(); attackHeld.current = true; }} onPointerUp={() => (attackHeld.current = false)} onPointerLeave={() => (attackHeld.current = false)} onPointerCancel={() => (attackHeld.current = false)} className="grid h-[76px] w-[76px] place-items-center rounded-full bg-red-700/80 text-[28px] ring-2 ring-red-300/30 active:scale-95">{hand && ITEMS[hand.d]?.cat === 'gun' ? '🎯' : '⚔️'}</button>
            </div>
          </div>
        </>
      )}

      {placing && p && (() => { const def = BUILDS.find((b) => b.id === placing)!; const why = buildWhy(world, p, def); return (
        <div className="absolute left-1/2 top-[18%] z-10 flex -translate-x-1/2 items-center gap-2 rounded-full bg-black/70 px-3 py-2 ring-1 ring-white/15">
          <span className="text-[13px] font-semibold">{def.icon} {def.name}</span>
          {why ? <span className="text-[11.5px] text-red-300">{why}</span> : <span className="text-[11px] text-white/50">vire-se para escolher o lugar</span>}
          <button {...pd(() => { const me = world.P; if (!me) return; world.build(placing, Math.floor(me.x + Math.cos(me.dir) * 1.3), Math.floor(me.y + Math.sin(me.dir) * 1.3)); })} className="rounded-full bg-emerald-500 px-3 py-1 text-[13px] font-bold text-black">✔ Construir</button>
          <button {...pd(() => setPlacing(null))} className="rounded-full bg-white/15 px-3 py-1 text-[13px]">✖</button>
        </div>); })()}
      {load3 === 'ok' && storySeen !== world.story.show && ((world.story.show >= 0 && world.story.show < CHAPTERS.length) || (world.story.show === 99 && !!world.story.ended)) && (() => {
        const end = world.story.show === 99 && world.story.ended; const ch = CHAPTERS[world.story.show];
        const lines = end ? ENDINGS[world.story.ended!] : [...(ch.voice ? [ch.voice] : []), ...ch.intro];
        return (
          <div className="absolute inset-0 z-30 grid place-items-center overflow-y-auto bg-black/85 p-6">
            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }} className="max-w-xl text-center">
              <p className="text-[12px] font-bold uppercase tracking-[0.3em] text-amber-400/80">{end ? 'Epílogo' : 'Terra Morta'}</p>
              <p className="mt-1 text-[24px] font-black leading-tight">{end ? (world.story.ended === 'partiu' ? 'O Céu' : 'O Sino') : ch.title}</p>
              <div className="mt-4 space-y-2.5 text-[14.5px] leading-relaxed text-white/80">{lines.map((l, i) => <motion.p key={i} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.5 + i * 0.9 }} className={l.startsWith('📻') ? 'italic text-indigo-200' : ''}>{l}</motion.p>)}</div>
              {!end && <div className="mt-4 rounded-2xl bg-white/[0.06] p-3 text-left"><p className="text-[11px] font-bold uppercase tracking-[0.18em] text-white/45">Objetivos</p>{ch.goals.map((g) => <p key={g.id} className="mt-1 text-[13px]">◻️ {g.text}</p>)}</div>}
              <button {...pd(() => setStorySeen(world.story.show))} className="mt-5 rounded-full bg-amber-500 px-7 py-2.5 text-[15px] font-bold text-black">Continuar</button>
            </motion.div>
          </div>);
      })()}
      {/* janelas por cima do jogo (o jogo continua visível e rodando) */}
      <AnimatePresence>
        {panel && p && (
          <>
            <div className="absolute inset-0 z-10" onPointerDown={closePanel} />
            <motion.div key="pop" initial={{ opacity: 0, scale: 0.96, x: 12 }} animate={{ opacity: 1, scale: 1, x: 0 }} exit={{ opacity: 0, scale: 0.96, x: 12 }} transition={{ duration: 0.16 }}
              className={cn('absolute z-20 flex flex-col overflow-hidden rounded-[22px] bg-[#111210]/90 shadow-2xl ring-1 ring-white/10 backdrop-blur-md',
                panel === 'menu' ? 'left-1/2 top-1/2 w-[min(380px,92vw)] max-h-[88%] -translate-x-1/2 -translate-y-1/2'
                  : cn('landscape:bottom-[max(8px,env(safe-area-inset-bottom))] landscape:right-[max(8px,env(safe-area-inset-right))] landscape:top-[max(8px,env(safe-area-inset-top))]', loot ? 'landscape:w-[min(720px,74vw)]' : 'landscape:w-[min(470px,54vw)]', 'portrait:inset-x-2 portrait:bottom-[max(8px,env(safe-area-inset-bottom))] portrait:h-[62%]'))}
              onPointerDown={(e) => e.stopPropagation()}>
              {panel !== 'menu' && (
                <div className="no-scrollbar flex items-center gap-1 overflow-x-auto border-b border-white/10 px-2 py-1.5">
                  {TABS.map(([k, e, l]) => <button key={k} onClick={() => { setPanel(k); if (k !== 'inv') setLoot(null); }} className={cn('flex items-center gap-1 rounded-full px-2.5 py-1 text-[12.5px] font-semibold', panel === k ? 'bg-amber-500 text-black' : 'text-white/70 hover:bg-white/10')}><span>{e}</span><span className="hidden sm:inline">{l}</span></button>)}
                  <button onClick={closePanel} className="ml-auto grid h-8 w-8 place-items-center rounded-full bg-white/10 text-[14px]">✕</button>
                </div>
              )}
              <div className="min-h-0 flex-1 overflow-y-auto p-2.5">
                {panel === 'inv' && <Inventory world={world} p={p} loot={loot} setLoot={setLoot} refresh={refresh} tick={tick} />}
                {panel === 'craft' && <Craft world={world} p={p} refresh={refresh} close={closePanel} />}
                {panel === 'talk' && talkId && <TalkPanel world={world} id={talkId} reply={talkReply} setReply={setTalkReply} close={closePanel} refresh={refresh} />}
                {panel === 'build' && <BuildPanel world={world} p={p} pick={(id) => { setPlacing(id); closePanel(); }} />}
                {panel === 'group' && <GroupPanel world={world} talkTo={(id) => { setTalkId(id); setTalkReply(''); setPanel('talk'); }} />}
                {panel === 'story' && <StoryPanel world={world} />}
                {panel === 'health' && <Health world={world} p={p} refresh={refresh} close={closePanel} />}
                {panel === 'map' && <MapView world={world} R={R} />}
                {panel === 'menu' && (
                  <div className="space-y-2 p-1">
                    <div className="flex items-center"><p className="text-[20px] font-bold">Pausa</p><button onClick={closePanel} className="ml-auto grid h-8 w-8 place-items-center rounded-full bg-white/10 text-[14px]">✕</button></div>
                    {net && <p className="text-[12.5px] text-white/60">{net.peer ? `Jogando com ${net.peer.name} · você é ${net.role === 'host' ? 'o anfitrião' : 'convidado'}` : 'Esperando seu par entrar… (o jogo continua rodando)'}</p>}
                    <div className="grid grid-cols-2 gap-2"><button onClick={() => { audio.on = !audio.on; refresh(); }} className="rounded-2xl bg-white/10 py-2.5 text-[14px] font-semibold">Som: {audio.on ? 'ligado' : 'desligado'}</button><button onClick={() => { audio.music.on = !audio.music.on; try { localStorage.setItem('zed:music', audio.music.on ? '1' : '0'); } catch { /* */ } refresh(); }} className="rounded-2xl bg-white/10 py-2.5 text-[14px] font-semibold">Música: {audio.music.on ? 'ligada' : 'desligada'}</button></div>
                    <div className="rounded-2xl bg-white/[0.06] p-2"><p className="px-1 pb-1.5 text-[12px] font-semibold text-white/55">Gráficos</p><div className="grid grid-cols-4 gap-1.5">{([[-1, '2D'], [0, 'Leve'], [1, 'Médio'], [2, 'Alto']] as const).map(([q, l]) => <button key={q} onClick={() => { try { localStorage.setItem('zed:q', String(q)); } catch { /* */ } setLoad3(0); setQuality(q); }} className={cn('rounded-xl py-2 text-[13px] font-semibold', quality === q ? 'bg-amber-500 text-black' : 'bg-white/10')}>{l}</button>)}</div><p className="px-1 pt-1.5 text-[11px] text-white/40">Se o celular esquentar ou travar, use Leve.</p></div>
                    <button onClick={() => { onSave(true); onExit(); }} className="w-full rounded-2xl bg-amber-500 py-2.5 text-[15px] font-bold text-black">Salvar e sair</button>
                    <details className="rounded-2xl bg-white/[0.05] p-3 text-[12px] leading-relaxed text-white/60">
                      <summary className="font-bold text-white/80">Como jogar</summary>
                      <p className="mt-1">Arraste à esquerda para andar; ⚔️ ataca (segure para continuar); 🏃 corre; 🥷 agacha; a barra de baixo troca de arma ou liga a lanterna; os botões dourados mostram o que dá para fazer perto de você.</p>
                      <p className="mt-1">Teclado: WASD anda, Shift corre, mouse mira, clique/Espaço ataca, E interage, R recarrega, F lanterna, C agacha, I itens, M mapa, roda do mouse dá zoom.</p>
                      <p className="mt-1">Créditos 3D e som: Quaternius e Kenney (CC0); prédios abandonados por vinish.dev (CC BY 4.0); animações do zumbi, carro sedan e móveis via OpenGameArt (CC0); muscle car por Julius, sofá por Snabisch, geladeira e fogão por Justin Nichol (CC BY 3.0); tiros por Michel Baradari e Mike Koenig, gemidos do pacote “Zombie Groan” (OpenGameArt), cachorro e alarme de carro via SoundBible (CC BY 3.0); vento, corvos, rosnados e portas da Mixkit; madeira e passos de Pompei2, qubodup, avas_ter e HaelDB (OpenGameArt); músicas “Windswept”, “I Can Feel it Coming” e “The Dread” de Kevin MacLeod (incompetech.com, CC BY 4.0). Modelos do Sketchfab (CC BY 4.0): zumbi por Mixamo/Sketchfab; sobrevivente “Alan” por RRB Studios; armas por TORI106, DJMaesen, Ryan_Nein, Ryan Chaney, Slayer4Demons e Eleanie; carros por Rashad Ibrahimli, ROH3D, Skeleton_games, maregajavier, Scigh-on, David_Holiday, Sea Land Air, Leandro Andrade, AxiØm e Pavel Gorbachev. Lista completa em usevivalo/zed/CREDITS.txt.</p>
                      <p className="mt-1">Barulho atrai zumbis (tiros muito!). Barrique portas e janelas com martelo, tábuas e pregos. Mordida é fatal; arranhões e cortes podem infectar.</p>
                    </details>
                  </div>
                )}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
  return typeof document === 'undefined' ? null : createPortal(ui, document.body);
}

const Bar = ({ v, c, label }: { v: number; c: string; label: string }) => (
  <div className="flex items-center gap-1.5"><span className="text-[10px]">{label}</span><div className="h-1.5 w-24 overflow-hidden rounded-full bg-black/50 ring-1 ring-white/10"><div className="h-full rounded-full" style={{ width: `${Math.max(0, Math.min(100, v))}%`, background: c }} /></div></div>
);
const Mood = ({ t, e, bad }: { t: string; e: string; bad?: boolean }) => <span className={cn('rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1', bad ? 'bg-red-900/70 ring-red-400/40' : 'bg-black/55 ring-white/15')}>{e} {t}</span>;
const pd = (f: () => void) => ({ onPointerDown: (e: React.PointerEvent) => { e.preventDefault(); e.stopPropagation(); f(); } });
const Btn = ({ children, onClick, on }: { children: React.ReactNode; onClick: () => void; on?: boolean }) => <button {...pd(onClick)} className={cn('grid h-11 w-11 place-items-center rounded-full text-[18px] ring-1 active:scale-95', on ? 'bg-amber-500 ring-amber-200/50' : 'bg-black/55 ring-white/15')}>{children}</button>;
const Mini = ({ children, onClick }: { children: React.ReactNode; onClick: () => void }) => <button {...pd(onClick)} className="grid h-9 w-9 place-items-center rounded-full bg-black/50 text-[16px] font-bold ring-1 ring-white/10 active:scale-95">{children}</button>;

/* ═════ Inventário e saque ═════ */
function itemLabel(it: Item, world: World) {
  const d = ITEMS[it.d]; if (!d) return it.d;
  let s = d.name;
  if (d.stack && it.q > 1) s += ` ×${it.q}`;
  if (d.cat === 'gun') s += ` (${it.ammo ?? 0}/${d.mag})`;
  if (d.dur && it.dur !== undefined) s += ` · ${Math.max(0, Math.round((it.dur / d.dur) * 100))}%`;
  if (d.uses && !d.stack && it.q > 1) s += ` · ${it.q} usos`;
  if (d.battery !== undefined) s += ` · ${Math.round(it.bat ?? 0)}%`;
  if (d.spoil && it.born !== undefined && (world.time - it.born) / 1440 > d.spoil) s += ' · estragado';
  return s;
}
function Inventory({ world, p, loot, setLoot, refresh, tick }: { world: World; p: Player; loot: Loot; setLoot: (l: Loot) => void; refresh: () => void; tick: number }) {
  const [sel, setSel] = useState<number | null>(null);
  void tick;
  const contItems: Item[] | null = loot ? (loot.kind === 'obj' ? world.contents(loot.id) : world.piles.get(loot.id)?.items ?? []) : null;
  const contName = loot ? (loot.kind === 'obj' ? OBJ_NAMES[world.m.objs[loot.id]?.type] ?? 'Móvel' : world.piles.get(loot.id)?.corpse ? 'Corpo' : 'Chão') : '';
  const setCont = (items: Item[]) => { if (!loot) return; if (loot.kind === 'obj') world.setContents(loot.id, items); else { const pl = world.piles.get(loot.id); if (pl) world.setPile({ ...pl, items }); } refresh(); };
  const take = (k: number) => { if (!contItems) return; const it = contItems[k]; world.addToInv(p, it); const next = contItems.filter((_, i) => i !== k); setCont(next); };
  const takeAll = () => { if (!contItems) return; contItems.forEach((it) => world.addToInv(p, it)); setCont([]); };
  const put = (k: number) => { const it = p.inv[k]; if (!it || !contItems) return; const n = { ...it }; world.takeFromInv(p, k, ITEMS[it.d]?.stack ? it.q : 1); setCont([...contItems, n]); setSel(null); };
  const w = invWeight(p), cap = capacity(p);
  const act = (k: number) => {
    const it = p.inv[k]; const d = ITEMS[it.d];
    const list: [string, () => void][] = [];
    if (d.cat === 'food') list.push(['Comer', () => world.use(k)]);
    if (d.cat === 'drink') list.push(['Beber', () => world.use(k)]);
    if (d.cat === 'med') list.push(['Usar', () => world.use(k)]);
    if (d.cat === 'melee' || d.cat === 'gun' || it.d === 'molotov' || it.d === 'pedra') list.push([p.hand === k ? 'Guardar' : 'Empunhar', () => world.use(k)]);
    if (d.cat === 'bag') list.push([p.bag === k ? 'Tirar das costas' : 'Pôr nas costas', () => world.use(k)]);
    if (d.cat === 'wear') list.push([p.wear.includes(k) ? 'Tirar' : 'Vestir', () => world.use(k)]);
    if (d.cat === 'light') list.push([p.flash ? 'Desligar' : 'Ligar', () => world.use(k)]);
    if (it.d === 'livro' || it.d === 'radio') list.push([it.d === 'livro' ? 'Ler' : 'Sintonizar', () => world.use(k)]);
    if (d.cat === 'gun') list.push(['Recarregar', () => { p.hand = k; world.reload(); }]);
    if (contItems) list.push([`Pôr em: ${contName}`, () => put(k)]);
    list.push(['Largar no chão', () => world.drop(p, k)]);
    return list;
  };
  const tile = (it: Item, k: number, on: () => void, selected: boolean, mine: boolean) => {
    const d = ITEMS[it.d];
    const tag = mine ? (p.hand === k ? 'mão' : p.bag === k ? 'costas' : p.wear.includes(k) ? 'vestido' : null) : null;
    return (
      <button key={k} onClick={on} className={cn('relative flex aspect-square flex-col items-center justify-center rounded-xl p-1 ring-1 active:scale-95', selected ? 'bg-amber-500/25 ring-amber-400' : tag ? 'bg-white/[0.09] ring-white/20' : 'bg-white/[0.05] ring-white/[0.06]')}>
        <ItemIcon id={it.d} size={46} fallback={d?.icon} />
        <span className="mt-1 line-clamp-2 text-center text-[9.5px] leading-[1.1] text-white/75">{d?.name ?? it.d}</span>
        {d?.stack && it.q > 1 && <span className="absolute right-1 top-0.5 text-[10px] font-bold text-amber-200">×{it.q}</span>}
        {d?.cat === 'gun' && <span className="absolute right-1 top-0.5 text-[10px] font-bold text-white/70">{it.ammo ?? 0}/{d.mag}</span>}
        {tag && <span className="absolute left-1 top-0.5 rounded bg-amber-500/80 px-1 text-[8.5px] font-bold uppercase text-black">{tag}</span>}
        {d?.dur && it.dur !== undefined && <span className="absolute bottom-1 left-2 right-2 h-[3px] overflow-hidden rounded-full bg-black/50"><span className="block h-full bg-emerald-400" style={{ width: `${Math.max(0, (it.dur / d.dur) * 100)}%` }} /></span>}
      </button>
    );
  };
  const selIt = sel !== null ? p.inv[sel] : null;
  return (
    <div className={cn('grid gap-2.5', contItems ? 'landscape:grid-cols-2' : '')}>
      {contItems && (
        <div className="rounded-2xl bg-amber-500/[0.06] p-2 ring-1 ring-amber-400/20">
          <div className="mb-2 flex items-center justify-between px-1"><p className="text-[14px] font-bold">📦 {contName}</p>{contItems.length > 0 && <button onClick={takeAll} className="rounded-full bg-amber-500 px-3 py-1 text-[12px] font-bold text-black">Pegar tudo</button>}</div>
          {contItems.length === 0 ? <p className="px-1 py-3 text-center text-[12.5px] text-white/40">Vazio.</p>
            : <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-5">{contItems.map((it, k) => tile(it, k, () => take(k), false, false))}</div>}
          <p className="mt-1.5 px-1 text-[10.5px] text-white/40">Toque num item para pegar.</p>
        </div>
      )}
      <div>
        <div className="mb-1.5 flex items-center gap-2 px-1">
          <p className="text-[14px] font-bold">{p.name}</p>
          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10"><div className={cn('h-full rounded-full', w > cap ? 'bg-red-500' : 'bg-emerald-500')} style={{ width: `${Math.min(100, (w / cap) * 100)}%` }} /></div>
          <p className={cn('text-[11px]', w > cap ? 'text-red-400' : 'text-white/50')}>{w.toFixed(1)}/{cap.toFixed(0)} kg</p>
        </div>
        {p.inv.length === 0 ? <p className="px-1 py-3 text-center text-[12.5px] text-white/40">Nada com você.</p>
          : <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-5">{p.inv.map((it, k) => tile(it, k, () => setSel(sel === k ? null : k), sel === k, true))}</div>}
        {selIt && sel !== null && (
          <div className="sticky bottom-0 mt-2 rounded-2xl bg-[#1b1c19] p-2.5 ring-1 ring-white/10">
            <p className="flex items-center gap-1.5 text-[13.5px] font-bold"><ItemIcon id={selIt.d} size={30} fallback={ITEMS[selIt.d]?.icon} /> {itemLabel(selIt, world)}</p>
            {ITEMS[selIt.d]?.desc && <p className="text-[11.5px] text-white/50">{ITEMS[selIt.d].desc}</p>}
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {act(sel).map(([l, f]) => <button key={l} onClick={() => { f(); setSel(null); refresh(); }} className={cn('rounded-full px-3 py-1.5 text-[12px] font-semibold', l === 'Largar no chão' ? 'bg-red-900/50 text-red-200' : 'bg-white/10')}>{l}</button>)}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function Craft({ world, p, refresh, close }: { world: World; p: Player; refresh: () => void; close: () => void }) {
  return (
    <div className="space-y-2">
      {RECIPES.map((r) => {
        const why = world.canCraft(p, r);
        return (
          <div key={r.id} className="rounded-2xl bg-white/[0.05] p-3">
            <div className="flex items-start gap-2">
              <div className="min-w-0 flex-1"><p className="flex items-center gap-1.5 text-[15px] font-bold">{r.out[0] ? <ItemIcon id={r.out[0]} size={28} fallback={ITEMS[r.out[0]]?.icon} /> : '🔥'} {r.name}</p><p className="text-[12px] text-white/55">{r.desc}</p>
                <p className="mt-1 text-[11.5px] text-white/45">{[...r.needs.map(([d, n]) => `${n}× ${ITEMS[d].name}`), ...(r.tools ?? []).map((t) => t.split('|').map((x) => ITEMS[x].name).join('/')), r.fire ? 'fogo' : ''].filter(Boolean).join(' · ')}</p>
                {why && <p className="mt-1 text-[11.5px] text-red-300">{why}</p>}
              </div>
              <button disabled={!!why} onClick={() => { world.craft(r.id); refresh(); close(); }} className="rounded-full bg-amber-500 px-3.5 py-1.5 text-[13px] font-bold text-black disabled:opacity-30">Fazer</button>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function Health({ world, p, refresh, close }: { world: World; p: Player; refresh: () => void; close: () => void }) {
  const meds = p.inv.map((it, k) => [it, k] as const).filter(([it]) => ITEMS[it.d]?.cat === 'med');
  const prof = PROFS.find((x) => x.id === p.prof);
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2 text-[13px] sm:grid-cols-4">
        {[['Vida', p.hp], ['Fome', 100 - p.food], ['Sede', 100 - p.water], ['Cansaço', 100 - p.energy]].map(([l, v]) => <div key={l as string} className="rounded-2xl bg-white/[0.05] p-2.5"><p className="text-white/50">{l}</p><p className="text-[18px] font-bold">{Math.round(v as number)}%</p></div>)}
      </div>
      <div className="rounded-2xl bg-white/[0.05] p-3">
        <p className="text-[15px] font-bold">Ferimentos</p>
        {p.wounds.length === 0 ? <p className="text-[13px] text-white/50">Nenhum. Continue assim.</p> : p.wounds.map((w, i) => (
          <p key={i} className="mt-1 text-[13.5px]">{w.kind === 'bite' ? '🦷 Mordida' : w.kind === 'cut' ? '🔪 Corte profundo' : '〰️ Arranhão'} · {w.band ? (w.dirty > 14 ? 'bandagem suja' : 'enfaixado') : <span className="text-red-400">sangrando</span>}{w.clean ? ' · desinfetado' : ''}{w.inf ? <span className="text-orange-400"> · infeccionado</span> : ''}</p>
        ))}
        {p.zinf > 12 && <p className="mt-2 text-[13px] text-red-400">Você está com febre forte. Algo está muito errado…</p>}
        {meds.length > 0 && <div className="mt-2 flex flex-wrap gap-1.5">{meds.map(([it, k]) => <button key={k} onClick={() => { world.use(k); refresh(); close(); }} className="rounded-full bg-white/10 px-3 py-1.5 text-[12.5px] font-semibold"><ItemIcon id={it.d} size={20} fallback={ITEMS[it.d].icon} className="-my-1 mr-1" />{ITEMS[it.d].name}</button>)}</div>}
      </div>
      <div className="rounded-2xl bg-white/[0.05] p-3">
        <p className="text-[15px] font-bold">{p.name} · {prof?.emoji} {prof?.name}</p>
        <p className="text-[12.5px] text-white/50">Sobrevivendo há {Math.floor((world.time - p.born) / 1440) + 1} dias · {p.kills} zumbis abatidos · proteção {Math.round(armorOf(p) * 100)}%</p>
        <div className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1">
          {(Object.keys(SKILL_NAMES) as (keyof typeof SKILL_NAMES)[]).map((k) => <div key={k} className="flex items-center justify-between text-[12.5px]"><span className="text-white/70">{SKILL_NAMES[k]}</span><span className="font-mono text-amber-300">{'■'.repeat(p.skills[k])}{'□'.repeat(Math.max(0, 5 - p.skills[k]))}</span></div>)}
        </div>
        {p.traits.length > 0 && <p className="mt-2 text-[12px] text-white/45">Traços: {p.traits.join(', ')}</p>}
      </div>
      <div className="rounded-2xl bg-white/[0.05] p-3 text-[12.5px] text-white/55">
        <p className="mb-1 font-bold text-white/80">Os mortos</p>
        {(Object.entries(ZTYPES)).map(([k, z]) => <p key={k}>• <b className="text-white/75">{z.name}</b>{k === 'runner' ? ': corre. Mais comum à noite.' : k === 'crawler' ? ': sem pernas, rasteja. Cuidado onde pisa.' : k === 'bloated' ? ': inchado e resistente. Mire na cabeça.' : k === 'armored' ? ': era policial ou soldado; o colete segura pancada. Tiro resolve.' : ': lento, mas nunca para. Em bando é a morte.'}</p>)}
      </div>
    </div>
  );
}

function MapView({ world, R }: { world: World; R: Renderer }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const hasMap = world.P?.inv.some((i) => i.d === 'mapa');
  useEffect(() => {
    const c = ref.current; if (!c) return; const g = c.getContext('2d')!;
    c.width = MW * 3; c.height = MH * 3; g.imageSmoothingEnabled = false;
    g.drawImage(R.miniMap(), 0, 0, MW * 3, MH * 3);
    if (!hasMap) { // névoa no que não foi explorado
      const img = g.getImageData(0, 0, MW * 3, MH * 3);
      for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) if (!R.explored[idx(x, y)]) for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) { const o = ((y * 3 + j) * MW * 3 + x * 3 + i) * 4; img.data[o] *= 0.12; img.data[o + 1] *= 0.12; img.data[o + 2] *= 0.12; }
      g.putImageData(img, 0, 0);
    }
    g.font = 'bold 11px system-ui'; g.textAlign = 'center';
    for (const z of world.m.zones) { if (!hasMap && !R.explored[idx(Math.floor(z.x + z.w / 2), Math.floor(z.y + z.h / 2))]) continue; g.fillStyle = 'rgba(0,0,0,0.7)'; g.fillText(z.name, (z.x + z.w / 2) * 3 + 1, (z.y + z.h / 2) * 3 + 1); g.fillStyle = '#f5e6c8'; g.fillText(z.name, (z.x + z.w / 2) * 3, (z.y + z.h / 2) * 3); }
    for (const b of world.m.buildings) if (b.kind !== 'casa' && (hasMap || R.explored[idx(b.x, b.y)])) { g.fillStyle = 'rgba(245,230,200,0.85)'; g.font = '9px system-ui'; g.fillText(b.name, (b.x + b.w / 2) * 3, (b.y + b.h / 2) * 3); }
    for (const q of world.players.values()) { g.fillStyle = q.id === world.me ? '#fbbf24' : '#60a5fa'; g.beginPath(); g.arc(q.x * 3, q.y * 3, 6, 0, Math.PI * 2); g.fill(); g.strokeStyle = '#000'; g.lineWidth = 2; g.stroke(); }
  }, [world, R, hasMap]);
  return (
    <div>
      <p className="mb-2 text-[13px] text-white/55">{hasMap ? 'Mapa completo da região.' : 'Você só vê o que já explorou. Ache um mapa (posto, cômodas) para ver tudo.'}</p>
      <div className="overflow-auto rounded-2xl ring-1 ring-white/10"><canvas ref={ref} style={{ width: MW * 3, height: MH * 3, imageRendering: 'pixelated' }} /></div>
      <p className="mt-2 text-[11.5px] text-white/40">🟡 você · 🔵 seu par</p>
    </div>
  );
}
export { T, TS };

/* ═════ Conversa, construção, grupo e história ═════ */
function TalkPanel({ world, id, reply, setReply, close, refresh }: { world: World; id: string; reply: string; setReply: (s: string) => void; close: () => void; refresh: () => void }) {
  const n = world.npcs.get(id);
  if (!n || n.dead) return <p className="p-2 text-[13px] text-white/50">Não há mais ninguém aqui.</p>;
  const t = talk(world, n);
  return (
    <div className="space-y-2.5">
      <div className="flex items-center gap-2">
        <div className="grid h-11 w-11 place-items-center rounded-full bg-white/10 text-[22px]">{n.look.body === 'f' ? '👩' : '👨'}</div>
        <div className="min-w-0 flex-1"><p className="text-[16px] font-bold">{n.name}</p><p className="text-[11.5px] text-white/50">{n.fac === 'grupo' ? '🟢 do seu grupo' : n.fac === 'hostil' ? '🔴 inimigo' : `⚪ desconhecido · confiança ${n.trust}`}{n.weapon ? ` · ${ITEMS[n.weapon]?.icon} ${ITEMS[n.weapon]?.name}${ITEMS[n.weapon]?.cat === 'gun' ? ` (${n.ammo})` : ''}` : ''} · ❤ {Math.round(n.hp)}</p></div>
      </div>
      <p className="rounded-2xl bg-white/[0.06] p-3 text-[14px] leading-relaxed">{reply || t.text}</p>
      <div className="flex flex-col gap-1.5">
        {t.opts.map((o) => <button key={o.act} onClick={() => { setReply(talkAct(world, n, o.act)); refresh(); }} className="rounded-xl bg-white/10 px-3 py-2.5 text-left text-[13.5px] font-semibold active:bg-amber-500 active:text-black">{o.label}</button>)}
        <button onClick={close} className="rounded-xl px-3 py-2 text-left text-[13px] text-white/50">Até mais</button>
      </div>
    </div>
  );
}
function BuildPanel({ world, p, pick }: { world: World; p: Player; pick: (id: string) => void }) {
  return (
    <div className="space-y-1.5">
      <p className="px-1 text-[12px] text-white/50">Escolha, vire o personagem para o lugar e toque em Construir. Material vem de lojas de ferragens, galpões e serrando móveis.</p>
      {BUILDS.map((b) => { const why = buildWhy(world, p, b); return (
        <button key={b.id} onClick={() => pick(b.id)} className={cn('flex w-full items-center gap-2.5 rounded-2xl p-2.5 text-left', why ? 'bg-white/[0.04]' : 'bg-emerald-600/20 ring-1 ring-emerald-400/30')}>
          <span className="text-[24px]">{b.icon}</span>
          <span className="min-w-0 flex-1"><span className="block text-[14px] font-bold">{b.name}</span><span className="block text-[11.5px] text-white/55">{b.desc}</span><span className="block text-[11px] text-white/40">{[...b.needs.map(([d, n]) => `${n}× ${ITEMS[d].name}`), ...b.tools.map((t) => t.split('|').map((x) => ITEMS[x].name).join('/'))].join(' · ')}</span>{why && <span className="block text-[11px] text-red-300">{why}</span>}</span>
        </button>); })}
    </div>
  );
}
function GroupPanel({ world, talkTo }: { world: World; talkTo: (id: string) => void }) {
  const p = world.P; const mine = [...world.npcs.values()].filter((n) => n.fac === 'grupo' && !n.dead);
  const others = [...world.npcs.values()].filter((n) => n.fac === 'neutro' && !n.dead && p && Math.hypot(n.x - p.x, n.y - p.y) < 25);
  const row = (n: typeof mine[number]) => (
    <button key={n.id} onClick={() => talkTo(n.id)} className="flex w-full items-center gap-2 rounded-2xl bg-white/[0.05] p-2.5 text-left">
      <span className="text-[20px]">{n.look.body === 'f' ? '👩' : '👨'}</span>
      <span className="min-w-0 flex-1"><span className="block text-[14px] font-bold">{n.name}</span><span className="block text-[11.5px] text-white/50">{n.fac === 'grupo' ? (n.order === 'seguir' ? '👣 seguindo você' : '✋ de guarda') : `confiança ${n.trust}/50`} · {p ? `${Math.round(Math.hypot(n.x - p.x, n.y - p.y))}m` : ''}{n.zinf > 0 ? ' · 🦷 mordido' : ''}</span></span>
      <span className="h-1.5 w-14 overflow-hidden rounded-full bg-white/10"><span className="block h-full bg-red-500" style={{ width: `${n.hp}%` }} /></span>
    </button>);
  return (
    <div className="space-y-1.5">
      <p className="px-1 text-[12px] font-bold uppercase tracking-[0.15em] text-white/45">Seu grupo ({mine.length})</p>
      {mine.length ? mine.map(row) : <p className="px-1 text-[12.5px] text-white/45">Ninguém ainda. Ganhe a confiança de sobreviventes (comida, remédio) e convide-os.</p>}
      {others.length > 0 && <p className="px-1 pt-2 text-[12px] font-bold uppercase tracking-[0.15em] text-white/45">Por perto</p>}
      {others.map(row)}
    </div>
  );
}
function StoryPanel({ world }: { world: World }) {
  const s = world.story; const ch = CHAPTERS[s.ch];
  return (
    <div className="space-y-2.5">
      {s.ended ? <div className="rounded-2xl bg-amber-500/10 p-3"><p className="text-[15px] font-bold">História concluída</p><p className="text-[12.5px] text-white/60">{s.ended === 'partiu' ? 'Você partiu no helicóptero.' : 'Você ficou com o seu povo.'} O mundo continua: explore, recrute e construa.</p></div>
        : ch && <div className="rounded-2xl bg-white/[0.06] p-3"><p className="text-[15px] font-bold">{ch.title}</p>{ch.goals.map((g) => <p key={g.id} className={cn('mt-1 text-[13px]', s.goals[g.id] && 'text-emerald-300 line-through')}>{s.goals[g.id] ? '✅' : '◻️'} {g.text}</p>)}</div>}
      <p className="px-1 text-[12px] font-bold uppercase tracking-[0.15em] text-white/45">Diário</p>
      {[...s.log].reverse().map((l, i) => <div key={i} className="rounded-2xl bg-white/[0.04] p-3"><p className="text-[13px] font-bold text-white/80">{l.t}</p><p className="mt-0.5 text-[12px] leading-relaxed text-white/55">{l.text}</p></div>)}
      {!s.log.length && <p className="px-1 text-[12.5px] text-white/40">Suas memórias aparecem aqui conforme a história avança.</p>}
    </div>
  );
}
