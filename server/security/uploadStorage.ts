import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { del, get as getBlob, put as putBlob } from '@vercel/blob';
import {
  ALLOWED_EVIDENCE_MIME_TYPES,
  EVIDENCE_EXTENSION_BY_MIME,
  MAX_EVIDENCE_SIZE_BYTES,
} from '../validation/validators.ts';

type AllowedMime = (typeof ALLOWED_EVIDENCE_MIME_TYPES)[number];

const SAFE_STORED_FILENAME_PATTERN = /^ev_[a-f0-9]{24}\.(jpg|png|webp|pdf)$/;

function getConfiguredBlobToken(): string | null {
  const token = (process.env.BLOB_READ_WRITE_TOKEN ?? '').trim();
  return token.length > 0 ? token : null;
}

function getPreferredBlobAccess(): 'public' | 'private' {
  const raw = (process.env.BLOB_ACCESS ?? '').trim().toLowerCase();
  if (raw === 'public') return 'public';
  if (raw === 'private') return 'private';
  return 'private';
}

export function isBlobUrl(storedFilePath: string): boolean {
  return /^https:\/\/[^/]*blob\.vercel-storage\.com\//i.test(storedFilePath);
}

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

export async function saveValidatedEvidenceFile(
  uploadsDir: string,
  mimeType: string,
  buffer: Buffer
): Promise<string> {
  const normalizedMime = mimeType.trim().toLowerCase() as AllowedMime;
  const ext = EVIDENCE_EXTENSION_BY_MIME[normalizedMime];
  if (!ext) {
    throw new Error('Unsupported evidence MIME type.');
  }

  const safeName = `ev_${crypto.randomBytes(12).toString('hex')}${ext}`;
  const blobToken = getConfiguredBlobToken();

  if (blobToken) {
    const pathname = `evidence/${safeName}`;
    const preferredAccess = getPreferredBlobAccess();
    try {
      const uploaded = await putBlob(pathname, buffer, {
        access: preferredAccess,
        contentType: normalizedMime,
        addRandomSuffix: false,
        token: blobToken,
      });
      return uploaded.url;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      if (
        preferredAccess === 'private' &&
        !process.env.BLOB_ACCESS &&
        /public store|cannot use private access|access/i.test(message)
      ) {
        const uploaded = await putBlob(pathname, buffer, {
          access: 'public',
          contentType: normalizedMime,
          addRandomSuffix: false,
          token: blobToken,
        });
        return uploaded.url;
      }
      throw err;
    }
  }

  const isVercelDeploymentRuntime =
    process.env.VERCEL === '1' &&
    process.env.NODE_ENV !== 'development' &&
    process.env.VERCEL_ENV !== 'development';

  if (isVercelDeploymentRuntime) {
    throw new Error(
      'BLOB_READ_WRITE_TOKEN environment variable must be configured for persistent evidence storage on Vercel.'
    );
  }

  const baseDir = path.resolve(uploadsDir);
  fs.mkdirSync(baseDir, { recursive: true });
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

export function extractEvidenceDownloadName(storedFilePath: string): string {
  if (isBlobUrl(storedFilePath)) {
    try {
      const pathname = new URL(storedFilePath).pathname;
      const candidate = path.basename(pathname);
      if (SAFE_STORED_FILENAME_PATTERN.test(candidate)) {
        return candidate;
      }
    } catch {
      // Fallback below
    }
  }
  return path.basename(storedFilePath);
}

async function readStreamToBuffer(stream: ReadableStream<Uint8Array>): Promise<Buffer> {
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) chunks.push(value);
  }
  return Buffer.concat(chunks.map((chunk) => Buffer.from(chunk)));
}

export async function readStoredEvidenceBuffer(
  uploadsDir: string,
  storedFilePath: string
): Promise<Buffer | null> {
  if (isBlobUrl(storedFilePath)) {
    const blobToken = getConfiguredBlobToken();
    const isPublicBlobHost = /\.public\.blob\.vercel-storage\.com/i.test(storedFilePath);
    if (blobToken) {
      const access = isPublicBlobHost ? 'public' : 'private';
      const result = await getBlob(storedFilePath, {
        access,
        token: blobToken,
      });
      if (!result || result.statusCode !== 200 || !result.stream) {
        return null;
      }
      return readStreamToBuffer(result.stream);
    }

    if (isPublicBlobHost) {
      const res = await fetch(storedFilePath);
      if (!res.ok) return null;
      return Buffer.from(await res.arrayBuffer());
    }
    return null;
  }

  const absolutePath = resolveEvidenceFilePath(uploadsDir, storedFilePath);
  if (!fs.existsSync(absolutePath)) {
    return null;
  }
  return fs.readFileSync(absolutePath);
}

export async function deleteStoredFilesQuietly(
  uploadsDir: string,
  fileNamesOrUrls: string[]
): Promise<void> {
  const blobToken = getConfiguredBlobToken();
  for (const item of fileNamesOrUrls) {
    try {
      if (isBlobUrl(item) && blobToken) {
        await del(item, { token: blobToken });
        continue;
      }
      const target = resolveEvidenceFilePath(uploadsDir, item);
      if (fs.existsSync(target)) {
        fs.unlinkSync(target);
      }
    } catch {
      // Best-effort rollback cleanup
    }
  }
}
