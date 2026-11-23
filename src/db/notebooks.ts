import { indexNotebook, indexPage, removeNotebookIndex } from './search';
import { newId, type Block, type BlockType, type Db, type Notebook, type NotebookSummary, type Page } from './types';

export async function listNotebooks(db: Db): Promise<NotebookSummary[]> {
  return db.getAllAsync<NotebookSummary>(
    `SELECT n.*, (SELECT COUNT(*) FROM pages p WHERE p.notebook_id = n.id) AS page_count
       FROM notebooks n ORDER BY n.updated_at DESC`,
    [],
  );
}

export async function getNotebook(db: Db, id: string): Promise<Notebook | null> {
  return db.getFirstAsync<Notebook>('SELECT * FROM notebooks WHERE id = ?', [id]);
}

export async function createNotebook(
  db: Db,
  input: { title: string; coverText: string; coverColor: string },
): Promise<string> {
  const id = newId();
  const now = Date.now();
  await db.withTransactionAsync(async () => {
    await db.runAsync(
      'INSERT INTO notebooks (id, title, cover_text, cover_color, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)',
      [id, input.title.trim() || 'Adsız defter', input.coverText.trim(), input.coverColor, now, now],
    );
    await db.runAsync(
      'INSERT INTO pages (id, notebook_id, order_index, updated_at) VALUES (?, ?, 0, ?)',
      [newId(), id, now],
    );
    await indexNotebook(db, id);
  });
  return id;
}

export async function updateNotebook(
  db: Db,
  id: string,
  input: { title: string; coverText: string; coverColor: string },
): Promise<void> {
  await db.withTransactionAsync(async () => {
    await db.runAsync(
      'UPDATE notebooks SET title = ?, cover_text = ?, cover_color = ?, updated_at = ? WHERE id = ?',
      [input.title.trim() || 'Adsız defter', input.coverText.trim(), input.coverColor, Date.now(), id],
    );
    await indexNotebook(db, id);
  });
}

// Returns image file names that belonged to the notebook so the caller can delete them.
export async function deleteNotebook(db: Db, id: string): Promise<string[]> {
  const images = await db.getAllAsync<{ content: string }>(
    `SELECT b.content FROM blocks b JOIN pages p ON p.id = b.page_id
      WHERE p.notebook_id = ? AND b.type = 'image'`,
    [id],
  );
  await db.withTransactionAsync(async () => {
    await removeNotebookIndex(db, id);
    await db.runAsync('DELETE FROM notebooks WHERE id = ?', [id]);
  });
  return images.map((i) => i.content);
}

export async function touchNotebook(db: Db, id: string): Promise<void> {
  await db.runAsync('UPDATE notebooks SET updated_at = ? WHERE id = ?', [Date.now(), id]);
}

export async function listPages(db: Db, notebookId: string): Promise<Page[]> {
  return db.getAllAsync<Page>('SELECT * FROM pages WHERE notebook_id = ? ORDER BY order_index', [notebookId]);
}

export async function appendPage(db: Db, notebookId: string): Promise<Page> {
  const max = await db.getFirstAsync<{ m: number | null }>(
    'SELECT MAX(order_index) AS m FROM pages WHERE notebook_id = ?',
    [notebookId],
  );
  const page: Page = {
    id: newId(),
    notebook_id: notebookId,
    order_index: (max?.m ?? -1) + 1,
    drawing: null,
    ocr_text: '',
    updated_at: Date.now(),
  };
  await db.runAsync('INSERT INTO pages (id, notebook_id, order_index, updated_at) VALUES (?, ?, ?, ?)', [
    page.id,
    notebookId,
    page.order_index,
    page.updated_at,
  ]);
  await touchNotebook(db, notebookId);
  return page;
}

export async function deletePage(db: Db, pageId: string): Promise<string[]> {
  const page = await db.getFirstAsync<{ notebook_id: string; order_index: number }>(
    'SELECT notebook_id, order_index FROM pages WHERE id = ?',
    [pageId],
  );
  if (!page) return [];
  const images = await db.getAllAsync<{ content: string }>(
    "SELECT content FROM blocks WHERE page_id = ? AND type = 'image'",
    [pageId],
  );
  await db.withTransactionAsync(async () => {
    await db.runAsync("DELETE FROM search_fts WHERE kind = 'page' AND page_id = ?", [pageId]);
    await db.runAsync('DELETE FROM pages WHERE id = ?', [pageId]);
    await db.runAsync('UPDATE pages SET order_index = order_index - 1 WHERE notebook_id = ? AND order_index > ?', [
      page.notebook_id,
      page.order_index,
    ]);
  });
  return images.map((i) => i.content);
}

export async function savePageDrawing(db: Db, pageId: string, drawing: string, ocrText: string): Promise<void> {
  await db.runAsync('UPDATE pages SET drawing = ?, ocr_text = ?, updated_at = ? WHERE id = ?', [
    drawing,
    ocrText,
    Date.now(),
    pageId,
  ]);
  await indexPage(db, pageId);
}

export async function listBlocks(db: Db, pageId: string): Promise<Block[]> {
  return db.getAllAsync<Block>('SELECT * FROM blocks WHERE page_id = ? ORDER BY y, x', [pageId]);
}

export async function addBlock(
  db: Db,
  input: { pageId: string; type: BlockType; x: number; y: number; w: number; h: number; content: string; ocrText?: string },
): Promise<Block> {
  const block: Block = {
    id: newId(),
    page_id: input.pageId,
    type: input.type,
    x: input.x,
    y: input.y,
    w: input.w,
    h: input.h,
    content: input.content,
    ocr_text: input.ocrText ?? '',
  };
  await db.runAsync(
    'INSERT INTO blocks (id, page_id, type, x, y, w, h, content, ocr_text) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    [block.id, block.page_id, block.type, block.x, block.y, block.w, block.h, block.content, block.ocr_text],
  );
  await indexPage(db, input.pageId);
  return block;
}

export async function updateBlock(
  db: Db,
  id: string,
  patch: Partial<Pick<Block, 'x' | 'y' | 'w' | 'h' | 'content' | 'ocr_text'>>,
): Promise<void> {
  const keys = Object.keys(patch) as (keyof typeof patch)[];
  if (keys.length === 0) return;
  const block = await db.getFirstAsync<{ page_id: string }>('SELECT page_id FROM blocks WHERE id = ?', [id]);
  if (!block) return;
  await db.runAsync(`UPDATE blocks SET ${keys.map((k) => `${k} = ?`).join(', ')} WHERE id = ?`, [
    ...keys.map((k) => patch[k] as string | number),
    id,
  ]);
  if (keys.includes('content') || keys.includes('ocr_text')) await indexPage(db, block.page_id);
}

export async function deleteBlock(db: Db, id: string): Promise<void> {
  const block = await db.getFirstAsync<{ page_id: string }>('SELECT page_id FROM blocks WHERE id = ?', [id]);
  if (!block) return;
  await db.runAsync('DELETE FROM blocks WHERE id = ?', [id]);
  await indexPage(db, block.page_id);
}
