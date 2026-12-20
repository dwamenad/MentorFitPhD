import type { NextFunction, Request, Response } from 'express';
import { getAllowedOrigins, isProductionLikeEnv } from './env';

type RateLimitRule = {
  windowMs: number;
  max: number;
};

const stateChangingMethods = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
const buckets = new Map<string, { count: number; resetAt: number }>();

const rules: Array<{ pattern: RegExp; rule: RateLimitRule }> = [
  { pattern: /^\/api\/faculty-index$/, rule: { windowMs: 60_000, max: 60 } },
  { pattern: /^\/api\/auth\//, rule: { windowMs: 15 * 60 * 1000, max: 40 } },
  { pattern: /^\/api\/ingest-profile$/, rule: { windowMs: 60 * 60 * 1000, max: 30 } },
  { pattern: /^\/api\/discover-researchers$/, rule: { windowMs: 60 * 60 * 1000, max: 60 } },
  { pattern: /^\/api\/workspace$/, rule: { windowMs: 60 * 1000, max: 180 } },
  { pattern: /^\/api\/billing\/webhook$/, rule: { windowMs: 60 * 1000, max: 120 } },
];

function getClientKey(req: Request) {
  return req.ip || req.socket.remoteAddress || 'unknown';
}

function getRule(pathname: string) {
  return rules.find((entry) => entry.pattern.test(pathname))?.rule ?? { windowMs: 60 * 1000, max: 240 };
}

export function corsAndOriginGuard(req: Request, res: Response, next: NextFunction) {
  const origin = req.headers.origin;
  const allowedOrigins = getAllowedOrigins();

  if (origin && allowedOrigins.includes(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Access-Control-Allow-Headers', 'content-type, stripe-signature');
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,DELETE,OPTIONS');
  }

  if (req.method === 'OPTIONS') {
    return res.status(origin && !allowedOrigins.includes(origin) && isProductionLikeEnv() ? 403 : 204).end();
  }

  if (
    isProductionLikeEnv()
    && origin
    && !allowedOrigins.includes(origin)
    && stateChangingMethods.has(req.method)
    && req.path.startsWith('/api/')
    && req.path !== '/api/billing/webhook'
  ) {
    return res.status(403).json({ error: 'Request origin is not allowed.' });
  }

  next();
}

export function rateLimit(req: Request, res: Response, next: NextFunction) {
  const rule = getRule(req.path);
  const key = `${req.method}:${req.path}:${getClientKey(req)}`;
  const now = Date.now();
  const bucket = buckets.get(key);

  if (!bucket || bucket.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + rule.windowMs });
    return next();
  }

  bucket.count += 1;
  if (bucket.count > rule.max) {
    res.setHeader('Retry-After', `${Math.ceil((bucket.resetAt - now) / 1000)}`);
    return res.status(429).json({ error: 'Too many requests. Try again shortly.' });
  }

  return next();
}

export function jsonErrorHandler(error: unknown, _req: Request, res: Response, next: NextFunction) {
  if (!error) {
    return next();
  }

  const status = typeof (error as { status?: unknown }).status === 'number'
    ? (error as { status: number }).status
    : 400;

  if (status === 413) {
    return res.status(413).json({ error: 'Request payload is too large.' });
  }

  return res.status(status).json({ error: 'Malformed request payload.' });
}
