import { useData } from '../lib/data';
import { currentRating, ratingDelta } from '../lib/rating';
import { DAILY, gamePlan, puzzlePlan, retentionPlan, revealLabel, startOfToday, visionPlan } from '../lib/recommend';
import { PUZZLE_MODES, VISION_DRILLS } from '../lib/types';
import { MODE_COLORS, streak } from './Progress';
import type { Route } from '../App';

export function Home({ go }: { go: (r: Route) => void }) {
  const { attempts, games, settings, user, updateSettings } = useData();
  const today = startOfToday();
  const retToday = attempts.filter(a => a.kind === 'retention' && a.ts >= today).length;
  const puzToday = attempts.filter(a => a.kind === 'puzzle' && a.ts >= today).length;
  const visToday = attempts.filter(a => a.kind === 'vision' && a.ts >= today).length;
  const vp = visionPlan(attempts);
  const lastGame = [...games].sort((a, b) => b.ts - a.ts)[0];
  // Whole calendar days between the game's date and today (both at local noon).
  const todayNoon = new Date(); todayNoon.setHours(12, 0, 0, 0);
  const daysSinceGame = lastGame ? Math.max(0, Math.round((todayNoon.getTime() - new Date(lastGame.date + 'T12:00').getTime()) / 86400000)) : null;
  const rp = retentionPlan(attempts, settings.retentionSeconds);
  const pp = puzzlePlan(attempts);
  const gp = gamePlan(games);
  const s = streak([...attempts.map(a => a.ts), ...games.map(g => g.ts)]);
  const hour = new Date().getHours();
  const greet = hour < 5 ? 'Late session' : hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';

  const visDone = visToday >= DAILY.vision;
  const retDone = retToday >= DAILY.retention, puzDone = puzToday >= DAILY.puzzles;
  const gameDue = daysSinceGame === null || daysSinceGame >= 3;

  return (
    <div className="screen">
      <header className="home-head">
        <div>
          <div className="muted small">{greet}{user?.displayName ? `, ${user.displayName.split(' ')[0]}` : ''}</div>
          <h1>Today’s training</h1>
        </div>
        {s > 0 && <div className="streak" title="Day streak">🔥 {s}</div>}
      </header>

      <button className={`task ${visDone ? 'done' : ''}`} onClick={() => go({ tab: 'vision', drill: vp.drill })}>
        <div className="task-check">{visDone ? '✓' : `${visToday}/${DAILY.vision}`}</div>
        <div className="task-body">
          <div className="task-title">Board vision warm-up</div>
          <div className="task-sub">{VISION_DRILLS.find(d => d.id === vp.drill)!.name}</div>
          <div className="task-why">{vp.reason}</div>
        </div>
        <span className="chev">›</span>
      </button>

      <button className={`task ${retDone ? 'done' : ''}`} onClick={() => {
        updateSettings({ retentionMin: rp.min, retentionMax: rp.max, retentionSeconds: rp.seconds });
        go({ tab: 'retention' });
      }}>
        <div className="task-check">{retDone ? '✓' : `${retToday}/${DAILY.retention}`}</div>
        <div className="task-body">
          <div className="task-title">Retention drills</div>
          <div className="task-sub">{rp.min}–{rp.max} pieces · {rp.seconds}s look</div>
          <div className="task-why">{rp.reason}</div>
        </div>
        <span className="chev">›</span>
      </button>

      <button className={`task ${puzDone ? 'done' : ''}`} onClick={() => go({ tab: 'puzzles', mode: pp.mode })}>
        <div className="task-check">{puzDone ? '✓' : `${puzToday}/${DAILY.puzzles}`}</div>
        <div className="task-body">
          <div className="task-title">Blind puzzles · {PUZZLE_MODES.find(m => m.id === pp.mode)!.name}</div>
          <div className="task-sub">Rating {currentRating(attempts, pp.mode)}</div>
          <div className="task-why">{pp.reason}</div>
        </div>
        <span className="chev">›</span>
      </button>

      <button className={`task ${gameDue ? '' : 'done'}`} onClick={() => go({ tab: 'games', form: true })}>
        <div className="task-check">{gameDue ? '♞' : '✓'}</div>
        <div className="task-body">
          <div className="task-title">Blindfold game vs bot</div>
          <div className="task-sub">Bot {gp.botRating} · {revealLabel(gp.revealEvery)}</div>
          <div className="task-why">{daysSinceGame === null ? 'No games logged yet.' : daysSinceGame === 0 ? 'Played today.' : `Last game ${daysSinceGame} day${daysSinceGame > 1 ? 's' : ''} ago.`} {gp.reason}</div>
        </div>
        <span className="chev">›</span>
      </button>

      <h2 className="sub-h">Puzzle ratings</h2>
      <div className="rating-row">
        {PUZZLE_MODES.map(m => {
          const d = ratingDelta(attempts, m.id, Date.now() - 7 * 86400000);
          return (
            <button key={m.id} className="rating-tile" onClick={() => go({ tab: 'puzzles', mode: m.id })}>
              <span className="rt-name"><i style={{ background: MODE_COLORS[m.id] }} />{m.short}</span>
              <b>{currentRating(attempts, m.id)}</b>
              <span className={`rt-delta ${d > 0 ? 'up' : d < 0 ? 'down' : ''}`}>{d ? `${d > 0 ? '+' : ''}${d} this week` : 'this week –'}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
