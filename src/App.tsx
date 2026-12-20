import { useEffect, useState } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { Retention } from './screens/Retention';
import { Vision } from './screens/Vision';
import { Puzzles } from './screens/Puzzles';
import { Games } from './screens/Games';
import { Progress } from './screens/Progress';
import { Settings } from './screens/Settings';
import { loadPuzzleRows } from './lib/puzzles';

type Tab = 'vision' | 'retention' | 'puzzles' | 'games' | 'progress' | 'settings';

const NAV: { tab: Tab; label: string; icon: React.ReactNode }[] = [
  { tab: 'vision', label: 'Vision', icon: <><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></> },
  { tab: 'retention', label: 'Retention', icon: <><rect x="4" y="4" width="16" height="16" rx="2" /><path d="M4 12h16M12 4v16" /></> },
  { tab: 'puzzles', label: 'Puzzles', icon: <path d="M10 4h4v3a2 2 0 104 0V4h2v6h-3a2 2 0 100 4h3v6H4v-6h3a2 2 0 100-4H4V4h6z" /> },
  { tab: 'games', label: 'Games', icon: <path d="M8 20h9l-1-4c2-2 2-6 0-8l-4-3-2 2-4 4 1 2 3-1-3 4z" /> },
  { tab: 'progress', label: 'Progress', icon: <path d="M4 19h16M6 16l4-5 3 3 5-7" /> },
  { tab: 'settings', label: 'Settings', icon: <><circle cx="12" cy="12" r="3" /><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1" /></> },
];

export default function App() {
  const [tab, setTab] = useState<Tab>('vision');
  const { needRefresh: [needRefresh], updateServiceWorker } = useRegisterSW({
    onRegisteredSW(_url, reg) {
      // Look for a new version whenever the app comes back to the foreground.
      if (reg) document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update(); });
    },
  });

  useEffect(() => { loadPuzzleRows().catch(() => {}); }, []);
  useEffect(() => { window.scrollTo(0, 0); }, [tab]);

  const checkUpdate = () => navigator.serviceWorker?.getRegistration().then(r => r?.update());

  return (
    <div className="app">
      <main>
        {tab === 'vision' && <Vision />}
        {tab === 'retention' && <Retention />}
        {tab === 'puzzles' && <Puzzles />}
        {tab === 'games' && <Games />}
        {tab === 'progress' && <Progress />}
        {tab === 'settings' && <Settings checkUpdate={checkUpdate} />}
      </main>
      {needRefresh && (
        <div className="toast">
          <span>A new version is ready.</span>
          <button className="btn primary small" onClick={() => updateServiceWorker(true)}>Update</button>
        </div>
      )}
      <nav className="tabbar">
        {NAV.map(n => (
          <button key={n.tab} className={tab === n.tab ? 'on' : ''} onClick={() => setTab(n.tab)}>
            <svg viewBox="0 0 24 24">{n.icon}</svg>
            <span>{n.label}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}
