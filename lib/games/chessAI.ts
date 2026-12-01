/* Motor de xadrez próprio (alfa-beta + tabelas de posição), roda num Web Worker. */
import { Chess, type Move } from 'chess.js';

const V: Record<string, number> = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };
// tabelas do ponto de vista das brancas (a8 = índice 0)
const PST: Record<string, number[]> = {
  p: [0,0,0,0,0,0,0,0, 50,50,50,50,50,50,50,50, 10,10,20,30,30,20,10,10, 5,5,10,25,25,10,5,5, 0,0,0,20,20,0,0,0, 5,-5,-10,0,0,-10,-5,5, 5,10,10,-20,-20,10,10,5, 0,0,0,0,0,0,0,0],
  n: [-50,-40,-30,-30,-30,-30,-40,-50, -40,-20,0,0,0,0,-20,-40, -30,0,10,15,15,10,0,-30, -30,5,15,20,20,15,5,-30, -30,0,15,20,20,15,0,-30, -30,5,10,15,15,10,5,-30, -40,-20,0,5,5,0,-20,-40, -50,-40,-30,-30,-30,-30,-40,-50],
  b: [-20,-10,-10,-10,-10,-10,-10,-20, -10,0,0,0,0,0,0,-10, -10,0,5,10,10,5,0,-10, -10,5,5,10,10,5,5,-10, -10,0,10,10,10,10,0,-10, -10,10,10,10,10,10,10,-10, -10,5,0,0,0,0,5,-10, -20,-10,-10,-10,-10,-10,-10,-20],
  r: [0,0,0,0,0,0,0,0, 5,10,10,10,10,10,10,5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, 0,0,0,5,5,0,0,0],
  q: [-20,-10,-10,-5,-5,-10,-10,-20, -10,0,0,0,0,0,0,-10, -10,0,5,5,5,5,0,-10, -5,0,5,5,5,5,0,-5, 0,0,5,5,5,5,0,-5, -10,5,5,5,5,5,0,-10, -10,0,5,0,0,0,0,-10, -20,-10,-10,-5,-5,-10,-10,-20],
  k: [-30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -20,-30,-30,-40,-40,-30,-30,-20, -10,-20,-20,-20,-20,-20,-20,-10, 20,20,0,0,0,0,20,20, 20,30,10,0,0,10,30,20],
};

function evaluate(c: Chess): number {
  let s = 0;
  const b = c.board();
  for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) {
    const p = b[r][f];
    if (!p) continue;
    const idx = p.color === 'w' ? r * 8 + f : (7 - r) * 8 + f;
    const v = V[p.type] + PST[p.type][idx];
    s += p.color === 'w' ? v : -v;
  }
  return c.turn() === 'w' ? s : -s;
}

const order = (ms: Move[]) => ms.sort((a, b) => (b.captured ? V[b.captured] * 10 - V[b.piece] : 0) + (b.promotion ? 800 : 0) - ((a.captured ? V[a.captured] * 10 - V[a.piece] : 0) + (a.promotion ? 800 : 0)));

let nodes = 0;
let deadline = 0;
function quiesce(c: Chess, alpha: number, beta: number, depth = 0): number {
  const stand = evaluate(c);
  if (stand >= beta || depth > 4) return stand;
  if (alpha < stand) alpha = stand;
  const caps = order(c.moves({ verbose: true }).filter((m) => m.captured || m.promotion));
  for (const m of caps) {
    c.move(m);
    const sc = -quiesce(c, -beta, -alpha, depth + 1);
    c.undo();
    if (sc >= beta) return beta;
    if (sc > alpha) alpha = sc;
  }
  return alpha;
}
function search(c: Chess, depth: number, alpha: number, beta: number, ply: number): number {
  nodes++;
  if (c.isCheckmate()) return -100000 + ply;
  if (c.isDraw() || c.isStalemate() || c.isThreefoldRepetition()) return 0;
  if (depth === 0) return quiesce(c, alpha, beta);
  if (Date.now() > deadline) return evaluate(c);
  const ms = order(c.moves({ verbose: true }));
  for (const m of ms) {
    c.move(m);
    const sc = -search(c, depth - 1, -beta, -alpha, ply + 1);
    c.undo();
    if (sc >= beta) return beta;
    if (sc > alpha) alpha = sc;
  }
  return alpha;
}

/** level 1..4: 1 = iniciante (erra de propósito), 4 = forte. */
export function bestMove(fen: string, level: number): { from: string; to: string; promotion?: string } | null {
  const c = new Chess(fen);
  const ms = order(c.moves({ verbose: true }));
  if (!ms.length) return null;
  const depth = [1, 2, 3, 4][Math.max(0, Math.min(3, level - 1))];
  deadline = Date.now() + [600, 1200, 2500, 5000][Math.max(0, Math.min(3, level - 1))];
  nodes = 0;
  const scored: { m: Move; s: number }[] = [];
  for (const m of ms) {
    c.move(m);
    const s = -search(c, depth - 1, -1e9, 1e9, 1);
    c.undo();
    scored.push({ m, s });
  }
  scored.sort((a, b) => b.s - a.s);
  // níveis baixos escolhem entre os melhores com um pouco de aleatoriedade
  const slack = [220, 90, 25, 0][Math.max(0, Math.min(3, level - 1))];
  const ok = scored.filter((x) => x.s >= scored[0].s - slack);
  const pick = ok[Math.floor(Math.random() * ok.length)].m;
  return { from: pick.from, to: pick.to, promotion: pick.promotion };
}
