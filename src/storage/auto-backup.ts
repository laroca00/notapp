import { Directory, File, Paths } from 'expo-file-system';

import { getSetting, setSetting } from '@/db/settings';
import type { Db } from '@/db/types';
import type { Preferences } from '@/hooks/use-preferences';
import { buildBackupJson } from './backup-files';

const WEEK = 7 * 24 * 60 * 60 * 1000;
const KEEP = 3;

/** Documents/Yedekler — visible in the Files app (UIFileSharingEnabled). */
export function backupDir(): Directory {
  const dir = new Directory(Paths.document, 'Yedekler');
  if (!dir.exists) dir.create({ intermediates: true });
  return dir;
}

/**
 * Weekly safety net against losing notes when the sideloaded app expires:
 * writes a full backup into Yedekler and keeps the newest three.
 * Returns the time of the latest automatic backup.
 */
export async function runAutoBackup(db: Db, force = false): Promise<number | null> {
  const prefs = await getSetting<Partial<Preferences>>(db, 'preferences', {});
  const last = await getSetting<number | null>(db, 'lastAutoBackup', null);
  if (!force && (prefs.autoBackup === false || (last && Date.now() - last < WEEK))) return last;

  const dir = backupDir();
  const stamp = new Date().toISOString().slice(0, 10);
  const file = new File(dir, `Defter-otomatik-${stamp}.json`);
  if (file.exists) file.delete();
  await file.write(await buildBackupJson(db));
  const now = Date.now();
  await setSetting(db, 'lastAutoBackup', now);

  const old = dir
    .list()
    .filter((f): f is File => f instanceof File && f.name.startsWith('Defter-otomatik-'))
    .sort((a, b) => b.name.localeCompare(a.name))
    .slice(KEEP);
  for (const f of old) f.delete();
  return now;
}
