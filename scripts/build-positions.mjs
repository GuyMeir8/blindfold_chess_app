// Builds the Retention position bank from the Lichess puzzle database (CC0).
// Every row there comes from a real Lichess game; we keep the position the
// solver would see (after the opponent's first move), with no puzzle-quality
// filters, because Retention only needs real game positions.
//
// Output: public/positions/v1/index.json and packs <pieces>-<k>.json of PACK rows
// ([id, fen]). The app downloads a pack only when it needs more positions at that
// piece count, so phones never hold the whole bank.
//
//   npm run positions                 (reads until every piece count is full)
//   TARGET=1000 npm run positions     (fewer per piece count)
import { Decompress } from 'fzstd';
import { Chess } from 'chess.js';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';

const URL = 'https://database.lichess.org/lichess_db_puzzle.csv.zst';
const VERSION = 'v1';
const TARGET = Number(process.env.TARGET) || 2000;
const PACK = 250;
const MIN = 3, MAX = 32;

const buckets = new Map(); // pieces -> [id, fen][]
const boards = new Set();  // board + side to move, to skip duplicates
for (let n = MIN; n <= MAX; n++) buckets.set(n, []);

/** Square index 0..63 (a8 = 0) to piece char or ''. */
function parseBoard(fen) {
  const sq = [];
  for (const c of fen.split(' ')[0]) {
    if (c === '/') continue;
    if (/\d/.test(c)) for (let i = 0; i < +c; i++) sq.push('');
    else sq.push(c);
  }
  return sq;
}
const idx = s => (8 - Number(s[1])) * 8 + (s.charCodeAt(0) - 97);

function consider(line) {
  const comma = line.indexOf(',');
  if (comma < 0) return;
  const id = line.slice(0, comma);
  if (id === 'PuzzleId') return;
  const [, fen, moves] = line.split(',', 3);
  const first = moves.split(' ')[0];
  if (!first) return;
  // Cheap piece count after the first move: one less on a capture or en passant.
  const board = parseBoard(fen);
  const from = idx(first.slice(0, 2)), to = idx(first.slice(2, 4));
  const pawnDiag = board[from]?.toLowerCase() === 'p' && first[0] !== first[2];
  const captured = board[to] !== '' || pawnDiag;
  const pieces = board.filter(Boolean).length - (captured ? 1 : 0);
  const bucket = buckets.get(pieces);
  if (!bucket || bucket.length >= TARGET) return;

  const chess = new Chess(fen);
  try { chess.move({ from: first.slice(0, 2), to: first.slice(2, 4), promotion: first[4] }); } catch { return; }
  const pos = chess.fen();
  const key = pos.split(' ').slice(0, 2).join(' ');
  if (boards.has(key)) return;
  boards.add(key);
  bucket.push([id, pos]);
}

const full = () => [...buckets.values()].every(b => b.length >= TARGET);

const res = await fetch(URL);
if (!res.ok) throw new Error(`HTTP ${res.status}`);
const reader = res.body.getReader();
const decoder = new TextDecoder();
let buf = '';
let bytes = 0, nextLog = 0;
const dec = new Decompress(chunk => {
  buf += decoder.decode(chunk, { stream: true });
  let nl;
  while ((nl = buf.indexOf('\n')) >= 0) {
    consider(buf.slice(0, nl).trim());
    buf = buf.slice(nl + 1);
  }
});

for (;;) {
  const { value, done } = await reader.read();
  if (done) break;
  bytes += value.length;
  dec.push(value);
  if (bytes >= nextLog) {
    nextLog += 20 * 1024 * 1024;
    const short = [...buckets.entries()].filter(([, b]) => b.length < TARGET).map(([n, b]) => `${n}:${b.length}`);
    console.log(`${(bytes / 1048576).toFixed(0)} MB read; still filling ${short.join(' ') || 'nothing'}`);
  }
  if (full()) break;
}
await reader.cancel().catch(() => {});

const dir = `public/positions/${VERSION}`;
rmSync(dir, { recursive: true, force: true });
mkdirSync(dir, { recursive: true });
const counts = {};
for (const [n, rows] of buckets) {
  if (!rows.length) continue;
  counts[n] = rows.length;
  for (let k = 0; k * PACK < rows.length; k++) {
    writeFileSync(`${dir}/${n}-${k}.json`, JSON.stringify(rows.slice(k * PACK, (k + 1) * PACK)));
  }
}
writeFileSync(`${dir}/index.json`, JSON.stringify({ pack: PACK, counts }));
console.log(`Read ${(bytes / 1048576).toFixed(1)} MB. Positions per piece count:`);
console.log(Object.entries(counts).map(([n, c]) => `${n}:${c}`).join(' '));
