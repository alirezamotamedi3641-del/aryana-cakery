import fs from 'node:fs/promises';
import path from 'node:path';
import { GoogleGenAI, Type } from '@google/genai';
import { NextResponse, type NextRequest } from 'next/server';
import firebaseConfig from '@/firebase-applet-config.json';
import { extractBearerToken, verifyAdminSessionToken } from '@/lib/admin-session';
import {
  MEDIA_GENDERS,
  MEDIA_OCCASIONS,
  MEDIA_TIERS,
  PREDEFINED_TAGS,
  TAG_GROUPS,
  isGenderEligibleOccasion,
  type AiCakeSuggestion,
  type MediaGender,
  type MediaOccasion,
  type MediaTiers,
  type TagGroupId,
} from '@/lib/media-taxonomy';

const MAX_IMAGES_PER_ANALYSIS = 6;
const MAX_REMOTE_IMAGE_BYTES = 8 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/avif',
]);

type IncomingImageInput = {
  data?: string;
  mimeType?: string;
  url?: string;
};

const VALID_GROUP_IDS = new Set<string>(TAG_GROUPS.map((g) => g.id));
const VALID_OCCASIONS = new Set<string>(MEDIA_OCCASIONS);
const VALID_TIERS = new Set<string>(MEDIA_TIERS);
const VALID_GENDERS = new Set<string>(MEDIA_GENDERS);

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

async function resolveImageToInlinePart(
  input: IncomingImageInput
): Promise<{ inlineData: { mimeType: string; data: string } } | null> {
  // 1. Direct base64 upload from browser
  if (typeof input.data === 'string' && input.data.length > 0 && typeof input.mimeType === 'string') {
    const cleanMime = input.mimeType.toLowerCase().trim();
    if (!ALLOWED_MIME_TYPES.has(cleanMime)) return null;
    // Strip data URL prefix if present
    const base64 = input.data.includes(',') ? input.data.split(',')[1] : input.data;
    if (!base64 || base64.length > 10 * 1024 * 1024) return null;
    return {
      inlineData: {
        mimeType: cleanMime,
        data: base64,
      },
    };
  }

  // 2. Local existing /images/... file (for the 11 imported legacy cakes)
  if (typeof input.url === 'string' && input.url.startsWith('/images/')) {
    const publicImagesDir = path.resolve(process.cwd(), 'public', 'images');
    const relativeName = input.url.slice('/images/'.length);
    const resolved = path.resolve(publicImagesDir, relativeName);
    if (!resolved.startsWith(publicImagesDir + path.sep)) {
      return null;
    }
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

  // 3. Strictly allowlisted Firebase Storage URL for this project's bucket only
  if (typeof input.url === 'string' && isAllowedFirebaseStorageUrl(input.url)) {
    const res = await fetch(input.url, { redirect: 'error' });
    if (!res.ok) return null;
    const contentType = (res.headers.get('content-type') || 'image/jpeg').split(';')[0].trim().toLowerCase();
    if (!ALLOWED_MIME_TYPES.has(contentType)) return null;
    const arrayBuf = await res.arrayBuffer();
    if (arrayBuf.byteLength === 0 || arrayBuf.byteLength > MAX_REMOTE_IMAGE_BYTES) return null;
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

  let body: { images?: unknown; availableTags?: unknown };
  try {
    body = (await request.json()) as { images?: unknown; availableTags?: unknown };
  } catch {
    return NextResponse.json({ error: 'Invalid request payload.' }, { status: 400 });
  }

  if (!Array.isArray(body.images) || body.images.length === 0) {
    return NextResponse.json({ error: 'Please provide at least one cake image to analyse.' }, { status: 400 });
  }

  const rawImages = body.images.slice(0, MAX_IMAGES_PER_ANALYSIS) as IncomingImageInput[];
  const resolvedParts: { inlineData: { mimeType: string; data: string } }[] = [];

  for (const img of rawImages) {
    try {
      const part = await resolveImageToInlinePart(img);
      if (part) resolvedParts.push(part);
    } catch {
      // Skip unreadable individual image
    }
  }

  if (resolvedParts.length === 0) {
    return NextResponse.json(
      { error: 'Could not read the selected image(s) for AI analysis. Please upload a JPEG, PNG or WebP photo.' },
      { status: 400 }
    );
  }

  const availableTagList: { name: string; group: string }[] = Array.isArray(body.availableTags)
    ? body.availableTags
        .filter(
          (t): t is { name: string; group: string } =>
            Boolean(t) &&
            typeof (t as { name?: unknown }).name === 'string' &&
            typeof (t as { group?: unknown }).group === 'string'
        )
        .slice(0, 150)
    : PREDEFINED_TAGS;

  const groupedCatalogText = TAG_GROUPS.map((group) => {
    const names = availableTagList
      .filter((t) => t.group === group.id)
      .map((t) => t.name);
    return `- ${group.id} (${group.label}): ${names.join(', ')}`;
  }).join('\n');

  const systemInstruction = `You are a bespoke cake photography analyst for Aryana Cakery, an artisan cake studio in Leeds, UK.
Always write in natural British English (e.g. colour, personalised, celebration, flavour).
All provided photos show DIFFERENT ANGLES of ONE single cake. Analyse them together holistically so your classification is completely consistent.

STRICT CONSERVATISM RULES:
1. Never guess uncertain classifications. Leave a field as an empty string "" or omit uncertain tags rather than guessing.
2. Cultural & Country-Inspired tags and Cultural Celebrations & Festivals tags MUST ONLY be selected when there is unmistakable, explicit visual evidence on the cake (e.g. a country flag, Eid Mubarak wording, Nowruz Haft-Sin symbols, Yalda pomegranate/watermelon motif, Diwali diya, Christmas tree/Santa, etc.).
3. Gender ("Boy", "Girl", "Unisex") ONLY applies when occasion is "Birthday" or "Baby Shower". For all other occasions, return "". Even for Birthday or Baby Shower, leave gender as "" unless the visual styling or inscription clearly signals it.
4. Number of tiers must be one of "1", "2", "3", "4", "5+", or "" if you cannot clearly count the stacked tiers.
5. Prefer existing tags from the provided catalogue verbatim. Only suggest 0–3 genuinely useful custom tags if a prominent visual theme is not already covered.
6. Write an SEO-friendly British English main cake title (approximately 40–60 characters) and descriptive accessibility alt text (approximately 80–125 characters), naturally incorporating relevant keywords like "Birthday Cake", "Wedding Cake", "Custom Cake" or "Leeds" where appropriate without keyword stuffing.
7. For imageSeo, return ONE entry per provided photo in exact order (0..N-1), giving each photo its own UNIQUE British English title (~40–60 chars) and UNIQUE descriptive alt text (~80–125 chars) describing that specific photo's angle or visible details. Never invent unseen details.`;

  const userPrompt = `Analyse these ${resolvedParts.length} photo(s) of a single Aryana Cakery cake together and suggest metadata.

Allowed Occasions: ${MEDIA_OCCASIONS.join(', ')}
Allowed Tiers: ${MEDIA_TIERS.join(', ')}
Allowed Gender (Birthday or Baby Shower only): ${MEDIA_GENDERS.join(', ')}

Available Tag Catalogue (use exact tag names when matching):
${groupedCatalogText}`;

  try {
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: {
        parts: [...resolvedParts, { text: userPrompt }],
      },
      config: {
        systemInstruction,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            occasion: {
              type: Type.STRING,
              description:
                'One of Birthday, Wedding, Anniversary, Baby Shower, Corporate, Other, or empty string if uncertain.',
            },
            tiers: {
              type: Type.STRING,
              description: 'One of 1, 2, 3, 4, 5+, or empty string if uncertain.',
            },
            gender: {
              type: Type.STRING,
              description:
                'One of Boy, Girl, Unisex ONLY when occasion is Birthday or Baby Shower and visually clear; otherwise empty string.',
            },
            tags: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: 'Exact names of clearly matching tags from the available tag catalogue.',
            },
            customTags: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  name: { type: Type.STRING },
                  group: {
                    type: Type.STRING,
                    description:
                      'One of birthday-themes, characters-entertainment, sports-hobbies, cultural-country, cultural-festivals, age-groups.',
                  },
                },
              },
              description: '0 to 3 optional new custom tags if not already in the catalogue.',
            },
            title: {
              type: Type.STRING,
              description: 'SEO-friendly British English main title for the cake (~40–60 characters).',
            },
            alt: {
              type: Type.STRING,
              description: 'Descriptive British English alt text for the cover photo (~80–125 characters).',
            },
            imageSeo: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  title: {
                    type: Type.STRING,
                    description: 'Unique SEO-friendly title (~40–60 characters) for this specific photo.',
                  },
                  alt: {
                    type: Type.STRING,
                    description: 'Unique descriptive alt text (~80–125 characters) for this specific photo.',
                  },
                },
                required: ['title', 'alt'],
              },
              description: 'One unique title and alt text per provided photo in exact order.',
            },
            summary: {
              type: Type.STRING,
              description: 'One short sentence explaining what was observed across the photos.',
            },
          },
        },
      },
    });

    const rawText = (response.text ?? '{}').trim();
    const parsed = JSON.parse(rawText) as Partial<{
      occasion: string;
      tiers: string;
      gender: string;
      tags: string[];
      customTags: { name?: string; group?: string }[];
      title: string;
      alt: string;
      imageSeo: { title?: string; alt?: string }[];
      summary: string;
    }>;

    const occasion: '' | MediaOccasion =
      typeof parsed.occasion === 'string' && VALID_OCCASIONS.has(parsed.occasion)
        ? (parsed.occasion as MediaOccasion)
        : '';

    const tiers: '' | MediaTiers =
      typeof parsed.tiers === 'string' && VALID_TIERS.has(parsed.tiers)
        ? (parsed.tiers as MediaTiers)
        : '';

    const gender: '' | MediaGender =
      isGenderEligibleOccasion(occasion) &&
      typeof parsed.gender === 'string' &&
      VALID_GENDERS.has(parsed.gender)
        ? (parsed.gender as MediaGender)
        : '';

    const availableByLower = new Map<string, string>();
    for (const t of availableTagList) {
      availableByLower.set(t.name.trim().toLowerCase(), t.name.trim());
    }

    const matchedTagsSet = new Set<string>();
    if (Array.isArray(parsed.tags)) {
      for (const rawTag of parsed.tags) {
        if (typeof rawTag !== 'string') continue;
        const canonical = availableByLower.get(rawTag.trim().toLowerCase());
        if (canonical) matchedTagsSet.add(canonical);
      }
    }

    const customTags: { name: string; group: TagGroupId }[] = [];
    const seenCustom = new Set<string>();
    if (Array.isArray(parsed.customTags)) {
      for (const item of parsed.customTags.slice(0, 4)) {
        const name = typeof item?.name === 'string' ? item.name.trim().slice(0, 60) : '';
        const group =
          typeof item?.group === 'string' && VALID_GROUP_IDS.has(item.group)
            ? (item.group as TagGroupId)
            : 'birthday-themes';
        const lower = name.toLowerCase();
        if (name && !availableByLower.has(lower) && !seenCustom.has(lower)) {
          seenCustom.add(lower);
          customTags.push({ name, group });
        }
      }
    }

    const imageSeo = Array.isArray(parsed.imageSeo)
      ? parsed.imageSeo.slice(0, resolvedParts.length).map((entry) => ({
          title: typeof entry?.title === 'string' ? entry.title.trim().slice(0, 140) : '',
          alt: typeof entry?.alt === 'string' ? entry.alt.trim().slice(0, 320) : '',
        }))
      : undefined;

    const suggestion: AiCakeSuggestion = {
      occasion,
      tiers,
      gender,
      tags: Array.from(matchedTagsSet).slice(0, 15),
      customTags,
      title: typeof parsed.title === 'string' ? parsed.title.trim().slice(0, 140) : '',
      alt: typeof parsed.alt === 'string' ? parsed.alt.trim().slice(0, 320) : '',
      imageSeo,
      summary: typeof parsed.summary === 'string' ? parsed.summary.trim().slice(0, 260) : '',
    };

    return NextResponse.json({ suggestion });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Gemini AI analysis failed.';
    return NextResponse.json(
      { error: `Could not complete AI analysis: ${message}` },
      { status: 502 }
    );
  }
}
