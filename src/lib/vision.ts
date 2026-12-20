import type { Square } from 'chess.js';
import type { VisionDrill } from './types';

/** Board-vision drills: find a square, and bishop / knight routes worked out in your head. */

const FILES = 'abcdefgh';
export const sqAt = (f: number, r: number) => `${FILES[f]}${r + 1}` as Square;
export const coords = (s: Square): [number, number] => [s.charCodeAt(0) - 97, Number(s[1]) - 1];
const onBoard = (f: number, r: number) => f >= 0 && f < 8 && r >= 0 && r < 8;
export const ALL_SQUARES: Square[] = Array.from({ length: 64 }, (_, i) => sqAt(i % 8, Math.floor(i / 8)));

export const sameDiagonal = (a: Square, b: Square) => {
  const [af, ar] = coords(a), [bf, br] = coords(b);
  return a !== b && Math.abs(af - bf) === Math.abs(ar - br);
};
export const isKnightMove = (a: Square, b: Square) => {
  const [af, ar] = coords(a), [bf, br] = coords(b);
  const df = Math.abs(af - bf), dr = Math.abs(ar - br);
  return (df === 1 && dr === 2) || (df === 2 && dr === 1);
};

function knightSquares(s: Square): Square[] {
  const [f, r] = coords(s);
  return [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]]
    .map(([df, dr]) => [f + df, r + dr]).filter(([x, y]) => onBoard(x, y)).map(([x, y]) => sqAt(x, y));
}

/** Knight moves from every square to `to`. */
export function knightDistances(to: Square): Map<Square, number> {
  const d = new Map<Square, number>([[to, 0]]);
  const queue: Square[] = [to];
  while (queue.length) {
    const cur = queue.shift()!;
    for (const n of knightSquares(cur)) if (!d.has(n)) { d.set(n, d.get(cur)! + 1); queue.push(n); }
  }
  return d;
}

/** One shortest knight route, both ends included. */
export function knightPath(a: Square, b: Square): Square[] {
  const d = knightDistances(b);
  const path: Square[] = [a];
  while (path[path.length - 1] !== b) {
    const cur = path[path.length - 1];
    path.push(knightSquares(cur).find(n => d.get(n) === d.get(cur)! - 1)!);
  }
  return path;
}

/** The squares a bishop can stop on to get from a to c in two moves. */
export const bishopMiddles = (a: Square, c: Square) => ALL_SQUARES.filter(b => sameDiagonal(a, b) && sameDiagonal(b, c));

const pick = <T,>(xs: T[]) => xs[Math.floor(Math.random() * xs.length)];

export type Round =
  | { type: 'find'; target: Square }
  | { type: 'bishop'; a: Square; c: Square; answers: Square[] }
  | { type: 'knight'; a: Square; c: Square; moves: number; example: Square[] };

export const ROUNDS: Record<VisionDrill, number> = { find: 20, bishop: 10, knight: 10 };
export const KNIGHT_MOVES = [2, 3, 4, 5];

function makeRound(drill: VisionDrill, avoid: Set<Square>, knightMoves: number, upTo: boolean): Round {
  const a = pick(ALL_SQUARES.filter(s => !avoid.has(s)));
  if (drill === 'find') return { type: 'find', target: a };
  if (drill === 'bishop') {
    // Same colour, not already on one diagonal: exactly two moves.
    const [af, ar] = coords(a);
    const c = pick(ALL_SQUARES.filter(s => { const [f, r] = coords(s); return s !== a && (f + r) % 2 === (af + ar) % 2 && !sameDiagonal(a, s); }));
    return { type: 'bishop', a, c, answers: bishopMiddles(a, c) };
  }
  const d = knightDistances(a);
  // "Up to": any length from 2 (1 has nothing in between). From a central square nothing may be 5 away: cap at the longest route there is.
  const len = upTo ? 2 + Math.floor(Math.random() * (knightMoves - 1)) : knightMoves;
  const want = Math.min(len, Math.max(...d.values()));
  const c = pick(ALL_SQUARES.filter(s => d.get(s) === want));
  return { type: 'knight', a, c, moves: d.get(c)!, example: knightPath(a, c) };
}

/** A session's rounds, without reusing a start square too soon. */
export function makeSession(drill: VisionDrill, knightMoves: number, upTo = false): Round[] {
  const rounds: Round[] = [];
  const recent: Square[] = [];
  for (let i = 0; i < ROUNDS[drill]; i++) {
    const r = makeRound(drill, new Set(recent), knightMoves, upTo);
    rounds.push(r);
    recent.push(r.type === 'find' ? r.target : r.a);
    if (recent.length > 12) recent.shift();
  }
  return rounds;
}
