/**
 * The Retention position bank: real game positions grouped by exact piece count,
 * split into packs on the server (public/positions/<version>/). The app downloads
 * one pack per piece count at first, and the next pack only when fewer than a
 * fifth of the downloaded positions at that count are still unused.
 */

const BASE = '/positions/v1';
const LOADED_KEY = 'bct.packs.v1';
/** Fetch more once unused positions at a piece count fall below this share. */
const REFILL_BELOW = 0.2;

export interface Position { id: string; fen: string; pieces: number }
interface Index { pack: number; counts: Record<string, number> }
type Row = [string, string];

let index: Promise<Index> | null = null;
const packs = new Map<string, Promise<Row[]>>();

function getJSON<T>(url: string): Promise<T> {
  return fetch(url).then(r => {
    if (!r.ok) throw new Error(`Could not load positions (${r.status})`);
    return r.json() as Promise<T>;
  });
}

function loadIndex(): Promise<Index> {
  if (!index) { index = getJSON<Index>(`${BASE}/index.json`); index.catch(() => { index = null; }); }
  return index;
}

function loadPack(n: number, k: number): Promise<Row[]> {
  const key = `${n}-${k}`;
  let p = packs.get(key);
  if (!p) { p = getJSON<Row[]>(`${BASE}/${key}.json`); packs.set(key, p); p.catch(() => packs.delete(key)); }
  return p;
}

/** How many packs this device has opened per piece count. Remembered so refills persist. */
function loadedCounts(): Record<string, number> {
  try { return JSON.parse(localStorage.getItem(LOADED_KEY) || '{}'); } catch { return {}; }
}
function setLoaded(n: number, k: number) {
  const c = loadedCounts(); c[n] = k; localStorage.setItem(LOADED_KEY, JSON.stringify(c));
}

/** Piece counts the bank has, for the setup screen's limits. */
export async function availableCounts(): Promise<number[]> {
  return Object.keys((await loadIndex()).counts).map(Number).sort((a, b) => a - b);
}

/** Rows downloaded so far at piece count n, topping up from the next pack when they run low. */
async function rowsFor(n: number, used: Set<string>, idx: Index): Promise<Row[]> {
  const total = Math.ceil((idx.counts[n] ?? 0) / idx.pack);
  if (!total) return [];
  let k = Math.min(Math.max(1, loadedCounts()[n] ?? 1), total);
  let rows = (await Promise.all(Array.from({ length: k }, (_, i) => loadPack(n, i)))).flat();
  while (k < total && rows.filter(r => !used.has(r[0])).length < rows.length * REFILL_BELOW) {
    rows = rows.concat(await loadPack(n, k));
    k++;
    setLoaded(n, k);
  }
  return rows;
}

/** Download what a range needs ahead of time, so the first drill works offline. */
export async function warmPositions(min: number, max: number) {
  const idx = await loadIndex();
  for (let n = min; n <= max; n++) await rowsFor(n, new Set(), idx);
}

/**
 * A position with min..max pieces that hasn't been used yet. `used` lists the ids of
 * past drills, oldest first; when everything in range has been used, the ones used
 * longest ago come back first.
 */
export async function nextRetentionPosition(min: number, max: number, used: string[]): Promise<Position> {
  const idx = await loadIndex();
  const usedSet = new Set(used);
  const all: Position[] = [];
  for (let n = min; n <= max; n++) {
    for (const [id, fen] of await rowsFor(n, usedSet, idx)) all.push({ id, fen, pieces: n });
  }
  if (!all.length) throw new Error(`No positions with ${min === max ? min : `${min}–${max}`} pieces.`);
  const fresh = all.filter(p => !usedSet.has(p.id));
  if (fresh.length) return fresh[Math.floor(Math.random() * fresh.length)];
  // All used: repeat from the fifth used longest ago.
  const lastUse = new Map(used.map((id, i) => [id, i]));
  const oldest = [...all].sort((a, b) => (lastUse.get(a.id) ?? 0) - (lastUse.get(b.id) ?? 0));
  return oldest[Math.floor(Math.random() * Math.max(1, Math.ceil(oldest.length / 5)))];
}
