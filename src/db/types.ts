// The subset of expo-sqlite's SQLiteDatabase this app uses. Tests provide a
// node:sqlite implementation of the same shape.
export type Param = string | number | null | Uint8Array;

export interface Db {
  execAsync(sql: string): Promise<void>;
  runAsync(sql: string, params: Param[]): Promise<{ lastInsertRowId: number; changes: number }>;
  getAllAsync<T>(sql: string, params: Param[]): Promise<T[]>;
  getFirstAsync<T>(sql: string, params: Param[]): Promise<T | null>;
  withTransactionAsync(task: () => Promise<void>): Promise<void>;
}

export type Notebook = {
  id: string;
  title: string;
  cover_text: string;
  cover_color: string;
  created_at: number;
  updated_at: number;
};

export type NotebookSummary = Notebook & { page_count: number };

export type Page = {
  id: string;
  notebook_id: string;
  order_index: number;
  drawing: string | null; // base64 PKDrawing data
  ocr_text: string;
  updated_at: number;
};

export type BlockType = 'text' | 'image';

export type Block = {
  id: string;
  page_id: string;
  type: BlockType;
  x: number;
  y: number;
  w: number;
  h: number;
  content: string; // text, or image file name inside the images directory
  ocr_text: string;
};

export function newId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
}
