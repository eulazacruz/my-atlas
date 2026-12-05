'use client';
/* Jogos rápidos: Termo, Forca, Sudoku e Batalha naval (contra o computador). */
import { motion } from 'framer-motion';
import { Delete } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useEntryActions } from '@/components/ui/Collection';
import { Button } from '@/components/ui/primitives';
import { celebrate, playSound, vibe } from '@/lib/fx';
import { FORCA, norm, TERMO } from '@/lib/games/words';
import { cn, ymd } from '@/lib/utils';
import { EMERALD } from '../kit';

const saveScore = (put: ReturnType<typeof useEntryActions>['put'], game: string, score: number) => put('game', { title: game, date: ymd(), data: { game, score } });
const dayNum = () => Math.floor(Date.UTC(new Date().getFullYear(), new Date().getMonth(), new Date().getDate()) / 86400000);

/* ───── Termo ───── */
type Mark = 'ok' | 'near' | 'no';
function score(guess: string, answer: string): Mark[] {
  const g = norm(guess).split(''), a = norm(answer).split('');
  const res: Mark[] = Array(5).fill('no'); const left: Record<string, number> = {};
  a.forEach((ch, i) => { if (g[i] === ch) res[i] = 'ok'; else left[ch] = (left[ch] ?? 0) + 1; });
  g.forEach((ch, i) => { if (res[i] !== 'ok' && left[ch]) { res[i] = 'near'; left[ch]--; } });
  return res;
}
const COL: Record<Mark, string> = { ok: '#10B981', near: '#F59E0B', no: '#52525B' };
export function Termo() {
  const { put } = useEntryActions();
  const [daily, setDaily] = useState(true);
  const [seed, setSeed] = useState(0);
  const answer = useMemo(() => TERMO[(daily ? dayNum() : dayNum() * 7 + seed * 31 + 13) % TERMO.length], [daily, seed]);
  const [rows, setRows] = useState<string[]>([]);
  const [cur, setCur] = useState('');
  const [msg, setMsg] = useState('');
  const won = rows.some((r) => norm(r) === norm(answer)), lost = !won && rows.length >= 6;
  useEffect(() => { setRows([]); setCur(''); setMsg(''); }, [answer]);
  const keyState = useMemo(() => { const m: Record<string, Mark> = {}; rows.forEach((r) => score(r, answer).forEach((s, i) => { const ch = norm(r)[i]; if (m[ch] === 'ok' || (m[ch] === 'near' && s === 'no')) return; m[ch] = s; })); return m; }, [rows, answer]);
  const press = (k: string) => {
    if (won || lost) return;
    if (k === '⌫') return setCur(cur.slice(0, -1));
    if (k === 'ENTER') {
      if (cur.length < 5) { setMsg('Faltam letras'); vibe('tick'); return; }
      const next = [...rows, cur]; setRows(next); setCur(''); setMsg('');
      if (norm(cur) === norm(answer)) { playSound('celebrate'); celebrate('Acertou! 🎉'); saveScore(put, 'termo', 7 - next.length); }
      else playSound('pop');
      return;
    }
    if (cur.length < 5) setCur(cur + k.toLowerCase());
  };
  useEffect(() => { const h = (e: KeyboardEvent) => { if (e.key === 'Enter') press('ENTER'); else if (e.key === 'Backspace') press('⌫'); else if (/^[a-zA-ZçÇ]$/.test(e.key)) press(e.key.toUpperCase()); }; window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h); });
  const grid = [...rows, ...(rows.length < 6 ? [cur] : [])].concat(Array(Math.max(0, 5 - rows.length)).fill(''));
  return (
    <div className="pb-28">
      <div className="mb-3 flex gap-2"><Button variant={daily ? 'primary' : 'secondary'} className="flex-1" onClick={() => setDaily(true)}>Palavra do dia</Button><Button variant={!daily ? 'primary' : 'secondary'} className="flex-1" onClick={() => { setDaily(false); setSeed(seed + 1); }}>Treino livre</Button></div>
      <div className="mx-auto grid w-full max-w-[320px] gap-1.5">
        {grid.slice(0, 6).map((r, ri) => {
          const done = ri < rows.length; const sc = done ? score(r, answer) : null;
          return (
            <div key={ri} className="grid grid-cols-5 gap-1.5">
              {Array.from({ length: 5 }, (_, ci) => (
                <motion.div key={ci} initial={false} animate={done ? { rotateX: [0, 90, 0] } : {}} transition={{ delay: ci * 0.08, duration: 0.4 }}
                  className={cn('grid aspect-square place-items-center rounded-lg text-[24px] font-bold uppercase', !done && 'border-2 border-black/15 dark:border-white/20')}
                  style={done ? { background: COL[sc![ci]], color: '#fff' } : undefined}>{r[ci] ?? ''}</motion.div>
              ))}
            </div>
          );
        })}
      </div>
      <p className="mt-2 h-5 text-center text-[13px] font-semibold">{won ? `Acertou em ${rows.length}! 🎉` : lost ? `Era: ${answer.toUpperCase()}` : msg}</p>
      <div className="mx-auto mt-2 max-w-[420px] space-y-1.5">
        {['QWERTYUIOP', 'ASDFGHJKLÇ', 'ZXCVBNM'].map((row, i) => (
          <div key={row} className="flex justify-center gap-1">
            {i === 2 && <button onClick={() => press('ENTER')} className="h-12 rounded-md bg-black/15 px-2 text-[11px] font-bold dark:bg-white/20">ENTER</button>}
            {row.split('').map((k) => { const st = keyState[norm(k)]; return <button key={k} onClick={() => press(k)} className="h-12 flex-1 rounded-md text-[15px] font-bold" style={{ background: st ? COL[st] : undefined, color: st ? '#fff' : undefined }}><span className={cn(!st && 'block rounded-md bg-black/[0.07] py-3 dark:bg-white/[0.1]')}>{k}</span></button>; })}
            {i === 2 && <button onClick={() => press('⌫')} className="grid h-12 place-items-center rounded-md bg-black/15 px-3 dark:bg-white/20"><Delete size={18} /></button>}
          </div>
        ))}
      </div>
      {(won || lost) && !daily && <Button variant="primary" className="mx-auto mt-4 flex" onClick={() => setSeed(seed + 1)}>Nova palavra</Button>}
      <p className="mt-3 text-center text-[11.5px] muted">Verde: letra certa no lugar certo · Laranja: existe em outro lugar. Acentos não contam.</p>
    </div>
  );
}

/* ───── Forca ───── */
export function Forca() {
  const { put } = useEntryActions();
  const [cat, setCat] = useState<string>(Object.keys(FORCA)[0]);
  const [n, setN] = useState(0);
  const word = useMemo(() => { const l = FORCA[cat]; return l[(n * 7 + Math.floor(Math.random() * l.length)) % l.length]; }, [cat, n]);
  const [tried, setTried] = useState<string[]>([]);
  useEffect(() => setTried([]), [word]);
  const letters = new Set(norm(word).replace(/[^a-zç]/g, '').split(''));
  const wrong = tried.filter((t) => !letters.has(t)).length;
  const won = [...letters].every((l) => tried.includes(l)), lost = wrong >= 6;
  const guess = (l: string) => {
    if (won || lost || tried.includes(l)) return;
    const nt = [...tried, l]; setTried(nt); vibe('tick');
    if (letters.has(l)) { playSound('pop'); if ([...letters].every((x) => nt.includes(x))) { playSound('celebrate'); celebrate('Acertou! 🎉'); saveScore(put, 'forca', 6 - wrong); } } else playSound('pop');
  };
  const parts = [<circle key="h" cx="140" cy="62" r="14" />, <line key="b" x1="140" y1="76" x2="140" y2="120" />, <line key="la" x1="140" y1="88" x2="120" y2="106" />, <line key="ra" x1="140" y1="88" x2="160" y2="106" />, <line key="ll" x1="140" y1="120" x2="124" y2="146" />, <line key="rl" x1="140" y1="120" x2="156" y2="146" />];
  return (
    <div className="pb-28">
      <div className="mb-3 flex gap-1.5 overflow-x-auto no-scrollbar">{Object.keys(FORCA).map((c) => <button key={c} onClick={() => { setCat(c); setN(n + 1); }} className={cn('shrink-0 rounded-full px-3 py-1.5 text-[13px] font-semibold', cat === c ? 'bg-black text-white dark:bg-white dark:text-black' : 'glass-thin')}>{c}</button>)}</div>
      <svg viewBox="0 0 200 170" className="mx-auto h-40 stroke-current" fill="none" strokeWidth={3} strokeLinecap="round">
        <line x1="30" y1="160" x2="110" y2="160" /><line x1="60" y1="160" x2="60" y2="20" /><line x1="60" y1="20" x2="140" y2="20" /><line x1="140" y1="20" x2="140" y2="48" />
        {parts.slice(0, wrong)}
      </svg>
      <div className="my-4 flex flex-wrap justify-center gap-1.5">
        {word.split('').map((ch, i) => { const k = norm(ch); const show = !/[a-zç]/.test(k) || tried.includes(k) || lost; return ch === ' ' ? <span key={i} className="w-4" /> : <span key={i} className={cn('grid h-10 w-8 place-items-end justify-center border-b-[3px] pb-0.5 text-[22px] font-bold uppercase', lost && !tried.includes(k) && 'text-red-500')} style={{ borderColor: 'currentColor' }}>{show ? ch : ''}</span>; })}
      </div>
      <p className="mb-3 text-center text-[13px] font-semibold">{won ? 'Você salvou o boneco! 🎉' : lost ? 'Não foi dessa vez 😅' : `Erros: ${wrong}/6 · dica: ${cat}`}</p>
      <div className="mx-auto grid max-w-[380px] grid-cols-9 gap-1.5">{'abcdefghijklmnopqrstuvwxyzç'.split('').map((l) => { const t = tried.includes(l); const ok = t && letters.has(l); return <button key={l} disabled={t || won || lost} onClick={() => guess(l)} className={cn('h-10 rounded-lg text-[15px] font-bold uppercase', !t ? 'bg-black/[0.07] dark:bg-white/[0.1]' : ok ? 'bg-emerald-500 text-white' : 'opacity-25')}>{l}</button>; })}</div>
      {(won || lost) && <Button variant="primary" className="mx-auto mt-4 flex" onClick={() => setN(n + 1)}>Próxima palavra</Button>}
    </div>
  );
}

/* ───── Sudoku ───── */
function solve(g: number[]): boolean {
  const i = g.indexOf(0); if (i < 0) return true;
  const r = Math.floor(i / 9), c = i % 9;
  const nums = [1, 2, 3, 4, 5, 6, 7, 8, 9].sort(() => Math.random() - 0.5);
  for (const n of nums) { if (ok(g, r, c, n)) { g[i] = n; if (solve(g)) return true; g[i] = 0; } }
  return false;
}
function ok(g: number[], r: number, c: number, n: number) {
  for (let k = 0; k < 9; k++) if (g[r * 9 + k] === n || g[k * 9 + c] === n) return false;
  const br = Math.floor(r / 3) * 3, bc = Math.floor(c / 3) * 3;
  for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) if (g[(br + a) * 9 + bc + b] === n) return false;
  return true;
}
function makeSudoku(holes: number) { const full = Array(81).fill(0); solve(full); const p = [...full]; const idx = [...Array(81).keys()].sort(() => Math.random() - 0.5).slice(0, holes); idx.forEach((i) => { p[i] = 0; }); return { full, puzzle: p }; }
export function Sudoku() {
  const { put } = useEntryActions();
  const [lvl, setLvl] = useState(0);
  const [game, setGame] = useState(() => makeSudoku(36));
  const [g, setG] = useState<number[]>(game.puzzle);
  const [sel, setSel] = useState<number | null>(null);
  const [errors, setErrors] = useState(0);
  const [t0, setT0] = useState(Date.now());
  useEffect(() => { setG(game.puzzle); setSel(null); setErrors(0); setT0(Date.now()); }, [game]);
  const done = g.every((v, i) => v === game.full[i]);
  const newGame = (l: number) => { setLvl(l); setGame(makeSudoku([36, 46, 54][l])); };
  const put1 = (n: number) => {
    if (sel == null || game.puzzle[sel] || done) return;
    if (n && n !== game.full[sel]) { setErrors(errors + 1); vibe('tick'); playSound('pop'); }
    const ng = [...g]; ng[sel] = n; setG(ng);
    if (ng.every((v, i) => v === game.full[i])) { playSound('celebrate'); celebrate(`Sudoku resolvido em ${Math.round((Date.now() - t0) / 60000)} min 🧩`); saveScore(put, 'sudoku', Math.max(1, 100 - errors * 5)); }
  };
  const same = sel != null && g[sel] ? g[sel] : 0;
  return (
    <div className="pb-28">
      <div className="mb-3 flex gap-2">{['Fácil', 'Médio', 'Difícil'].map((l, k) => <Button key={l} variant={lvl === k ? 'primary' : 'secondary'} className="flex-1" onClick={() => newGame(k)}>{l}</Button>)}</div>
      <p className="mb-2 text-center text-[12.5px] muted">Erros: {errors}{done ? ' · Resolvido! 🎉' : ''}</p>
      <div className="mx-auto grid aspect-square w-full max-w-[420px] grid-cols-9 overflow-hidden rounded-xl border-2 border-black/60 dark:border-white/60">
        {g.map((v, i) => {
          const r = Math.floor(i / 9), c = i % 9; const fixed = !!game.puzzle[i]; const wrong = v && v !== game.full[i];
          const rel = sel != null && (Math.floor(sel / 9) === r || sel % 9 === c || (Math.floor(Math.floor(sel / 9) / 3) === Math.floor(r / 3) && Math.floor((sel % 9) / 3) === Math.floor(c / 3)));
          return (
            <button key={i} onClick={() => setSel(i)} className={cn('grid place-items-center text-[min(5.5vw,24px)] font-semibold', c % 3 === 2 && c < 8 && 'border-r-2 border-r-black/60 dark:border-r-white/60', c % 3 !== 2 && 'border-r border-r-black/10 dark:border-r-white/10', r % 3 === 2 && r < 8 && 'border-b-2 border-b-black/60 dark:border-b-white/60', r % 3 !== 2 && 'border-b border-b-black/10 dark:border-b-white/10', sel === i ? 'bg-emerald-400/40' : same && v === same ? 'bg-emerald-400/20' : rel ? 'bg-black/[0.05] dark:bg-white/[0.06]' : '', fixed ? '' : wrong ? 'text-red-500' : 'text-sky-600 dark:text-sky-300')}>{v || ''}</button>
          );
        })}
      </div>
      <div className="mx-auto mt-3 grid max-w-[420px] grid-cols-10 gap-1">{[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => <button key={n} onClick={() => put1(n)} className="h-12 rounded-lg bg-black/[0.07] text-[20px] font-bold dark:bg-white/[0.1]">{n}</button>)}<button onClick={() => put1(0)} className="grid h-12 place-items-center rounded-lg bg-black/[0.07] dark:bg-white/[0.1]"><Delete size={17} /></button></div>
    </div>
  );
}

/* ───── Batalha naval ───── */
const FLEET = [5, 4, 3, 3, 2];
function placeFleet(): number[][] {
  const taken = new Set<number>(); const ships: number[][] = [];
  for (const len of FLEET) {
    for (let t = 0; t < 500; t++) {
      const h = Math.random() < 0.5, r = Math.floor(Math.random() * (h ? 10 : 11 - len)), c = Math.floor(Math.random() * (h ? 11 - len : 10));
      const cells = Array.from({ length: len }, (_, k) => (h ? r * 10 + c + k : (r + k) * 10 + c));
      if (cells.some((x) => taken.has(x) || [x - 1, x + 1, x - 10, x + 10].some((y) => taken.has(y) && Math.abs((y % 10) - (x % 10)) <= 1))) continue;
      cells.forEach((x) => taken.add(x)); ships.push(cells); break;
    }
  }
  return ships;
}
export function Naval() {
  const { put } = useEntryActions();
  const [mine, setMine] = useState(placeFleet);
  const [foe, setFoe] = useState(placeFleet);
  const [shotsFoe, setShotsFoe] = useState<number[]>([]);
  const [shotsMe, setShotsMe] = useState<number[]>([]);
  const [targets, setTargets] = useState<number[]>([]);
  const [turn, setTurn] = useState<'me' | 'bot'>('me');
  const [started, setStarted] = useState(false);
  const foeCells = foe.flat(), myCells = mine.flat();
  const sunk = (ships: number[][], shots: number[]) => ships.filter((s) => s.every((c) => shots.includes(c))).length;
  const iWon = foeCells.every((c) => shotsFoe.includes(c)), botWon = myCells.every((c) => shotsMe.includes(c));
  const over = iWon || botWon;
  const fire = (i: number) => {
    if (turn !== 'me' || over || shotsFoe.includes(i)) return;
    setStarted(true);
    const ns = [...shotsFoe, i]; setShotsFoe(ns);
    const hit = foeCells.includes(i);
    playSound(hit ? 'done' : 'pop'); vibe('tick');
    if (foeCells.every((c) => ns.includes(c))) { playSound('celebrate'); celebrate('Frota inimiga afundada! ⚓'); saveScore(put, 'naval', Math.max(1, 100 - ns.length)); return; }
    if (!hit) setTurn('bot');
  };
  useEffect(() => {
    if (turn !== 'bot' || over) return;
    const t = window.setTimeout(() => {
      let pick = -1; const q = [...targets];
      while (q.length && pick < 0) { const x = q.shift()!; if (!shotsMe.includes(x)) pick = x; }
      if (pick < 0) { const free = [...Array(100).keys()].filter((x) => !shotsMe.includes(x) && ((x % 10) + Math.floor(x / 10)) % 2 === 0); const pool = free.length ? free : [...Array(100).keys()].filter((x) => !shotsMe.includes(x)); pick = pool[Math.floor(Math.random() * pool.length)]; }
      const ns = [...shotsMe, pick]; setShotsMe(ns);
      const hit = myCells.includes(pick);
      if (hit) { const r = Math.floor(pick / 10), c = pick % 10; const nb = [[r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]].filter(([a, b]) => a >= 0 && a < 10 && b >= 0 && b < 10).map(([a, b]) => a * 10 + b).filter((x) => !ns.includes(x)); setTargets([...nb, ...q]); vibe('tick'); }
      else { setTargets(q); setTurn('me'); }
    }, 650);
    return () => window.clearTimeout(t);
  }, [turn, shotsMe]); // eslint-disable-line react-hooks/exhaustive-deps
  const Grid = ({ shots, ships, onTap, show }: { shots: number[]; ships: number[]; onTap?: (i: number) => void; show: boolean }) => (
    <div className="mx-auto grid aspect-square w-full max-w-[380px] grid-cols-10 gap-[2px] rounded-xl bg-sky-900/40 p-1">
      {Array.from({ length: 100 }, (_, i) => { const s = shots.includes(i), sh = ships.includes(i); return (
        <button key={i} onClick={() => onTap?.(i)} disabled={!onTap} className={cn('grid aspect-square place-items-center rounded-[3px] text-[11px]', s && sh ? 'bg-red-500' : s ? 'bg-sky-300/40' : show && sh ? 'bg-zinc-400' : 'bg-sky-600/50')}>{s ? (sh ? '💥' : '•') : ''}</button>
      ); })}
    </div>
  );
  return (
    <div className="pb-28">
      <p className="mb-1 text-center text-[13px] font-semibold">{over ? (iWon ? 'Vitória! ⚓' : 'O computador venceu 😅') : turn === 'me' ? 'Sua vez: atire no mar inimigo' : '🤖 mirando…'}</p>
      <p className="mb-2 text-center text-[12px] muted">Navios afundados — inimigo: {sunk(foe, shotsFoe)}/5 · seus: {sunk(mine, shotsMe)}/5</p>
      <Grid shots={shotsFoe} ships={foeCells} onTap={fire} show={over} />
      <p className="mb-1 mt-4 text-center text-[12.5px] font-semibold muted">Sua frota</p>
      <div className="mx-auto max-w-[260px]"><Grid shots={shotsMe} ships={myCells} show /></div>
      {!started && <Button className="mx-auto mt-3 flex" onClick={() => setMine(placeFleet())}>Reposicionar navios</Button>}
      {over && <Button variant="primary" className="mx-auto mt-4 flex" onClick={() => { setMine(placeFleet()); setFoe(placeFleet()); setShotsFoe([]); setShotsMe([]); setTargets([]); setTurn('me'); setStarted(false); }}>Jogar de novo</Button>}
      <p className="mt-3 text-center text-[11.5px]" style={{ color: EMERALD }}>Acertou? Jogue de novo. Errou? Vez do computador.</p>
    </div>
  );
}
