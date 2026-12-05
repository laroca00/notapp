import { useSQLiteContext } from 'expo-sqlite';
import { createContext, use, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';

import { getSetting, setSetting } from '@/db/settings';
import type { PaperKind, PhotoFrame } from '@/db/types';

export type Tag = { name: string; color: string };

/** Everything the user can customize in Ayarlar. Stored as one JSON value. */
export type Preferences = {
  libraryView: 'grid' | 'shelf';
  greeting: boolean;
  animations: boolean;
  defaultPaper: PaperKind;
  defaultPaperColor: string;
  penPack: string;
  photoFrame: PhotoFrame;
  tags: Tag[];
  /** Colors picked with the color picker, most recent first. */
  customColors: string[];
  /** Holding the Pencil still at the end of a stroke turns it into a clean shape. */
  shapeSnap: boolean;
  /** Draw with a finger too (not only Apple Pencil). */
  fingerDrawing: boolean;
  /** Face ID / Touch ID for locked notebooks (the PIN always works). */
  biometricUnlock: boolean;
  /** Weekly backup to Files › Pelin'in Defteri › Yedekler. */
  autoBackup: boolean;
};

export const DEFAULT_PREFERENCES: Preferences = {
  libraryView: 'shelf',
  greeting: true,
  animations: true,
  defaultPaper: 'lined',
  defaultPaperColor: '#fbfaf6',
  penPack: 'classic',
  photoFrame: 'polaroid',
  customColors: [],
  shapeSnap: true,
  fingerDrawing: false,
  biometricUnlock: true,
  autoBackup: true,
  tags: [
    { name: 'Okul', color: '#7aa6d8' },
    { name: 'Günlük', color: '#e59bb4' },
    { name: 'Tarifler', color: '#e8b45c' },
    { name: 'Planlar', color: '#8cc5a0' },
  ],
};

const KEY = 'preferences';

type Ctx = {
  prefs: Preferences;
  update: (patch: Partial<Preferences>) => void;
  /** Re-reads from the database, e.g. after restoring a backup. */
  reload: () => Promise<void>;
  loaded: boolean;
};

const PreferencesContext = createContext<Ctx>({
  prefs: DEFAULT_PREFERENCES,
  update: () => {},
  reload: async () => {},
  loaded: false,
});

export function PreferencesProvider({ children }: { children: ReactNode }) {
  const db = useSQLiteContext();
  const [prefs, setPrefs] = useState<Preferences>(DEFAULT_PREFERENCES);
  const [loaded, setLoaded] = useState(false);

  const reload = useCallback(async () => {
    const saved = await getSetting<Partial<Preferences>>(db, KEY, {});
    setPrefs({ ...DEFAULT_PREFERENCES, ...saved });
    setLoaded(true);
  }, [db]);

  useEffect(() => {
    let alive = true;
    getSetting<Partial<Preferences>>(db, KEY, {}).then((saved) => {
      if (!alive) return;
      setPrefs({ ...DEFAULT_PREFERENCES, ...saved });
      setLoaded(true);
    });
    return () => {
      alive = false;
    };
  }, [db]);

  const update = useCallback(
    (patch: Partial<Preferences>) => {
      setPrefs((current) => {
        const next = { ...current, ...patch };
        setSetting(db, KEY, next);
        return next;
      });
    },
    [db],
  );

  const value = useMemo(() => ({ prefs, update, reload, loaded }), [prefs, update, reload, loaded]);
  return <PreferencesContext value={value}>{children}</PreferencesContext>;
}

export function usePreferences(): Ctx {
  return use(PreferencesContext);
}
