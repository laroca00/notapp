import type { personal as PersonalConfig } from './config';

export type Surprise =
  | { kind: 'letter'; key: string }
  | { kind: 'celebrate'; key: string; message: string; emoji: string };

type Config = Pick<
  typeof PersonalConfig,
  'letter' | 'birthday' | 'birthdayMessage' | 'anniversary' | 'anniversaryMessage' | 'specialDays'
>;

const mmdd = (d: Date) => `${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/**
 * What to show when the app opens on `now`, given the keys already shown.
 * The letter shows once ever; special days show once per year, on the day.
 */
export function pendingSurprise(now: Date, config: Config, seen: string[]): Surprise | null {
  if (config.letter.trim() && !seen.includes('letter')) return { kind: 'letter', key: 'letter' };

  const today = mmdd(now);
  const year = now.getFullYear();
  const days: { date: string; message: string; emoji: string; id: string }[] = [
    { date: config.birthday, message: config.birthdayMessage, emoji: '🎂', id: 'birthday' },
    { date: config.anniversary, message: config.anniversaryMessage, emoji: '💕', id: 'anniversary' },
    ...config.specialDays.map((d, i) => ({ ...d, emoji: '✨', id: `special${i}` })),
  ];
  for (const d of days) {
    const key = `${d.id}-${year}`;
    if (d.date && d.date === today && !seen.includes(key)) {
      return { kind: 'celebrate', key, message: d.message, emoji: d.emoji };
    }
  }
  return null;
}
