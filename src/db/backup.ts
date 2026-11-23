import { indexNotebook, indexPage } from './search';
import type { Block, Db, Notebook, Page } from './types';

export const BACKUP_FORMAT = 'defter-backup';
export const BACKUP_VERSION = 1;

export type Snapshot = {
  format: typeof BACKUP_FORMAT;
  version: number;
  createdAt: number;
  notebooks: Notebook[];
  pages: Page[];
  blocks: Block[];
  settings: { key: string; value: string }[];
  /** image file name → base64 contents */
  images: Record<string, string>;
};

export async function exportSnapshot(db: Db): Promise<Omit<Snapshot, 'images'>> {
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    createdAt: Date.now(),
    notebooks: await db.getAllAsync<Notebook>('SELECT * FROM notebooks', []),
    pages: await db.getAllAsync<Page>('SELECT * FROM pages', []),
    blocks: await db.getAllAsync<Block>('SELECT * FROM blocks', []),
    settings: await db.getAllAsync<{ key: string; value: string }>('SELECT * FROM settings', []),
  };
}

export function parseSnapshot(json: string): Snapshot {
  let data: Partial<Snapshot>;
  try {
    data = JSON.parse(json);
  } catch {
    throw new Error('Dosya okunamadı: geçerli bir yedek değil.');
  }
  if (data.format !== BACKUP_FORMAT || !Array.isArray(data.notebooks) || !Array.isArray(data.pages)) {
    throw new Error('Bu dosya bir Defter yedeği değil.');
  }
  if ((data.version ?? 0) > BACKUP_VERSION) {
    throw new Error('Bu yedek uygulamanın daha yeni bir sürümüyle alınmış.');
  }
  return {
    format: BACKUP_FORMAT,
    version: data.version ?? BACKUP_VERSION,
    createdAt: data.createdAt ?? 0,
    notebooks: data.notebooks,
    pages: data.pages,
    blocks: data.blocks ?? [],
    settings: data.settings ?? [],
    images: data.images ?? {},
  };
}

/** Replaces everything in the database with the snapshot and rebuilds the search index. */
export async function importSnapshot(db: Db, snap: Snapshot): Promise<void> {
  await db.withTransactionAsync(async () => {
    await db.execAsync('DELETE FROM search_fts; DELETE FROM blocks; DELETE FROM pages; DELETE FROM notebooks; DELETE FROM settings;');
    for (const n of snap.notebooks) {
      await db.runAsync(
        'INSERT INTO notebooks (id, title, cover_text, cover_color, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)',
        [n.id, n.title, n.cover_text, n.cover_color, n.created_at, n.updated_at],
      );
    }
    for (const p of snap.pages) {
      await db.runAsync(
        'INSERT INTO pages (id, notebook_id, order_index, drawing, ocr_text, updated_at) VALUES (?, ?, ?, ?, ?, ?)',
        [p.id, p.notebook_id, p.order_index, p.drawing, p.ocr_text, p.updated_at],
      );
    }
    for (const b of snap.blocks) {
      await db.runAsync(
        'INSERT INTO blocks (id, page_id, type, x, y, w, h, content, ocr_text) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [b.id, b.page_id, b.type, b.x, b.y, b.w, b.h, b.content, b.ocr_text],
      );
    }
    for (const s of snap.settings) {
      await db.runAsync('INSERT INTO settings (key, value) VALUES (?, ?)', [s.key, s.value]);
    }
    for (const n of snap.notebooks) await indexNotebook(db, n.id);
    for (const p of snap.pages) await indexPage(db, p.id);
  });
}
