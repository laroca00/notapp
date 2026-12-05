import { indexNotebook, reassignPageIndex, removeNotebookIndex } from './search';
import type { Db } from './types';

async function nextOrderIndex(db: Db, notebookId: string): Promise<number> {
  const row = await db.getFirstAsync<{ m: number | null }>(
    'SELECT MAX(order_index) AS m FROM pages WHERE notebook_id = ? AND deleted_at IS NULL',
    [notebookId],
  );
  return (row?.m ?? -1) + 1;
}

async function closeGap(db: Db, notebookId: string, removedIndex: number): Promise<void> {
  await db.runAsync('UPDATE pages SET order_index = order_index - 1 WHERE notebook_id = ? AND order_index > ? AND deleted_at IS NULL', [
    notebookId,
    removedIndex,
  ]);
}

/**
 * Appends every page of each source notebook (in the given order) to the end
 * of the target notebook, then deletes the emptied source notebooks.
 */
export async function mergeNotebooks(db: Db, targetId: string, sourceIds: string[]): Promise<void> {
  const sources = sourceIds.filter((id) => id !== targetId);
  if (sources.length === 0) return;
  await db.withTransactionAsync(async () => {
    let next = await nextOrderIndex(db, targetId);
    for (const sourceId of sources) {
      const pages = await db.getAllAsync<{ id: string }>(
        'SELECT id FROM pages WHERE notebook_id = ? AND deleted_at IS NULL ORDER BY order_index',
        [sourceId],
      );
      for (const page of pages) {
        await db.runAsync('UPDATE pages SET notebook_id = ?, order_index = ? WHERE id = ?', [targetId, next, page.id]);
        await reassignPageIndex(db, page.id, targetId);
        next += 1;
      }
      await removeNotebookIndex(db, sourceId);
      await db.runAsync('DELETE FROM notebooks WHERE id = ?', [sourceId]);
    }
    await db.runAsync('UPDATE notebooks SET updated_at = ? WHERE id = ?', [Date.now(), targetId]);
    await indexNotebook(db, targetId);
  });
}

/** Moves one page to the end of another notebook. */
export async function movePage(db: Db, pageId: string, targetId: string): Promise<void> {
  const page = await db.getFirstAsync<{ notebook_id: string; order_index: number }>(
    'SELECT notebook_id, order_index FROM pages WHERE id = ?',
    [pageId],
  );
  if (!page || page.notebook_id === targetId) return;
  await db.withTransactionAsync(async () => {
    const next = await nextOrderIndex(db, targetId);
    await db.runAsync('UPDATE pages SET notebook_id = ?, order_index = ? WHERE id = ?', [targetId, next, pageId]);
    await closeGap(db, page.notebook_id, page.order_index);
    await reassignPageIndex(db, pageId, targetId);
    const now = Date.now();
    await db.runAsync('UPDATE notebooks SET updated_at = ? WHERE id IN (?, ?)', [now, targetId, page.notebook_id]);
  });
}
