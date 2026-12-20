import { useState } from 'react';
import { Segmented, Stepper } from '../components/Common';
import { newId, useData } from '../lib/data';
import { REVEAL_LADDER, gamePlan, revealLabel } from '../lib/recommend';
import type { GameLog, GameResult } from '../lib/types';

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export function Games({ openForm }: { openForm?: boolean }) {
  const { games, saveGame, deleteGame } = useData();
  const plan = gamePlan(games);
  const [editing, setEditing] = useState<GameLog | null>(() => openForm ? blank() : null);
  const sorted = [...games].sort((a, b) => b.date.localeCompare(a.date) || b.ts - a.ts);

  function blank(): GameLog {
    const last = [...games].sort((a, b) => b.ts - a.ts)[0];
    return {
      id: newId(), ts: Date.now(), date: today(), bot: last?.bot ?? 'Stockfish', botRating: plan.botRating,
      color: last ? (last.color === 'w' ? 'b' : 'w') : 'w', revealEvery: plan.revealEvery, reveals: 0,
      result: 'win', moves: 40, notes: '',
    };
  }

  if (editing) return <GameForm initial={editing} bots={[...new Set(games.map(g => g.bot))]}
    onCancel={() => setEditing(null)}
    onSave={g => { saveGame(g); setEditing(null); }}
    onDelete={games.some(g => g.id === editing.id) ? () => { deleteGame(editing.id); setEditing(null); } : undefined} />;

  const recent = sorted.slice(0, 10);
  const score = recent.reduce((s, g) => s + (g.result === 'win' ? 1 : g.result === 'draw' ? 0.5 : 0), 0);
  const perf = recent.length ? Math.round(recent.reduce((s, g) => s + g.botRating, 0) / recent.length + 400 * (2 * score - recent.length) / recent.length) : null;

  return (
    <div className="screen">
      <h1>Blindfold games</h1>
      <div className="card plan">
        <div className="card-kicker">Next game</div>
        <div className="card-title">Bot {plan.botRating} · {revealLabel(plan.revealEvery)}</div>
        <div className="muted small">{plan.reason}</div>
        <button className="btn primary" onClick={() => setEditing(blank())}>Log a game</button>
      </div>
      {recent.length > 0 && (
        <div className="stat-row">
          <div className="stat"><b>{sorted.length}</b><span>games</span></div>
          <div className="stat"><b>{score}/{recent.length}</b><span>last {recent.length}</span></div>
          <div className="stat"><b>{perf}</b><span>performance</span></div>
        </div>
      )}
      <div className="list">
        {sorted.map(g => (
          <button key={g.id} className="game-row" onClick={() => setEditing(g)}>
            <span className={`res ${g.result}`}>{g.result === 'win' ? 'W' : g.result === 'draw' ? '½' : 'L'}</span>
            <div className="gr-main">
              <div>{g.bot} {g.botRating} <span className="muted">as {g.color === 'w' ? 'White' : 'Black'}</span></div>
              <div className="muted small">{g.date} · {revealLabel(g.revealEvery)}{g.reveals ? ` · ${g.reveals} peeks` : ''} · {g.moves} moves</div>
            </div>
            <span className="chev">›</span>
          </button>
        ))}
        {!sorted.length && <div className="empty-note">Play a game against a bot without looking at the board (Lichess, chess.com or any app), then log it here.</div>}
      </div>
    </div>
  );
}

function GameForm({ initial, bots, onSave, onCancel, onDelete }: {
  initial: GameLog; bots: string[]; onSave: (g: GameLog) => void; onCancel: () => void; onDelete?: () => void;
}) {
  const [g, setG] = useState(initial);
  const set = <K extends keyof GameLog>(k: K, v: GameLog[K]) => setG(x => ({ ...x, [k]: v }));
  return (
    <div className="screen">
      <div className="drill-head"><button className="btn ghost small" onClick={onCancel}>✕</button><span>{onDelete ? 'Edit game' : 'Log a game'}</span><span /></div>
      <div className="field">
        <label>Result</label>
        <div className="result-pick">
          {(['win', 'draw', 'loss'] as GameResult[]).map(r =>
            <button key={r} className={`res-btn ${r} ${g.result === r ? 'on' : ''}`} onClick={() => set('result', r)}>{r === 'win' ? 'Win' : r === 'draw' ? 'Draw' : 'Loss'}</button>)}
        </div>
      </div>
      <div className="field">
        <label>Bot</label>
        <input list="bots" value={g.bot} onChange={e => set('bot', e.target.value)} placeholder="Stockfish, Maia…" />
        <datalist id="bots">{bots.map(b => <option key={b} value={b} />)}</datalist>
      </div>
      <div className="field row"><label>Bot rating</label><Stepper value={g.botRating} min={200} max={3500} step={50} onChange={v => set('botRating', v)} /></div>
      <div className="field row"><label>You played</label>
        <Segmented value={g.color} onChange={v => set('color', v)} options={[{ value: 'w', label: 'White' }, { value: 'b', label: 'Black' }]} /></div>
      <div className="field">
        <label>Moves between board reveals</label>
        <div className="band-chips">
          {REVEAL_LADDER.map(n => <button key={n} className={`chip ${g.revealEvery === n ? 'on' : ''}`} onClick={() => set('revealEvery', n)}>{n === 0 ? 'Never' : n}</button>)}
        </div>
      </div>
      <div className="field row"><label>Times you looked</label><Stepper value={g.reveals} min={0} max={100} onChange={v => set('reveals', v)} /></div>
      <div className="field row"><label>Game length (moves)</label><Stepper value={g.moves} min={5} max={300} step={5} onChange={v => set('moves', v)} /></div>
      <div className="field row"><label>Date</label><input type="date" value={g.date} onChange={e => set('date', e.target.value)} /></div>
      <div className="field"><label>Notes</label><textarea rows={3} value={g.notes} onChange={e => set('notes', e.target.value)} placeholder="Where did you lose the picture?" /></div>
      <button className="btn primary block big" onClick={() => onSave({ ...g, ts: g.ts || Date.now() })}>Save</button>
      {onDelete && <button className="btn ghost block danger" onClick={() => { if (confirm('Delete this game?')) onDelete(); }}>Delete game</button>}
    </div>
  );
}
