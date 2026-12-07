import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { ensureDatabaseReady } from '../db/connection.ts';

export interface RateLimitRule {
  max: number;
  windowMs: number;
}

export interface RateLimitConfig {
  login: RateLimitRule;
  signup: RateLimitRule;
  passwordOps: RateLimitRule;
  ai: RateLimitRule;
  iot: RateLimitRule;
}

export type RateLimitConfigOverrides = Partial<{
  [K in keyof RateLimitConfig]: Partial<RateLimitRule>;
}>;

export interface RateLimiterSet {
  login: RequestHandler;
  signup: RequestHandler;
  passwordOps: RequestHandler;
  ai: RequestHandler;
  iot: RequestHandler;
}

interface CounterEntry {
  count: number;
  resetAt: number;
}

function parsePositiveInt(raw: string | undefined, fallback: number): number {
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw.trim(), 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export function resolveRateLimitConfig(overrides?: RateLimitConfigOverrides): RateLimitConfig {
  const defaultWindowMs = parsePositiveInt(process.env.RATE_LIMIT_WINDOW_MS, 15 * 60 * 1000);

  return {
    login: {
      max: overrides?.login?.max ?? parsePositiveInt(process.env.RATE_LIMIT_LOGIN_MAX, 20),
      windowMs:
        overrides?.login?.windowMs ??
        parsePositiveInt(process.env.RATE_LIMIT_LOGIN_WINDOW_MS, defaultWindowMs),
    },
    signup: {
      max: overrides?.signup?.max ?? parsePositiveInt(process.env.RATE_LIMIT_SIGNUP_MAX, 15),
      windowMs:
        overrides?.signup?.windowMs ??
        parsePositiveInt(process.env.RATE_LIMIT_SIGNUP_WINDOW_MS, defaultWindowMs),
    },
    passwordOps: {
      max:
        overrides?.passwordOps?.max ?? parsePositiveInt(process.env.RATE_LIMIT_PASSWORD_MAX, 30),
      windowMs:
        overrides?.passwordOps?.windowMs ??
        parsePositiveInt(process.env.RATE_LIMIT_PASSWORD_WINDOW_MS, defaultWindowMs),
    },
    ai: {
      max: overrides?.ai?.max ?? parsePositiveInt(process.env.RATE_LIMIT_AI_MAX, 30),
      windowMs:
        overrides?.ai?.windowMs ??
        parsePositiveInt(process.env.RATE_LIMIT_AI_WINDOW_MS, defaultWindowMs),
    },
    iot: {
      max: overrides?.iot?.max ?? parsePositiveInt(process.env.RATE_LIMIT_IOT_MAX, 120),
      windowMs:
        overrides?.iot?.windowMs ??
        parsePositiveInt(process.env.RATE_LIMIT_IOT_WINDOW_MS, 60 * 1000),
    },
  };
}

function resolveClientIdentifier(req: Request, keyByUser: boolean): string {
  const ip = req.ip || req.socket?.remoteAddress || 'unknown';
  if (keyByUser && req.authUser?.user_id) {
    return `user:${req.authUser.user_id}`;
  }
  return `ip:${ip}`;
}

async function incrementBucketInDb(
  key: string,
  now: number,
  windowMs: number
): Promise<CounterEntry> {
  const db = await ensureDatabaseReady();
  const nextReset = now + windowMs;
  const row = await db.get<{ count: number; reset_at: number }>(
    `INSERT INTO rate_limit_buckets (bucket_key, count, reset_at)
     VALUES (?, 1, ?)
     ON CONFLICT (bucket_key) DO UPDATE SET
       count = CASE WHEN rate_limit_buckets.reset_at <= ? THEN 1 ELSE rate_limit_buckets.count + 1 END,
       reset_at = CASE WHEN rate_limit_buckets.reset_at <= ? THEN ? ELSE rate_limit_buckets.reset_at END
     RETURNING count, reset_at`,
    key,
    nextReset,
    now,
    now,
    nextReset
  );

  return {
    count: Number(row?.count ?? 1),
    resetAt: Number(row?.reset_at ?? nextReset),
  };
}

function createWindowLimiter(
  scope: string,
  rule: RateLimitRule,
  options: { keyByUser: boolean; useDb: boolean }
): RequestHandler {
  const buckets = new Map<string, CounterEntry>();

  const incrementMemory = (key: string, now: number): CounterEntry => {
    if (buckets.size > 1000) {
      for (const [k, entry] of buckets.entries()) {
        if (entry.resetAt <= now) {
          buckets.delete(k);
        }
      }
    }
    let entry = buckets.get(key);
    if (!entry || entry.resetAt <= now) {
      entry = { count: 0, resetAt: now + rule.windowMs };
      buckets.set(key, entry);
    }
    entry.count += 1;
    return entry;
  };

  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    const now = Date.now();
    const key = `${scope}:${resolveClientIdentifier(req, options.keyByUser)}`;

    let entry: CounterEntry;
    if (options.useDb) {
      try {
        entry = await incrementBucketInDb(key, now, rule.windowMs);
      } catch {
        entry = incrementMemory(key, now);
      }
    } else {
      entry = incrementMemory(key, now);
    }

    const remaining = Math.max(0, rule.max - entry.count);
    res.setHeader('X-RateLimit-Limit', String(rule.max));
    res.setHeader('X-RateLimit-Remaining', String(remaining));
    res.setHeader('X-RateLimit-Reset', String(Math.ceil(entry.resetAt / 1000)));

    if (entry.count > rule.max) {
      const retryAfterSeconds = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSeconds));
      res.status(429).json({
        error: 'Too many requests. Please try again later.',
        code: 'RATE_LIMIT_EXCEEDED',
        retryAfterSeconds,
      });
      return;
    }

    next();
  };
}

export function createRateLimiters(overrides?: RateLimitConfigOverrides): RateLimiterSet {
  const cfg = resolveRateLimitConfig(overrides);
  const useDb = overrides === undefined;
  return {
    login: createWindowLimiter('auth_login', cfg.login, { keyByUser: false, useDb }),
    signup: createWindowLimiter('auth_signup', cfg.signup, { keyByUser: false, useDb }),
    passwordOps: createWindowLimiter('auth_password_ops', cfg.passwordOps, { keyByUser: false, useDb }),
    ai: createWindowLimiter('ai_analyze', cfg.ai, { keyByUser: true, useDb }),
    iot: createWindowLimiter('iot_ingest', cfg.iot, { keyByUser: true, useDb }),
  };
}
