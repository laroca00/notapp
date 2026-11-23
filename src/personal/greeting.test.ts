import { greeting } from './greeting';

const at = (h: number) => new Date(2026, 0, 1, h, 30);

describe('greeting', () => {
  it('changes with the time of day', () => {
    expect(greeting(at(7), 'Pelin')).toBe('Günaydın Pelin ☀️');
    expect(greeting(at(13), 'Pelin')).toBe('İyi günler Pelin 🌼');
    expect(greeting(at(19), 'Pelin')).toBe('İyi akşamlar Pelin 🌙');
    expect(greeting(at(23), 'Pelin')).toBe('İyi geceler Pelin ✨');
    expect(greeting(at(3), 'Pelin')).toBe('İyi geceler Pelin ✨');
  });

  it('works without a name', () => {
    expect(greeting(at(7), '')).toBe('Günaydın ☀️');
  });
});
