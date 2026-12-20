import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { collection, deleteDoc, doc, onSnapshot, setDoc, writeBatch } from 'firebase/firestore';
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

interface DataCtx {
  user: User | null;
  authReady: boolean;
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

export function DataProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(!firebaseEnabled);
  const [syncing, setSyncing] = useState(false);
  const [attempts, setAttempts] = useState<Attempt[]>(() => readLS(LS.attempts, []));
  const [games, setGames] = useState<GameLog[]>(() => readLS(LS.games, []));
  const [settings, setSettings] = useState<Settings>(() => ({ ...DEFAULT_SETTINGS, ...readLS(LS.settings, {}) }));

  useEffect(() => {
    if (!auth) return;
    return onAuthStateChanged(auth, u => { setUser(u); setAuthReady(true); });
  }, []);

  // Signed in: move any local-only data up, then follow Firestore.
  useEffect(() => {
    if (!user || !db) {
      setAttempts(readLS(LS.attempts, []));
      setGames(readLS(LS.games, []));
      return;
    }
    const fs = db;
    const uid = user.uid;
    const localA = readLS<Attempt[]>(LS.attempts, []);
    const localG = readLS<GameLog[]>(LS.games, []);
    if (localA.length || localG.length) {
      setSyncing(true);
      const items = [
        ...localA.map(a => ({ path: `users/${uid}/attempts/${a.id}`, data: a })),
        ...localG.map(g => ({ path: `users/${uid}/games/${g.id}`, data: g })),
      ];
      (async () => {
        for (let i = 0; i < items.length; i += 400) {
          const b = writeBatch(fs);
          for (const it of items.slice(i, i + 400)) b.set(doc(fs, it.path), clean(it.data));
          await b.commit();
        }
        writeLS(LS.attempts, []); writeLS(LS.games, []);
      })().catch(console.error).finally(() => setSyncing(false));
    }
    const unsubs = [
      onSnapshot(collection(fs, 'users', uid, 'attempts'), s => setAttempts(s.docs.map(d => d.data() as Attempt))),
      onSnapshot(collection(fs, 'users', uid, 'games'), s => setGames(s.docs.map(d => d.data() as GameLog))),
      onSnapshot(doc(fs, 'users', uid, 'meta', 'settings'), s => {
        if (s.exists()) {
          const remote = s.data() as Partial<Settings>;
          setSettings(prev => { const next = { ...prev, ...remote }; writeLS(LS.settings, next); return next; });
        }
      }),
    ];
    return () => unsubs.forEach(u => u());
  }, [user]);

  const addAttempt = useCallback((a: Attempt) => {
    if (user && db) { setDoc(doc(db, 'users', user.uid, 'attempts', a.id), clean(a)).catch(console.error); return; }
    setAttempts(prev => { const next = [...prev, a]; writeLS(LS.attempts, next); return next; });
  }, [user]);

  const saveGame = useCallback((g: GameLog) => {
    if (user && db) { setDoc(doc(db, 'users', user.uid, 'games', g.id), clean(g)).catch(console.error); return; }
    setGames(prev => { const next = [...prev.filter(x => x.id !== g.id), g]; writeLS(LS.games, next); return next; });
  }, [user]);

  const deleteGame = useCallback((id: string) => {
    if (user && db) { deleteDoc(doc(db, 'users', user.uid, 'games', id)).catch(console.error); return; }
    setGames(prev => { const next = prev.filter(x => x.id !== id); writeLS(LS.games, next); return next; });
  }, [user]);

  const updateSettings = useCallback((patch: Partial<Settings>) => {
    setSettings(prev => {
      const next = { ...prev, ...patch };
      writeLS(LS.settings, next);
      if (user && db) setDoc(doc(db, 'users', user.uid, 'meta', 'settings'), next).catch(console.error);
      return next;
    });
  }, [user]);

  const value = useMemo(() => ({
    user, authReady, syncing, attempts, games, settings, addAttempt, saveGame, deleteGame, updateSettings,
  }), [user, authReady, syncing, attempts, games, settings, addAttempt, saveGame, deleteGame, updateSettings]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useData() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useData outside DataProvider');
  return c;
}
