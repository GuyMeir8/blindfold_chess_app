import { Chess, SQUARES, type Color, type Move, type PieceSymbol, type Square } from 'chess.js';

export const PIECE_NAMES: Record<PieceSymbol, string> = {
  k: 'king', q: 'queen', r: 'rook', b: 'bishop', n: 'knight', p: 'pawn',
};
export const COLOR_NAMES: Record<Color, string> = { w: 'White', b: 'Black' };
export const PIECE_VALUE: Record<PieceSymbol, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const ORDER: PieceSymbol[] = ['k', 'q', 'r', 'b', 'n', 'p'];

export interface PlacedPiece { square: Square; type: PieceSymbol; color: Color }

export function pieces(fen: string): PlacedPiece[] {
  const c = new Chess(fen);
  const out: PlacedPiece[] = [];
  for (const sq of SQUARES) {
    const p = c.get(sq);
    if (p) out.push({ square: sq, type: p.type, color: p.color });
  }
  return out;
}

/** "Kg1 Qd1 Ra1 Rf1 Nf3 · pawns a2 b2 c3" for one side, in a fixed order. */
export function pieceListLine(fen: string, color: Color): { pieces: string[]; pawns: string[] } {
  const ps = pieces(fen).filter(p => p.color === color);
  const byFile = (a: PlacedPiece, b: PlacedPiece) => a.square.localeCompare(b.square);
  const main = ORDER.filter(t => t !== 'p').flatMap(t =>
    ps.filter(p => p.type === t).sort(byFile).map(p => p.type.toUpperCase() + p.square));
  const pawns = ps.filter(p => p.type === 'p').sort(byFile).map(p => p.square);
  return { pieces: main, pawns };
}

export function uciToMove(fen: string, uci: string): Move | null {
  try {
    return new Chess(fen).move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] || undefined });
  } catch { return null; }
}

/** Parse a typed move: SAN (forgiving) or UCI. Returns null if illegal. */
export function parseTyped(fen: string, text: string): Move | null {
  const t = text.trim().replace(/0/g, 'O').replace(/[!?]+$/, '');
  if (!t) return null;
  const c = new Chess(fen);
  try { return c.move(t, { strict: false }); } catch { /* try uci */ }
  if (/^[a-h][1-8][a-h][1-8][qrbn]?$/i.test(t)) return uciToMove(fen, t.toLowerCase());
  return null;
}

export function isLight(sq: Square) {
  const f = sq.charCodeAt(0) - 97, r = Number(sq[1]) - 1;
  return (f + r) % 2 === 1;
}

export function material(fen: string): { w: number; b: number } {
  const m = { w: 0, b: 0 };
  for (const p of pieces(fen)) m[p.color] += PIECE_VALUE[p.type];
  return m;
}

export function sideToMove(fen: string): Color { return fen.split(' ')[1] as Color; }

/** Piece code by square, e.g. { g1: 'wK', e5: 'bN' }. */
export type Placement = Partial<Record<Square, string>>;

/** Read the board part of a FEN without validating it as a legal position. */
export function fenToPlacement(fen: string): Placement {
  const out: Placement = {};
  fen.split(' ')[0].split('/').forEach((row, r) => {
    let f = 0;
    for (const ch of row) {
      if (/\d/.test(ch)) { f += Number(ch); continue; }
      const sq = `${'abcdefgh'[f]}${8 - r}` as Square;
      out[sq] = (ch === ch.toUpperCase() ? 'w' : 'b') + ch.toUpperCase();
      f++;
    }
  });
  return out;
}
