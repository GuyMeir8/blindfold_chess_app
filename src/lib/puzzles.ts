import { Chess, type Square } from 'chess.js';

export interface Puzzle {
  id: string;
  /** Position before the opponent's setup move. */
  startFen: string;
  /** Position the solver sees (after the setup move). */
  fen: string;
  /** The opponent's last move, in SAN, and its squares. */
  lastSan: string;
  lastMove: [Square, Square];
  /** Solution moves in UCI, alternating solver / opponent, starting with the solver. */
  solution: string[];
  rating: number;
  pieces: number;
  themes: string[];
}

type Row = [string, string, string, number, number, string];

let cache: Promise<Row[]> | null = null;

export function loadPuzzleRows(): Promise<Row[]> {
  if (!cache) {
    cache = fetch('/puzzles.json').then(r => {
      if (!r.ok) throw new Error('Could not load puzzles');
      return r.json();
    });
    cache.catch(() => { cache = null; });
  }
  return cache;
}

export function toPuzzle(row: Row): Puzzle {
  const [id, startFen, moves, rating, pieces, themes] = row;
  const uci = moves.split(' ');
  const chess = new Chess(startFen);
  const m = chess.move({ from: uci[0].slice(0, 2), to: uci[0].slice(2, 4), promotion: uci[0][4] });
  return {
    id, startFen, fen: chess.fen(), lastSan: m.san, lastMove: [m.from, m.to],
    solution: uci.slice(1), rating, pieces, themes: themes ? themes.split(' ') : [],
  };
}

function pick<T>(arr: T[]): T { return arr[Math.floor(Math.random() * arr.length)]; }

/** A puzzle near the target rating that hasn't been seen recently. */
export async function nextPuzzle(target: number, seen: Set<string>): Promise<Puzzle> {
  const rows = await loadPuzzleRows();
  for (const spread of [75, 150, 250, 400, 4000]) {
    const pool = rows.filter(r => Math.abs(r[3] - target) <= spread && !seen.has(r[0]));
    if (pool.length >= 5 || spread === 4000 && pool.length) return toPuzzle(pick(pool));
  }
  return toPuzzle(pick(rows));
}

/** A real position with a piece count in range, for retention drills. */
export async function nextPosition(min: number, max: number, seen: Set<string>): Promise<Puzzle> {
  const rows = await loadPuzzleRows();
  let pool = rows.filter(r => r[4] >= min && r[4] <= max && !seen.has(r[0]));
  if (!pool.length) pool = rows.filter(r => r[4] >= min && r[4] <= max);
  if (!pool.length) pool = rows;
  return toPuzzle(pick(pool));
}
