import { sha256 } from 'notebook-native';

import { getSetting, setSetting } from '@/db/settings';
import type { Db } from '@/db/types';

type StoredPin = { salt: string; hash: string };

const KEY = 'lockPin';

function hashPin(pin: string, salt: string): string {
  return sha256(`${salt}:${pin}`);
}

export async function hasPin(db: Db): Promise<boolean> {
  const stored = await getSetting<StoredPin | null>(db, KEY, null);
  return !!stored?.hash;
}

export async function setPin(db: Db, pin: string): Promise<void> {
  const salt = Math.random().toString(36).slice(2) + Date.now().toString(36);
  await setSetting(db, KEY, { salt, hash: hashPin(pin, salt) });
}

export async function verifyPin(db: Db, pin: string): Promise<boolean> {
  const stored = await getSetting<StoredPin | null>(db, KEY, null);
  if (!stored) return true;
  return hashPin(pin, stored.salt) === stored.hash;
}
