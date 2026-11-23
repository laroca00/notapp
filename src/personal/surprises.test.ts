import { pendingSurprise } from './surprises';

const base = {
  letter: '',
  birthday: '',
  birthdayMessage: 'İyi ki doğdun!',
  anniversary: '',
  anniversaryMessage: 'Yıldönümü!',
  specialDays: [] as { date: string; message: string }[],
};

describe('pendingSurprise', () => {
  it('shows nothing when nothing is configured', () => {
    expect(pendingSurprise(new Date(2026, 2, 14), base, [])).toBeNull();
  });

  it('shows the letter once', () => {
    const cfg = { ...base, letter: 'Sevgili Pelin…' };
    expect(pendingSurprise(new Date(), cfg, [])).toEqual({ kind: 'letter', key: 'letter' });
    expect(pendingSurprise(new Date(), cfg, ['letter'])).toBeNull();
  });

  it('celebrates the birthday on the day, once per year', () => {
    const cfg = { ...base, birthday: '03-14' };
    expect(pendingSurprise(new Date(2026, 2, 13), cfg, [])).toBeNull();
    expect(pendingSurprise(new Date(2026, 2, 14), cfg, [])).toEqual({
      kind: 'celebrate',
      key: 'birthday-2026',
      message: 'İyi ki doğdun!',
      emoji: '🎂',
    });
    expect(pendingSurprise(new Date(2026, 2, 14), cfg, ['birthday-2026'])).toBeNull();
    expect(pendingSurprise(new Date(2027, 2, 14), cfg, ['birthday-2026'])?.key).toBe('birthday-2027');
  });

  it('supports extra special days and shows the letter before them', () => {
    const cfg = { ...base, letter: 'x', specialDays: [{ date: '12-31', message: 'Yeni yıl!' }] };
    const nye = new Date(2026, 11, 31);
    expect(pendingSurprise(nye, cfg, [])?.kind).toBe('letter');
    expect(pendingSurprise(nye, cfg, ['letter'])).toMatchObject({ key: 'special0-2026', message: 'Yeni yıl!' });
  });
});
