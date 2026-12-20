// Streams the start of the Lichess puzzle database (CC0), samples a curated set,
// and writes public/puzzles.json. Rows in the database are in random id order, so
// the first part of the file is a fair sample. The download stops once quotas fill.
//
//   npm run puzzles            (default: stop after ~25 MB compressed)
//   MAX_MB=60 npm run puzzles  (read further to fill rare buckets)
import { Decompress } from 'fzstd';
import { Chess } from 'chess.js';
import { writeFileSync, mkdirSync } from 'node:fs';

const URL = 'https://database.lichess.org/lichess_db_puzzle.csv.zst';
const MAX_BYTES = (Number(process.env.MAX_MB) || 25) * 1024 * 1024;

// Puzzles: per 100-point rating band from 500 to 3000.
const RATING_MIN = 500, RATING_MAX = 3000, PER_BAND = 320;
// Extra real positions for retention drills, per piece-count band (pieces incl. kings).
const PIECE_BANDS = [[3, 6], [7, 10], [11, 14], [15, 18], [19, 22], [23, 26], [27, 32]];
const PER_PIECE_BAND = 260;

const ratingCount = new Map();
const pieceCount = new Map();
const out = [];
const seen = new Set();

function pieceBand(n) { return PIECE_BANDS.findIndex(([a, b]) => n >= a && n <= b); }

function countPieces(fen) {
  let n = 0;
  for (const c of fen.split(' ')[0]) if (/[a-zA-Z]/.test(c)) n++;
  return n;
}

function consider(line) {
  const [id, fen, moves, rating, rd, popularity, plays, themes] = line.split(',');
  if (!id || id === 'PuzzleId') return;
  const r = Number(rating);
  if (Number(rd) > 90 || Number(popularity) < 85 || Number(plays) < 300) return;
  const mv = moves.split(' ');
  if (mv.length < 2 || mv.length > 12) return;

  // Position the solver sees: after the opponent's first move.
  const chess = new Chess(fen);
  try { chess.move({ from: mv[0].slice(0, 2), to: mv[0].slice(2, 4), promotion: mv[0][4] }); }
  catch { return; }
  const pos = chess.fen();
  const pieces = countPieces(pos);

  const band = Math.floor(r / 100);
  const pb = pieceBand(pieces);
  const wantRating = r >= RATING_MIN && r < RATING_MAX && (ratingCount.get(band) || 0) < PER_BAND;
  const wantPieces = pb >= 0 && (pieceCount.get(pb) || 0) < PER_PIECE_BAND;
  if (!wantRating && !wantPieces) return;
  if (seen.has(id)) return;
  seen.add(id);
  if (wantRating) ratingCount.set(band, (ratingCount.get(band) || 0) + 1);
  if (wantPieces) pieceCount.set(pb, (pieceCount.get(pb) || 0) + 1);

  const keepThemes = themes.split(' ').filter(t =>
    /^(mateIn\d|mate|endgame|middlegame|opening|short|long|veryLong|oneMove|fork|pin|skewer|sacrifice|discoveredAttack|deflection|attraction|promotion|zugzwang|quietMove|defensiveMove|crushing|advantage|equality|hangingPiece|backRankMate|smotheredMate|doubleCheck|interference|xRayAttack|clearance|intermezzo)$/.test(t));
  // [id, fen-before-opponent-move, uci moves, rating, pieces after first move, themes]
  out.push([id, fen, moves, r, pieces, keepThemes.join(' ')]);
}

function done() {
  const bandsFull = [...Array((RATING_MAX - RATING_MIN) / 100)].every((_, i) =>
    (ratingCount.get(RATING_MIN / 100 + i) || 0) >= PER_BAND);
  const piecesFull = PIECE_BANDS.every((_, i) => (pieceCount.get(i) || 0) >= PER_PIECE_BAND);
  return bandsFull && piecesFull;
}

const res = await fetch(URL);
if (!res.ok) throw new Error(`HTTP ${res.status}`);
const reader = res.body.getReader();
const decoder = new TextDecoder();
let buf = '';
let bytes = 0;
let stop = false;
const dec = new Decompress((chunk) => {
  buf += decoder.decode(chunk, { stream: true });
  let nl;
  while ((nl = buf.indexOf('\n')) >= 0) {
    consider(buf.slice(0, nl).trim());
    buf = buf.slice(nl + 1);
  }
});

while (!stop) {
  const { value, done: end } = await reader.read();
  if (end) break;
  bytes += value.length;
  dec.push(value);
  if (bytes > MAX_BYTES || done()) stop = true;
  if (bytes % (5 * 1024 * 1024) < value.length) process.stdout.write(`${(bytes / 1048576).toFixed(0)} MB, ${out.length} kept\n`);
}
await reader.cancel().catch(() => {});

out.sort((a, b) => a[3] - b[3]);
mkdirSync('public', { recursive: true });
writeFileSync('public/puzzles.json', JSON.stringify(out));
console.log(`Read ${(bytes / 1048576).toFixed(1)} MB, wrote ${out.length} puzzles.`);
console.log('Rating bands:', [...ratingCount.entries()].sort((a, b) => a[0] - b[0]).map(([b, n]) => `${b * 100}:${n}`).join(' '));
console.log('Piece bands:', PIECE_BANDS.map((b, i) => `${b[0]}-${b[1]}:${pieceCount.get(i) || 0}`).join(' '));
