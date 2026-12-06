import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  ALLOWED_EVIDENCE_MIME_TYPES,
  EVIDENCE_EXTENSION_BY_MIME,
  MAX_EVIDENCE_SIZE_BYTES,
} from '../validation/validators.ts';

type AllowedMime = (typeof ALLOWED_EVIDENCE_MIME_TYPES)[number];

const SAFE_STORED_FILENAME_PATTERN = /^ev_[a-f0-9]{24}\.(jpg|png|webp|pdf)$/;

export function verifyFileMagicBytes(mimeType: string, buffer: Buffer): boolean {
  if (!Buffer.isBuffer(buffer) || buffer.length < 4) {
    return false;
  }

  switch (mimeType) {
    case 'image/jpeg':
      return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
    case 'image/png':
      return (
        buffer.length >= 8 &&
        buffer[0] === 0x89 &&
        buffer[1] === 0x50 &&
        buffer[2] === 0x4e &&
        buffer[3] === 0x47 &&
        buffer[4] === 0x0d &&
        buffer[5] === 0x0a &&
        buffer[6] === 0x1a &&
        buffer[7] === 0x0a
      );
    case 'image/webp':
      return (
        buffer.length >= 12 &&
        buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
        buffer.subarray(8, 12).toString('ascii') === 'WEBP'
      );
    case 'application/pdf':
      return buffer.subarray(0, 5).toString('ascii') === '%PDF-';
    default:
      return false;
  }
}

export function validateEvidenceBuffer(mimeType: string, buffer: Buffer): {
  valid: boolean;
  code?: string;
  message?: string;
} {
  const normalizedMime = mimeType.trim().toLowerCase();
  if (!ALLOWED_EVIDENCE_MIME_TYPES.includes(normalizedMime as AllowedMime)) {
    return {
      valid: false,
      code: 'UNSUPPORTED_FILE_TYPE',
      message: `Supported file types: ${ALLOWED_EVIDENCE_MIME_TYPES.join(', ')}.`,
    };
  }

  if (buffer.length <= 0 || buffer.length > MAX_EVIDENCE_SIZE_BYTES) {
    return {
      valid: false,
      code: 'INVALID_FILE_SIZE',
      message: `File size must be between 1 byte and ${MAX_EVIDENCE_SIZE_BYTES} bytes.`,
    };
  }

  if (!verifyFileMagicBytes(normalizedMime, buffer)) {
    return {
      valid: false,
      code: 'INVALID_FILE_SIGNATURE',
      message: 'File content does not match the declared image or PDF format.',
    };
  }

  return { valid: true };
}

export function saveValidatedEvidenceFile(
  uploadsDir: string,
  mimeType: string,
  buffer: Buffer
): string {
  const baseDir = path.resolve(uploadsDir);
  fs.mkdirSync(baseDir, { recursive: true });

  const normalizedMime = mimeType.trim().toLowerCase() as AllowedMime;
  const ext = EVIDENCE_EXTENSION_BY_MIME[normalizedMime];
  if (!ext) {
    throw new Error('Unsupported evidence MIME type.');
  }

  const safeName = `ev_${crypto.randomBytes(12).toString('hex')}${ext}`;
  const targetPath = path.resolve(baseDir, safeName);

  if (!targetPath.startsWith(baseDir + path.sep)) {
    throw new Error('Evidence storage path escaped confined uploads directory.');
  }

  fs.writeFileSync(targetPath, buffer, { flag: 'wx' });
  return safeName;
}

export function resolveEvidenceFilePath(uploadsDir: string, storedFilePath: string): string {
  const baseDir = path.resolve(uploadsDir);
  const baseName = path.basename(storedFilePath);
  if (baseName !== storedFilePath || !SAFE_STORED_FILENAME_PATTERN.test(baseName)) {
    throw new Error('Invalid stored evidence filename.');
  }

  const resolved = path.resolve(baseDir, baseName);
  if (!resolved.startsWith(baseDir + path.sep)) {
    throw new Error('Evidence file path escaped confined uploads directory.');
  }
  return resolved;
}

export function deleteStoredFilesQuietly(uploadsDir: string, fileNames: string[]): void {
  for (const name of fileNames) {
    try {
      const target = resolveEvidenceFilePath(uploadsDir, name);
      if (fs.existsSync(target)) {
        fs.unlinkSync(target);
      }
    } catch {
      // Best-effort rollback cleanup
    }
  }
}
