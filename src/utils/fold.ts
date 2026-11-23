// Turkish-aware text folding for search. Every input char maps to exactly one
// output char, so a match offset in folded text is the same offset in the original.
const MAP: Record<string, string> = {
  ı: 'i', İ: 'i', I: 'i', ş: 's', Ş: 's', ğ: 'g', Ğ: 'g',
  ç: 'c', Ç: 'c', ö: 'o', Ö: 'o', ü: 'u', Ü: 'u',
  â: 'a', Â: 'a', î: 'i', Î: 'i', û: 'u', Û: 'u',
};

export function fold(text: string): string {
  let out = '';
  for (const ch of text) {
    const mapped = MAP[ch];
    if (mapped) out += mapped;
    else {
      const lower = ch.toLowerCase();
      out += lower.length === ch.length ? lower : ch;
    }
  }
  return out;
}

export function searchTokens(query: string): string[] {
  return fold(query)
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
    .slice(0, 8);
}

// FTS5 query: every token must appear, each as a prefix.
export function toFtsQuery(query: string): string | null {
  const tokens = searchTokens(query);
  if (tokens.length === 0) return null;
  return tokens.map((t) => `"${t}"*`).join(' ');
}

export function makeSnippet(original: string, query: string, radius = 40): string {
  const flat = original.replace(/\s+/g, ' ').trim();
  const folded = fold(flat);
  const first = searchTokens(query)
    .map((t) => folded.indexOf(t))
    .filter((i) => i >= 0)
    .sort((a, b) => a - b)[0];
  if (first === undefined) return flat.slice(0, radius * 2);
  const start = Math.max(0, first - radius);
  const end = Math.min(flat.length, first + radius);
  return (start > 0 ? '…' : '') + flat.slice(start, end) + (end < flat.length ? '…' : '');
}
