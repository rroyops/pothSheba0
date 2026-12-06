import type { NextFunction, Request, RequestHandler, Response } from 'express';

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
  const ip = req.socket?.remoteAddress || req.ip || 'unknown';
  if (keyByUser && req.authUser?.user_id) {
    return `user:${req.authUser.user_id}`;
  }
  return `ip:${ip}`;
}

function createWindowLimiter(
  scope: string,
  rule: RateLimitRule,
  options: { keyByUser: boolean }
): RequestHandler {
  const buckets = new Map<string, CounterEntry>();

  return (req: Request, res: Response, next: NextFunction): void => {
    const now = Date.now();
    if (buckets.size > 1000) {
      for (const [k, entry] of buckets.entries()) {
        if (entry.resetAt <= now) {
          buckets.delete(k);
        }
      }
    }

    const key = `${scope}:${resolveClientIdentifier(req, options.keyByUser)}`;
    let entry = buckets.get(key);
    if (!entry || entry.resetAt <= now) {
      entry = { count: 0, resetAt: now + rule.windowMs };
      buckets.set(key, entry);
    }

    entry.count += 1;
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
  return {
    login: createWindowLimiter('auth_login', cfg.login, { keyByUser: false }),
    signup: createWindowLimiter('auth_signup', cfg.signup, { keyByUser: false }),
    passwordOps: createWindowLimiter('auth_password_ops', cfg.passwordOps, { keyByUser: false }),
    ai: createWindowLimiter('ai_analyze', cfg.ai, { keyByUser: true }),
    iot: createWindowLimiter('iot_ingest', cfg.iot, { keyByUser: true }),
  };
}
