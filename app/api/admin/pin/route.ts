import { NextResponse, type NextRequest } from 'next/server';
import {
  checkPinRateLimit,
  clearPinFailures,
  createAdminSessionToken,
  extractBearerToken,
  getClientIp,
  recordPinFailure,
  verifyAdminSessionToken,
  verifyPinValue,
} from '@/lib/admin-session';

export async function GET(request: NextRequest) {
  const token = extractBearerToken(request);
  const check = verifyAdminSessionToken(token);
  if (!check.valid) {
    return NextResponse.json({ authenticated: false }, { status: 401 });
  }
  return NextResponse.json({
    authenticated: true,
    expiresAt: check.expiresAt,
  });
}

export async function POST(request: NextRequest) {
  const ip = getClientIp(request);
  const limit = checkPinRateLimit(ip);
  if (!limit.allowed) {
    const mins = Math.max(1, Math.ceil(limit.retryAfterSeconds / 60));
    return NextResponse.json(
      {
        error: `Too many incorrect PIN attempts. Please try again in ${mins} minute${mins === 1 ? '' : 's'}.`,
        retryAfterSeconds: limit.retryAfterSeconds,
      },
      { status: 429 }
    );
  }

  let body: { pin?: unknown };
  try {
    body = (await request.json()) as { pin?: unknown };
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }

  const pin = typeof body.pin === 'string' ? body.pin.trim() : '';
  if (!pin || pin.length > 20) {
    return NextResponse.json({ error: 'Please enter the admin PIN.' }, { status: 400 });
  }

  if (!verifyPinValue(pin)) {
    const failure = recordPinFailure(ip);
    if (failure.lockedSeconds > 0) {
      const mins = Math.max(1, Math.ceil(failure.lockedSeconds / 60));
      return NextResponse.json(
        {
          error: `Incorrect PIN. Access is temporarily paused for ${mins} minutes.`,
          retryAfterSeconds: failure.lockedSeconds,
        },
        { status: 429 }
      );
    }
    return NextResponse.json(
      {
        error: `Incorrect PIN. ${failure.remainingAttempts} attempt${failure.remainingAttempts === 1 ? '' : 's'} remaining.`,
      },
      { status: 401 }
    );
  }

  clearPinFailures(ip);
  const session = createAdminSessionToken();
  return NextResponse.json({
    authenticated: true,
    token: session.token,
    expiresAt: session.expiresAt,
  });
}

export async function DELETE() {
  return NextResponse.json({ authenticated: false });
}
