import type { SFSymbol } from 'expo-symbols';

import { CUSTOM_STICKER_PREFIX } from '@/db/backup';

/**
 * Sticker ids are stored in blocks.content / cover stickers:
 *   "<pack>:<n>"        a catalog sticker
 *   "custom:<file>"     a sticker the user made (photo cut-out or drawing)
 */
export type StickerDef =
  | { kind: 'emoji'; emoji: string }
  | { kind: 'symbol'; name: SFSymbol; colors: string[] }
  | { kind: 'label'; text: string; color: string; ink: string }
  | { kind: 'art'; art: ArtId; colors: string[] };

export type ArtId = 'heart' | 'daisy' | 'star' | 'cloud' | 'rainbow' | 'moon' | 'bow' | 'sparkle';

export type StickerPack = { id: string; title: string; icon: SFSymbol; stickers: StickerDef[] };

/** Space-separated emoji; one sticker each. */
const emoji = (list: string) =>
  list
    .split(' ')
    .filter(Boolean)
    .map((e): StickerDef => ({ kind: 'emoji', emoji: e }));

// Ids are positional: only ever APPEND to a pack, never reorder or remove,
// or stickers already placed on pages will change.
export const STICKER_PACKS: StickerPack[] = [
  {
    id: 'cute',
    title: 'Tatlı',
    icon: 'heart.fill',
    stickers: [
      { kind: 'art', art: 'heart', colors: ['#ff6b8b', '#ffd1dc'] },
      { kind: 'art', art: 'daisy', colors: ['#ffffff', '#ffc93c'] },
      { kind: 'art', art: 'star', colors: ['#ffd54f', '#fff3c4'] },
      { kind: 'art', art: 'cloud', colors: ['#ffffff', '#cfe3ff'] },
      { kind: 'art', art: 'rainbow', colors: ['#ff8fa3', '#ffc971', '#9ad0a4', '#8ab6f9'] },
      { kind: 'art', art: 'moon', colors: ['#ffe08a', '#fff6d5'] },
      { kind: 'art', art: 'bow', colors: ['#f48fb1', '#fce4ec'] },
      { kind: 'art', art: 'sparkle', colors: ['#b39ddb', '#ede7f6'] },
      { kind: 'art', art: 'heart', colors: ['#b39ddb', '#ede7f6'] },
      { kind: 'art', art: 'daisy', colors: ['#ffd1dc', '#ff8fa3'] },
      { kind: 'art', art: 'star', colors: ['#8ab6f9', '#e3eeff'] },
      { kind: 'art', art: 'heart', colors: ['#9ad0a4', '#e4f5e8'] },
    ],
  },
  { id: 'love', title: 'Aşk', icon: 'heart.circle.fill', stickers: emoji('❤️ 💕 💖 💗 💌 🌹 💋 🥰 😘 😍 💍 🧸 💐 🫶 💞 💝') },
  { id: 'flowers', title: 'Çiçekler', icon: 'camera.macro', stickers: emoji('🌸 🌷 🌻 🌼 💐 🌺 🍀 🌿 🪻 🪷 🌹 🍁 🌱 🌵 🍄 🌾') },
  { id: 'animals', title: 'Hayvanlar', icon: 'pawprint.fill', stickers: emoji('🐱 🐈 🐶 🐰 🐻 🐼 🐨 🦊 🐥 🦋 🐝 🐢 🦄 🐳 🐧 🐞') },
  { id: 'treats', title: 'Kahve & Tatlı', icon: 'cup.and.saucer.fill', stickers: emoji('☕ 🧋 🍵 🍰 🧁 🍩 🍪 🍓 🍒 🍫 🥐 🍦 🍉 🍑 🍋 🥞') },
  { id: 'sky', title: 'Gökyüzü', icon: 'cloud.sun.fill', stickers: emoji('☀️ 🌙 ⭐ ✨ 🌈 ☁️ ⛅ ❄️ 🌧️ 🪐 🌟 💫 🌤️ 🌊 🔥 🌍') },
  { id: 'school', title: 'Okul', icon: 'graduationcap.fill', stickers: emoji('📚 📖 ✏️ 🖍️ 📌 📎 🎓 🧠 📝 🔖 ⏰ 💡 🔬 🧪 📐 🎒') },
  { id: 'party', title: 'Kutlama', icon: 'party.popper.fill', stickers: emoji('🎉 🎂 🎁 🎈 🥳 🍾 🎀 👑 💎 🏆 🎊 🪩 🎶 🎵 📸 ✈️') },
  {
    id: 'labels',
    title: 'Etiketler',
    icon: 'tag.fill',
    stickers: [
      { kind: 'label', text: 'ÖNEMLİ!', color: '#ff8fa3', ink: '#ffffff' },
      { kind: 'label', text: 'Yapıldı ✓', color: '#9ad0a4', ink: '#ffffff' },
      { kind: 'label', text: 'Sınav', color: '#8ab6f9', ink: '#ffffff' },
      { kind: 'label', text: 'Unutma', color: '#ffc971', ink: '#5b3a00' },
      { kind: 'label', text: 'Harika!', color: '#c39bd3', ink: '#ffffff' },
      { kind: 'label', text: 'Tekrar et', color: '#ffd1dc', ink: '#a0294b' },
      { kind: 'label', text: 'Bugün', color: '#fff3c4', ink: '#7a5b00' },
      { kind: 'label', text: 'Favori ♥', color: '#ff6b8b', ink: '#ffffff' },
    ],
  },
  {
    id: 'symbols',
    title: 'Simgeler',
    icon: 'star.circle.fill',
    stickers: [
      { kind: 'symbol', name: 'heart.fill', colors: ['#ff4f79'] },
      { kind: 'symbol', name: 'star.fill', colors: ['#ffc21a'] },
      { kind: 'symbol', name: 'checkmark.seal.fill', colors: ['#34c759'] },
      { kind: 'symbol', name: 'exclamationmark.triangle.fill', colors: ['#ff9f0a'] },
      { kind: 'symbol', name: 'lightbulb.fill', colors: ['#ffd60a'] },
      { kind: 'symbol', name: 'pin.fill', colors: ['#ff453a'] },
      { kind: 'symbol', name: 'bookmark.fill', colors: ['#5e5ce6'] },
      { kind: 'symbol', name: 'flag.fill', colors: ['#ff375f'] },
      { kind: 'symbol', name: 'bell.fill', colors: ['#ff9f0a'] },
      { kind: 'symbol', name: 'flame.fill', colors: ['#ff6b00'] },
      { kind: 'symbol', name: 'leaf.fill', colors: ['#30d158'] },
      { kind: 'symbol', name: 'sparkles', colors: ['#bf5af2'] },
    ],
  },
];

export function stickerId(packId: string, index: number): string {
  return `${packId}:${index}`;
}

export type ResolvedSticker = StickerDef | { kind: 'custom'; file: string };

export function resolveSticker(id: string): ResolvedSticker | null {
  if (id.startsWith(CUSTOM_STICKER_PREFIX)) return { kind: 'custom', file: id.slice(CUSTOM_STICKER_PREFIX.length) };
  const [packId, n] = id.split(':');
  const pack = STICKER_PACKS.find((p) => p.id === packId);
  return pack?.stickers[Number(n)] ?? null;
}

/** Labels are wide; everything else is square. Returns height / width. */
export function stickerAspect(id: string): number {
  const s = resolveSticker(id);
  return s?.kind === 'label' ? 0.42 : 1;
}

export type TapePattern = { id: string; title: string; base: string; ink: string; motif: 'stripes' | 'dots' | 'grid' | 'flowers' | 'hearts' | 'plain' };

export const TAPES: TapePattern[] = [
  { id: 'pink-dots', title: 'Pembe puantiye', base: '#ffd1dc', ink: '#ffffff', motif: 'dots' },
  { id: 'mint-stripes', title: 'Mint çizgili', base: '#bfe8d4', ink: '#ffffff', motif: 'stripes' },
  { id: 'butter-grid', title: 'Sarı kareli', base: '#fff0b3', ink: '#f5d76e', motif: 'grid' },
  { id: 'lilac-flowers', title: 'Lila çiçekli', base: '#e2d4f5', ink: '#ffffff', motif: 'flowers' },
  { id: 'peach-hearts', title: 'Şeftali kalpli', base: '#ffd8c2', ink: '#ff8fa3', motif: 'hearts' },
  { id: 'sky-plain', title: 'Mavi düz', base: '#c9e2ff', ink: '#c9e2ff', motif: 'plain' },
  { id: 'kraft', title: 'Kraft', base: '#d9b98c', ink: '#c9a473', motif: 'stripes' },
  { id: 'black-dots', title: 'Siyah puantiye', base: '#3a3a3c', ink: '#ffffff', motif: 'dots' },
];

export function resolveTape(id: string): TapePattern {
  return TAPES.find((t) => t.id === id) ?? TAPES[0];
}
