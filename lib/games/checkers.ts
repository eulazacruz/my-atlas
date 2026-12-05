/* Damas (regras brasileiras): 8x8, peças comem para trás, damas voam, captura obrigatória pela maioria. */
export type Board = number[]; // 64 casas: 0 vazio, 1 peão branco, 2 dama branca, -1 peão preto, -2 dama preta
export interface Move { path: number[]; caps: number[] }
export interface DS { b: Board; turn: 0 | 1; last?: number[]; noCap: number; winner?: number | null; draw?: boolean; resign?: number }

const rc = (i: number) => [Math.floor(i / 8), i % 8] as const;
const at = (r: number, c: number) => (r < 0 || r > 7 || c < 0 || c > 7 ? -1 : r * 8 + c);
export const dark = (i: number) => { const [r, c] = rc(i); return (r + c) % 2 === 1; };
const side = (v: number) => (v > 0 ? 0 : v < 0 ? 1 : -1);
const DIRS = [[-1, -1], [-1, 1], [1, -1], [1, 1]];

export function newDamas(): DS {
  const b: Board = Array(64).fill(0);
  for (let i = 0; i < 64; i++) { if (!dark(i)) continue; const r = Math.floor(i / 8); if (r < 3) b[i] = -1; else if (r > 4) b[i] = 1; }
  return { b, turn: 0, noCap: 0 };
}

function caps(b: Board, from: number, piece: number, taken: number[]): Move[] {
  const [r, c] = rc(from); const me = side(piece); const king = Math.abs(piece) === 2;
  const out: Move[] = [];
  for (const [dr, dc] of DIRS) {
    if (king) {
      let k = 1, rr = r + dr, cc = c + dc;
      while (at(rr, cc) >= 0 && b[at(rr, cc)] === 0) { rr += dr; cc += dc; k++; }
      const mid = at(rr, cc);
      if (mid < 0 || side(b[mid]) === me || b[mid] === 0 || taken.includes(mid)) continue;
      let lr = rr + dr, lc = cc + dc;
      while (at(lr, lc) >= 0 && (b[at(lr, lc)] === 0)) {
        const land = at(lr, lc);
        const nb = [...b]; nb[from] = 0; nb[land] = piece;
        const more = caps(nb, land, piece, [...taken, mid]);
        if (more.length) more.forEach((m) => out.push({ path: [from, ...m.path], caps: [mid, ...m.caps] }));
        else out.push({ path: [from, land], caps: [mid] });
        lr += dr; lc += dc;
      }
      void k;
    } else {
      const mid = at(r + dr, c + dc), land = at(r + 2 * dr, c + 2 * dc);
      if (mid < 0 || land < 0 || b[land] !== 0 || b[mid] === 0 || side(b[mid]) === me || taken.includes(mid)) continue;
      const nb = [...b]; nb[from] = 0; nb[land] = piece;
      const more = caps(nb, land, piece, [...taken, mid]);
      if (more.length) more.forEach((m) => out.push({ path: [from, ...m.path], caps: [mid, ...m.caps] }));
      else out.push({ path: [from, land], caps: [mid] });
    }
  }
  return out;
}

export function legal(s: DS): Move[] {
  const all: Move[] = [];
  for (let i = 0; i < 64; i++) if (s.b[i] && side(s.b[i]) === s.turn) all.push(...caps(s.b, i, s.b[i], []));
  if (all.length) { const max = Math.max(...all.map((m) => m.caps.length)); return all.filter((m) => m.caps.length === max); }
  const fwd = s.turn === 0 ? -1 : 1;
  for (let i = 0; i < 64; i++) {
    const p = s.b[i]; if (!p || side(p) !== s.turn) continue;
    const [r, c] = rc(i);
    if (Math.abs(p) === 2) {
      for (const [dr, dc] of DIRS) { let rr = r + dr, cc = c + dc; while (at(rr, cc) >= 0 && s.b[at(rr, cc)] === 0) { all.push({ path: [i, at(rr, cc)], caps: [] }); rr += dr; cc += dc; } }
    } else for (const dc of [-1, 1]) { const t = at(r + fwd, c + dc); if (t >= 0 && s.b[t] === 0) all.push({ path: [i, t], caps: [] }); }
  }
  return all;
}

export function play(s: DS, m: Move): DS {
  const b = [...s.b];
  const from = m.path[0], to = m.path[m.path.length - 1];
  let p = b[from]; b[from] = 0;
  m.caps.forEach((c) => { b[c] = 0; });
  const [r] = rc(to);
  if (p === 1 && r === 0) p = 2; if (p === -1 && r === 7) p = -2;
  b[to] = p;
  const turn = (1 - s.turn) as 0 | 1;
  const noCap = m.caps.length || Math.abs(p) === 1 ? 0 : s.noCap + 1;
  const ns: DS = { b, turn, last: m.path, noCap };
  const opp = legal(ns);
  if (!opp.length) ns.winner = s.turn;
  else if (noCap >= 40) { ns.draw = true; ns.winner = null; }
  return ns;
}
export const done = (s: DS) => s.resign != null || s.winner != null || !!s.draw;
export const winnerOf = (s: DS) => (s.resign != null ? 1 - s.resign : s.winner ?? null);
export const count = (s: DS, who: 0 | 1) => s.b.filter((v) => side(v) === who).length;

function evaluate(b: Board, me: 0 | 1) {
  let v = 0;
  for (let i = 0; i < 64; i++) {
    const p = b[i]; if (!p) continue;
    const [r, c] = rc(i);
    let w = Math.abs(p) === 2 ? 3.2 : 1 + (p > 0 ? (7 - r) : r) * 0.04;
    if (c === 0 || c === 7) w += 0.05;
    v += side(p) === me ? w : -w;
  }
  return v;
}
function search(s: DS, depth: number, a: number, bt: number, me: 0 | 1): number {
  if (done(s)) return s.winner === me ? 999 - (10 - depth) : s.winner == null ? 0 : -999;
  if (depth === 0) return evaluate(s.b, me);
  const ms = legal(s);
  if (s.turn === me) { let best = -Infinity; for (const m of ms) { best = Math.max(best, search(play(s, m), depth - 1, a, bt, me)); a = Math.max(a, best); if (a >= bt) break; } return best; }
  let best = Infinity; for (const m of ms) { best = Math.min(best, search(play(s, m), depth - 1, a, bt, me)); bt = Math.min(bt, best); if (a >= bt) break; } return best;
}
export function botMove(s: DS, level: number): Move | null {
  const ms = legal(s); if (!ms.length) return null;
  if (level <= 0 && Math.random() < 0.45) return ms[Math.floor(Math.random() * ms.length)];
  const depth = [2, 4, 6, 7][Math.max(0, Math.min(3, level))];
  let best = ms[0], bv = -Infinity;
  for (const m of [...ms].sort(() => Math.random() - 0.5)) { const v = search(play(s, m), depth - 1, -Infinity, Infinity, s.turn); if (v > bv) { bv = v; best = m; } }
  return best;
}
