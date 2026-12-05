import { fold, makeSnippet, toFtsQuery } from '@/utils/fold';
import type { Db } from './types';

export type SearchHit = {
  kind: 'notebook' | 'page';
  notebookId: string;
  notebookTitle: string;
  pageId: string | null;
  pageNumber: number | null;
  snippet: string;
};

export async function indexNotebook(db: Db, notebookId: string): Promise<void> {
  const nb = await db.getFirstAsync<{ title: string; cover_text: string }>(
    'SELECT title, cover_text FROM notebooks WHERE id = ?',
    [notebookId],
  );
  await db.runAsync("DELETE FROM search_fts WHERE kind = 'notebook' AND notebook_id = ?", [notebookId]);
  if (!nb) return;
  const original = [nb.title, nb.cover_text].filter(Boolean).join(' — ');
  await db.runAsync(
    "INSERT INTO search_fts (kind, notebook_id, page_id, original, folded) VALUES ('notebook', ?, NULL, ?, ?)",
    [notebookId, original, fold(original)],
  );
}

export async function indexPage(db: Db, pageId: string): Promise<void> {
  await db.runAsync("DELETE FROM search_fts WHERE kind = 'page' AND page_id = ?", [pageId]);
  const page = await db.getFirstAsync<{ notebook_id: string; ocr_text: string }>(
    'SELECT notebook_id, ocr_text FROM pages WHERE id = ?',
    [pageId],
  );
  if (!page) return;
  const blocks = await db.getAllAsync<{ type: string; content: string; ocr_text: string }>(
    'SELECT type, content, ocr_text FROM blocks WHERE page_id = ? ORDER BY y, x',
    [pageId],
  );
  const parts = blocks.map((b) => (b.type === 'text' ? b.content : b.ocr_text));
  parts.push(page.ocr_text);
  const original = parts.map((p) => p.trim()).filter(Boolean).join('\n');
  if (!original) return;
  await db.runAsync(
    "INSERT INTO search_fts (kind, notebook_id, page_id, original, folded) VALUES ('page', ?, ?, ?, ?)",
    [page.notebook_id, pageId, original, fold(original)],
  );
}

// Called after pages change notebook (merge / move).
export async function reassignPageIndex(db: Db, pageId: string, notebookId: string): Promise<void> {
  await db.runAsync("UPDATE search_fts SET notebook_id = ? WHERE kind = 'page' AND page_id = ?", [
    notebookId,
    pageId,
  ]);
}

export async function removeNotebookIndex(db: Db, notebookId: string): Promise<void> {
  await db.runAsync('DELETE FROM search_fts WHERE notebook_id = ?', [notebookId]);
}

export async function search(db: Db, query: string, limit = 50): Promise<SearchHit[]> {
  const fts = toFtsQuery(query);
  if (!fts) return [];
  const rows = await db.getAllAsync<{
    kind: 'notebook' | 'page';
    notebook_id: string;
    page_id: string | null;
    original: string;
    title: string;
    order_index: number | null;
  }>(
    `SELECT s.kind, s.notebook_id, s.page_id, s.original, n.title, p.order_index
       FROM search_fts s
       JOIN notebooks n ON n.id = s.notebook_id AND n.deleted_at IS NULL
       LEFT JOIN pages p ON p.id = s.page_id
      WHERE search_fts MATCH ?
        -- Pages of locked notebooks never show up in search; their titles still do.
        AND (s.kind = 'notebook' OR n.locked = 0)
        AND (p.id IS NULL OR p.deleted_at IS NULL)
      ORDER BY (s.kind = 'notebook') DESC, rank
      LIMIT ?`,
    [`folded: (${fts})`, limit],
  );
  return rows.map((r) => ({
    kind: r.kind,
    notebookId: r.notebook_id,
    notebookTitle: r.title,
    pageId: r.page_id,
    pageNumber: r.order_index === null ? null : r.order_index + 1,
    snippet: makeSnippet(r.original, query),
  }));
}
