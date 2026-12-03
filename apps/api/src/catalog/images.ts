import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import sharp from 'sharp';

export const uploadDir = () => resolve(process.env.UPLOAD_DIR ?? './uploads');

/**
 * Normalises any photo to a web-ready WebP (EXIF rotation applied, longest side ≤ 2400px) and stores it
 * under a content-hash name, so the same photo uploaded twice is stored once and URLs never change.
 */
export async function storeImage(input: Buffer) {
  const { data, info } = await sharp(input, { failOn: 'error' })
    .rotate()
    .resize({ width: 2400, height: 2400, fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 82 })
    .toBuffer({ resolveWithObject: true });
  const name = `${createHash('sha256').update(data).digest('hex').slice(0, 20)}.webp`;
  await mkdir(uploadDir(), { recursive: true });
  await writeFile(join(uploadDir(), name), data);
  return { src: `/uploads/${name}`, width: info.width, height: info.height };
}
