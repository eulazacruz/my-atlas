/* eslint-disable no-restricted-globals */
import { bestMove } from './chessAI';

self.onmessage = (e: MessageEvent<{ id: number; fen: string; level: number }>) => {
  const { id, fen, level } = e.data;
  try { (self as unknown as Worker).postMessage({ id, move: bestMove(fen, level) }); }
  catch { (self as unknown as Worker).postMessage({ id, move: null }); }
};
