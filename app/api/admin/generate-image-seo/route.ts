import fs from 'node:fs/promises';
import path from 'node:path';
import { GoogleGenAI, Type } from '@google/genai';
import { NextResponse, type NextRequest } from 'next/server';
import firebaseConfig from '@/firebase-applet-config.json';
import { extractBearerToken, verifyAdminSessionToken } from '@/lib/admin-session';
import type { AiImageSeoSuggestion } from '@/lib/media-taxonomy';

const MAX_TOTAL_IMAGES = 12;
const BATCH_SIZE = 6;
const MAX_REMOTE_IMAGE_BYTES = 8 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/avif',
]);

type IncomingSeoImage = {
  data?: string;
  mimeType?: string;
  url?: string;
  isCover?: boolean;
  angleNumber?: number;
};

type SeoContext = {
  occasion?: string;
  tiers?: string;
  gender?: string;
  tags?: string[];
  existingTitles?: string[];
};

function isAllowedFirebaseStorageUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    if (parsed.hostname !== 'firebasestorage.googleapis.com') return false;
    const expectedPrefix = `/v0/b/${firebaseConfig.storageBucket}/o/`;
    return parsed.pathname.startsWith(expectedPrefix);
  } catch {
    return false;
  }
}

async function resolveImagePart(
  input: IncomingSeoImage
): Promise<{ inlineData: { mimeType: string; data: string } } | null> {
  if (
    typeof input.data === 'string' &&
    input.data.length > 0 &&
    typeof input.mimeType === 'string'
  ) {
    const cleanMime = input.mimeType.toLowerCase().trim();
    if (!ALLOWED_MIME_TYPES.has(cleanMime)) return null;
    const base64 = input.data.includes(',') ? input.data.split(',')[1] : input.data;
    if (!base64 || base64.length > 10 * 1024 * 1024) return null;
    return {
      inlineData: {
        mimeType: cleanMime,
        data: base64,
      },
    };
  }

  if (typeof input.url === 'string' && input.url.startsWith('/images/')) {
    const publicImagesDir = path.resolve(process.cwd(), 'public', 'images');
    const relativeName = input.url.slice('/images/'.length);
    const resolved = path.resolve(publicImagesDir, relativeName);
    if (!resolved.startsWith(publicImagesDir + path.sep)) return null;
    const ext = path.extname(resolved).toLowerCase();
    const mimeByExt: Record<string, string> = {
      '.webp': 'image/webp',
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.png': 'image/png',
    };
    const mimeType = mimeByExt[ext];
    if (!mimeType) return null;
    const buffer = await fs.readFile(resolved);
    if (buffer.byteLength > MAX_REMOTE_IMAGE_BYTES) return null;
    return {
      inlineData: {
        mimeType,
        data: buffer.toString('base64'),
      },
    };
  }

  if (typeof input.url === 'string' && isAllowedFirebaseStorageUrl(input.url)) {
    const res = await fetch(input.url, {
      redirect: 'error',
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) return null;
    const contentType = (res.headers.get('content-type') || 'image/jpeg')
      .split(';')[0]
      .trim()
      .toLowerCase();
    if (!ALLOWED_MIME_TYPES.has(contentType)) return null;
    const arrayBuf = await res.arrayBuffer();
    if (arrayBuf.byteLength === 0 || arrayBuf.byteLength > MAX_REMOTE_IMAGE_BYTES) {
      return null;
    }
    return {
      inlineData: {
        mimeType: contentType,
        data: Buffer.from(arrayBuf).toString('base64'),
      },
    };
  }

  return null;
}

export async function POST(request: NextRequest) {
  const token = extractBearerToken(request);
  const session = verifyAdminSessionToken(token);
  if (!session.valid) {
    return NextResponse.json(
      { error: 'Admin PIN session required. Please unlock the dashboard first.' },
      { status: 401 }
    );
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { error: 'Gemini API key is not configured in Settings > Secrets.' },
      { status: 503 }
    );
  }

  let body: { images?: unknown; context?: unknown };
  try {
    body = (await request.json()) as { images?: unknown; context?: unknown };
  } catch {
    return NextResponse.json({ error: 'Invalid request payload.' }, { status: 400 });
  }

  if (!Array.isArray(body.images) || body.images.length === 0) {
    return NextResponse.json(
      { error: 'Please provide at least one cake image.' },
      { status: 400 }
    );
  }

  const rawContext = (body.context && typeof body.context === 'object'
    ? body.context
    : {}) as SeoContext;

  const cleanOccasion =
    typeof rawContext.occasion === 'string' ? rawContext.occasion.trim().slice(0, 60) : '';
  const cleanTiers =
    typeof rawContext.tiers === 'string' ? rawContext.tiers.trim().slice(0, 12) : '';
  const cleanGender =
    typeof rawContext.gender === 'string' ? rawContext.gender.trim().slice(0, 20) : '';
  const cleanTags = Array.isArray(rawContext.tags)
    ? rawContext.tags
        .filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
        .map((t) => t.trim().slice(0, 80))
        .slice(0, 25)
    : [];
  const usedTitles = Array.isArray(rawContext.existingTitles)
    ? rawContext.existingTitles
        .filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
        .map((t) => t.trim().slice(0, 140))
        .slice(0, 20)
    : [];

  const incomingImages = body.images.slice(0, MAX_TOTAL_IMAGES) as IncomingSeoImage[];
  const resolvedItems: {
    originalIndex: number;
    isCover: boolean;
    angleNumber: number;
    part: { inlineData: { mimeType: string; data: string } };
  }[] = [];

  for (let i = 0; i < incomingImages.length; i += 1) {
    const item = incomingImages[i];
    try {
      const part = await resolveImagePart(item);
      if (part) {
        resolvedItems.push({
          originalIndex: i,
          isCover: Boolean(item.isCover),
          angleNumber:
            typeof item.angleNumber === 'number' && Number.isFinite(item.angleNumber)
              ? item.angleNumber
              : i + 1,
          part,
        });
      }
    } catch {
      // Skip unreadable photo
    }
  }

  if (resolvedItems.length === 0) {
    return NextResponse.json(
      { error: 'Could not read the selected image(s) for AI title and alt text generation.' },
      { status: 400 }
    );
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  const systemInstruction = `You are an SEO copywriter and accessibility specialist for Aryana Cakery, a bespoke cake studio in Leeds, UK.
Always write in natural, fluent British English (e.g. colour, personalised, flavour, tier, centre).

STRICT OUTPUT RULES FOR EVERY IMAGE:
1. SEO Image Title:
   - Target length: approximately 40 to 60 characters (never exceed 75 characters).
   - Natural, appealing, readable — never robotic or keyword-stuffed.
   - Base it strictly on visible cake details (colours, decorations, theme, shape, number of tiers) plus any confirmed occasion/category/tags provided.
   - Naturally weave in relevant terms such as "Birthday Cake", "Wedding Cake", "Custom Cake", or "Leeds" where appropriate and natural.
2. Descriptive Alt Text:
   - Target length: approximately 80 to 125 characters (never exceed 150 characters).
   - Written for screen-reader accessibility and image search: describe the visible cake design, colours, decorations, shape, tiers, and specific angle/detail shown in THAT photo.
   - Do not start with "Image of" or "Photo of".
3. Multi-Photo Uniqueness:
   - When multiple photos of one cake are provided (or existing titles are already used), generate a DISTINCT title and DISTINCT alt text for every single photo describing its specific angle, framing or visible close-up detail (e.g., front view, side piping detail, topper close-up, angled tier view, top-down detail).
   - Never repeat the same title or alt text across two photos.
4. Accuracy & No Hallucination:
   - NEVER invent flavours, fillings, names, ages, characters, cultural styles or details that are not visibly present in the photo or explicitly confirmed in the provided metadata.`;

  const results: (AiImageSeoSuggestion | null)[] = new Array(incomingImages.length).fill(null);

  try {
    for (let start = 0; start < resolvedItems.length; start += BATCH_SIZE) {
      const batch = resolvedItems.slice(start, start + BATCH_SIZE);

      const contextLines: string[] = [];
      if (cleanOccasion) contextLines.push(`Selected Occasion: ${cleanOccasion}`);
      if (cleanTiers) contextLines.push(`Selected Tiers: ${cleanTiers}`);
      if (cleanGender) contextLines.push(`Selected Gender: ${cleanGender}`);
      if (cleanTags.length > 0) contextLines.push(`Selected Tags: ${cleanTags.join(', ')}`);
      if (usedTitles.length > 0) {
        contextLines.push(
          `Existing Titles Already Used on Other Photos of This Cake (do NOT duplicate): ${usedTitles.join(' | ')}`
        );
      }

      const photoManifest = batch
        .map(
          (entry, idx) =>
            `Photo ${idx}: ${entry.isCover ? 'Cover photo' : `Angle #${entry.angleNumber}`}`
        )
        .join('\n');

      const prompt = `Generate a unique British English SEO image title (~40–60 chars) and descriptive alt text (~80–125 chars) for each of the ${batch.length} cake photo(s) below in exact order (index 0 to ${batch.length - 1}).

${contextLines.length > 0 ? `Confirmed Cake Context:\n${contextLines.join('\n')}\n\n` : ''}Photo Order:
${photoManifest}`;

      const parts: Array<
        { inlineData: { mimeType: string; data: string } } | { text: string }
      > = [];
      for (let idx = 0; idx < batch.length; idx += 1) {
        parts.push({ text: `--- Photo ${idx} ---` });
        parts.push(batch[idx].part);
      }
      parts.push({ text: prompt });

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: { parts },
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              items: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    index: {
                      type: Type.INTEGER,
                      description: 'Zero-based photo index matching the provided Photo 0..N order.',
                    },
                    title: {
                      type: Type.STRING,
                      description: 'Unique SEO-friendly British English image title (~40–60 characters).',
                    },
                    alt: {
                      type: Type.STRING,
                      description: 'Unique descriptive British English alt text (~80–125 characters).',
                    },
                  },
                  required: ['index', 'title', 'alt'],
                },
              },
            },
            required: ['items'],
          },
        },
      });

      const rawText = (response.text ?? '{}').trim();
      const parsed = JSON.parse(rawText) as {
        items?: Array<{ index?: number; title?: string; alt?: string }>;
      };

      const generatedItems = Array.isArray(parsed.items) ? parsed.items : [];
      for (let i = 0; i < batch.length; i += 1) {
        const match =
          generatedItems.find((item) => item?.index === i) || generatedItems[i];
        const cleanTitle =
          typeof match?.title === 'string' ? match.title.trim().slice(0, 140) : '';
        const cleanAlt =
          typeof match?.alt === 'string' ? match.alt.trim().slice(0, 320) : '';
        if (cleanTitle || cleanAlt) {
          results[batch[i].originalIndex] = {
            title: cleanTitle,
            alt: cleanAlt,
          };
          if (cleanTitle) usedTitles.push(cleanTitle);
        }
      }
    }

    return NextResponse.json({ items: results });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Gemini AI title and alt text generation failed.';
    return NextResponse.json(
      { error: `Could not generate image titles and alt text: ${message}` },
      { status: 502 }
    );
  }
}
