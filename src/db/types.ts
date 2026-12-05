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

export type PaperKind = 'lined' | 'grid' | 'dot' | 'blank' | 'todo' | 'weekly' | 'cornell';

/** A sticker placed on a cover, in fractions of the cover size so it scales with the card. */
export type CoverSticker = { sticker: string; x: number; y: number; size: number; rotation: number };

export type Notebook = {
  id: string;
  title: string;
  cover_text: string;
  cover_color: string;
  cover_pattern: string | null;
  cover_image: string | null; // image file name
  cover_stickers: string | null; // JSON CoverSticker[]
  icon: string | null; // SF Symbol name
  tags: string | null; // JSON string[]
  paper: PaperKind | null; // default paper for pages
  locked: number; // 1: opening needs Face ID / PIN
  deleted_at: number | null; // in the trash since
  created_at: number;
  updated_at: number;
};

export type NotebookSummary = Notebook & { page_count: number };

/** Editable notebook fields. Omitted optional fields keep their current value on update. */
export type NotebookInput = {
  title: string;
  coverText: string;
  coverColor: string;
  coverPattern?: string | null;
  coverImage?: string | null;
  coverStickers?: CoverSticker[];
  icon?: string | null;
  tags?: string[];
  paper?: PaperKind | null;
};

export type Page = {
  id: string;
  notebook_id: string;
  order_index: number;
  drawing: string | null; // base64 PKDrawing data
  ocr_text: string;
  paper: PaperKind | null; // null: use the notebook's paper
  paper_color: string | null;
  /** Page size id (see src/paper/page-size.ts); null is A4 portrait. */
  size: string | null;
  /** Image file shown under everything (imported PDF page, photo). */
  background: string | null;
  deleted_at: number | null;
  updated_at: number;
};

export type BlockType = 'text' | 'image' | 'sticker' | 'tape' | 'shape' | 'audio';

export type Block = {
  id: string;
  page_id: string;
  type: BlockType;
  x: number;
  y: number;
  w: number;
  h: number;
  /** text; image file name; sticker id (see src/stickers); tape pattern id; shape id; audio file name */
  content: string;
  ocr_text: string;
  rotation: number; // degrees
  style: string | null; // JSON, see BlockStyle
  locked: number; // 1: can't be moved, resized or deleted until unlocked
  z: number; // stacking order (higher is on top)
};

export type PhotoFrame = 'none' | 'polaroid' | 'tape' | 'rounded';

export type LineDash = 'solid' | 'dashed' | 'dotted';

export type BlockStyle = {
  frame?: PhotoFrame;
  caption?: string;
  color?: string;
  // Shapes
  stroke?: string;
  fill?: string | null;
  strokeWidth?: number;
  dash?: LineDash;
  text?: string;
  textColor?: string;
  fontSize?: number;
  // Text blocks
  bold?: boolean;
  align?: 'left' | 'center' | 'right';
  // Audio
  duration?: number;
};

export type CustomSticker = { id: string; file: string; created_at: number };

export function newId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
}

export function parseJson<T>(value: string | null | undefined, fallback: T): T {
  if (!value) return fallback;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}
