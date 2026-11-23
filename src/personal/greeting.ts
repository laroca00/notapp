import { personal } from './config';

/** "Günaydın Pelin ☀️" etc., by the hour of `now`. */
export function greeting(now: Date, name = personal.name): string {
  const h = now.getHours();
  const who = name ? ` ${name}` : '';
  if (h >= 5 && h < 11) return `Günaydın${who} ☀️`;
  if (h >= 11 && h < 17) return `İyi günler${who} 🌼`;
  if (h >= 17 && h < 22) return `İyi akşamlar${who} 🌙`;
  return `İyi geceler${who} ✨`;
}
