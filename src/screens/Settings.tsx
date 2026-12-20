import { Segmented, Stepper } from '../components/Common';
import { useData } from '../lib/data';
import { firebaseEnabled, signIn, signOut } from '../lib/firebase';
import { useState } from 'react';

export function Settings({ checkUpdate }: { checkUpdate: () => void }) {
  const { settings, updateSettings, user, authReady, syncing, attempts, games } = useData();
  const [err, setErr] = useState('');

  function exportData() {
    const blob = new Blob([JSON.stringify({ exported: new Date().toISOString(), attempts, games, settings }, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `blindfold-trainer-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
  }

  return (
    <div className="screen">
      <h1>Settings</h1>

      <section className="card">
        <h2>Sync</h2>
        {!firebaseEnabled ? (
          <p className="muted small">Firebase isn’t configured in this build, so results stay on this device.</p>
        ) : !authReady ? <p className="muted">Checking…</p> : user ? (
          <>
            <div className="account">
              {user.photoURL && <img src={user.photoURL} alt="" referrerPolicy="no-referrer" />}
              <div><div>{user.displayName || user.email}</div><div className="muted small">{syncing ? 'Uploading local results…' : 'Synced across your devices'}</div></div>
            </div>
            <button className="btn ghost" onClick={() => signOut()}>Sign out</button>
          </>
        ) : (
          <>
            <p className="muted small">Sign in to sync results between your phone and computer. Anything you did before signing in is uploaded.</p>
            <button className="btn primary block" onClick={() => signIn().catch(e => setErr(String(e.message || e)))}>Sign in with Google</button>
            {err && <div className="error">{err}</div>}
          </>
        )}
      </section>

      <section className="card">
        <h2>Answering</h2>
        <div className="field row"><label>Enter moves and squares by</label>
          <Segmented value={settings.input} onChange={v => updateSettings({ input: v })}
            options={[{ value: 'tap', label: 'Tapping' }, { value: 'type', label: 'Typing' }]} /></div>
        <p className="muted small">Tapping uses a blank board. Typing uses a chess keypad (or your keyboard on a computer).</p>
      </section>

      <section className="card">
        <h2>Drills</h2>
        <div className="field row"><label>Flash puzzles: board shown</label><Stepper value={settings.flashSeconds} min={1} max={30} onChange={v => updateSettings({ flashSeconds: v })} suffix="s" /></div>
        <div className="field row"><label>Retention: look time</label><Stepper value={settings.retentionSeconds} min={2} max={60} onChange={v => updateSettings({ retentionSeconds: v })} suffix="s" /></div>
        <div className="field row"><label>Retention: questions</label><Stepper value={settings.questionsPerDrill} min={3} max={12} onChange={v => updateSettings({ questionsPerDrill: v })} /></div>
      </section>

      <section className="card">
        <h2>Board</h2>
        <div className="field row"><label>Colors</label>
          <Segmented value={settings.boardTheme} onChange={v => updateSettings({ boardTheme: v })}
            options={[{ value: 'blue', label: 'Blue' }, { value: 'brown', label: 'Brown' }, { value: 'green', label: 'Green' }]} /></div>
        <div className="field row"><label>Coordinates</label>
          <Segmented value={settings.showCoords ? 1 : 0} onChange={v => updateSettings({ showCoords: v === 1 })}
            options={[{ value: 1, label: 'On' }, { value: 0, label: 'Off' }]} /></div>
      </section>

      <section className="card">
        <h2>Data</h2>
        <div className="muted small">{attempts.length} drill results · {games.length} games</div>
        <div className="btn-row">
          <button className="btn" onClick={exportData}>Export JSON</button>
          <button className="btn" onClick={checkUpdate}>Check for update</button>
        </div>
        <p className="muted small">Version {__APP_VERSION__}. Puzzles from the Lichess puzzle database (CC0). Pieces: cburnett.</p>
      </section>
    </div>
  );
}
