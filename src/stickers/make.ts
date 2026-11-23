import { drawingToSticker, liftSubject } from 'notebook-native';

import { CUSTOM_STICKER_PREFIX } from '@/db/backup';
import { addCustomSticker } from '@/db/notebooks';
import type { Db } from '@/db/types';
import { deleteImages, imageUri, newImageName } from '@/storage/images';

export type MadeSticker = { id: string; aspect: number };

/** Cuts the subject out of a photo and saves it to "Benim stickerlarım". */
export async function stickerFromPhoto(db: Db, photoUri: string): Promise<MadeSticker> {
  return save(db, (out) => liftSubject(photoUri, out));
}

/** Saves a drawing (base64 PKDrawing) as a sticker in "Benim stickerlarım". */
export async function stickerFromDrawing(db: Db, drawing: string): Promise<MadeSticker> {
  return save(db, (out) => drawingToSticker(drawing, out));
}

async function save(db: Db, make: (outputUri: string) => Promise<{ width: number; height: number }>): Promise<MadeSticker> {
  const file = newImageName('.png');
  try {
    const { width, height } = await make(imageUri(file));
    await addCustomSticker(db, file);
    return { id: `${CUSTOM_STICKER_PREFIX}${file}`, aspect: height / Math.max(1, width) };
  } catch (e) {
    deleteImages([file]);
    throw e;
  }
}
