import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { collection, deleteDoc, doc, getDocs, onSnapshot, setDoc, writeBatch, type Firestore } from 'firebase/firestore';
import { auth, db, firebaseEnabled } from './firebase';
import { DEFAULT_SETTINGS, type Attempt, type GameLog, type Settings } from './types';

const LS = { attempts: 'bct.attempts', games: 'bct.games', settings: 'bct.settings' };

function readLS<T>(key: string, fallback: T): T {
  try { const v = localStorage.getItem(key); return v ? JSON.parse(v) as T : fallback; } catch { return fallback; }
}
function writeLS(key: string, v: unknown) { localStorage.setItem(key, JSON.stringify(v)); }

export function newId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
}

/** none: signed out · checking: asking Firestore · ok: syncing · denied: this account may not store data here. */
export type CloudState = 'none' | 'checking' | 'ok' | 'denied';

interface DataCtx {
  user: User | null;
  authReady: boolean;
  cloud: CloudState;
  syncing: boolean;
  attempts: Attempt[];
  games: GameLog[];
  settings: Settings;
  addAttempt: (a: Attempt) => void;
  saveGame: (g: GameLog) => void;
  deleteGame: (id: string) => void;
  updateSettings: (patch: Partial<Settings>) => void;
}

const Ctx = createContext<DataCtx | null>(null);

/** Firestore rejects undefined fields. */
function clean<T extends object>(o: T): T {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T;
}

const CLOUD_OK = 'bct.cloudOk';

/**
 * Results are stored one document per month (users/{uid}/months/{yyyy-mm}, field `a`: id -> attempt),
 * so opening the app reads about a dozen documents rather than one per drill.
 */
const monthOf = (ts: number) => { const d = new Date(ts); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };

/** Group attempts into month-document writes (merged, so nothing already there is lost). */
function writeMonths(fs: Firestore, uid: string, b: ReturnType<typeof writeBatch>, list: Attempt[]) {
  const by = new Map<string, Record<string, Attempt>>();
  for (const a of list) by.set(monthOf(a.ts), { ...(by.get(monthOf(a.ts)) ?? {}), [a.id]: clean(a) });
  for (const [m, a] of by) b.set(doc(fs, 'users', uid, 'months', m), { a }, { merge: true });
}

/** Moves results from the old one-document-per-drill layout into month documents. Runs each start,
 * so a device still on an older version that wrote there gets folded in too; an empty check costs one read. */
async function migrateOldAttempts(fs: Firestore, uid: string) {
  const old = await getDocs(collection(fs, 'users', uid, 'attempts'));
  if (old.empty) return;
  const list = old.docs.map(d => d.data() as Attempt);
  for (let i = 0; i < list.length; i += 400) {
    const b = writeBatch(fs);
    writeMonths(fs, uid, b, list.slice(i, i + 400));
    await b.commit();
  }
  // Delete the old documents only once every result is confirmed in its month document.
  const months = await getDocs(collection(fs, 'users', uid, 'months'));
  const have = new Set(months.docs.flatMap(d => Object.keys(d.data().a ?? {})));
  const moved = old.docs.filter(d => have.has(d.id));
  if (moved.length < old.docs.length) console.warn(`Kept ${old.docs.length - moved.length} results in the old layout: not confirmed in month documents.`);
  for (let i = 0; i < moved.length; i += 400) {
    const b = writeBatch(fs);
    for (const d of moved.slice(i, i + 400)) b.delete(d.ref);
    await b.commit();
  }
}

export function DataProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(!firebaseEnabled);
  const [cloud, setCloud] = useState<CloudState>('none');
  const [syncing, setSyncing] = useState(false);
  // Local data (signed out, or an account that may not use this Firebase) and cloud data are kept apart.
  const [localAttempts, setLocalAttempts] = useState<Attempt[]>(() => readLS(LS.attempts, []));
  const [localGames, setLocalGames] = useState<GameLog[]>(() => readLS(LS.games, []));
  const [remoteAttempts, setRemoteAttempts] = useState<Attempt[]>([]);
  const [remoteGames, setRemoteGames] = useState<GameLog[]>([]);
  const [settings, setSettings] = useState<Settings>(() => ({ ...DEFAULT_SETTINGS, ...readLS(LS.settings, {}) }));

  useEffect(() => {
    if (!auth) return;
    return onAuthStateChanged(auth, u => { setUser(u); setAuthReady(true); });
  }, []);

  // Signed in: follow Firestore. The security rules decide whether this account may store data;
  // a refusal means results stay on this device.
  useEffect(() => {
    if (!user || !db) { setCloud('none'); return; }
    const fs = db;
    const uid = user.uid;
    // Known-good on this device: sync right away, even offline.
    setCloud(localStorage.getItem(CLOUD_OK) === uid ? 'ok' : 'checking');
    const denied = (e: { code?: string }) => {
      if (e.code === 'permission-denied') { localStorage.removeItem(CLOUD_OK); setCloud('denied'); }
      else console.error(e);
    };
    const unsubs = [
      onSnapshot(collection(fs, 'users', uid, 'months'), { includeMetadataChanges: true }, s => {
        setRemoteAttempts(s.docs.flatMap(d => Object.values((d.data().a ?? {}) as Record<string, Attempt>)));
        if (!s.metadata.fromCache) { localStorage.setItem(CLOUD_OK, uid); setCloud('ok'); }
      }, denied),
      onSnapshot(collection(fs, 'users', uid, 'games'), s => setRemoteGames(s.docs.map(d => d.data() as GameLog)), denied),
      onSnapshot(doc(fs, 'users', uid, 'meta', 'settings'), s => {
        if (s.exists()) {
          const remote = s.data() as Partial<Settings>;
          setSettings(prev => { const next = { ...prev, ...remote }; writeLS(LS.settings, next); return next; });
        }
      }, denied),
    ];
    return () => unsubs.forEach(u => u());
  }, [user]);

  // Once syncing is confirmed, move anything recorded on this device up to the cloud.
  useEffect(() => {
    if (cloud !== 'ok' || !user || !db) return;
    const fs = db, uid = user.uid;
    migrateOldAttempts(fs, uid).catch(console.error);
    const localA = readLS<Attempt[]>(LS.attempts, []);
    const localG = readLS<GameLog[]>(LS.games, []);
    if (!localA.length && !localG.length) return;
    setSyncing(true);
    (async () => {
      for (let i = 0; i < localA.length; i += 400) {
        const b = writeBatch(fs);
        writeMonths(fs, uid, b, localA.slice(i, i + 400));
        await b.commit();
      }
      for (let i = 0; i < localG.length; i += 400) {
        const b = writeBatch(fs);
        for (const g of localG.slice(i, i + 400)) b.set(doc(fs, 'users', uid, 'games', g.id), clean(g));
        await b.commit();
      }
      writeLS(LS.attempts, []); writeLS(LS.games, []);
      setLocalAttempts([]); setLocalGames([]);
    })().catch(console.error).finally(() => setSyncing(false));
  }, [cloud, user]);

  const useCloud = cloud === 'ok' && !!user && !!db;
  const attempts = useCloud ? remoteAttempts : localAttempts;
  const games = useCloud ? remoteGames : localGames;

  const addAttempt = useCallback((a: Attempt) => {
    if (useCloud) {
      setDoc(doc(db!, 'users', user!.uid, 'months', monthOf(a.ts)), { a: { [a.id]: clean(a) } }, { merge: true }).catch(console.error);
      return;
    }
    setLocalAttempts(prev => { const next = [...prev, a]; writeLS(LS.attempts, next); return next; });
  }, [useCloud, user]);

  const saveGame = useCallback((g: GameLog) => {
    if (useCloud) { setDoc(doc(db!, 'users', user!.uid, 'games', g.id), clean(g)).catch(console.error); return; }
    setLocalGames(prev => { const next = [...prev.filter(x => x.id !== g.id), g]; writeLS(LS.games, next); return next; });
  }, [useCloud, user]);

  const deleteGame = useCallback((id: string) => {
    if (useCloud) { deleteDoc(doc(db!, 'users', user!.uid, 'games', id)).catch(console.error); return; }
    setLocalGames(prev => { const next = prev.filter(x => x.id !== id); writeLS(LS.games, next); return next; });
  }, [useCloud, user]);

  const updateSettings = useCallback((patch: Partial<Settings>) => {
    setSettings(prev => {
      const next = { ...prev, ...patch };
      writeLS(LS.settings, next);
      if (useCloud) setDoc(doc(db!, 'users', user!.uid, 'meta', 'settings'), next).catch(console.error);
      return next;
    });
  }, [useCloud, user]);

  const value = useMemo(() => ({
    user, authReady, cloud, syncing, attempts, games, settings, addAttempt, saveGame, deleteGame, updateSettings,
  }), [user, authReady, cloud, syncing, attempts, games, settings, addAttempt, saveGame, deleteGame, updateSettings]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useData() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useData outside DataProvider');
  return c;
}
