/* Dominó brasileiro (duplo-seis). 2 jogadores com monte para comprar, ou 4 em duplas.
   Pontos da batida: simples 1 · carroça 2 · lá-e-lô 3 · cruzada 4. Jogo trancado: menor soma ganha 1. Partida até 6. */
export type Tile = [number, number];
export interface DomPlayer { id: string; name: string; bot?: boolean }
export interface Placed { t: Tile; side: 'L' | 'R' | 'S'; by: number }
export interface DomState {
  players: DomPlayer[];
  hands: Tile[][];
  pile: Tile[];
  chain: Placed[]; // na ordem visual, da esquerda para a direita
  ends: [number, number] | null;
  turn: number;
  passes: number;
  score: number[]; // por time (4 jogadores: 0 = jogadores 0 e 2, 1 = jogadores 1 e 3) ou por jogador (2)
  round: number;
  target: number;
  starter: number;
  result?: { winner: number; points: number; kind: string; team: number };
  champion?: number; // time/jogador campeão da partida
  log?: string;
}

const full = (): Tile[] => { const t: Tile[] = []; for (let a = 0; a <= 6; a++) for (let b = a; b <= 6; b++) t.push([a, b]); return t; };
const shuffle = <T,>(a: T[]) => { const x = [...a]; for (let i = x.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [x[i], x[j]] = [x[j], x[i]]; } return x; };
export const teamOf = (s: { players: unknown[] }, p: number) => (s.players.length === 4 ? p % 2 : p);
export const pips = (h: Tile[]) => h.reduce((a, t) => a + t[0] + t[1], 0);

export function deal(s: Omit<DomState, 'hands' | 'pile' | 'chain' | 'ends' | 'turn' | 'passes' | 'result'> & Partial<DomState>, firstRound: boolean): DomState {
  const n = s.players.length;
  const deck = shuffle(full());
  const hands = s.players.map((_, i) => deck.slice(i * 7, i * 7 + 7));
  const pile = deck.slice(n * 7);
  let turn = s.starter ?? 0;
  if (firstRound) {
    // começa quem tem a maior carroça
    let best = -1;
    hands.forEach((h, i) => h.forEach((t) => { if (t[0] === t[1] && t[0] > best) { best = t[0]; turn = i; } }));
  }
  return { ...(s as DomState), hands, pile, chain: [], ends: null, turn, passes: 0, result: undefined, starter: turn, log: undefined };
}

export function newDomino(players: DomPlayer[]): DomState {
  const n = players.length;
  return deal({ players, score: n === 4 ? [0, 0] : players.map(() => 0), round: 1, target: 6, starter: 0 }, true);
}

export function fits(t: Tile, ends: [number, number] | null): ('L' | 'R')[] {
  if (!ends) return ['R'];
  const out: ('L' | 'R')[] = [];
  if (t[0] === ends[0] || t[1] === ends[0]) out.push('L');
  if (t[0] === ends[1] || t[1] === ends[1]) out.push('R');
  return out;
}
export function playable(s: DomState, p = s.turn) {
  const h = s.hands[p];
  // primeira rodada: a primeira pedra tem que ser a carroça mais alta
  if (!s.ends && s.round === 1) {
    let best = -1;
    h.forEach((t) => { if (t[0] === t[1] && t[0] > best) best = t[0]; });
    if (best >= 0) return h.map((t, i) => ({ i, sides: t[0] === best && t[1] === best ? (['R'] as ('L' | 'R')[]) : [] })).filter((x) => x.sides.length);
  }
  return h.map((t, i) => ({ i, sides: fits(t, s.ends) })).filter((x) => x.sides.length);
}

export function play(s0: DomState, i: number, side: 'L' | 'R'): DomState {
  const s: DomState = { ...s0, hands: s0.hands.map((h) => [...h]), chain: [...s0.chain], passes: 0 };
  const p = s.turn;
  const [t] = s.hands[p].splice(i, 1);
  const before = s.ends;
  if (!s.ends) { s.chain = [{ t, side: 'S', by: p }]; s.ends = [t[0], t[1]]; }
  else if (side === 'L') { const o: Tile = t[1] === s.ends[0] ? [t[0], t[1]] : [t[1], t[0]]; s.chain.unshift({ t: o, side: 'L', by: p }); s.ends = [o[0], s.ends[1]]; }
  else { const o: Tile = t[0] === s.ends[1] ? [t[0], t[1]] : [t[1], t[0]]; s.chain.push({ t: o, side: 'R', by: p }); s.ends = [s.ends[0], o[1]]; }
  if (!s.hands[p].length) {
    // batida
    const dbl = t[0] === t[1];
    const both = !!before && before[0] !== before[1] ? (t[0] === before[0] && t[1] === before[1]) || (t[0] === before[1] && t[1] === before[0]) : false;
    const cruz = !!before && dbl && before[0] === t[0] && before[1] === t[0];
    const [points, kind] = cruz ? [4, 'Cruzada'] : both ? [3, 'Lá-e-lô'] : dbl ? [2, 'Carroça'] : [1, 'Batida'];
    return finishRound(s, p, points, kind);
  }
  s.turn = (p + 1) % s.players.length;
  return s;
}

/** Sem pedra: compra do monte (2 jogadores) até poder jogar; se não der, passa. */
export function drawOrPass(s0: DomState): DomState {
  const s: DomState = { ...s0, hands: s0.hands.map((h) => [...h]), pile: [...s0.pile] };
  const p = s.turn;
  if (s.players.length === 2 && s.pile.length) {
    s.hands[p].push(s.pile.shift()!);
    s.log = `${s.players[p].name} comprou`;
    return s;
  }
  s.passes += 1;
  s.log = `${s.players[p].name} passou`;
  if (s.passes >= s.players.length) {
    // trancado: menor soma (por time) ganha 1 ponto
    const sums = s.players.length === 4 ? [pips(s.hands[0]) + pips(s.hands[2]), pips(s.hands[1]) + pips(s.hands[3])] : s.hands.map(pips);
    const min = Math.min(...sums);
    const winTeam = sums.indexOf(min);
    const winner = s.players.length === 4 ? (pips(s.hands[winTeam]) <= pips(s.hands[winTeam + 2]) ? winTeam : winTeam + 2) : winTeam;
    return finishRound(s, winner, 1, 'Trancado');
  }
  s.turn = (p + 1) % s.players.length;
  return s;
}

function finishRound(s: DomState, winner: number, points: number, kind: string): DomState {
  const team = teamOf(s, winner);
  const score = [...s.score];
  score[team] += points;
  const out: DomState = { ...s, score, result: { winner, points, kind, team } };
  if (score[team] >= s.target) out.champion = team;
  return out;
}

export function nextRound(s: DomState): DomState {
  return deal({ ...s, round: s.round + 1, starter: s.result?.winner ?? 0 }, false);
}

/** Robô: joga a pedra mais pesada, prefere carroças e não deixar o adversário com pontas fáceis. */
export function botMove(s: DomState): { i: number; side: 'L' | 'R' } | null {
  const opts = playable(s);
  if (!opts.length) return null;
  const h = s.hands[s.turn];
  const count = (n: number) => h.filter((t) => t[0] === n || t[1] === n).length;
  let best: { i: number; side: 'L' | 'R' } | null = null, bs = -1e9;
  for (const o of opts) for (const side of o.sides) {
    const t = h[o.i];
    let sc = t[0] + t[1] + (t[0] === t[1] ? 6 : 0);
    if (s.ends) {
      const keep = side === 'L' ? (t[1] === s.ends[0] ? t[0] : t[1]) : (t[0] === s.ends[1] ? t[1] : t[0]);
      sc += count(keep) * 3; // deixa uma ponta que eu ainda tenho
    }
    if (sc > bs) { bs = sc; best = { i: o.i, side }; }
  }
  return best;
}
