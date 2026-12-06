import 'dotenv/config';
import crypto from 'node:crypto';
import path from 'node:path';

export interface ServerConfig {
  port: number;
  nodeEnv: string;
  databasePath: string;
  uploadsDir: string;
  isProduction: boolean;
  sessionSecret: string;
  sessionTtlSeconds: number;
}

const PLACEHOLDER_SECRET_VALUES = new Set([
  'REPLACE_WITH_SECURE_RANDOM_SECRET_AT_LEAST_16_CHARS',
  'MY_SESSION_SECRET',
  'CHANGEME',
  'CHANGE_ME',
  'SECRET',
  'SESSION_SECRET',
  'DEFAULT_SECRET',
  'DEV_SECRET',
  'TEST_SECRET',
  'PASSWORD',
  '1234567890123456',
]);

let ephemeralSessionSecret: string | null = null;

function isPredictableOrPlaceholderSecret(secret: string): boolean {
  const upper = secret.toUpperCase();
  if (PLACEHOLDER_SECRET_VALUES.has(upper)) {
    return true;
  }
  if (
    upper.startsWith('REPLACE_WITH_') ||
    upper.startsWith('YOUR_') ||
    upper.includes('PLACEHOLDER')
  ) {
    return true;
  }
  // Reject trivial single-character repetitions (e.g., "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa")
  if (/^(.)\1+$/.test(secret)) {
    return true;
  }
  return false;
}

export function validateSessionSecret(
  rawSecret: string | undefined,
  isProduction: boolean
): string {
  const trimmed = (rawSecret ?? '').trim();

  if (isProduction) {
    if (!trimmed) {
      throw new Error('SESSION_SECRET environment variable must be configured in production.');
    }
    if (isPredictableOrPlaceholderSecret(trimmed)) {
      throw new Error('SESSION_SECRET cannot use a placeholder or predictable value in production.');
    }
    if (trimmed.length < 32) {
      throw new Error('SESSION_SECRET must be at least 32 characters long in production.');
    }
    return trimmed;
  }

  if (trimmed.length > 0) {
    if (isPredictableOrPlaceholderSecret(trimmed)) {
      throw new Error('SESSION_SECRET cannot use a placeholder or predictable value.');
    }
    if (trimmed.length < 16) {
      throw new Error('SESSION_SECRET must be at least 16 characters long when configured.');
    }
    return trimmed;
  }

  if (!ephemeralSessionSecret) {
    ephemeralSessionSecret = crypto.randomBytes(32).toString('hex');
  }
  return ephemeralSessionSecret;
}

function getSessionSecret(isProduction: boolean): string {
  return validateSessionSecret(process.env.SESSION_SECRET, isProduction);
}

export function resolveSafeDatabasePath(rawPath: string | undefined): string {
  const trimmed = (rawPath ?? '').trim();
  if (trimmed === ':memory:') {
    return ':memory:';
  }
  const projectRoot = path.resolve(process.cwd());
  const target = trimmed || './data/pothsheba.sqlite';
  const resolved = path.resolve(projectRoot, target);

  if (resolved !== projectRoot && !resolved.startsWith(projectRoot + path.sep)) {
    throw new Error('DATABASE_PATH must reside within the project workspace directory.');
  }

  return resolved;
}

export function resolveSafeUploadsDir(rawPath: string | undefined): string {
  const projectRoot = path.resolve(process.cwd());
  const target = (rawPath ?? '').trim() || './data/uploads';
  const resolved = path.resolve(projectRoot, target);

  if (resolved !== projectRoot && !resolved.startsWith(projectRoot + path.sep)) {
    throw new Error('UPLOADS_DIR must reside within the project workspace directory.');
  }

  return resolved;
}

export function getConfiguredGeminiApiKey(): string | null {
  const raw = (process.env.GEMINI_API_KEY ?? '').trim();
  if (!raw || raw === 'MY_GEMINI_API_KEY' || raw.length < 10) {
    return null;
  }
  return raw;
}

export function getServerConfig(): ServerConfig {
  const parsedPort = Number.parseInt(process.env.PORT ?? '3000', 10);
  const port = Number.isFinite(parsedPort) && parsedPort > 0 ? parsedPort : 3000;
  const nodeEnv = (process.env.NODE_ENV ?? 'development').trim();
  const isProduction = nodeEnv === 'production';

  return {
    port,
    nodeEnv,
    databasePath: resolveSafeDatabasePath(process.env.DATABASE_PATH),
    uploadsDir: resolveSafeUploadsDir(process.env.UPLOADS_DIR),
    isProduction,
    sessionSecret: getSessionSecret(isProduction),
    sessionTtlSeconds: 60 * 60 * 12, // 12 hours
  };
}
