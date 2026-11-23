import { resolveSticker, resolveTape, stickerAspect, stickerId, STICKER_PACKS, TAPES } from './catalog';

describe('sticker catalog', () => {
  it('resolves every catalog id back to its sticker', () => {
    for (const pack of STICKER_PACKS) {
      expect(pack.stickers.length).toBeGreaterThan(0);
      pack.stickers.forEach((s, i) => expect(resolveSticker(stickerId(pack.id, i))).toBe(s));
    }
  });

  it('splits emoji lists into one sticker per emoji', () => {
    const love = STICKER_PACKS.find((p) => p.id === 'love')!;
    expect(love.stickers).toHaveLength(16);
    expect(love.stickers[0]).toEqual({ kind: 'emoji', emoji: '❤️' });
  });

  it('handles custom and unknown ids', () => {
    expect(resolveSticker('custom:abc.png')).toEqual({ kind: 'custom', file: 'abc.png' });
    expect(resolveSticker('nope:3')).toBeNull();
    expect(resolveSticker('love:999')).toBeNull();
  });

  it('gives labels a wide aspect and everything else a square one', () => {
    expect(stickerAspect('labels:0')).toBeLessThan(1);
    expect(stickerAspect('love:0')).toBe(1);
    expect(stickerAspect('custom:x.png')).toBe(1);
  });

  it('pack and tape ids are unique; unknown tape falls back', () => {
    expect(new Set(STICKER_PACKS.map((p) => p.id)).size).toBe(STICKER_PACKS.length);
    expect(new Set(TAPES.map((t) => t.id)).size).toBe(TAPES.length);
    expect(resolveTape('missing')).toBe(TAPES[0]);
  });
});
