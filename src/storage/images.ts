import { Directory, File, Paths } from 'expo-file-system';

import { newId } from '@/db/types';

// Images live in Documents/images and are referenced from blocks by file name only,
// so the stored paths survive app reinstalls (the container path changes, the name does not).
function imagesDir(): Directory {
  const dir = new Directory(Paths.document, 'images');
  if (!dir.exists) dir.create({ intermediates: true });
  return dir;
}

export function imageFile(name: string): File {
  return new File(imagesDir(), name);
}

export function imageUri(name: string): string {
  return imageFile(name).uri;
}

/** Copies a picked/camera image into app storage and returns its file name. */
export async function importImage(sourceUri: string): Promise<string> {
  const source = new File(sourceUri);
  const ext = (source.extension || '.jpg').toLowerCase();
  const name = `${newId()}${ext}`;
  await source.copy(imageFile(name));
  return name;
}

export function deleteImages(names: string[]): void {
  for (const name of names) {
    try {
      const f = imageFile(name);
      if (f.exists) f.delete();
    } catch {
      // A missing image must never block deleting a note.
    }
  }
}

export async function readImageBase64(name: string): Promise<string | null> {
  const f = imageFile(name);
  return f.exists ? f.base64() : null;
}

export async function writeImageBase64(name: string, base64: string): Promise<void> {
  await imageFile(name).write(base64, { encoding: 'base64' });
}

/** A fresh, unused file name in the images directory. */
export function newImageName(ext = '.png'): string {
  return `${newId()}${ext}`;
}

/** Copies a stored file (photo, audio, page background) and returns the copy's name. */
export async function copyImage(name: string): Promise<string> {
  const source = imageFile(name);
  const ext = (source.extension || '.jpg').toLowerCase();
  const copy = `${newId()}${ext}`;
  if (source.exists) await source.copy(imageFile(copy));
  return copy;
}

/** The images directory URI (for native code that writes files into it). */
export function imagesDirUri(): string {
  return imagesDir().uri;
}
