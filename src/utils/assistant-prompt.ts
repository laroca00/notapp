// The on-device model has a ~4k token window shared by instructions, history and
// the answer. Turkish text tokenizes densely, so page context is kept short.
export const MAX_CONTEXT_CHARS = 2400;

export function trimContext(text: string, max = MAX_CONTEXT_CHARS): string {
  const clean = text.replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max);
  const lastBreak = Math.max(cut.lastIndexOf('\n'), cut.lastIndexOf('. '));
  return (lastBreak > max * 0.6 ? cut.slice(0, lastBreak + 1) : cut).trim() + ' …';
}

export function buildPrompt(question: string, page: { number: number; text: string } | null): string {
  const q = question.trim();
  const context = page ? trimContext(page.text) : '';
  if (!context) return q;
  return `Notlarım (sayfa ${page!.number}):\n"""\n${context}\n"""\n\n${q}`;
}

export const QUICK_ACTIONS: { label: string; prompt: string; needsPage: boolean }[] = [
  { label: 'Sayfayı özetle', prompt: 'Bu sayfadaki notları maddeler hâlinde kısaca özetle.', needsPage: true },
  { label: 'Daha basit anlat', prompt: 'Bu sayfadaki konuyu daha basit ve örnekle anlat.', needsPage: true },
  { label: 'Soru hazırla', prompt: 'Bu sayfadaki notlardan, cevaplarıyla birlikte 5 kısa çalışma sorusu hazırla.', needsPage: true },
];
