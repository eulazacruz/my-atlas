'use client';
/* Terra Morta — entrada do jogo: mundo do casal (co-op) ou solo, criação de personagem e salvamento. */
import { useEffect, useRef, useState } from 'react';
import { useAtlas } from '@/components/providers/AtlasProvider';
import { useEntries, useEntryActions } from '@/components/ui/Collection';
import { getSupabase } from '@/lib/supabase';
import type { Entry } from '@/lib/types';
import { firstName } from '@/lib/utils';
import { newPlayer, World, type Player } from '@/lib/zed/sim';
import { Creator, Preview, type CharSpec } from './Creator';
import { GameView } from './Game';
import { ZNet } from './net';
import { newTut } from '@/lib/zed/tutorial';

type Mode = 'coop' | 'solo';
const newest = (a: Entry[]) => [...a].sort((x, y) => (y.updatedAt ?? '').localeCompare(x.updatedAt ?? ''))[0];

export function TerraMorta() {
  const { me, partner, couple } = useAtlas();
  const worlds = useEntries('zworld');
  const chars = useEntries('zchar');
  const invites = useEntries('zinvite');
  const { put, del } = useEntryActions();
  const [screen, setScreen] = useState<'lobby' | 'create' | 'loading' | 'play'>('lobby');
  const [mode, setMode] = useState<Mode>('coop');
  const [err, setErr] = useState<string | null>(null);
  const [game, setGame] = useState<{ world: World; net: ZNet | null; entryId: string; charId: string } | null>(null);
  const [confirm, setConfirm] = useState<Mode | null>(null);
  const worldsRef = useRef(worlds); worldsRef.current = worlds;
  const charsRef = useRef(chars); charsRef.current = chars;
  // mantém o "estou jogando" fresco para o par ver
  useEffect(() => {
    if (screen !== 'play' || mode !== 'coop') return;
    const t = setInterval(() => { const mine = newest(invites.filter((i) => i.createdBy === me?.id)); if (mine) put('zinvite', { data: { ...mine.data, at: Date.now() } }, mine); }, 60_000);
    return () => clearInterval(t);
  }, [screen, mode]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!me) return null;
  const coop = newest(worlds.filter((w) => w.data.mode === 'coop'));
  const solo = newest(worlds.filter((w) => w.data.mode === 'solo' && w.createdBy === me.id));
  const myChar = (wid?: string) => newest(chars.filter((c) => c.createdBy === me.id && c.data.world === wid && !c.data.dead));
  const theirChar = (wid?: string) => newest(chars.filter((c) => c.createdBy !== me.id && c.data.world === wid && !c.data.dead));
  const partnerOnline = invites.some((i) => i.createdBy !== me.id && Date.now() - new Date(i.updatedAt ?? 0).getTime() < 90_000);

  const begin = async (m: Mode, spec?: CharSpec) => {
    setErr(null); setMode(m);
    let entry = m === 'coop' ? coop : solo;
    if (!entry) entry = put('zworld', { title: 'Terra Morta', private: m === 'solo', data: { mode: m, seed: Math.floor(Math.random() * 2 ** 31), mapv: 3, started: new Date().toISOString() } })!;
    const ce = myChar(entry.id);
    if (!ce && !spec) { setScreen('create'); return; }
    setScreen('loading');
    try {
      const world = new World(entry.data.seed, me.id, m === 'solo' ? 'solo' : 'host', entry.data.mapv ?? 1);
      let net: ZNet | null = null;
      const sb = getSupabase();
      if (m === 'coop' && sb && couple?.id) {
        net = new ZNet(sb, `${couple.id}:${entry.id}`, world, { id: me.id, name: spec?.name ?? ce?.data.p?.name ?? firstName(me.displayName) });
        const savedWait = new Promise<void>((res) => { net!.onSaved = () => res(); setTimeout(res, 3500); });
        const role = await net.start();
        world.role = role;
        if (role === 'guest') await savedWait;
        invites.filter((i) => i.createdBy === me.id).forEach((i) => del(i.id));
        put('zinvite', { title: 'Terra Morta', data: { world: entry.id, role } });
      }
      const latest = worldsRef.current.find((w) => w.id === entry!.id) ?? entry;
      if (latest.data.snap) world.restore(latest.data.snap, world.role !== 'guest');
      else if (world.role !== 'guest') world.populate();
      // personagem
      let p: Player;
      if (ce?.data.p && !spec) { p = Object.assign(newPlayer(me.id, ce.data.p.name, ce.data.p.look, ce.data.p.prof, ce.data.p.traits, world.m.start.x, world.m.start.y, world.time), ce.data.p, { action: null, sleeping: false }); }
      else {
        const s = spec!;
        p = newPlayer(me.id, s.name, s.look, s.prof, s.traits, world.m.start.x, world.m.start.y, world.time);
      }
      world.players.set(me.id, p);
      if (spec && !latest.data.snap && world.role !== 'guest') world.tut = newTut(p);
      const charEntry = ce && !spec ? ce : put('zchar', { title: p.name, data: { world: entry.id, p, dead: false } })!;
      setGame({ world, net, entryId: entry.id, charId: charEntry.id });
      setScreen('play');
    } catch (e) { setErr(String((e as Error)?.message ?? e)); setScreen('lobby'); }
  };

  const save = (final?: boolean) => {
    if (!game) return;
    const { world, net, entryId, charId } = game;
    const we = worldsRef.current.find((w) => w.id === entryId);
    if (we && world.role !== 'guest') { put('zworld', { data: { snap: world.snapshot(), day: Math.floor(world.time / 1440) + 1, by: me.id } }, we); net?.send('saved', {}); }
    const ce = charsRef.current.find((c) => c.id === charId);
    const p = world.P;
    if (ce && p) put('zchar', { title: p.name, data: { world: entryId, p: { ...p, action: null }, dead: p.dead, day: Math.floor((world.time - p.born) / 1440) + 1 } }, ce);
    if (final) { net?.stop(); }
  };

  if (screen === 'play' && game) {
    return (
      <GameView world={game.world} net={game.net} onSave={save} onExit={() => { setGame(null); setScreen('lobby'); }}
        onDead={() => { save(); setScreen('create'); }} />
    );
  }
  if (screen === 'create') {
    return (
      <div className="-mx-4 -mt-2 min-h-[80vh] bg-[#0d0e0c] px-4 pt-4">
        <p className="mb-1 text-[12px] font-bold uppercase tracking-[0.25em] text-amber-400/80">Terra Morta · {mode === 'coop' ? 'mundo do casal' : 'solo'}</p>
        <p className="mb-4 text-[24px] font-black text-white">{game ? 'Um novo sobrevivente' : 'Quem é você?'}</p>
        <Creator onCancel={() => { if (game) { setGame(null); } setScreen('lobby'); }} onDone={(spec) => {
          if (game) { // morreu: novo personagem no mesmo mundo
            const { world } = game;
            const p = newPlayer(me.id, spec.name, spec.look, spec.prof, spec.traits, world.m.start.x, world.m.start.y, world.time);
            world.players.set(me.id, p);
            const ce = put('zchar', { title: p.name, data: { world: game.entryId, p, dead: false } })!;
            setGame({ ...game, charId: ce.id }); setScreen('play'); return;
          }
          begin(mode, spec);
        }} />
      </div>
    );
  }

  const Card = ({ m, entry }: { m: Mode; entry?: Entry }) => {
    const c = myChar(entry?.id); const o = m === 'coop' ? theirChar(entry?.id) : undefined;
    return (
      <div className="overflow-hidden rounded-[24px] bg-[#16170f] ring-1 ring-white/10">
        <div className="flex items-center gap-3 p-4">
          {c?.data.p?.look ? <Preview look={c.data.p.look} size={74} /> : <div className="grid h-[74px] w-[74px] place-items-center rounded-3xl bg-white/5 text-[32px]">{m === 'coop' ? '👫' : '🧍'}</div>}
          <div className="min-w-0 flex-1 text-white">
            <p className="text-[17px] font-bold">{m === 'coop' ? 'Mundo do casal' : 'Solo'}</p>
            <p className="text-[12.5px] text-white/55">{entry ? `Dia ${entry.data.day ?? 1}${c ? ` · ${c.data.p?.name}` : ''}${o ? ` · ${o.data.p?.name}` : ''}` : m === 'coop' ? `Você e ${firstName(partner?.displayName ?? 'seu par')} na mesma cidade, ao mesmo tempo` : 'Só você contra eles'}</p>
            {entry && (entry.data.mapv ?? 1) < 3 && <p className="mt-0.5 text-[11.5px] font-semibold text-amber-300">🆕 Cidade nova com prédios abandonados — toque em Recomeçar para ver</p>}
            {m === 'coop' && partnerOnline && <p className="mt-0.5 text-[12px] font-semibold text-emerald-400">● {firstName(partner?.displayName ?? 'Seu par')} está jogando agora</p>}
          </div>
        </div>
        <div className="flex gap-2 px-4 pb-4">
          <button onClick={() => begin(m)} className="flex-1 rounded-full bg-amber-500 py-3 text-[15px] font-black uppercase tracking-wider text-black">{entry ? (c ? 'Continuar' : 'Entrar') : 'Começar'}</button>
          {entry && <button onClick={() => setConfirm(m)} className="rounded-full bg-white/10 px-4 text-[13px] font-semibold text-white/80">Recomeçar</button>}
        </div>
      </div>
    );
  };

  return (
    <div className="-mx-4 -mt-2 min-h-[80vh] bg-[radial-gradient(ellipse_at_top,#2a2a1c,#0b0b09_70%)] px-4 pb-10 pt-6 text-white">
      <p className="text-center text-[11px] font-bold uppercase tracking-[0.4em] text-amber-400/70">Sobrevivência</p>
      <h1 className="mt-1 text-center text-[44px] font-black leading-none tracking-tight" style={{ textShadow: '0 2px 0 #3a0a0a, 0 0 30px rgba(180,20,20,0.35)' }}>TERRA MORTA</h1>
      <p className="mx-auto mt-2 max-w-sm text-center text-[13.5px] leading-snug text-white/60">A cidade de Nova Esperança caiu. Saqueie casas, barrique janelas, cuide das feridas — e não deixe que te mordam.</p>
      {screen === 'loading' && <p className="mt-6 text-center text-[14px] text-white/70">Entrando no mundo…</p>}
      {err && <p className="mt-4 text-center text-[13px] text-red-400">{err}</p>}
      <div className="mx-auto mt-6 max-w-md space-y-3">
        <Card m="coop" entry={coop} />
        <Card m="solo" entry={solo} />
      </div>
      <div className="mx-auto mt-6 max-w-md rounded-[22px] bg-white/[0.04] p-4 text-[12.5px] leading-relaxed text-white/55">
        <p className="mb-1 font-bold text-white/80">Dicas para os primeiros dias</p>
        <p>• Comece pela sua casa: cozinha, banheiro e quartos têm comida, remédio e às vezes armas.</p>
        <p>• Barulho chama zumbis. Tiro chama muitos. Ande agachado quando puder.</p>
        <p>• Martelo + tábuas + pregos = janelas e portas barricadas. Ferragens Silva e o Galpão têm tudo isso.</p>
        <p>• A água e a energia acabam em alguns dias. Encha garrafas enquanto dá.</p>
        <p>• Mordida não tem cura. Arranhões e cortes às vezes também transformam.</p>
      </div>
      {confirm && (
        <div className="fixed inset-0 z-[150] grid place-items-center bg-black/70 p-6" onClick={() => setConfirm(null)}>
          <div onClick={(e) => e.stopPropagation()} className="w-full max-w-sm rounded-3xl bg-[#1a1a17] p-5 text-white">
            <p className="text-[18px] font-bold">Recomeçar {confirm === 'coop' ? 'o mundo do casal' : 'o mundo solo'}?</p>
            <p className="mt-1 text-[13.5px] text-white/60">Uma cidade nova é gerada e {confirm === 'coop' ? 'os dois perdem' : 'você perde'} os personagens e tudo o que foi saqueado.</p>
            <div className="mt-4 flex gap-2"><button onClick={() => setConfirm(null)} className="flex-1 rounded-full bg-white/10 py-2.5 font-semibold">Cancelar</button><button onClick={() => { const e = confirm === 'coop' ? coop : solo; if (e) { del(e.id); chars.filter((c) => c.data.world === e.id && c.createdBy === me.id).forEach((c) => del(c.id)); } setConfirm(null); }} className="flex-1 rounded-full bg-red-600 py-2.5 font-bold">Recomeçar</button></div>
          </div>
        </div>
      )}
    </div>
  );
}
