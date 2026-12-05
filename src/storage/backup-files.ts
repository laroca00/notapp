import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

import { exportSnapshot, importSnapshot, parseSnapshot, snapshotFiles, type Snapshot } from '@/db/backup';
import type { Db } from '@/db/types';
import { readImageBase64, writeImageBase64 } from './images';

/** A full backup (database + images) as one JSON string. */
export async function buildBackupJson(db: Db): Promise<string> {
  const base = await exportSnapshot(db);
  const images: Record<string, string> = {};
  for (const name of snapshotFiles(base)) {
    const data = await readImageBase64(name);
    if (data) images[name] = data;
  }
  const snapshot: Snapshot = { ...base, images };
  return JSON.stringify(snapshot);
}

/** Writes a full backup (database + images) to one JSON file and opens the share sheet. */
export async function shareBackup(db: Db): Promise<void> {
  const json = await buildBackupJson(db);
  const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
  const file = new File(Paths.cache, `Defter-yedek-${stamp}.json`);
  if (file.exists) file.delete();
  await file.write(json);
  await Sharing.shareAsync(file.uri, {
    mimeType: 'application/json',
    UTI: 'public.json',
    dialogTitle: 'Defter yedeğini kaydet',
  });
}

/** Lets the user pick a backup file and replaces all notes with it. Returns false if cancelled. */
export async function pickAndRestoreBackup(db: Db): Promise<boolean> {
  const result = await DocumentPicker.getDocumentAsync({ type: ['application/json', 'public.json'], copyToCacheDirectory: true });
  if (result.canceled || !result.assets?.[0]) return false;
  const text = await new File(result.assets[0].uri).text();
  const snapshot = parseSnapshot(text);
  for (const [name, data] of Object.entries(snapshot.images)) {
    await writeImageBase64(name, data);
  }
  await importSnapshot(db, snapshot);
  return true;
}
