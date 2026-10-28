import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve, sep } from 'node:path';
import { badRequest, notFound } from '../../common/errors.js';

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB

const SIGNATURES: { mime: string; ext: string; test: (b: Buffer) => boolean }[] = [
  { mime: 'image/jpeg', ext: 'jpg', test: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  {
    mime: 'image/png',
    ext: 'png',
    test: (b) =>
      b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
  },
  {
    mime: 'image/webp',
    ext: 'webp',
    test: (b) =>
      b.subarray(0, 4).toString('ascii') === 'RIFF' &&
      b.subarray(8, 12).toString('ascii') === 'WEBP',
  },
];

/**
 * Almacenamiento de archivos en disco, FUERA de cualquier carpeta pública.
 * Los archivos solo se entregan a través de endpoints autenticados.
 * En producción, STORAGE_DIR debe apuntar a un volumen persistente con respaldo.
 */
@Injectable()
export class StorageService {
  private readonly root: string;

  constructor(config: ConfigService) {
    this.root = resolve(config.getOrThrow<string>('STORAGE_DIR'));
  }

  /** Detecta el tipo real por la firma de bytes (no se confía en el nombre ni en el mime enviado). */
  detectImage(buffer: Buffer) {
    return SIGNATURES.find((s) => s.test(buffer)) ?? null;
  }

  async saveImage(
    folder: 'logos' | 'service-photos' | 'catalog' | 'expense-receipts',
    buffer: Buffer,
  ) {
    if (buffer.length > MAX_IMAGE_BYTES)
      throw badRequest('FILE_TOO_LARGE', 'La imagen excede 5 MB.');
    const kind = this.detectImage(buffer);
    if (!kind) throw badRequest('INVALID_FILE_TYPE', 'Solo se aceptan imágenes JPG, PNG o WEBP.');

    const key = `${folder}/${randomUUID()}.${kind.ext}`;
    const path = this.pathFor(key);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, buffer);
    return { key, mimeType: kind.mime, sizeBytes: buffer.length };
  }

  async read(key: string): Promise<Buffer> {
    try {
      return await readFile(this.pathFor(key));
    } catch {
      throw notFound('Archivo');
    }
  }

  async remove(key: string) {
    await rm(this.pathFor(key), { force: true });
  }

  /** Evita "path traversal" (p. ej. '../../.env'): la ruta final debe quedar dentro de root. */
  private pathFor(key: string) {
    const full = resolve(join(this.root, key));
    if (!full.startsWith(this.root + sep))
      throw badRequest('INVALID_KEY', 'Ruta de archivo inválida.');
    return full;
  }
}
