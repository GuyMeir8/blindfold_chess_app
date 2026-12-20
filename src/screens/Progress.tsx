import { useState } from 'react';
import { LineChart, type Series } from '../components/LineChart';
import { useData } from '../lib/data';
import { puzzleRatingHistory } from '../lib/rating';
import { PIECE_BANDS, bandOf, revealLabel, visionAcc, visionSessions } from '../lib/recommend';
import { PUZZLE_MODES, VISION_DRILLS, type Attempt, type RetentionAttempt } from '../lib/types';

export const MODE_COLORS = { study: 'var(--series-1)', flash: 'var(--series-2)', list: 'var(--series-3)' } as const;

const dayKey = (t: number) => { const d = new Date(t); return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`; };

export function streak(ts: number[]): number {
  const days = new Set(ts.map(dayKey));
  let n = 0;
  const d = new Date();
  if (!days.has(dayKey(d.getTime()))) d.setDate(d.getDate() - 1); // today not done yet: count from yesterday
  while (days.has(dayKey(d.getTime()))) { n++; d.setDate(d.getDate() - 1); }
  return n;
}

function Section({ title, children, table }: { title: string; children: React.ReactNode; table?: React.ReactNode }) {
  const [showTable, setShowTable] = useState(false);
  return (
    <section className="card">
      <div className="section-head"><h2>{title}</h2>{table && <button className="btn ghost small" onClick={() => setShowTable(s => !s)}>{showTable ? 'Chart' : 'Table'}</button>}</div>
      {showTable ? table : children}
    </section>
  );
}

export function Progress() {
  const { attempts, games } = useData();
  const allTs = [...attempts.map(a => a.ts), ...games.map(g => g.ts)];

  const ratingSeries: Series[] = PUZZLE_MODES.map(m => ({
    name: m.short, color: MODE_COLORS[m.id],
    points: puzzleRatingHistory(attempts, m.id).map(p => ({ x: p.ts, y: p.rating })),
  }));

  const ret = attempts.filter((a): a is RetentionAttempt => a.kind === 'retention').sort((a, b) => a.ts - b.ts);
  const accSeries: Series[] = [{
    name: 'Accuracy', color: 'var(--series-1)',
    points: ret.map((a, i) => {
      const win = ret.slice(Math.max(0, i - 4), i + 1);
      const acc = win.reduce((s, x) => s + x.correct, 0) / win.reduce((s, x) => s + x.total, 0);
      return { x: a.ts, y: Math.round(acc * 100), note: `${a.pieces} pcs, ${a.viewSeconds}s` };
    }),
  }];

  const gs = [...games].sort((a, b) => a.date.localeCompare(b.date) || a.ts - b.ts);
  const gameSeries: Series[] = [{
    name: 'Bot rating', color: 'var(--series-1)',
    points: gs.map(g => ({
      x: new Date(g.date + 'T12:00').getTime() + (g.ts % 1000), y: g.botRating,
      shape: g.result === 'win' ? 'filled' : g.result === 'loss' ? 'hollow' : 'half',
      note: `${g.result}, ${revealLabel(g.revealEvery)}`,
    })),
  }];

  // 12-week activity grid.
  const counts = new Map<string, number>();
  for (const t of allTs) counts.set(dayKey(t), (counts.get(dayKey(t)) || 0) + 1);
  const start = new Date(); start.setHours(0, 0, 0, 0); start.setDate(start.getDate() - 83 - ((start.getDay() + 6) % 7) + 6);
  const cells = Array.from({ length: 84 }, (_, i) => { const d = new Date(start); d.setDate(start.getDate() + i); return { d, n: counts.get(dayKey(d.getTime())) || 0 }; });
  const level = (n: number) => n === 0 ? 0 : n < 4 ? 1 : n < 10 ? 2 : n < 20 ? 3 : 4;

  const week = Date.now() - 7 * 86400000;
  const weekCount = attempts.filter(a => a.ts > week).length + games.filter(g => g.ts > week).length;

  return (
    <div className="screen">
      <h1>Progress</h1>
      <div className="stat-row">
        <div className="stat"><b>{streak(allTs)}</b><span>day streak</span></div>
        <div className="stat"><b>{weekCount}</b><span>this week</span></div>
        <div className="stat"><b>{attempts.length + games.length}</b><span>all time</span></div>
      </div>

      <section className="card">
        <div className="section-head"><h2>Activity</h2><span className="muted small">12 weeks</span></div>
        <div className="heat">{cells.map(({ d, n }) => <i key={d.getTime()} className={`h${level(n)}`} title={`${d.toDateString()}: ${n}`} />)}</div>
      </section>

      <Section title="Puzzle rating by mode" table={<ModeTable attempts={attempts} />}>
        <LineChart series={ratingSeries} />
      </Section>

      <Section title="Retention accuracy" table={
        <table className="tbl"><thead><tr><th>Date</th><th>Pieces</th><th>Look</th><th>Score</th></tr></thead>
          <tbody>{[...ret].reverse().slice(0, 50).map(r => <tr key={r.id}><td>{new Date(r.ts).toLocaleDateString()}</td><td>{r.pieces}</td><td>{r.viewSeconds}s</td><td>{r.correct}/{r.total}</td></tr>)}</tbody></table>}>
        <LineChart series={accSeries} yMin={0} yMax={100} yFormat={v => `${Math.round(v)}%`} dots={ret.length < 25} />
        <div className="muted small">Rolling average of the last 5 drills.</div>
        <BandTable ret={ret} />
      </Section>

      <Section title="Board vision">
        <VisionTable attempts={attempts} />
      </Section>

      <Section title="Blindfold games" table={
        <table className="tbl"><thead><tr><th>Date</th><th>Bot</th><th>Peek</th><th>Result</th></tr></thead>
          <tbody>{[...gs].reverse().map(g => <tr key={g.id}><td>{g.date}</td><td>{g.botRating}</td><td>{g.revealEvery || 'never'}</td><td>{g.result}</td></tr>)}</tbody></table>}>
        <LineChart series={gameSeries} dots />
        <div className="legend small-legend"><span><i className="dot-filled" />win</span><span><i className="dot-half" />draw</span><span><i className="dot-hollow" />loss</span></div>
      </Section>
    </div>
  );
}

function ModeTable({ attempts }: { attempts: Attempt[] }) {
  return (
    <table className="tbl">
      <thead><tr><th>Mode</th><th>Rating</th><th>Tries</th><th>Solved</th><th>Last 20</th></tr></thead>
      <tbody>{PUZZLE_MODES.map(m => {
        const xs = attempts.filter(a => a.kind === 'puzzle' && a.mode === m.id).sort((a, b) => a.ts - b.ts) as Extract<Attempt, { kind: 'puzzle' }>[];
        const h = puzzleRatingHistory(attempts, m.id);
        const last = xs.slice(-20);
        return <tr key={m.id}><td>{m.short}</td><td>{h.length ? h[h.length - 1].rating : '–'}</td><td>{xs.length}</td>
          <td>{xs.length ? Math.round(xs.filter(x => x.success).length / xs.length * 100) + '%' : '–'}</td>
          <td>{last.length ? Math.round(last.filter(x => x.success).length / last.length * 100) + '%' : '–'}</td></tr>;
      })}</tbody>
    </table>
  );
}

function BandTable({ ret }: { ret: RetentionAttempt[] }) {
  return (
    <table className="tbl">
      <thead><tr><th>Pieces</th><th>Drills</th><th>Last 3</th><th>All</th></tr></thead>
      <tbody>{PIECE_BANDS.map(([a, b], i) => {
        const xs = ret.filter(r => bandOf(r.pieces) === i);
        const acc = (ys: RetentionAttempt[]) => ys.length ? Math.round(ys.reduce((s, y) => s + y.correct, 0) / ys.reduce((s, y) => s + y.total, 0) * 100) + '%' : '–';
        return <tr key={a}><td>{a}–{b}</td><td>{xs.length}</td><td className={xs.length >= 3 && parseInt(acc(xs.slice(-3))) >= 85 ? 'good' : ''}>{acc(xs.slice(-3))}</td><td>{acc(xs)}</td></tr>;
      })}</tbody>
    </table>
  );
}

function VisionTable({ attempts }: { attempts: Attempt[] }) {
  const pct = (x: number) => Math.round(x * 100) + '%';
  return (
    <table className="tbl">
      <thead><tr><th>Drill</th><th>Sessions</th><th>Last</th><th>Best</th><th>Per round</th></tr></thead>
      <tbody>{VISION_DRILLS.map(d => {
        const xs = visionSessions(attempts, d.id);
        const last = xs[xs.length - 1];
        return <tr key={d.id}><td>{d.name}</td><td>{xs.length}</td>
          <td className={last && visionAcc([last]) >= 0.9 ? 'good' : ''}>{last ? pct(visionAcc([last])) : '–'}</td>
          <td>{xs.length ? pct(Math.max(...xs.map(x => visionAcc([x])))) : '–'}</td>
          <td>{last ? (last.durationMs / 1000 / last.rounds).toFixed(1) + 's' : '–'}</td></tr>;
      })}</tbody>
    </table>
  );
}
