/* Terra Morta — pessoas (sobreviventes, grupo e inimigos), história em capítulos e construção.
   História original do Vivalo, no clima de sobrevivência dramática: os mortos são o cenário, os vivos são o perigo. */
import { CLOTHES, ITEMS, type Look } from './data';
import { blocked, hash, idx, inb, T, type Building } from './map';
import type { Player, World } from './sim';
import { acceptQuest, finishQuest, questFor, questGoal, questText } from './quests';

/* ═════════ pessoas ═════════ */
export type Fac = 'neutro' | 'grupo' | 'hostil';
export interface Npc {
  id: string; name: string; look: Look; role: string; bio: string;
  x: number; y: number; dir: number; hp: number; fac: Fac; trust: number;
  weapon: string | null; ammo: number; order: 'seguir' | 'esperar'; post: { x: number; y: number }; home: { x: number; y: number };
  cd: number; swing: number; shot: number; moving: boolean; run: boolean; think: number; target: string | null; tx: number; ty: number;
  dead: boolean; zinf: number; stay?: boolean; seed: number;
}
const NAMES_M = ['Seu Jorge', 'Caio', 'Rafael', 'Dinho', 'Wesley', 'Seu Bento', 'Ícaro', 'Davi', 'Nando', 'Luan'];
const NAMES_F = ['Júlia', 'Rosa', 'Bia', 'Tainá', 'Dona Lurdes', 'Kelly', 'Sofia', 'Nayara', 'Lívia', 'Graça'];
const BIOS = [
  'Era motorista de ônibus. Diz que ainda escuta os passageiros batendo no vidro.',
  'Trabalhava no mercado. Conhece cada prateleira da cidade.',
  'Perdeu a família na primeira noite. Fala pouco.',
  'Era professora da escola estadual. Guarda um caderno com o nome de todos os alunos.',
  'Mecânico. Jura que consegue fazer um carro andar de novo.',
  'Estudante de enfermagem. Sabe costurar ferida.',
  'Vendia churrasquinho na praça. Ainda sorri, de vez em quando.',
  'Ex-segurança de banco. Não larga o cassetete.',
];
export const NPC_SPEED = 2.4;

export function makeNpc(w: World, o: Partial<Npc> & { id: string; x: number; y: number }): Npc {
  const s = Math.floor(hash(o.x * 13, o.y * 7, w.m.seed) * 1e6);
  const R = (n: number) => hash(s, n, 41);
  const body: 'm' | 'f' = o.look?.body ?? (R(1) < 0.5 ? 'm' : 'f');
  const look: Look = o.look ?? { body, skin: Math.floor(R(2) * 6), hair: Math.floor(R(3) * 6), hairStyle: (['curto', 'raspado', 'longo', 'rabo', 'boné', 'careca'] as const)[Math.floor(R(4) * 6)], beard: body === 'm' && R(5) < 0.5, shirt: CLOTHES[Math.floor(R(6) * CLOTHES.length)], pants: CLOTHES[Math.floor(R(7) * CLOTHES.length)], top: (['camiseta', 'manga', 'jaqueta', 'regata'] as const)[Math.floor(R(8) * 4)] };
  const names = look.body === 'm' ? NAMES_M : NAMES_F;
  return {
    name: names[Math.floor(R(9) * names.length)], role: 'avulso', bio: BIOS[Math.floor(R(10) * BIOS.length)], dir: 0, hp: 100, fac: 'neutro', trust: Math.floor(R(11) * 30),
    weapon: R(12) < 0.6 ? (['taco', 'cano', 'facao', 'faca', 'martelo'] as const)[Math.floor(R(13) * 5)] : null, ammo: 0, order: 'esperar',
    post: { x: o.x, y: o.y }, home: { x: o.x, y: o.y }, cd: 0, swing: 0, shot: 0, moving: false, run: false, think: 0, target: null, tx: o.x, ty: o.y, dead: false, zinf: 0, seed: s,
    ...o, look,
  } as Npc;
}

/* ═════════ construção ═════════ */
export interface BuildDef { id: string; name: string; icon: string; desc: string; needs: [string, number][]; tools: string[]; time: number; kind: 'wall' | 'gate' | 'obj'; obj?: 'bau' | 'cama_imp' | 'coletor' | 'horta' | 'estacas' }
export const BUILDS: BuildDef[] = [
  { id: 'muro', name: 'Muro de tábuas', icon: '🧱', desc: 'Bloqueia a passagem. Zumbis precisam derrubar.', needs: [['tabua', 3], ['pregos', 4]], tools: ['martelo'], time: 5, kind: 'wall' },
  { id: 'portao', name: 'Portão', icon: '🚪', desc: 'Abre e fecha. Dá para barricar.', needs: [['tabua', 4], ['pregos', 4]], tools: ['martelo'], time: 6, kind: 'gate' },
  { id: 'estacas', name: 'Estacas afiadas', icon: '🪵', desc: 'Machucam e atrasam os zumbis que passam por cima.', needs: [['tabua', 2]], tools: ['faca|facao|machado'], time: 4, kind: 'obj', obj: 'estacas' },
  { id: 'bau', name: 'Baú', icon: '🧰', desc: 'Guarda itens na base.', needs: [['tabua', 3], ['pregos', 2]], tools: ['martelo'], time: 4, kind: 'obj', obj: 'bau' },
  { id: 'cama', name: 'Cama improvisada', icon: '🛏️', desc: 'Para dormir em segurança.', needs: [['tabua', 2], ['trapo', 3]], tools: [], time: 4, kind: 'obj', obj: 'cama_imp' },
  { id: 'coletor', name: 'Coletor de chuva', icon: '🪣', desc: 'Água limpa todo dia.', needs: [['tabua', 2], ['trapo', 2], ['garrafavazia', 2]], tools: [], time: 5, kind: 'obj', obj: 'coletor' },
  { id: 'horta', name: 'Horta', icon: '🌱', desc: 'Plante sementes; colha em 1 dia.', needs: [['sementes', 1]], tools: ['pa'], time: 6, kind: 'obj', obj: 'horta' },
];
export interface Built { k: string; x: number; y: number; obj?: number; under?: number }
export function canPlace(w: World, x: number, y: number) {
  if (!inb(x, y)) return false; const i = idx(x, y); const t = w.m.tiles[i];
  if (t === T.WALL || t === T.DOOR || t === T.WINDOW || t === T.WATER || t === T.TREE || t === T.FENCE || t === T.WOODWALL) return false;
  if (w.m.objAt[i] >= 0) return false;
  for (const p of w.players.values()) if (Math.floor(p.x) === x && Math.floor(p.y) === y) return false;
  for (const n of w.npcs.values()) if (!n.dead && Math.floor(n.x) === x && Math.floor(n.y) === y) return false;
  return true;
}
export function buildWhy(w: World, p: Player, b: BuildDef): string | null {
  for (const [d, n] of b.needs) if (w.count(p, d) < n) return `Falta: ${n}× ${ITEMS[d].name} (tem ${w.count(p, d)})`;
  for (const t of b.tools) if (!t.split('|').some((x) => w.count(p, x))) return `Falta: ${t.split('|').map((x) => ITEMS[x].name).join(' ou ')}`;
  return null;
}
/** aplica uma construção no mapa (também usado ao carregar o jogo salvo) */
export function applyBuild(w: World, b: Built) {
  const def = BUILDS.find((d) => d.id === b.k); if (!def) return;
  const i = idx(b.x, b.y);
  if (def.kind === 'wall') { b.under = b.under ?? w.m.tiles[i]; w.m.tiles[i] = T.WOODWALL; w.wallHp.set(i, w.wallHp.get(i) ?? 220); }
  else if (def.kind === 'gate') { b.under = b.under ?? w.m.tiles[i]; w.m.tiles[i] = T.DOOR; if (!w.m.doors.has(i)) w.m.doors.set(i, { open: false, locked: false, hp: 160, bar: 0 }); }
  else if (def.obj) {
    const o = { id: w.m.objs.length, x: b.x, y: b.y, w: 1, h: 1, type: def.obj, solid: def.obj !== 'estacas' && def.obj !== 'horta', built: true, loot: def.obj === 'bau' ? 'vazio' : undefined, bed: def.obj === 'cama_imp', water: def.obj === 'coletor', grow: def.obj === 'horta' ? w.time : undefined };
    w.m.objs.push(o as never); w.m.objAt[i] = o.id; b.obj = o.id;
  }
  w.mapRev++; w.dirty.add(Math.floor(b.y / 16) * 100 + Math.floor(b.x / 16));
}
export function removeBuild(w: World, i: number) {
  const k = w.built.findIndex((b) => idx(b.x, b.y) === i); if (k < 0) return;
  const b = w.built[k]; w.built.splice(k, 1);
  if (b.under !== undefined) w.m.tiles[i] = b.under;
  w.wallHp.delete(i); w.m.doors.delete(i);
  if (b.obj !== undefined) { w.m.objAt[i] = -1; }
  w.mapRev++; w.dirty.add(Math.floor(b.y / 16) * 100 + Math.floor(b.x / 16));
}

/* ═════════ história ═════════ */
export interface StoryState { ch: number; goals: Record<string, boolean>; flags: Record<string, number>; log: { t: string; text: string }[]; show: number; ended?: 'partiu' | 'ficou' }
export interface Goal { id: string; text: string; where?: (w: World) => { x: number; y: number } | null; check: (w: World) => boolean; hidden?: boolean }
export interface Chapter { title: string; intro: string[]; voice?: string; goals: Goal[]; start?: (w: World) => void; done?: (w: World) => void }

const B = (w: World, kind: string) => { const p = w.P; let best: Building | null = null, bd = 1e9; for (const b of w.m.buildings) if (b.kind === kind) { const d = p ? Math.hypot(b.x + b.w / 2 - p.x, b.y + b.h / 2 - p.y) : 0; if (d < bd) { bd = d; best = b; } } return best; };
const church = (w: World) => w.m.buildings.find((b) => b.kind === 'igreja') ?? null;
const police = (w: World) => w.m.buildings.find((b) => b.kind === 'policia' && b.name.startsWith('Delegacia')) ?? null;
const army = (w: World) => w.m.buildings.find((b) => b.name === 'Barracão do Exército') ?? null;
const center = (b: Building | null) => (b ? { x: b.x + b.w / 2, y: b.y + b.h / 2 } : null);
const inside = (w: World, b: Building | null) => { const p = w.P; return !!b && !!p && p.x >= b.x && p.y >= b.y && p.x < b.x + b.w && p.y < b.y + b.h; };
const freeSpot = (w: World, b: Building, k: number) => { for (let t = 0; t < 80; t++) { const x = b.x + 1 + Math.floor(hash(k, t, 5) * (b.w - 2)), y = b.y + 1 + Math.floor(hash(k, t, 6) * (b.h - 2)); if (!blocked(w.m, x, y)) return { x: x + 0.5, y: y + 0.5 }; } return { x: b.x + b.w / 2, y: b.y + b.h / 2 }; };
const npcBy = (w: World, role: string) => [...w.npcs.values()].find((n) => n.role === role);
const clearZeds = (w: World, b: Building, m = 3) => { for (const z of [...w.zeds.values()]) if (z.x > b.x - m && z.y > b.y - m && z.x < b.x + b.w + m && z.y < b.y + b.h + m) w.zeds.delete(z.id); };
const addNpc = (w: World, n: Npc) => { w.npcs.set(n.id, n); w.emit({ t: 'npc', n }); };

export const CHAPTERS: Chapter[] = [
  {
    title: 'Capítulo 1 — O Silêncio',
    intro: ['Faz nove dias que Nova Esperança parou de responder.', 'Primeiro vieram as sirenes. Depois os gritos. Agora só sobrou o barulho de pés se arrastando no asfalto.', 'A comida acabou ontem. A água da torneira está com gosto de ferrugem. Ficar trancado aqui é morrer devagar.'],
    goals: [
      { id: 'revirar', text: 'Revire os armários da sua casa', check: (w) => !!w.story.flags.lootHome },
      { id: 'arma', text: 'Arrume algo para se defender e empunhe', check: (w) => { const p = w.P; const it = p && p.hand >= 0 ? p.inv[p.hand] : null; return !!it && (ITEMS[it.d]?.cat === 'melee' || ITEMS[it.d]?.cat === 'gun'); } },
      { id: 'radio', text: 'Ligue o velho rádio da sala (ação na sua casa)', check: (w) => !!w.story.flags.radio1 },
    ],
  },
  {
    title: 'Capítulo 2 — A Voz no Rádio',
    voice: '📻 “…se alguém estiver ouvindo… aqui é o Padre Antônio, da Igreja Matriz. Temos muros, temos água do poço. Ninguém precisa morrer sozinho. Venham antes de escurecer…”',
    intro: ['A voz no rádio é cansada, mas firme. Pela primeira vez em nove dias, você não está sozinho.', 'A Igreja Matriz fica no centro, onde os mortos são mais numerosos. Vá devagar. Faça silêncio.'],
    start: (w) => {
      const b = church(w); if (!b) return; clearZeds(w, b, 1);
      if (!npcBy(w, 'padre')) { const s = freeSpot(w, b, 1); addNpc(w, makeNpc(w, { id: 'padre', role: 'padre', name: 'Padre Antônio', x: s.x, y: s.y, bio: 'Pároco da Matriz há 22 anos. Já enterrou metade da cidade. Não deixou de acreditar.', look: { body: 'm', skin: 1, hair: 5, hairStyle: 'raspado', beard: true, shirt: '#1f1f22', pants: '#2b2b2f', top: 'manga' }, weapon: null, trust: 70, stay: true })); }
      if (!npcBy(w, 'cida')) { const s = freeSpot(w, b, 2); addNpc(w, makeNpc(w, { id: 'cida', role: 'cida', name: 'Dona Cida', x: s.x, y: s.y, bio: 'Benzedeira do bairro. Cortou a mão numa janela quebrada fugindo.', look: { body: 'f', skin: 4, hair: 6, hairStyle: 'rabo', beard: false, shirt: '#5a4a6a', pants: '#3c4a5c', top: 'manga' }, weapon: null, trust: 50, stay: true })); }
    },
    goals: [
      { id: 'chegar', text: 'Chegue à Igreja Matriz', where: (w) => center(church(w)), check: (w) => inside(w, church(w)) || !!w.story.flags.metPadre },
      { id: 'padre', text: 'Fale com o Padre Antônio', where: (w) => { const n = npcBy(w, 'padre'); return n ? { x: n.x, y: n.y } : null; }, check: (w) => !!w.story.flags.metPadre },
    ],
  },
  {
    title: 'Capítulo 3 — Febre',
    intro: ['Dona Cida treme num banco da igreja. O corte na mão infeccionou.', '— Não foi mordida, juro por Deus — ela repete, sem que ninguém pergunte.', 'Sem antibiótico ela não passa desta semana. A Farmácia Popular fica a poucas quadras… e está cheia deles.'],
    goals: [
      { id: 'remedio', text: 'Consiga antibiótico (farmácia ou hospital)', where: (w) => center(B(w, 'farmacia')), check: (w) => !!w.story.flags.gaveAntib || (!!w.P && w.count(w.P, 'antibiotico') > 0) },
      { id: 'entregar', text: 'Entregue o antibiótico a Dona Cida', where: (w) => { const n = npcBy(w, 'cida'); return n ? { x: n.x, y: n.y } : null; }, check: (w) => !!w.story.flags.gaveAntib },
    ],
    done: (w) => {
      for (const r of ['padre', 'cida']) { const n = npcBy(w, r); if (n && !n.dead) { n.fac = 'grupo'; n.order = 'esperar'; n.post = { x: n.x, y: n.y }; w.emit({ t: 'npc', n }); } }
      const b = church(w); if (b) { const s = freeSpot(w, b, 9); w.setPile({ id: 'ferramentas_padre', x: s.x, y: s.y, items: [{ d: 'martelo', q: 1, dur: 100 }, { d: 'tabua', q: 10 }, { d: 'pregos', q: 24 }, { d: 'serrote', q: 1 }, { d: 'pa', q: 1, dur: 90 }, { d: 'sementes', q: 2 }, { d: 'trapo', q: 4 }] }); }
    },
  },
  {
    title: 'Capítulo 4 — Paredes',
    intro: ['Cida dorme pela primeira vez em dias. O padre te chama até a sacristia.', '— Portas não seguram uma horda, filho. Mas paredes, gente unida e um pouco de fé seguram quase tudo.', 'Ele deixou ferramentas e tábuas perto do altar. Transforme a igreja num lar.'],
    goals: [
      { id: 'defesas', text: 'Construa 3 defesas perto da igreja (muro, portão ou estacas)', where: (w) => center(church(w)), check: (w) => { const c = center(church(w)); return !!c && w.built.filter((b) => ['muro', 'portao', 'estacas'].includes(b.k) && Math.hypot(b.x - c.x, b.y - c.y) < 26).length >= 3; } },
      { id: 'lar', text: 'Construa uma cama, baú, coletor ou horta na base', where: (w) => center(church(w)), check: (w) => { const c = center(church(w)); return !!c && w.built.some((b) => ['bau', 'cama', 'coletor', 'horta'].includes(b.k) && Math.hypot(b.x - c.x, b.y - c.y) < 30); } },
    ],
  },
  {
    title: 'Capítulo 5 — Os Lobos',
    voice: '📻 “…igreja, tão me ouvindo? Aqui é o Brito. A delegacia agora é dos Lobos, e a cidade também. A gente pegou uma enfermeira de vocês tentando roubar nossos remédios. Querem ela viva? Venham buscar.”',
    intro: ['Ninguém na igreja conhece enfermeira nenhuma. Mas uma voz de mulher grita ao fundo da transmissão antes do rádio cortar.', 'O padre fecha os olhos. — Os mortos não escolhem. Os vivos, sim.', 'A Delegacia de Polícia fica no centro. Eles têm armas. Você vai precisar de mais do que um taco.'],
    start: (w) => {
      const b = police(w); if (!b) return; clearZeds(w, b, 2);
      const guns = ['pistola', 'espingarda', 'pistola', 'fuzil'];
      if (!npcBy(w, 'brito')) { const s = freeSpot(w, b, 11); addNpc(w, makeNpc(w, { id: 'brito', role: 'brito', name: 'Brito', x: s.x, y: s.y, fac: 'hostil', bio: 'Ex-carcereiro. Acha que o fim do mundo finalmente lhe deu o que merecia.', look: { body: 'm', skin: 2, hair: 0, hairStyle: 'raspado', beard: true, shirt: '#2b2b2f', pants: '#1f1f22', top: 'jaqueta', shoes: '#1c1814' }, weapon: 'revolver', ammo: 30, hp: 140, stay: true })); }
      for (let k = 0; k < 4; k++) { const id = `lobo${k}`; if (w.npcs.has(id)) continue; const s = freeSpot(w, b, 20 + k); addNpc(w, makeNpc(w, { id, role: 'lobo', name: 'Lobo', x: s.x, y: s.y, fac: 'hostil', bio: '', weapon: guns[k], ammo: 40, hp: 90, look: { body: k === 2 ? 'f' : 'm', skin: k, hair: k, hairStyle: 'raspado', beard: k % 2 === 0, shirt: '#2b2b2f', pants: '#3c4a5c', top: 'jaqueta' } })); }
      if (!npcBy(w, 'marina')) { const s = freeSpot(w, b, 30); addNpc(w, makeNpc(w, { id: 'marina', role: 'marina', name: 'Marina', x: s.x, y: s.y, bio: 'Enfermeira do Hospital Municipal. Viu o hospital cair na primeira noite.', look: { body: 'f', skin: 1, hair: 1, hairStyle: 'rabo', beard: false, shirt: '#a0a0a0', pants: '#3c4a5c', top: 'manga' }, weapon: null, trust: 40, stay: true })); }
    },
    goals: [
      { id: 'lobos', text: 'Enfrente os Lobos na Delegacia', where: (w) => center(police(w)), check: (w) => [...w.npcs.values()].filter((n) => (n.role === 'lobo' || n.role === 'brito') && !n.dead && n.fac === 'hostil').length === 0 },
      { id: 'marina', text: 'Liberte Marina', where: (w) => { const n = npcBy(w, 'marina'); return n ? { x: n.x, y: n.y } : null; }, check: (w) => !!w.story.flags.marina },
    ],
  },
  {
    title: 'Capítulo 6 — A Noite Mais Longa',
    intro: ['Marina limpa o sangue das mãos devagar.', '— Eles tinham um rádio militar. Ouvi tudo: o exército ainda tira gente da região. Um helicóptero, uma vez por semana, no Posto Militar a leste.', '— Mas se a gente chamar por esse rádio… todo morto num raio de quilômetros vai ouvir.', 'Alguém precisa ir. E a igreja precisa aguentar até o amanhecer.'],
    goals: [
      { id: 'radiomil', text: 'Use o rádio do Barracão do Exército (Posto Militar)', where: (w) => center(army(w)), check: (w) => !!w.story.flags.calledArmy },
      { id: 'noite', text: 'Volte à igreja e sobreviva até o amanhecer', where: (w) => center(church(w)), check: (w) => !!w.story.flags.calledArmy && w.time >= (w.story.flags.dawn ?? 1e12) },
    ],
  },
  {
    title: 'Capítulo 7 — Esperança',
    intro: ['O sol nasce vermelho sobre corpos que não vão mais levantar.', 'Ao longe, o som das hélices.', 'O helicóptero tem lugar para uma pessoa. Só uma.'],
    goals: [
      { id: 'decidir', text: 'Decida o seu destino no Posto Militar', where: (w) => center(army(w)), check: (w) => !!w.story.ended },
    ],
  },
];

export function newStory(): StoryState { return { ch: 0, goals: {}, flags: {}, log: [], show: 0 }; }

/** confere objetivos (anfitrião/solo, uma vez por segundo) */
export function storyTick(w: World) {
  const s = w.story; const ch = CHAPTERS[s.ch]; if (!ch || s.ended) return;
  let changed = false;
  for (const g of ch.goals) if (!s.goals[g.id] && g.check(w)) { s.goals[g.id] = true; changed = true; w.say(`✔ ${g.text}`, '#86efac'); }
  // eventos da noite
  if (s.ch === 5 && s.flags.calledArmy && w.role !== 'guest') hordeTick(w);
  if (ch.goals.every((g) => s.goals[g.id])) {
    ch.done?.(w);
    s.log.push({ t: ch.title, text: ch.intro.join(' ') });
    s.ch += 1; s.goals = {};
    const next = CHAPTERS[s.ch];
    if (next) { next.start?.(w); s.show = s.ch; if (next.voice) w.say(next.voice, '#a5b4fc'); }
    changed = true;
  }
  if (changed) w.emit({ t: 'story', s });
}
function hordeTick(w: World) {
  const c = center(church(w)); if (!c) return;
  const f = w.story.flags;
  if ((f.hordeSpawned ?? 0) < 70 && Math.random() < 0.25) {
    const a = Math.random() * Math.PI * 2, r = 30 + Math.random() * 12;
    const z = w.spawnZ(c.x + Math.cos(a) * r, c.y + Math.sin(a) * r, Math.random() < 0.15 ? 'runner' : 'walker');
    if (z) { z.st = 'invest'; z.tx = c.x; z.ty = c.y; f.hordeSpawned = (f.hordeSpawned ?? 0) + 1; }
  }
}

/** ações especiais da história perto do jogador */
export function storyActions(w: World, p: Player): { label: string; key: string }[] {
  const s = w.story; const out: { label: string; key: string }[] = [];
  const home = w.m.buildings.find((b) => b.name === 'Sua casa');
  if (s.ch === 0 && s.goals.revirar && s.goals.arma && !s.flags.radio1 && inside(w, home ?? null)) out.push({ label: '📻 Ligar o rádio', key: 'story:radio1' });
  const a = army(w);
  if (s.ch === 5 && !s.flags.calledArmy && a && Math.hypot(p.x - (a.x + a.w / 2), p.y - (a.y + a.h / 2)) < 8) out.push({ label: '📡 Usar o rádio militar', key: 'story:army' });
  if (s.ch === 6 && !s.ended && a && Math.hypot(p.x - (a.x + a.w / 2), p.y - (a.y + a.h / 2)) < 12) { out.push({ label: '🚁 Embarcar no helicóptero', key: 'story:partir' }); out.push({ label: '🏚️ Ficar com o grupo', key: 'story:ficar' }); }
  return out;
}
export function storyAct(w: World, key: string) {
  const s = w.story;
  if (key === 'radio1') { s.flags.radio1 = 1; w.say('📻 Chiado… e então uma voz.', '#a5b4fc'); }
  if (key === 'army') {
    s.flags.calledArmy = 1;
    const day = Math.floor(w.time / 1440); const h = (w.time / 60) % 24;
    s.flags.dawn = (h < 6 ? day : day + 1) * 1440 + 6 * 60;
    w.say('📡 “…Posto Ômega, recebido. Resgate ao amanhecer. Aguentem firme.” Um rugido cresce pela cidade inteira.', '#fbbf24');
    w.noise(w.P.x, w.P.y, 90);
  }
  if (key === 'partir' || key === 'ficar') {
    s.ended = key === 'partir' ? 'partiu' : 'ficou'; s.show = 99;
    const e = { t: 'heli' as const, x0: -10, y0: w.P.y - 10, x1: 240, y1: w.P.y + 20, at: w.time };
    w.heli = e; w.emit(e);
  }
  w.emit({ t: 'story', s });
}
export const ENDINGS = {
  partiu: ['Você sobe no helicóptero. Lá embaixo, o padre ergue a mão. Cida chora. Marina não olha.', 'Nova Esperança encolhe até virar um ponto cinza no meio do verde.', 'Você está vivo. Isso deveria bastar.', '— FIM — (mas o mundo continua: seu sobrevivente segue na cidade em modo livre)'],
  ficou: ['Você dá as costas para o helicóptero.', 'A igreja tem muros, uma horta, um poço — e gente que confia em você. Isso é mais do que o mundo inteiro tem agora.', 'O padre toca o sino. Pela primeira vez, ele não chama os mortos. Chama os vivos.', '— FIM — (sua comunidade continua: recrute, construa e sobreviva)'],
};

/* ═════════ conversa ═════════ */
export interface Talk { text: string; opts: { label: string; act: string }[] }
const has = (w: World, d: string) => !!w.P && w.count(w.P, d) > 0;
const FOOD = ['feijao', 'atum', 'sardinha', 'biscoito', 'barra', 'pao', 'maca', 'milho', 'arrozcozido', 'carneassada', 'mel'];
export function talk(w: World, n: Npc): Talk {
  const s = w.story; const opts: Talk['opts'] = [];
  let text = '';
  if (n.fac === 'hostil') return { text: n.role === 'brito' ? '— Mais um passo e eu te deixo pros mortos.' : '— Some daqui.', opts: [] };
  if (n.role === 'padre') {
    if (!s.flags.metPadre) { text = '— Graças a Deus, mais alguém vivo. Entre, entre. Não temos muito, mas temos uns aos outros. Preciso te pedir um favor: Dona Cida está ardendo em febre. A mão dela infeccionou. Sem antibiótico… você sabe.'; opts.push({ label: 'Vou buscar o remédio', act: 'metPadre' }); }
    else text = s.ch >= 6 ? '— Seja qual for a sua escolha, você salvou esta gente.' : s.ch >= 4 ? '— Os Lobos… eram nossos vizinhos. Tome cuidado lá dentro.' : s.ch === 3 ? '— Muro de tábua, pregos bem batidos. Estacas na frente. Os mortos não pensam, mas são muitos.' : '— A farmácia é na rua de cima. Vá pela sombra.';
  } else if (n.role === 'cida') {
    text = s.flags.gaveAntib ? '— Benza Deus, meu filho. Já tô melhor. Vou cuidar da horta, se você fizer uma.' : '— Tá doendo… mas não foi mordida, eu juro…';
    if (!s.flags.gaveAntib && has(w, 'antibiotico')) opts.push({ label: '💉 Entregar antibiótico', act: 'antib' });
  } else if (n.role === 'marina') {
    if (!s.flags.marina) { text = '— Vocês… vieram mesmo? Eu achei que ninguém… Me tira daqui, por favor. Eu sei costurar ferida, sei cuidar de febre. Eu ajudo vocês.'; opts.push({ label: 'Venha comigo', act: 'marina' }); }
    else text = '— Se alguém se ferir, me chame. Tenho mãos firmes, mesmo quando o resto treme.';
  } else text = n.fac === 'grupo' ? `— ${['Tô contigo.', 'Fala, chefe.', 'O que a gente faz agora?', 'Tô de olho na rua.'][Math.floor(hash(n.seed, Math.floor(w.time / 30), 2) * 4)]}` : n.trust < 20 ? '— Fica longe. Eu não confio em ninguém.' : n.trust < 50 ? '— Você não parece um deles… ainda.' : '— Talvez juntos a gente tenha mais chance.';
  if (n.role === 'refem' && n.fac === 'neutro') { text = '— Graças a Deus! Foi meu irmão que te mandou? Me tira daqui, eu vou atrás de você.'; opts.push({ label: '👣 Venha comigo', act: 'qFree' }); }
  { const q = questFor(w, n);
    if (q && !q.done) {
      if (!q.accepted) { text = `— ${questText(w, q)}`; opts.unshift({ label: '✅ Aceitar o pedido', act: 'qAccept' }); }
      else if (q.kind === 'buscar' && w.P && w.count(w.P, q.item!) >= (q.n ?? 1)) opts.unshift({ label: `🎁 Entregar ${q.n}× ${ITEMS[q.item!]?.name}`, act: 'qGive' });
      else if (q.kind === 'limpar' && !questGoal(w, q).text.startsWith('Limpar')) opts.unshift({ label: '✅ O prédio está limpo', act: 'qDone' });
      else if (q.accepted) text = `— ${questGoal(w, q).text}. Estou contando com você.`;
    }
  }
  if (n.fac === 'grupo') {
    opts.push(n.order === 'seguir' ? { label: '✋ Espere aqui', act: 'esperar' } : { label: '👣 Me siga', act: 'seguir' });
    const p = w.P; const it = p && p.hand >= 0 ? p.inv[p.hand] : null;
    if (it && (ITEMS[it.d]?.cat === 'melee' || ITEMS[it.d]?.cat === 'gun')) opts.push({ label: `🎁 Dar ${ITEMS[it.d].name}`, act: 'darArma' });
    const am = n.weapon ? ITEMS[n.weapon]?.ammo : undefined; if (am && has(w, am)) opts.push({ label: `🎁 Dar ${ITEMS[am].name}`, act: 'darMuni' });
    if (FOOD.some((d) => has(w, d)) && n.hp < 100) opts.push({ label: '🍖 Dar comida (cura)', act: 'comida' });
    if (!['padre', 'cida', 'marina'].includes(n.role)) opts.push({ label: '👋 Sair do grupo', act: 'sair' });
  } else if (n.fac === 'neutro' && n.role === 'avulso') {
    opts.push({ label: '🗣️ Quem é você?', act: 'bio' });
    if (FOOD.some((d) => has(w, d)) || has(w, 'agua')) opts.push({ label: '🍖 Oferecer comida/água', act: 'comida' });
    if (has(w, 'bandagem') || has(w, 'analgesico')) opts.push({ label: '🩹 Oferecer remédio', act: 'remedio' });
    opts.push({ label: '🤝 Convidar para o grupo', act: 'convidar' });
  }
  return { text, opts };
}
/** executa a escolha; devolve uma fala de resposta */
export function talkAct(w: World, n: Npc, act: string): string {
  const s = w.story; const p = w.P; let r = '';
  const give1 = (ds: string[]) => { const k = p.inv.findIndex((x) => ds.includes(x.d)); if (k < 0) return false; w.takeFromInv(p, k, 1); return true; };
  switch (act) {
    case 'metPadre': s.flags.metPadre = 1; r = '— Que Deus te acompanhe. E volte. Por favor, volte.'; break;
    case 'antib': if (give1(['antibiotico'])) { s.flags.gaveAntib = 1; r = '— Ai, meu filho… obrigada. Obrigada.'; } break;
    case 'marina': s.flags.marina = 1; n.fac = 'grupo'; n.order = 'seguir'; n.stay = false; r = '— Obrigada. Eu não vou esquecer.'; break;
    case 'seguir': n.order = 'seguir'; r = '— Tô logo atrás.'; break;
    case 'esperar': n.order = 'esperar'; n.post = { x: n.x, y: n.y }; r = '— Fico aqui de guarda.'; break;
    case 'darArma': { const it = p.inv[p.hand]; if (it) { if (n.weapon) w.addToInv(p, { d: n.weapon, q: 1, ammo: ITEMS[n.weapon]?.cat === 'gun' ? 0 : undefined, dur: ITEMS[n.weapon]?.dur }); n.weapon = it.d; n.ammo += it.ammo ?? 0; w.takeFromInv(p, p.hand, 1); r = '— Valeu. Vou fazer bom uso.'; } break; }
    case 'darMuni': { const am = n.weapon ? ITEMS[n.weapon]?.ammo : undefined; if (am) { const q = w.count(p, am); w.consume(p, am, q); n.ammo += q; r = `— ${q} balas. Vou contar cada uma.`; } break; }
    case 'comida': if (give1([...FOOD, 'agua'])) { n.hp = Math.min(100, n.hp + 30); n.trust += 20; r = '— Fazia dias que eu não comia direito.'; } break;
    case 'remedio': if (give1(['bandagem', 'analgesico'])) { n.trust += 25; n.hp = Math.min(100, n.hp + 20); r = '— Você é diferente dos outros.'; } break;
    case 'bio': n.trust += 3; r = `— ${n.bio}`; break;
    case 'convidar': {
      const size = [...w.npcs.values()].filter((x) => x.fac === 'grupo' && !x.dead).length;
      if (size >= 7) r = '— Vocês já são muitos. Comida não dá para todo mundo.';
      else if (n.trust >= 50) { n.fac = 'grupo'; n.order = 'seguir'; r = '— Tá bom. Eu vou com vocês.'; }
      else r = `— Eu nem te conheço. (confiança ${n.trust}/50)`;
      break;
    }
    case 'qAccept': { const q = questFor(w, n); if (q) { acceptQuest(w, q); r = '— Obrigado. De verdade. Volta inteiro.'; } break; }
    case 'qGive': { const q = questFor(w, n); if (q?.item && w.count(p, q.item) >= (q.n ?? 1)) { w.consume(p, q.item, q.n ?? 1); r = finishQuest(w, q); n.trust = Math.max(n.trust, 70); } break; }
    case 'qDone': { const q = questFor(w, n); if (q) { r = finishQuest(w, q); n.trust = Math.max(n.trust, 70); } break; }
    case 'qFree': n.fac = 'grupo'; n.order = 'seguir'; n.stay = false; r = '— Vamos. Eu fico perto de você.'; break;
    case 'sair': n.fac = 'neutro'; n.order = 'esperar'; n.home = { x: n.x, y: n.y }; r = '— Boa sorte. De verdade.'; break;
  }
  w.emit({ t: 'npc', n }); w.emit({ t: 'story', s });
  return r;
}

/* ═════════ comportamento das pessoas (anfitrião/solo) ═════════ */
const ang = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
export function updateNpcs(w: World, dt: number) {
  const alivePlayers = [...w.players.values()].filter((p) => !p.dead);
  const gh = dt / 120;
  for (const n of w.npcs.values()) {
    if (n.dead) continue;
    n.cd = Math.max(0, n.cd - dt); n.swing = Math.max(0, n.swing - dt); n.shot = Math.max(0, n.shot - dt);
    if (n.zinf > 0) { n.zinf += gh * 30; if (n.zinf > 30) { killNpc(w, n, true); continue; } }
    // longe de todo mundo: congela
    let near = 1e9; for (const p of alivePlayers) near = Math.min(near, Math.hypot(p.x - n.x, p.y - n.y));
    if (near > 70) continue;
    n.think -= dt;
    if (n.think <= 0) {
      n.think = 0.3 + Math.random() * 0.2;
      n.target = null; let best = 1e9;
      const sight = n.fac === 'hostil' ? 14 : n.fac === 'grupo' ? 10 : 6;
      for (const z of w.zeds.values()) { const d = Math.hypot(z.x - n.x, z.y - n.y); if (d < Math.min(sight, n.weapon ? sight : 3.5) && d < best && w.los(n.x, n.y, z.x, z.y)) { best = d; n.target = `z:${z.id}`; } }
      if (n.fac === 'hostil') {
        for (const p of alivePlayers) { const d = Math.hypot(p.x - n.x, p.y - n.y); const sd = p.sneak ? sight * 0.55 : sight; if (d < sd && d < best + 4 && w.los(n.x, n.y, p.x, p.y)) { best = d; n.target = `p:${p.id}`; } }
        for (const m of w.npcs.values()) if (m.fac === 'grupo' && !m.dead) { const d = Math.hypot(m.x - n.x, m.y - n.y); if (d < sight && d < best && w.los(n.x, n.y, m.x, m.y)) { best = d; n.target = `n:${m.id}`; } }
      } else if (n.weapon) {
        for (const m of w.npcs.values()) if (m.fac === 'hostil' && !m.dead) { const d = Math.hypot(m.x - n.x, m.y - n.y); if (d < sight && d < best && w.los(n.x, n.y, m.x, m.y)) { best = d; n.target = `n:${m.id}`; } }
      }
    }
    const tg = n.target ? w.targetPos(n.target) : null;
    if (n.target && (!tg || tg.dead)) n.target = null;
    n.moving = false; n.run = false;
    if (tg && n.target) {
      const d = Math.hypot(tg.x - n.x, tg.y - n.y); const a = Math.atan2(tg.y - n.y, tg.x - n.x);
      const def = n.weapon ? ITEMS[n.weapon] : null;
      if (!def && n.fac !== 'hostil') { flee(w, n, tg.x, tg.y, dt); continue; }
      if (def?.cat === 'gun' && n.ammo > 0 && d < (def.range ?? 12) * 0.85 && w.los(n.x, n.y, tg.x, tg.y)) {
        n.dir = a;
        if (n.cd <= 0) {
          n.cd = (def.cd ?? 0.6) * 1.9 + Math.random() * 0.4; n.ammo -= 1; n.shot = 0.08;
          w.noise(n.x, n.y, def.noise ?? 40); w.sound(def.id === 'espingarda' ? 'shotgun' : def.id === 'fuzil' ? 'rifle' : 'gun', n.x, n.y);
          const acc = n.fac === 'hostil' ? 0.42 : 0.55;
          if (Math.random() < acc + (d < 4 ? 0.2 : 0)) w.hitTarget(n.target, (def.dmg ?? 40) * (n.fac === 'hostil' ? 0.38 : 0.8) * (def.pellets ? 1.6 : 1), n);
        }
        continue;
      }
      if (d > 0.9) { stepNpc(w, n, tg.x, tg.y, dt, d > 3); continue; }
      n.dir = a;
      if (n.cd <= 0) { n.cd = (def?.cd ?? 0.8) * 1.3; n.swing = 0.25; w.sound('swing', n.x, n.y); if (Math.random() < 0.7) w.hitTarget(n.target, (def?.dmg ?? 10) * (n.fac === 'hostil' ? 0.45 : 0.9), n); }
      continue;
    }
    // sem alvo: ordens / rotina
    if (n.fac === 'grupo' && n.order === 'seguir') {
      let lead: Player | null = null, ld = 1e9; for (const p of alivePlayers) { const d = Math.hypot(p.x - n.x, p.y - n.y); if (d < ld) { ld = d; lead = p; } }
      if (lead && ld > 2.4) { const k = hash(n.seed, 3, 3) * Math.PI * 2; stepNpc(w, n, lead.x + Math.cos(k) * 1.4, lead.y + Math.sin(k) * 1.4, dt, ld > 6); if (ld > 40) { n.x = lead.x + Math.cos(k); n.y = lead.y + Math.sin(k); } }
      continue;
    }
    const home = n.fac === 'grupo' ? n.post : n.home;
    if (n.stay || n.fac === 'grupo') { if (Math.hypot(home.x - n.x, home.y - n.y) > 1) stepNpc(w, n, home.x, home.y, dt, false); continue; }
    // passeio perto de casa
    if (Math.hypot(n.tx - n.x, n.ty - n.y) < 0.5 || Math.random() < dt * 0.05) { n.tx = home.x + (Math.random() - 0.5) * 8; n.ty = home.y + (Math.random() - 0.5) * 8; }
    if (Math.random() < 0.6) stepNpc(w, n, n.tx, n.ty, dt * 0.45, false);
  }
}
function stepNpc(w: World, n: Npc, tx: number, ty: number, dt: number, run: boolean) {
  const a = Math.atan2(ty - n.y, tx - n.x); const sp = (run ? 4 : NPC_SPEED) * dt;
  n.dir = a; n.moving = true; n.run = run;
  const nx = Math.floor(n.x + Math.cos(a) * 0.6), ny = Math.floor(n.y + Math.sin(a) * 0.6);
  if (inb(nx, ny) && w.m.tiles[idx(nx, ny)] === T.DOOR) { const i = idx(nx, ny); const d = w.m.doors.get(i); if (d && !d.open && !d.locked && !d.bar && !d.broken && n.fac !== 'hostil') w.setDoor(i, { ...d, open: true }); }
  const bx = n.x, by = n.y;
  w.moveCircle(n, Math.cos(a) * sp, Math.sin(a) * sp, 0.27, false);
  if (Math.abs(n.x - bx) + Math.abs(n.y - by) < sp * 0.2) { // contorna
    const s = hash(n.seed, Math.floor(w.time), 1) < 0.5 ? 1 : -1;
    w.moveCircle(n, Math.cos(a + s * 1.4) * sp, Math.sin(a + s * 1.4) * sp, 0.27, false);
  }
}
function flee(w: World, n: Npc, fx: number, fy: number, dt: number) { const a = Math.atan2(n.y - fy, n.x - fx); stepNpc(w, n, n.x + Math.cos(a) * 3, n.y + Math.sin(a) * 3, dt, true); }
export function killNpc(w: World, n: Npc, turned: boolean) {
  if (n.dead) return; n.dead = true; n.hp = 0;
  const items = [] as { d: string; q: number; ammo?: number; dur?: number }[];
  if (n.weapon) items.push({ d: n.weapon, q: 1, ammo: ITEMS[n.weapon]?.cat === 'gun' ? Math.min(n.ammo, ITEMS[n.weapon].mag ?? 6) : undefined, dur: ITEMS[n.weapon]?.dur });
  const am = n.weapon ? ITEMS[n.weapon]?.ammo : undefined; if (am && n.ammo > (ITEMS[n.weapon!].mag ?? 6)) items.push({ d: am, q: n.ammo - (ITEMS[n.weapon!].mag ?? 6) });
  if (n.fac === 'hostil') items.push({ d: 'bandagem', q: 2 }, { d: 'atum', q: 1 });
  w.setPile({ id: `n${n.id}`, x: n.x, y: n.y, items, corpse: { look: n.seed, type: 'p', dir: n.dir, name: n.name, lk: n.look } });
  w.blood(n.x, n.y, 0.7);
  w.say(n.fac === 'grupo' ? `${n.name} morreu.` : n.fac === 'hostil' ? `${n.name} caiu.` : `${n.name} morreu.`, n.fac === 'grupo' ? '#ef4444' : '#e5e7eb');
  if (turned && w.role !== 'guest') { const z = w.spawnZ(n.x + 0.3, n.y, 'walker'); if (z) z.seed = n.seed; w.say(`${n.name} se levantou… mas não é mais ${n.look.body === 'f' ? 'ela' : 'ele'}.`, '#ef4444'); }
  w.emit({ t: 'npc', n });
}

/* sobreviventes avulsos espalhados (e saqueadores a partir do dia 4) */
export function populatePeople(w: World) {
  const houses = w.m.buildings.filter((b) => b.kind === 'casa' && b.name !== 'Sua casa');
  for (let k = 0; k < 7 && houses.length; k++) {
    const b = houses[Math.floor(hash(k, 3, w.m.seed) * houses.length)];
    const s = freeSpot(w, b, k + 40); const id = `s${k}`; if (w.npcs.has(id)) continue;
    w.npcs.set(id, makeNpc(w, { id, x: s.x, y: s.y }));
  }
  // posto de gasolina: um caçador desconfiado
  const posto = w.m.buildings.find((b) => b.kind === 'posto');
  if (posto && !w.npcs.has('tiao')) { const s = freeSpot(w, posto, 77); w.npcs.set('tiao', makeNpc(w, { id: 'tiao', role: 'avulso', name: 'Tião', x: s.x, y: s.y, bio: 'Caçador da serra. Diz que já viu coisa pior que zumbi: gente com fome.', weapon: 'rifle', ammo: 15, trust: 10, look: { body: 'm', skin: 3, hair: 5, hairStyle: 'boné', beard: true, shirt: '#3e5240', pants: '#5b3a2e', top: 'manga' } })); }
}
export function raiders(w: World) {
  // dia 4 em diante: bandos de saqueadores aparecem de vez em quando
  const p = w.P; if (!p) return;
  const id = `r${Math.floor(w.time)}`;
  const a = Math.random() * Math.PI * 2; const x = p.x + Math.cos(a) * 30, y = p.y + Math.sin(a) * 30;
  if (!inb(Math.floor(x), Math.floor(y)) || blocked(w.m, Math.floor(x), Math.floor(y))) return;
  for (let k = 0; k < 2 + Math.floor(Math.random() * 2); k++) {
    const n = makeNpc(w, { id: `${id}_${k}`, x: x + k * 0.8, y: y + (k % 2) * 0.8, fac: 'hostil', role: 'saqueador', name: 'Saqueador', weapon: Math.random() < 0.5 ? 'pistola' : 'facao', ammo: 20, hp: 85 });
    n.home = { x: p.x, y: p.y }; addNpc(w, n);
  }
  w.say('Você ouve vozes e risadas. Não são dos seus.', '#f97316');
}
