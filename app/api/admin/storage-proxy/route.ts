import { NextResponse, type NextRequest } from 'next/server';
import firebaseConfig from '@/firebase-applet-config.json';
import { extractBearerToken, verifyAdminSessionToken } from '@/lib/admin-session';

const MAX_PROXY_BYTES = 12 * 1024 * 1024;
const ALLOWED_IMAGE_MIME = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/avif',
]);

function isAllowedGalleryStorageUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    if (parsed.hostname !== 'firebasestorage.googleapis.com') return false;
    const expectedPrefix = `/v0/b/${firebaseConfig.storageBucket}/o/`;
    if (!parsed.pathname.startsWith(expectedPrefix)) return false;

    const encodedObjectPath = parsed.pathname.slice(expectedPrefix.length);
    const decodedObjectPath = decodeURIComponent(encodedObjectPath);
    // Strictly restrict proxy reads to managed gallery subfolders only
    return (
      decodedObjectPath.startsWith('gallery/drafts/') ||
      decodedObjectPath.startsWith('gallery/published/')
    );
  } catch {
    return false;
  }
}

export async function POST(request: NextRequest) {
  const token = extractBearerToken(request);
  if (!token || !verifyAdminSessionToken(token)) {
    return NextResponse.json(
      { error: 'Admin session is required.' },
      { status: 401 }
    );
  }

  let body: { url?: unknown };
  try {
    body = (await request.json()) as { url?: unknown };
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }

  if (typeof body.url !== 'string' || !isAllowedGalleryStorageUrl(body.url)) {
    return NextResponse.json(
      { error: 'Only managed gallery draft/published Storage URLs are permitted.' },
      { status: 400 }
    );
  }

  try {
    const upstream = await fetch(body.url, {
      signal: AbortSignal.timeout(15_000),
    });

    if (!upstream.ok) {
      return NextResponse.json(
        { error: `Could not read gallery image (HTTP ${upstream.status}).` },
        { status: 502 }
      );
    }

    const contentType = (upstream.headers.get('content-type') || 'image/webp')
      .split(';')[0]
      .trim()
      .toLowerCase();

    if (!ALLOWED_IMAGE_MIME.has(contentType)) {
      return NextResponse.json(
        { error: 'Unsupported image content type.' },
        { status: 415 }
      );
    }

    const buffer = Buffer.from(await upstream.arrayBuffer());
    if (buffer.byteLength === 0 || buffer.byteLength > MAX_PROXY_BYTES) {
      return NextResponse.json(
        { error: 'Image file size is outside permitted limits.' },
        { status: 413 }
      );
    }

    return new NextResponse(buffer, {
      status: 200,
      headers: {
        'Content-Type': contentType,
        'Cache-Control': 'no-store',
      },
    });
  } catch {
    return NextResponse.json(
      { error: 'Failed to retrieve gallery image for folder transition.' },
      { status: 502 }
    );
  }
}
