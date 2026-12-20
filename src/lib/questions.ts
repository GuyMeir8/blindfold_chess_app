import { Chess, SQUARES, type Color, type PieceSymbol, type Square } from 'chess.js';
import { COLOR_NAMES, PIECE_NAMES, material, pieces, type PlacedPiece } from './chess';

/** What is on a square: piece code like "wN", or "empty". */
export type SquareContent = `${Color}${Uppercase<PieceSymbol>}` | 'empty';

export type Question =
  | { kind: 'what'; text: string; square: Square; answer: SquareContent }
  | { kind: 'where'; text: string; answer: Square[] }
  | { kind: 'moves'; text: string; from: Square; answer: Square[] }
  | { kind: 'count'; text: string; answer: number; max: number }
  | { kind: 'yesno'; text: string; answer: boolean; explain: string }
  | { kind: 'choice'; text: string; options: string[]; answer: string };

const rnd = <T,>(a: T[]): T => a[Math.floor(Math.random() * a.length)];
const shuffle = <T,>(a: T[]): T[] => a.map(v => [Math.random(), v] as const).sort((x, y) => x[0] - y[0]).map(x => x[1]);
const code = (p: PlacedPiece) => `${p.color}${p.type.toUpperCase()}` as SquareContent;
const label = (p: { color: Color; type: PieceSymbol }) => `${COLOR_NAMES[p.color].toLowerCase()} ${PIECE_NAMES[p.type]}`;

function qWhat(ps: PlacedPiece[]): Question {
  // Mostly occupied squares; sometimes an empty square near the action.
  if (Math.random() < 0.25) {
    const occ = new Set(ps.map(p => p.square));
    const near = SQUARES.filter(s => !occ.has(s) && ps.some(p =>
      Math.abs(p.square.charCodeAt(0) - s.charCodeAt(0)) <= 1 && Math.abs(Number(p.square[1]) - Number(s[1])) <= 1));
    const sq = rnd(near.length ? near : SQUARES.filter(s => !occ.has(s)));
    return { kind: 'what', text: `What is on ${sq}?`, square: sq, answer: 'empty' };
  }
  const p = rnd(ps.filter(x => x.type !== 'k').length ? ps.filter(x => x.type !== 'k') : ps);
  return { kind: 'what', text: `What is on ${p.square}?`, square: p.square, answer: code(p) };
}

function qWhere(ps: PlacedPiece[]): Question {
  const groups = new Map<string, PlacedPiece[]>();
  for (const p of ps) if (p.type !== 'p') {
    const k = p.color + p.type;
    groups.set(k, [...(groups.get(k) || []), p]);
  }
  // Pawns of one side make a good "where" question in sparse positions.
  const pawnSides = (['w', 'b'] as Color[]).filter(c => {
    const n = ps.filter(p => p.color === c && p.type === 'p').length;
    return n >= 1 && n <= 4;
  });
  if (pawnSides.length && Math.random() < 0.3) {
    const c = rnd(pawnSides);
    const sqs = ps.filter(p => p.color === c && p.type === 'p').map(p => p.square);
    return { kind: 'where', text: `Where are ${COLOR_NAMES[c]}'s pawns?`, answer: sqs };
  }
  const g = rnd([...groups.values()]);
  const name = label(g[0]);
  const text = g.length === 1 ? `Where is the ${name}?` : `Where are the ${name}s? (${g.length})`;
  return { kind: 'where', text, answer: g.map(p => p.square) };
}

function qMoves(fen: string, ps: PlacedPiece[]): Question | null {
  const turn = fen.split(' ')[1] as Color;
  const turnInCheck = new Chess(fen).inCheck();
  const cands = shuffle(ps.filter(p => p.type === 'n' || p.type === 'b' || p.type === 'r' || p.type === 'q'));
  for (const p of cands) {
    // Ask about either side: set the side to move so legal moves are computed for it.
    const f = fen.split(' ');
    f[1] = p.color; f[3] = '-';
    let c: Chess;
    try { c = new Chess(f.join(' ')); } catch { continue; }
    if (p.color !== turn && turnInCheck) continue;
    const ms = c.moves({ square: p.square, verbose: true });
    const targets = [...new Set(ms.map(m => m.to))];
    if (targets.length >= 1 && targets.length <= 7) {
      return { kind: 'moves', text: `Where can the ${label(p)} on ${p.square} legally move?`, from: p.square, answer: targets };
    }
  }
  return null;
}

function qCount(ps: PlacedPiece[]): Question {
  const c = rnd<Color>(['w', 'b']);
  if (Math.random() < 0.6) {
    const n = ps.filter(p => p.color === c && p.type === 'p').length;
    return { kind: 'count', text: `How many pawns does ${COLOR_NAMES[c]} have?`, answer: n, max: 8 };
  }
  const n = ps.filter(p => p.color === c && p.type !== 'p' && p.type !== 'k').length;
  return { kind: 'count', text: `How many pieces (not pawns or king) does ${COLOR_NAMES[c]} have?`, answer: n, max: 8 };
}

function qDefended(fen: string, ps: PlacedPiece[]): Question | null {
  const cands = shuffle(ps.filter(p => p.type !== 'k'));
  if (!cands.length) return null;
  const c = new Chess(fen);
  const p = cands[0];
  const ask = Math.random() < 0.5 ? 'defended' : 'attacked';
  if (ask === 'defended') {
    // isAttacked by own color = defended (x-rays aside).
    const yes = c.isAttacked(p.square, p.color);
    return { kind: 'yesno', text: `Is the ${label(p)} on ${p.square} defended?`, answer: yes,
      explain: yes ? `Yes, it is defended.` : `No, nothing defends it.` };
  }
  const opp: Color = p.color === 'w' ? 'b' : 'w';
  const yes = c.isAttacked(p.square, opp);
  return { kind: 'yesno', text: `Is the ${label(p)} on ${p.square} attacked by ${COLOR_NAMES[opp]}?`, answer: yes,
    explain: yes ? `Yes, ${COLOR_NAMES[opp]} attacks it.` : `No, nothing attacks it.` };
}

function qMaterial(fen: string): Question {
  const m = material(fen);
  const answer = m.w === m.b ? 'Equal' : m.w > m.b ? 'White' : 'Black';
  return { kind: 'choice', text: 'Who is ahead in material?', options: ['White', 'Equal', 'Black'], answer };
}

function qChecks(fen: string): Question | null {
  const c = new Chess(fen);
  const checks = c.moves({ verbose: true }).filter(m => m.san.includes('+') || m.san.includes('#'));
  const yes = checks.length > 0;
  return { kind: 'yesno', text: `Does ${COLOR_NAMES[c.turn()]} (to move) have a check?`, answer: yes,
    explain: yes ? `Yes: ${[...new Set(checks.map(m => m.san))].slice(0, 6).join(', ')}` : 'No checks available.' };
}

export function makeQuestions(fen: string, n: number): Question[] {
  const ps = pieces(fen);
  const out: Question[] = [];
  const recipe: (() => Question | null)[] = [
    () => qWhat(ps), () => qWhere(ps), () => qMoves(fen, ps), () => qWhat(ps),
    () => qDefended(fen, ps), () => qCount(ps), () => qWhere(ps), () => qChecks(fen),
    () => qMaterial(fen), () => qWhat(ps), () => qMoves(fen, ps), () => qDefended(fen, ps),
  ];
  const seen = new Set<string>();
  for (const make of recipe) {
    if (out.length >= n) break;
    const q = make();
    if (q && !seen.has(q.text)) { seen.add(q.text); out.push(q); }
  }
  for (let tries = 0; out.length < n && tries < 60; tries++) {
    const q = tries % 2 ? qWhat(ps) : qWhere(ps);
    if (!seen.has(q.text)) { seen.add(q.text); out.push(q); }
  }
  return shuffle(out);
}

export function sameSquares(a: Square[], b: Square[]) {
  return a.length === b.length && [...a].sort().join() === [...b].sort().join();
}
