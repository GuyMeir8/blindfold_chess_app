import { useEffect, useState } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { Home } from './screens/Home';
import { Retention } from './screens/Retention';
import { Vision } from './screens/Vision';
import { Puzzles } from './screens/Puzzles';
import { Games } from './screens/Games';
import { Progress } from './screens/Progress';
import { Settings } from './screens/Settings';
import { loadPuzzleRows } from './lib/puzzles';
import type { PuzzleMode, VisionDrill } from './lib/types';

export type Tab = 'home' | 'vision' | 'retention' | 'puzzles' | 'games' | 'progress' | 'settings';
export interface Route { tab: Tab; mode?: PuzzleMode; form?: boolean; drill?: VisionDrill }

const NAV: { tab: Tab; label: string; icon: React.ReactNode }[] = [
  { tab: 'home', label: 'Today', icon: <path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z" /> },
  { tab: 'vision', label: 'Vision', icon: <><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></> },
  { tab: 'retention', label: 'Retention', icon: <><rect x="4" y="4" width="16" height="16" rx="2" /><path d="M4 12h16M12 4v16" /></> },
  { tab: 'puzzles', label: 'Puzzles', icon: <path d="M10 4h4v3a2 2 0 104 0V4h2v6h-3a2 2 0 100 4h3v6H4v-6h3a2 2 0 100-4H4V4h6z" /> },
  { tab: 'games', label: 'Games', icon: <path d="M8 20h9l-1-4c2-2 2-6 0-8l-4-3-2 2-4 4 1 2 3-1-3 4z" /> },
  { tab: 'progress', label: 'Progress', icon: <path d="M4 19h16M6 16l4-5 3 3 5-7" /> },
];

export default function App() {
  const [route, setRoute] = useState<Route>({ tab: 'home' });
  const { needRefresh: [needRefresh], updateServiceWorker } = useRegisterSW({
    onRegisteredSW(_url, reg) {
      // Look for a new version whenever the app comes back to the foreground.
      if (reg) document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update(); });
    },
  });

  useEffect(() => { loadPuzzleRows().catch(() => {}); }, []);
  useEffect(() => { window.scrollTo(0, 0); }, [route]);

  const go = (r: Route) => setRoute(r);
  const checkUpdate = () => navigator.serviceWorker?.getRegistration().then(r => r?.update());

  return (
    <div className="app">
      {route.tab === 'home' && <button className="gear" aria-label="Settings" onClick={() => go({ tab: 'settings' })}>
        <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3" /><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1" /></svg>
      </button>}
      <main>
        {route.tab === 'home' && <Home go={go} />}
        {route.tab === 'vision' && <Vision key={route.drill ?? 'v'} initialDrill={route.drill} />}
        {route.tab === 'retention' && <Retention />}
        {route.tab === 'puzzles' && <Puzzles key={route.mode ?? 'p'} initialMode={route.mode} />}
        {route.tab === 'games' && <Games key={String(route.form)} openForm={route.form} />}
        {route.tab === 'progress' && <Progress />}
        {route.tab === 'settings' && <Settings checkUpdate={checkUpdate} />}
      </main>
      {needRefresh && (
        <div className="toast">
          <span>A new version is ready.</span>
          <button className="btn primary small" onClick={() => updateServiceWorker(true)}>Update</button>
        </div>
      )}
      <nav className="tabbar">
        {NAV.map(n => (
          <button key={n.tab} className={route.tab === n.tab ? 'on' : ''} onClick={() => go({ tab: n.tab })}>
            <svg viewBox="0 0 24 24">{n.icon}</svg>
            <span>{n.label}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}
