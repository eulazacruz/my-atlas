/* Ludo: regras clássicas (sai com 6, 6 joga de novo, três 6 perde a vez, captura volta pra base, casas seguras). */
export const COLORS = ['red', 'green', 'yellow', 'blue'] as const;
export type LudoColor = (typeof COLORS)[number];
export const HEX: Record<LudoColor, string> = { red: '#EF4444', green: '#22C55E', yellow: '#EAB308', blue: '#3B82F6' };
export const NAME: Record<LudoColor, string> = { red: 'Vermelho', green: 'Verde', yellow: 'Amarelo', blue: 'Azul' };
const START: Record<LudoColor, number> = { red: 0, green: 13, yellow: 26, blue: 39 };
export const SAFE = new Set([0, 13, 26, 39, 8, 21, 34, 47]);

export interface LudoPlayer { id: string; name: string; color: LudoColor; bot?: boolean }
export interface LudoState {
  players: LudoPlayer[];
  pieces: number[][]; // -1 base · 0..50 caminho · 51..55 reta final · 56 chegou
  turn: number;
  dice: number | null;
  sixes: number;
  winner: number | null;
  last?: { p: number; piece: number; from: number; to: number; cap?: { p: number; piece: number } };
  rank: number[];
  note?: string;
}

export const abs = (color: LudoColor, pos: number) => (START[color] + pos) % 52;

export function newLudo(players: LudoPlayer[]): LudoState {
  return { players, pieces: players.map(() => [-1, -1, -1, -1]), turn: 0, dice: null, sixes: 0, winner: null, rank: [] };
}

export function canMove(s: LudoState, p: number, i: number, d: number) {
  const pos = s.pieces[p][i];
  if (pos === 56) return false;
  if (pos === -1) return d === 6;
  return pos + d <= 56;
}
export function legal(s: LudoState): number[] {
  if (s.dice == null) return [];
  return [0, 1, 2, 3].filter((i) => canMove(s, s.turn, i, s.dice!));
}

const nextTurn = (s: LudoState) => {
  let t = s.turn;
  for (let k = 0; k < s.players.length; k++) {
    t = (t + 1) % s.players.length;
    if (!s.rank.includes(t)) return t;
  }
  return t;
};

/** Rola o dado. Se não houver jogada possível, passa a vez sozinho. */
export function roll(s0: LudoState, d: number): LudoState {
  const s: LudoState = { ...s0, dice: d, last: undefined, note: undefined, sixes: d === 6 ? s0.sixes + 1 : 0 };
  if (s.sixes >= 3) return { ...s, dice: null, sixes: 0, turn: nextTurn(s), note: `${s.players[s.turn].name} tirou três 6 e perdeu a vez` };
  if (!legal(s).length) return { ...s, turn: d === 6 ? s.turn : nextTurn(s), dice: null, sixes: d === 6 ? s.sixes : 0, note: `${s.players[s.turn].name} tirou ${d} e não pôde andar` };
  return s;
}

export function move(s0: LudoState, i: number): LudoState {
  const s: LudoState = { ...s0, pieces: s0.pieces.map((x) => [...x]), rank: [...s0.rank], note: undefined };
  const p = s.turn, d = s.dice!;
  const color = s.players[p].color;
  const from = s.pieces[p][i];
  const to = from === -1 ? 0 : from + d;
  s.pieces[p][i] = to;
  let extra = d === 6;
  let cap: { p: number; piece: number } | undefined;
  if (to <= 50) {
    const a = abs(color, to);
    if (!SAFE.has(a)) {
      s.players.forEach((pl, q) => {
        if (q === p) return;
        s.pieces[q].forEach((pos, k) => { if (pos >= 0 && pos <= 50 && abs(pl.color, pos) === a) { s.pieces[q][k] = -1; cap = { p: q, piece: k }; } });
      });
      if (cap) extra = true;
    }
  }
  if (to === 56) extra = true;
  if (s.pieces[p].every((x) => x === 56) && !s.rank.includes(p)) {
    s.rank.push(p);
    if (s.winner == null) s.winner = p;
  }
  const active = s.players.length - s.rank.length;
  s.last = { p, piece: i, from, to, cap };
  s.dice = null;
  if (active <= 1) return s; // fim
  if (s.rank.includes(p)) extra = false;
  if (!extra) { s.turn = nextTurn(s); s.sixes = 0; }
  return s;
}

export const finished = (s: LudoState) => s.players.length - s.rank.length <= 1 || s.winner != null && s.players.length === 2;

/** Robô: captura > chegar > sair da base > fugir de perigo > avançar a mais adiantada. */
export function botPick(s: LudoState): number {
  const opts = legal(s);
  const p = s.turn, d = s.dice!, color = s.players[p].color;
  const enemyAt = new Set<number>();
  s.players.forEach((pl, q) => q !== p && s.pieces[q].forEach((pos) => pos >= 0 && pos <= 50 && enemyAt.add(abs(pl.color, pos))));
  const threatened = (a: number) => { for (let k = 1; k <= 6; k++) if (enemyAt.has((a - k + 52) % 52)) return true; return false; };
  let best = opts[0], bs = -1e9;
  for (const i of opts) {
    const from = s.pieces[p][i];
    const to = from === -1 ? 0 : from + d;
    let sc = to;
    if (to <= 50) {
      const a = abs(color, to);
      if (!SAFE.has(a) && enemyAt.has(a)) sc += 120;
      if (SAFE.has(a)) sc += 25;
      if (!SAFE.has(a) && threatened(a)) sc -= 40;
    }
    if (from >= 0 && from <= 50 && !SAFE.has(abs(color, from)) && threatened(abs(color, from))) sc += 35;
    if (to === 56) sc += 90;
    if (from === -1) sc += 60;
    if (to > 50) sc += 30;
    if (sc > bs) { bs = sc; best = i; }
  }
  return best;
}

/* ───── coordenadas no tabuleiro 15×15 ───── */
const TRACK: [number, number][] = [
  [6, 1], [6, 2], [6, 3], [6, 4], [6, 5], [5, 6], [4, 6], [3, 6], [2, 6], [1, 6], [0, 6], [0, 7], [0, 8], [1, 8], [2, 8], [3, 8], [4, 8], [5, 8],
  [6, 9], [6, 10], [6, 11], [6, 12], [6, 13], [6, 14], [7, 14], [8, 14], [8, 13], [8, 12], [8, 11], [8, 10], [8, 9], [9, 8], [10, 8], [11, 8], [12, 8], [13, 8], [14, 8],
  [14, 7], [14, 6], [13, 6], [12, 6], [11, 6], [10, 6], [9, 6], [8, 5], [8, 4], [8, 3], [8, 2], [8, 1], [8, 0], [7, 0], [6, 0],
];
const HOME: Record<LudoColor, [number, number][]> = {
  red: [[7, 1], [7, 2], [7, 3], [7, 4], [7, 5]], green: [[1, 7], [2, 7], [3, 7], [4, 7], [5, 7]],
  yellow: [[7, 13], [7, 12], [7, 11], [7, 10], [7, 9]], blue: [[13, 7], [12, 7], [11, 7], [10, 7], [9, 7]],
};
const BASE: Record<LudoColor, [number, number][]> = {
  red: [[1.6, 1.6], [1.6, 3.4], [3.4, 1.6], [3.4, 3.4]], green: [[1.6, 10.6], [1.6, 12.4], [3.4, 10.6], [3.4, 12.4]],
  yellow: [[10.6, 10.6], [10.6, 12.4], [12.4, 10.6], [12.4, 12.4]], blue: [[10.6, 1.6], [10.6, 3.4], [12.4, 1.6], [12.4, 3.4]],
};
const GOAL: Record<LudoColor, [number, number]> = { red: [7, 6.3], green: [6.3, 7], yellow: [7, 7.7], blue: [7.7, 7] };
export const TRACK_CELLS = TRACK;
export const HOME_CELLS = HOME;
export const BASE_CELLS = BASE;
/** Centro (linha, coluna) de uma peça. */
export function cellOf(color: LudoColor, pos: number, i: number): [number, number] {
  if (pos === -1) return BASE[color][i];
  if (pos === 56) return GOAL[color];
  if (pos > 50) return HOME[color][pos - 51];
  return TRACK[abs(color, pos)];
}
export const startCell = (c: LudoColor) => TRACK[START[c]];
