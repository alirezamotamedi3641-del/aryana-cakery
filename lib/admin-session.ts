import crypto from 'node:crypto';
import type { NextRequest } from 'next/server';

const SESSION_TTL_MS = 8 * 60 * 60 * 1000; // 8 hours
const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const MAX_FAILED_ATTEMPTS = 5;

type RateLimitEntry = {
  attempts: number;
  windowStart: number;
  lockedUntil: number;
};

declare global {
  var __aryanaAdminSessionSecret: string | undefined;
  var __aryanaPinRateLimit: Map<string, RateLimitEntry> | undefined;
}

function getSessionSecret(): string {
  if (process.env.ADMIN_SESSION_SECRET && process.env.ADMIN_SESSION_SECRET.length >= 16) {
    return process.env.ADMIN_SESSION_SECRET;
  }
  if (!globalThis.__aryanaAdminSessionSecret) {
    globalThis.__aryanaAdminSessionSecret = crypto.randomBytes(32).toString('hex');
  }
  return globalThis.__aryanaAdminSessionSecret;
}

function getExpectedPin(): string {
  const envPin = process.env.ADMIN_MEDIA_PIN?.trim();
  return envPin && envPin.length >= 4 ? envPin : '2233';
}

function getRateLimitStore(): Map<string, RateLimitEntry> {
  if (!globalThis.__aryanaPinRateLimit) {
    globalThis.__aryanaPinRateLimit = new Map<string, RateLimitEntry>();
  }
  return globalThis.__aryanaPinRateLimit;
}

export function getClientIp(request: NextRequest): string {
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) {
    return forwarded.split(',')[0].trim() || 'unknown';
  }
  return request.headers.get('x-real-ip') || 'unknown';
}

export function checkPinRateLimit(ip: string): { allowed: boolean; retryAfterSeconds: number } {
  const store = getRateLimitStore();
  const now = Date.now();
  const entry = store.get(ip);

  if (!entry) {
    return { allowed: true, retryAfterSeconds: 0 };
  }

  if (entry.lockedUntil > now) {
    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, Math.ceil((entry.lockedUntil - now) / 1000)),
    };
  }

  if (now - entry.windowStart > RATE_LIMIT_WINDOW_MS) {
    store.delete(ip);
    return { allowed: true, retryAfterSeconds: 0 };
  }

  return { allowed: true, retryAfterSeconds: 0 };
}

export function recordPinFailure(ip: string): { remainingAttempts: number; lockedSeconds: number } {
  const store = getRateLimitStore();
  const now = Date.now();
  const existing = store.get(ip);

  if (!existing || now - existing.windowStart > RATE_LIMIT_WINDOW_MS) {
    store.set(ip, { attempts: 1, windowStart: now, lockedUntil: 0 });
    return { remainingAttempts: MAX_FAILED_ATTEMPTS - 1, lockedSeconds: 0 };
  }

  const nextAttempts = existing.attempts + 1;
  if (nextAttempts >= MAX_FAILED_ATTEMPTS) {
    const lockedUntil = now + RATE_LIMIT_WINDOW_MS;
    store.set(ip, { attempts: nextAttempts, windowStart: existing.windowStart, lockedUntil });
    return {
      remainingAttempts: 0,
      lockedSeconds: Math.ceil(RATE_LIMIT_WINDOW_MS / 1000),
    };
  }

  store.set(ip, { ...existing, attempts: nextAttempts });
  return {
    remainingAttempts: MAX_FAILED_ATTEMPTS - nextAttempts,
    lockedSeconds: 0,
  };
}

export function clearPinFailures(ip: string): void {
  getRateLimitStore().delete(ip);
}

export function verifyPinValue(candidate: string): boolean {
  const expected = getExpectedPin();
  const a = Buffer.from(candidate.trim(), 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) {
    // Run a dummy comparison to keep timing uniform
    crypto.timingSafeEqual(Buffer.alloc(32), Buffer.alloc(32));
    return false;
  }
  return crypto.timingSafeEqual(a, b);
}

export function createAdminSessionToken(): { token: string; expiresAt: number } {
  const issuedAt = Date.now();
  const expiresAt = issuedAt + SESSION_TTL_MS;
  const nonce = crypto.randomBytes(16).toString('hex');
  const payload = Buffer.from(JSON.stringify({ iat: issuedAt, exp: expiresAt, nonce }), 'utf8').toString(
    'base64url'
  );
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(payload)
    .digest('base64url');
  return { token: `${payload}.${sig}`, expiresAt };
}

export function verifyAdminSessionToken(token: string | null | undefined): {
  valid: boolean;
  expiresAt?: number;
} {
  if (!token || typeof token !== 'string') return { valid: false };
  const parts = token.split('.');
  if (parts.length !== 2) return { valid: false };
  const [payload, signature] = parts;
  if (!payload || !signature) return { valid: false };

  const expectedSig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(payload)
    .digest('base64url');

  const sigBuf = Buffer.from(signature, 'utf8');
  const expBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return { valid: false };
  }

  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      exp?: number;
    };
    if (typeof parsed.exp !== 'number' || parsed.exp <= Date.now()) {
      return { valid: false };
    }
    return { valid: true, expiresAt: parsed.exp };
  } catch {
    return { valid: false };
  }
}

export function extractBearerToken(request: NextRequest): string | null {
  const authHeader = request.headers.get('authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  return authHeader.slice(7).trim() || null;
}
