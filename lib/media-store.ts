'use client';

import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  deleteObject,
  getBlob,
  getDownloadURL,
  listAll,
  ref,
  uploadBytes,
  type StorageReference,
} from 'firebase/storage';
import {
  AUTHORISED_ADMIN_EMAILS,
  OperationType,
  db,
  handleFirestoreError,
  storage,
} from '@/lib/firebase';
import {
  LEGACY_GALLERY_SEEDS,
  PREDEFINED_TAGS,
  buildTagDocId,
  isGenderEligibleOccasion,
  normaliseTagKey,
  slugifyTag,
  type GalleryCakeImage,
  type GalleryCakeRecord,
  type GalleryTagRecord,
  type MediaGender,
  type MediaOccasion,
  type MediaTiers,
  type TagGroupId,
} from '@/lib/media-taxonomy';

export interface StorageImageItem {
  name: string;
  fullPath: string;
  url: string;
  folder: string;
}

export interface AdminUserRecord {
  uid: string;
  email: string;
  role: 'admin';
  createdBy: string;
}

export interface SaveCakePayload {
  id?: string;
  title: string;
  alt: string;
  occasion: MediaOccasion;
  tiers: MediaTiers;
  gender: '' | MediaGender;
  tags: string[];
  images: GalleryCakeImage[];
  coverImageUrl: string;
  published: boolean;
  displayOrder?: number;
}

function generateSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now()}-${rand}`;
}

function sortCakes(cakes: GalleryCakeRecord[]): GalleryCakeRecord[] {
  return [...cakes].sort((a, b) => {
    const orderDiff = (a.displayOrder ?? 1000) - (b.displayOrder ?? 1000);
    if (orderDiff !== 0) return orderDiff;
    return a.title.localeCompare(b.title);
  });
}

function mapCakeDoc(id: string, data: Record<string, unknown>): GalleryCakeRecord {
  const rawImages = Array.isArray(data.images) ? (data.images as GalleryCakeImage[]) : [];
  const images = rawImages
    .filter((img) => img && typeof img.url === 'string' && img.url.trim().length > 0)
    .map((img) => ({
      url: String(img.url),
      storagePath: typeof img.storagePath === 'string' ? img.storagePath : '',
      title: typeof img.title === 'string' ? img.title : '',
      alt: typeof img.alt === 'string' ? img.alt : String(data.alt ?? ''),
    }));

  const coverImageUrl =
    typeof data.coverImageUrl === 'string' && data.coverImageUrl.trim()
      ? data.coverImageUrl
      : images[0]?.url || '';

  return {
    id,
    title: String(data.title ?? ''),
    alt: String(data.alt ?? ''),
    occasion: (data.occasion as MediaOccasion) || 'Other',
    tiers: (data.tiers as MediaTiers) || '1',
    gender: (data.gender as '' | MediaGender) || '',
    tags: Array.isArray(data.tags)
      ? data.tags.filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
      : [],
    images,
    coverImageUrl,
    published: Boolean(data.published),
    source: data.source === 'legacy' ? 'legacy' : 'dashboard',
    displayOrder: typeof data.displayOrder === 'number' ? data.displayOrder : 1000,
    createdBy: String(data.createdBy ?? ''),
    createdAt: data.createdAt,
    updatedAt: data.updatedAt,
  };
}

function mapTagDoc(id: string, data: Record<string, unknown>): GalleryTagRecord {
  return {
    id,
    name: String(data.name ?? ''),
    slug: String(data.slug ?? slugifyTag(String(data.name ?? ''))),
    group: (data.group as TagGroupId) || 'birthday-themes',
    isPredefined: Boolean(data.isPredefined),
    visible: data.visible !== false,
    createdBy: String(data.createdBy ?? ''),
    createdAt: data.createdAt,
    updatedAt: data.updatedAt,
  };
}

export async function verifyFirebaseAdmin(user: User | null): Promise<{
  authorised: boolean;
  isPrimary: boolean;
}> {
  if (!user || !user.emailVerified || !user.email) {
    return { authorised: false, isPrimary: false };
  }
  const lowerEmail = user.email.toLowerCase();
  if ((AUTHORISED_ADMIN_EMAILS as readonly string[]).includes(lowerEmail)) {
    return { authorised: true, isPrimary: true };
  }
  try {
    const snap = await getDoc(doc(db, 'admins', user.uid));
    return { authorised: snap.exists(), isPrimary: false };
  } catch {
    return { authorised: false, isPrimary: false };
  }
}

function isPrivateDraftImage(img: GalleryCakeImage): boolean {
  const path = (img.storagePath || '').trim().toLowerCase();
  const url = (img.url || '').trim().toLowerCase();
  return (
    path.startsWith('gallery/drafts/') ||
    url.includes('/gallery%2fdrafts%2f') ||
    url.includes('/gallery/drafts/')
  );
}

export async function fetchPublishedCakes(): Promise<GalleryCakeRecord[]> {
  const path = 'galleryCakes';
  try {
    const q = query(
      collection(db, path),
      where('published', '==', true),
      limit(150)
    );
    const snap = await getDocs(q);
    const cakes = snap.docs
      .map((d) => mapCakeDoc(d.id, d.data() as Record<string, unknown>))
      .map((cake) => {
        const publicImages = cake.images.filter((img) => !isPrivateDraftImage(img));
        const safeCover =
          publicImages.some((img) => img.url === cake.coverImageUrl)
            ? cake.coverImageUrl
            : publicImages[0]?.url || '';
        return {
          ...cake,
          images: publicImages,
          coverImageUrl: safeCover,
        };
      })
      .filter((cake) => cake.images.length > 0 && cake.coverImageUrl.length > 0);
    return sortCakes(cakes);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchPublicTags(): Promise<GalleryTagRecord[]> {
  const path = 'galleryTags';
  try {
    const q = query(
      collection(db, path),
      where('visible', '==', true),
      limit(250)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => mapTagDoc(d.id, d.data() as Record<string, unknown>));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAllCakesAdmin(): Promise<GalleryCakeRecord[]> {
  const path = 'galleryCakes';
  try {
    const q = query(collection(db, path), limit(250));
    const snap = await getDocs(q);
    return sortCakes(snap.docs.map((d) => mapCakeDoc(d.id, d.data() as Record<string, unknown>)));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAllTagsAdmin(): Promise<GalleryTagRecord[]> {
  const path = 'galleryTags';
  try {
    const q = query(collection(db, path), limit(250));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapTagDoc(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => a.name.localeCompare(b.name));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveCakeRecord(
  input: SaveCakePayload,
  uid: string
): Promise<string> {
  const cleanTitle = input.title.trim().slice(0, 140);
  const cleanAlt = (input.alt.trim() || `${cleanTitle} by Aryana Cakery in Leeds`).slice(0, 320);
  const cleanGender: '' | MediaGender = isGenderEligibleOccasion(input.occasion)
    ? input.gender
    : '';

  const dedupedTags: string[] = [];
  const seenTagKeys = new Set<string>();
  for (const tag of input.tags) {
    const trimmed = tag.trim().slice(0, 80);
    const key = normaliseTagKey(trimmed);
    if (trimmed && !seenTagKeys.has(key) && dedupedTags.length < 30) {
      seenTagKeys.add(key);
      dedupedTags.push(trimmed);
    }
  }

  const cleanImages: GalleryCakeImage[] = input.images
    .filter((img) => img && img.url.trim().length > 0)
    .slice(0, 12)
    .map((img) => ({
      url: img.url.trim().slice(0, 1500),
      storagePath: (img.storagePath || '').trim().slice(0, 500),
      title: (img.title?.trim() || cleanTitle).slice(0, 140),
      alt: (img.alt?.trim() || cleanAlt).slice(0, 320),
    }));

  if (cleanImages.length === 0) {
    throw new Error('Please upload or select at least one cake image.');
  }

  const coverUrl =
    cleanImages.some((img) => img.url === input.coverImageUrl)
      ? input.coverImageUrl
      : cleanImages[0].url;

  const isUpdate = Boolean(input.id);
  const cakeId = input.id || generateSafeId('cake');
  const docPath = `galleryCakes/${cakeId}`;

  try {
    if (isUpdate) {
      await updateDoc(doc(db, 'galleryCakes', cakeId), {
        title: cleanTitle,
        alt: cleanAlt,
        occasion: input.occasion,
        tiers: input.tiers,
        gender: cleanGender,
        tags: dedupedTags,
        images: cleanImages,
        coverImageUrl: coverUrl,
        published: Boolean(input.published),
        displayOrder:
          typeof input.displayOrder === 'number' && Number.isFinite(input.displayOrder)
            ? Math.max(0, Math.min(100000, Math.round(input.displayOrder)))
            : 100,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'galleryCakes', cakeId), {
        title: cleanTitle,
        alt: cleanAlt,
        occasion: input.occasion,
        tiers: input.tiers,
        gender: cleanGender,
        tags: dedupedTags,
        images: cleanImages,
        coverImageUrl: coverUrl,
        published: Boolean(input.published),
        source: 'dashboard',
        displayOrder:
          typeof input.displayOrder === 'number' && Number.isFinite(input.displayOrder)
            ? Math.max(0, Math.min(100000, Math.round(input.displayOrder)))
            : 50,
        createdBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return cakeId;
  } catch (error) {
    handleFirestoreError(error, isUpdate ? OperationType.UPDATE : OperationType.CREATE, docPath);
  }
}

export async function toggleCakePublished(
  cake: GalleryCakeRecord,
  published: boolean,
  pinToken: string,
  allCakes: GalleryCakeRecord[] = []
): Promise<void> {
  const docPath = `galleryCakes/${cake.id}`;
  const otherPaths = new Set<string>();
  for (const other of allCakes) {
    if (other.id === cake.id) continue;
    for (const img of other.images) {
      if (img.storagePath) otherPaths.add(img.storagePath);
    }
  }

  const synced = await syncCakeImagesVisibility({
    images: cake.images,
    coverImageUrl: cake.coverImageUrl,
    targetPublished: published,
    pinToken,
    sharedPathsInOtherCakes: otherPaths,
  });

  try {
    await updateDoc(doc(db, 'galleryCakes', cake.id), {
      published,
      images: synced.images,
      coverImageUrl: synced.coverImageUrl,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, docPath);
  }

  await synced.cleanupOldPaths();
}

export async function deleteCakeRecord(cakeId: string): Promise<void> {
  const docPath = `galleryCakes/${cakeId}`;
  try {
    await deleteDoc(doc(db, 'galleryCakes', cakeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}

export async function createTagRecord(
  name: string,
  group: TagGroupId,
  uid: string,
  isPredefined = false
): Promise<GalleryTagRecord> {
  const cleanName = name.trim().slice(0, 80);
  const slug = slugifyTag(cleanName);
  const tagId = buildTagDocId(group, cleanName);
  const docPath = `galleryTags/${tagId}`;

  try {
    await setDoc(doc(db, 'galleryTags', tagId), {
      name: cleanName,
      slug,
      group,
      isPredefined,
      visible: true,
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return {
      id: tagId,
      name: cleanName,
      slug,
      group,
      isPredefined,
      visible: true,
      createdBy: uid,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, docPath);
  }
}

export async function updateTagRecord(
  tagId: string,
  newName: string,
  newGroup: TagGroupId,
  affectedCakes?: { id: string; oldName: string; tags: string[] }[]
): Promise<void> {
  const cleanName = newName.trim().slice(0, 80);
  const slug = slugifyTag(cleanName);
  const docPath = `galleryTags/${tagId}`;
  try {
    await updateDoc(doc(db, 'galleryTags', tagId), {
      name: cleanName,
      slug,
      group: newGroup,
      updatedAt: serverTimestamp(),
    });

    if (affectedCakes && affectedCakes.length > 0) {
      const batch = writeBatch(db);
      for (const cake of affectedCakes) {
        const updatedTags = Array.from(
          new Set(
            cake.tags.map((t) =>
              normaliseTagKey(t) === normaliseTagKey(cake.oldName) ? cleanName : t
            )
          )
        ).slice(0, 30);
        batch.update(doc(db, 'galleryCakes', cake.id), {
          tags: updatedTags,
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, docPath);
  }
}

export async function deleteTagRecord(tagId: string): Promise<void> {
  const docPath = `galleryTags/${tagId}`;
  try {
    await deleteDoc(doc(db, 'galleryTags', tagId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}

export async function importLegacyCakesAndPredefinedTags(
  uid: string,
  existingCakeIds: Set<string>,
  existingTagIds: Set<string>
): Promise<{ importedCakes: number; importedTags: number }> {
  let importedCakes = 0;
  let importedTags = 0;

  try {
    const batch = writeBatch(db);

    for (const seed of LEGACY_GALLERY_SEEDS) {
      if (existingCakeIds.has(seed.id)) continue;
      batch.set(doc(db, 'galleryCakes', seed.id), {
        title: seed.title,
        alt: seed.alt,
        occasion: seed.occasion,
        tiers: seed.tiers,
        gender: seed.gender,
        tags: seed.tags,
        images: [{ url: seed.coverImageUrl, storagePath: '', title: seed.title, alt: seed.alt }],
        coverImageUrl: seed.coverImageUrl,
        published: true,
        source: 'legacy',
        displayOrder: seed.displayOrder,
        createdBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      importedCakes += 1;
    }

    for (const tag of PREDEFINED_TAGS) {
      const tagId = buildTagDocId(tag.group, tag.name);
      if (existingTagIds.has(tagId)) continue;
      batch.set(doc(db, 'galleryTags', tagId), {
        name: tag.name,
        slug: slugifyTag(tag.name),
        group: tag.group,
        isPredefined: true,
        visible: true,
        createdBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      importedTags += 1;
    }

    if (importedCakes > 0 || importedTags > 0) {
      await batch.commit();
    }

    return { importedCakes, importedTags };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'galleryCakes');
  }
}

export async function fetchAuthorisedAdmins(): Promise<AdminUserRecord[]> {
  const path = 'admins';
  try {
    const snap = await getDocs(query(collection(db, path), limit(50)));
    return snap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      return {
        uid: d.id,
        email: String(data.email ?? ''),
        role: 'admin',
        createdBy: String(data.createdBy ?? ''),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function addAuthorisedAdmin(
  targetUid: string,
  email: string,
  currentUid: string
): Promise<void> {
  const cleanUid = targetUid.trim();
  const cleanEmail = email.trim().toLowerCase();
  const docPath = `admins/${cleanUid}`;
  try {
    await setDoc(doc(db, 'admins', cleanUid), {
      email: cleanEmail,
      role: 'admin',
      createdBy: currentUid,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, docPath);
  }
}

export async function removeAuthorisedAdmin(targetUid: string): Promise<void> {
  const docPath = `admins/${targetUid}`;
  try {
    await deleteDoc(doc(db, 'admins', targetUid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}

// ---------------------------------------------------------
// Firebase Storage Upload & Browsing Helpers
// ---------------------------------------------------------

function isImageFilename(name: string): boolean {
  return /\.(jpe?g|png|webp|gif|avif)$/i.test(name);
}

export async function optimiseImageFile(
  file: File,
  maxDimension = 1600,
  quality = 0.86
): Promise<{ blob: Blob; mimeType: string; ext: string; previewDataUrl: string }> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      const scale = Math.min(1, maxDimension / Math.max(img.width, img.height));
      const width = Math.max(1, Math.round(img.width * scale));
      const height = Math.max(1, Math.round(img.height * scale));

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Could not prepare image for upload.'));
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);

      // Smaller canvas for fast Gemini AI analysis payload
      const aiScale = Math.min(1, 880 / Math.max(img.width, img.height));
      const aiCanvas = document.createElement('canvas');
      aiCanvas.width = Math.max(1, Math.round(img.width * aiScale));
      aiCanvas.height = Math.max(1, Math.round(img.height * aiScale));
      const aiCtx = aiCanvas.getContext('2d');
      aiCtx?.drawImage(img, 0, 0, aiCanvas.width, aiCanvas.height);
      const previewDataUrl = aiCanvas.toDataURL('image/jpeg', 0.8);

      canvas.toBlob(
        (blob) => {
          if (blob) {
            resolve({
              blob,
              mimeType: 'image/webp',
              ext: 'webp',
              previewDataUrl,
            });
            return;
          }
          canvas.toBlob(
            (jpgBlob) => {
              if (!jpgBlob) {
                reject(new Error('Could not encode image.'));
                return;
              }
              resolve({
                blob: jpgBlob,
                mimeType: 'image/jpeg',
                ext: 'jpg',
                previewDataUrl,
              });
            },
            'image/jpeg',
            0.88
          );
        },
        'image/webp',
        quality
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error(`Could not read "${file.name}". Please choose a valid image file.`));
    };
    img.src = objectUrl;
  });
}

export const GALLERY_DRAFTS_PREFIX = 'gallery/drafts/';
export const GALLERY_PUBLISHED_PREFIX = 'gallery/published/';

export function isManagedGalleryPath(storagePath: string): boolean {
  return (
    storagePath.startsWith(GALLERY_DRAFTS_PREFIX) ||
    storagePath.startsWith(GALLERY_PUBLISHED_PREFIX)
  );
}

function guessContentTypeFromPath(storagePath: string): string {
  const lower = storagePath.toLowerCase();
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.gif')) return 'image/gif';
  if (lower.endsWith('.avif')) return 'image/avif';
  return 'image/webp';
}

export async function uploadCakeImageToStorage(
  file: File,
  folder: 'drafts' | 'published' = 'drafts'
): Promise<{
  image: GalleryCakeImage;
  aiDataUrl: string;
  blob: Blob;
  mimeType: string;
}> {
  const { blob, mimeType, ext, previewDataUrl } = await optimiseImageFile(file);
  const baseName = file.name.replace(/\.[^.]+$/, '');
  const safeBase = slugifyTag(baseName).slice(0, 40);
  const uniqueSuffix = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const prefix = folder === 'published' ? GALLERY_PUBLISHED_PREFIX : GALLERY_DRAFTS_PREFIX;
  const storagePath = `${prefix}${safeBase}-${uniqueSuffix}.${ext}`;
  const storageRef = ref(storage, storagePath);

  await uploadBytes(storageRef, blob, {
    contentType: mimeType,
    cacheControl:
      folder === 'published'
        ? 'public, max-age=31536000, immutable'
        : 'private, max-age=0, no-store',
  });

  const url = await getDownloadURL(storageRef);

  return {
    image: {
      url,
      storagePath,
      alt: '',
    },
    aiDataUrl: previewDataUrl,
    blob,
    mimeType,
  };
}

async function fetchManagedImageBlob(
  storagePath: string,
  downloadUrl: string,
  pinToken: string,
  localBlobMap?: Map<string, { blob: Blob; mimeType: string }>
): Promise<{ blob: Blob; contentType: string }> {
  const cached = localBlobMap?.get(storagePath);
  if (cached) {
    return { blob: cached.blob, contentType: cached.mimeType };
  }

  try {
    const blob = await getBlob(ref(storage, storagePath));
    return {
      blob,
      contentType: blob.type || guessContentTypeFromPath(storagePath),
    };
  } catch {
    // Fallback to authenticated server-side proxy if bucket CORS blocks direct browser GET
    const response = await fetch('/api/admin/storage-proxy', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${pinToken}`,
      },
      body: JSON.stringify({ url: downloadUrl }),
    });

    if (!response.ok) {
      let message = `Could not move gallery image (${response.status}).`;
      try {
        const data = (await response.json()) as { error?: string };
        if (data?.error) message = data.error;
      } catch {
        // Ignore JSON parse error
      }
      throw new Error(message);
    }

    const blob = await response.blob();
    return {
      blob,
      contentType:
        response.headers.get('content-type') ||
        blob.type ||
        guessContentTypeFromPath(storagePath),
    };
  }
}

export async function syncCakeImagesVisibility(params: {
  images: GalleryCakeImage[];
  coverImageUrl: string;
  targetPublished: boolean;
  pinToken: string;
  sharedPathsInOtherCakes?: Set<string>;
  localBlobMap?: Map<string, { blob: Blob; mimeType: string }>;
}): Promise<{
  images: GalleryCakeImage[];
  coverImageUrl: string;
  movedCount: number;
  cleanupOldPaths: () => Promise<void>;
}> {
  const {
    images,
    coverImageUrl,
    targetPublished,
    pinToken,
    sharedPathsInOtherCakes,
    localBlobMap,
  } = params;

  const targetPrefix = targetPublished ? GALLERY_PUBLISHED_PREFIX : GALLERY_DRAFTS_PREFIX;
  const sourcePrefix = targetPublished ? GALLERY_DRAFTS_PREFIX : GALLERY_PUBLISHED_PREFIX;

  const updatedImages: GalleryCakeImage[] = [];
  const oldPathsToDelete: string[] = [];
  let nextCoverUrl = coverImageUrl;
  let movedCount = 0;

  for (const img of images) {
    const currentPath = (img.storagePath || '').trim();

    // Only move images managed inside /gallery/drafts/ or /gallery/published/.
    // Existing website images (/images/*) and any pre-existing Storage files elsewhere are never modified or deleted.
    if (!currentPath || !currentPath.startsWith(sourcePrefix)) {
      updatedImages.push(img);
      continue;
    }

    const fileName = currentPath.slice(sourcePrefix.length);
    if (!fileName) {
      updatedImages.push(img);
      continue;
    }

    const destinationPath = `${targetPrefix}${fileName}`;
    const { blob, contentType } = await fetchManagedImageBlob(
      currentPath,
      img.url,
      pinToken,
      localBlobMap
    );

    const destRef = ref(storage, destinationPath);
    await uploadBytes(destRef, blob, {
      contentType,
      cacheControl: targetPublished
        ? 'public, max-age=31536000, immutable'
        : 'private, max-age=0, no-store',
    });

    const newUrl = await getDownloadURL(destRef);
    updatedImages.push({
      url: newUrl,
      storagePath: destinationPath,
      ...(typeof img.title === 'string' ? { title: img.title } : {}),
      alt: img.alt,
    });

    if (img.url === coverImageUrl) {
      nextCoverUrl = newUrl;
    }

    if (!sharedPathsInOtherCakes?.has(currentPath)) {
      oldPathsToDelete.push(currentPath);
    }
    movedCount += 1;
  }

  const cleanupOldPaths = async () => {
    for (const oldPath of oldPathsToDelete) {
      if (!isManagedGalleryPath(oldPath)) continue;
      try {
        await deleteObject(ref(storage, oldPath));
      } catch {
        // Best-effort cleanup of old managed subfolder copy; never block save flow
      }
    }
  };

  return {
    images: updatedImages,
    coverImageUrl: nextCoverUrl,
    movedCount,
    cleanupOldPaths,
  };
}

async function collectImagesFromPrefix(
  prefixRef: StorageReference,
  depth: number,
  results: StorageImageItem[],
  maxItems: number
): Promise<void> {
  if (results.length >= maxItems || depth > 2) return;
  const listed = await listAll(prefixRef);

  const imageRefs = listed.items.filter((item) => isImageFilename(item.name));
  const resolvedBatch = await Promise.all(
    imageRefs.slice(0, maxItems - results.length).map(async (itemRef) => {
      try {
        const url = await getDownloadURL(itemRef);
        const parts = itemRef.fullPath.split('/');
        const folder = parts.length > 1 ? parts.slice(0, -1).join('/') : 'root';
        return {
          name: itemRef.name,
          fullPath: itemRef.fullPath,
          url,
          folder,
        } as StorageImageItem;
      } catch {
        return null;
      }
    })
  );

  for (const item of resolvedBatch) {
    if (item) results.push(item);
  }

  for (const folderRef of listed.prefixes) {
    if (results.length >= maxItems) break;
    // Skip videos folder to avoid touching hero video assets
    if (folderRef.name.toLowerCase() === 'videos') continue;
    await collectImagesFromPrefix(folderRef, depth + 1, results, maxItems);
  }
}

export async function browseFirebaseStorageImages(): Promise<StorageImageItem[]> {
  const results: StorageImageItem[] = [];

  // Browse managed /gallery/published and /gallery/drafts folders first
  for (const prefix of ['gallery/published', 'gallery/drafts']) {
    try {
      await collectImagesFromPrefix(ref(storage, prefix), 0, results, 80);
    } catch {
      // Folder may not exist yet before first upload
    }
  }

  // Also browse other read-only image folders in the bucket (excluding videos)
  try {
    const rootList = await listAll(ref(storage, ''));
    const existingPaths = new Set(results.map((r) => r.fullPath));
    for (const itemRef of rootList.items) {
      if (results.length >= 100) break;
      if (!isImageFilename(itemRef.name) || existingPaths.has(itemRef.fullPath)) continue;
      try {
        const url = await getDownloadURL(itemRef);
        results.push({
          name: itemRef.name,
          fullPath: itemRef.fullPath,
          url,
          folder: 'root',
        });
      } catch {
        // Ignore inaccessible item
      }
    }
    for (const folderRef of rootList.prefixes) {
      if (results.length >= 100) break;
      const lower = folderRef.name.toLowerCase();
      if (lower === 'gallery' || lower === 'videos') continue;
      await collectImagesFromPrefix(folderRef, 1, results, 100);
    }
  } catch (err) {
    if (results.length === 0) {
      throw err;
    }
  }

  return results;
}
