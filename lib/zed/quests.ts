/* Missões dos sobreviventes avulsos: buscar algo, limpar um prédio ou resgatar alguém. */
import { ITEMS } from './data';
import { hash } from './map';
import { makeNpc, type Npc } from './people';
import type { World } from './sim';

export interface Quest { id: string; giver: string; kind: 'buscar' | 'limpar' | 'resgatar'; item?: string; n?: number; b?: number; hostage?: string; accepted: boolean; done: boolean; reward: string[] }
const FETCH: [string, number, string][] = [['antibiotico', 1, 'Minha filha está com infecção no dente. Sem antibiótico ela não aguenta.'], ['kit', 1, 'Preciso de um kit de primeiros socorros. O corte na minha perna não fecha.'], ['agua', 3, 'Estou sem água há dois dias. Três garrafas e eu te ajudo no que precisar.'], ['feijao', 3, 'Me arranja comida? Três latas de feijão. Eu pago bem.'], ['b9mm', 15, 'Tenho uma pistola, mas sem bala. Quinze balas de 9mm e eu te dou uma coisa boa.'], ['pilha', 2, 'Minha lanterna morreu. Duas pilhas e eu te conto onde tem um esconderijo.']];
const REWARDS = [['espingarda', 'b12'], ['kit', 'antibiotico'], ['mochilagrande'], ['machado'], ['pistola', 'b9mm'], ['jaqueta', 'lanterna'], ['feijao', 'agua', 'barra']];

const B = (w: World, id: number) => w.m.buildings[id];
export function questFor(w: World, n: Npc): Quest | null {
  if (n.role !== 'avulso' || n.fac !== 'neutro') return null;
  let q = w.quests.find((x) => x.giver === n.id); if (q) return q;
  const h = hash(n.seed, 9, 3); if (h > 0.7) return null;
  const reward = REWARDS[Math.floor(hash(n.seed, 10, 3) * REWARDS.length)];
  const kind = h < 0.35 ? 'buscar' : h < 0.55 ? 'limpar' : 'resgatar';
  if (kind === 'buscar') { const f = FETCH[Math.floor(hash(n.seed, 11, 3) * FETCH.length)]; q = { id: `q${n.id}`, giver: n.id, kind, item: f[0], n: f[1], accepted: false, done: false, reward }; }
  else {
    const cands = w.m.buildings.filter((b) => b.prefab === undefined && b.kind !== 'casa' && Math.hypot(b.x - n.x, b.y - n.y) > 20 && Math.hypot(b.x - n.x, b.y - n.y) < 90);
    const homes = w.m.buildings.filter((b) => b.prefab === undefined && b.kind === 'casa' && b.name !== 'Sua casa' && Math.hypot(b.x - n.x, b.y - n.y) > 20 && Math.hypot(b.x - n.x, b.y - n.y) < 80);
    const pool = kind === 'limpar' ? cands : homes; if (!pool.length) return null;
    const b = pool[Math.floor(hash(n.seed, 12, 3) * pool.length)];
    q = { id: `q${n.id}`, giver: n.id, kind, b: b.id, accepted: false, done: false, reward };
  }
  w.quests.push(q); return q;
}
export function questText(w: World, q: Quest): string {
  if (q.kind === 'buscar') return FETCH.find((f) => f[0] === q.item)?.[2] ?? '';
  const b = B(w, q.b!);
  if (q.kind === 'limpar') return `${b.name}: tem comida estocada lá dentro, mas está tomado de mortos. Limpa aquilo para mim e a gente divide.`;
  return `Meu irmão se trancou numa casa — ${b.name}. Ele não sai sozinho. Traz ele até aqui, por favor.`;
}
export function questGoal(w: World, q: Quest): { text: string; x?: number; y?: number } {
  const g = w.npcs.get(q.giver);
  if (q.kind === 'buscar') return { text: `Levar ${q.n}× ${ITEMS[q.item!]?.name ?? q.item} para ${g?.name ?? 'o sobrevivente'}`, x: g?.x, y: g?.y };
  const b = B(w, q.b!);
  if (q.kind === 'limpar') { const left = zedsIn(w, q.b!); return left > 0 ? { text: `Limpar ${b.name} (${left} restantes)`, x: b.x + b.w / 2, y: b.y + b.h / 2 } : { text: `Avisar ${g?.name} que o prédio está limpo`, x: g?.x, y: g?.y }; }
  const h = q.hostage ? w.npcs.get(q.hostage) : null;
  if (h && h.fac === 'grupo') return { text: `Levar ${h.name} até ${g?.name}`, x: g?.x, y: g?.y };
  return { text: `Resgatar o irmão de ${g?.name} em ${b.name}`, x: b.x + b.w / 2, y: b.y + b.h / 2 };
}
const zedsIn = (w: World, bid: number) => { const b = B(w, bid); let n = 0; for (const z of w.zeds.values()) if (z.x >= b.x && z.y >= b.y && z.x < b.x + b.w && z.y < b.y + b.h) n++; return n; };

export function acceptQuest(w: World, q: Quest) {
  q.accepted = true;
  if (q.kind === 'limpar') { const b = B(w, q.b!); for (let k = 0; k < 8; k++) { const z = w.spawnZ(b.x + 1.5 + Math.random() * (b.w - 3), b.y + 1.5 + Math.random() * (b.h - 3), Math.random() < 0.15 ? 'runner' : 'walker'); if (z) z.st = 'idle'; } }
  if (q.kind === 'resgatar') {
    const b = B(w, q.b!); const id = `h${q.giver}`;
    if (!w.npcs.has(id)) { const n = makeNpc(w, { id, x: b.x + b.w / 2, y: b.y + b.h / 2, role: 'refem', name: ['Davi', 'Jonas', 'Pedro', 'Caio', 'Rafael'][Math.floor(hash(b.id, 4, 4) * 5)], bio: 'Ficou dias trancado, ouvindo os mortos arranharem a porta.' }); n.fac = 'neutro'; n.weapon = null; n.trust = 60; n.order = 'esperar'; n.post = { x: n.x, y: n.y }; w.npcs.set(id, n); }
    q.hostage = id;
    for (let k = 0; k < 6; k++) { const a = Math.random() * Math.PI * 2; w.spawnZ(b.x + b.w / 2 + Math.cos(a) * (b.w / 2 + 2), b.y + b.h / 2 + Math.sin(a) * (b.h / 2 + 2), 'walker'); }
  }
  w.emit({ t: 'quests', q: w.quests });
}
export function finishQuest(w: World, q: Quest): string {
  const g = w.npcs.get(q.giver); q.done = true;
  for (const d of q.reward) { const def = ITEMS[d]; w.addToInv(w.P, { d, q: def?.cat === 'ammo' ? 12 : 1, ammo: def?.cat === 'gun' ? 4 : undefined, dur: def?.dur }); }
  if (g) { g.trust = Math.max(g.trust, 70); }
  w.say(`Missão cumprida! Recompensa: ${q.reward.map((d) => ITEMS[d]?.name ?? d).join(', ')}.`, '#86efac'); w.sound('equip', w.P.x, w.P.y);
  w.emit({ t: 'quests', q: w.quests });
  return '— Você cumpriu a palavra. Pode contar comigo. Se quiser, eu vou com vocês.';
}
/** chamada a cada segundo pelo anfitrião: confere se as condições foram cumpridas */
export function questTick(w: World) {
  for (const q of w.quests) {
    if (!q.accepted || q.done) continue;
    if (q.kind === 'resgatar' && q.hostage) { const h = w.npcs.get(q.hostage), g = w.npcs.get(q.giver); if (h && g && h.fac === 'grupo' && Math.hypot(h.x - g.x, h.y - g.y) < 7) { finishQuest(w, q); h.trust = 80; } if (h?.dead) { q.done = true; w.say(`${h.name} morreu. A missão falhou.`, '#ef4444'); } }
  }
}
