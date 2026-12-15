'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  FolderOpen,
  ImagePlus,
  LoaderCircle,
  Plus,
  RefreshCw,
  Sparkles,
  Star,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  MEDIA_GENDERS,
  MEDIA_OCCASIONS,
  MEDIA_TIERS,
  TAG_GROUPS,
  isGenderEligibleOccasion,
  normaliseTagKey,
  type AiCakeSuggestion,
  type AiImageSeoSuggestion,
  type GalleryCakeImage,
  type GalleryCakeRecord,
  type GalleryTagRecord,
  type MediaGender,
  type MediaOccasion,
  type MediaTiers,
  type TagGroupId,
} from '@/lib/media-taxonomy';
import {
  GALLERY_DRAFTS_PREFIX,
  GALLERY_PUBLISHED_PREFIX,
  browseFirebaseStorageImages,
  createTagRecord,
  saveCakeRecord,
  syncCakeImagesVisibility,
  uploadCakeImageToStorage,
  type StorageImageItem,
} from '@/lib/media-store';

interface CakeEditorFormProps {
  initialCake?: GalleryCakeRecord | null;
  allCakes?: GalleryCakeRecord[];
  tags: GalleryTagRecord[];
  adminUid: string;
  pinToken: string;
  onSaved: (savedCakeId: string, published: boolean) => Promise<void>;
  onTagsUpdated: () => Promise<void>;
  onCancel?: () => void;
  onShowStorageRulesHelp: () => void;
}

interface EditorImage extends GalleryCakeImage {
  aiDataUrl?: string;
  localBlob?: Blob;
  mimeType?: string;
  manualTitle?: boolean;
  manualAlt?: boolean;
  seoLoading?: boolean;
}

function getCharCountTone(len: number, min: number, max: number): string {
  if (len === 0) return 'text-[#967885]';
  if (len >= min && len <= max) return 'text-[#2f6848] font-semibold';
  if (len > max + 15) return 'text-[#a1243d] font-medium';
  return 'text-[#8c5a3c]';
}

export function CakeEditorForm({
  initialCake,
  allCakes = [],
  tags,
  adminUid,
  pinToken,
  onSaved,
  onTagsUpdated,
  onCancel,
  onShowStorageRulesHelp,
}: CakeEditorFormProps) {
  const [images, setImages] = useState<EditorImage[]>(() =>
    initialCake?.images?.length
      ? initialCake.images.map((img) => ({
          ...img,
          title: img.title || initialCake.title || '',
          alt: img.alt || initialCake.alt || '',
          manualTitle: Boolean((img.title || initialCake.title || '').trim()),
          manualAlt: Boolean((img.alt || initialCake.alt || '').trim()),
        }))
      : []
  );
  const [coverImageUrl, setCoverImageUrl] = useState<string>(
    initialCake?.coverImageUrl || initialCake?.images?.[0]?.url || ''
  );
  const [occasion, setOccasion] = useState<'' | MediaOccasion>(
    initialCake?.occasion || ''
  );
  const [tiers, setTiers] = useState<'' | MediaTiers>(initialCake?.tiers || '');
  const [gender, setGender] = useState<'' | MediaGender>(initialCake?.gender || '');
  const [selectedTags, setSelectedTags] = useState<string[]>(initialCake?.tags || []);
  const [title, setTitle] = useState(initialCake?.title || '');
  const [alt, setAlt] = useState(initialCake?.alt || '');
  const [titleManuallyEdited, setTitleManuallyEdited] = useState<boolean>(
    Boolean(initialCake?.title?.trim())
  );
  const [altManuallyEdited, setAltManuallyEdited] = useState<boolean>(
    Boolean(initialCake?.alt?.trim())
  );
  const [displayOrder, setDisplayOrder] = useState<number>(initialCake?.displayOrder ?? 50);

  // Upload & Storage Browser state
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [storageBrowserOpen, setStorageBrowserOpen] = useState(false);
  const [storageLoading, setStorageLoading] = useState(false);
  const [storageItems, setStorageItems] = useState<StorageImageItem[]>([]);
  const [storageError, setStorageError] = useState('');
  const [storageSearch, setStorageSearch] = useState('');

  // Gemini AI state
  const [analysing, setAnalysing] = useState(false);
  const [regeneratingAllSeo, setRegeneratingAllSeo] = useState(false);
  const [aiError, setAiError] = useState('');
  const [aiSummary, setAiSummary] = useState('');
  const [aiCustomSuggestions, setAiCustomSuggestions] = useState<
    { name: string; group: TagGroupId }[]
  >([]);

  // Quick custom tag creator inline
  const [quickTagName, setQuickTagName] = useState('');
  const [quickTagGroup, setQuickTagGroup] = useState<TagGroupId>('birthday-themes');
  const [addingQuickTag, setAddingQuickTag] = useState(false);

  // Save state
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Live refs synced via effect so async auto-SEO generation never clobbers concurrent manual typing
  const imagesRef = useRef<EditorImage[]>(images);
  const coverUrlRef = useRef<string>(coverImageUrl);
  const titleRef = useRef<string>(title);
  const altRef = useRef<string>(alt);
  const titleManualRef = useRef<boolean>(titleManuallyEdited);
  const altManualRef = useRef<boolean>(altManuallyEdited);

  useEffect(() => {
    imagesRef.current = images;
    coverUrlRef.current = coverImageUrl;
    titleRef.current = title;
    altRef.current = alt;
    titleManualRef.current = titleManuallyEdited;
    altManualRef.current = altManuallyEdited;
  }, [images, coverImageUrl, title, alt, titleManuallyEdited, altManuallyEdited]);

  const showGender = isGenderEligibleOccasion(occasion);

  const selectedTagKeys = useMemo(
    () => new Set(selectedTags.map((t) => normaliseTagKey(t))),
    [selectedTags]
  );

  function toggleTag(name: string) {
    const key = normaliseTagKey(name);
    setSelectedTags((prev) => {
      const exists = prev.some((t) => normaliseTagKey(t) === key);
      if (exists) {
        return prev.filter((t) => normaliseTagKey(t) !== key);
      }
      if (prev.length >= 30) return prev;
      return [...prev, name];
    });
  }

  async function handleFileUpload(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;
    setUploadError('');
    setFormError('');

    const remainingSlots = Math.max(0, 12 - images.length);
    if (remainingSlots === 0) {
      setUploadError('Each cake can have up to 12 photos.');
      return;
    }

    const files = Array.from(fileList).slice(0, remainingSlots);
    setUploading(true);

    const uploaded: EditorImage[] = [];
    const failures: string[] = [];

    for (const file of files) {
      if (!file.type.startsWith('image/')) {
        failures.push(`${file.name} is not an image file.`);
        continue;
      }
      try {
        const res = await uploadCakeImageToStorage(file, 'drafts');
        uploaded.push({
          ...res.image,
          aiDataUrl: res.aiDataUrl,
          localBlob: res.blob,
          mimeType: res.mimeType,
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Upload failed.';
        failures.push(msg);
      }
    }

    setUploading(false);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }

    if (uploaded.length > 0) {
      const resolvedCover = coverImageUrl || uploaded[0].url;
      const nextImages = [...images, ...uploaded];
      setImages(nextImages);
      if (!coverImageUrl) {
        setCoverImageUrl(resolvedCover);
      }
      void generateSeoForTargets(uploaded, {
        forceOverwrite: false,
        syncCakeFieldsIfEligible: true,
        snapshotImages: nextImages,
        snapshotCoverUrl: resolvedCover,
      });
    }

    if (failures.length > 0) {
      const combined = failures[0];
      if (
        combined.toLowerCase().includes('unauthorized') ||
        combined.toLowerCase().includes('permission') ||
        combined.toLowerCase().includes('storage/')
      ) {
        setUploadError(
          'Firebase Storage blocked the upload. Please ensure storage.rules has been applied in Firebase Console → Storage → Rules.'
        );
      } else {
        setUploadError(combined);
      }
    }
  }

  async function handleOpenStorageBrowser() {
    setStorageBrowserOpen(true);
    setStorageLoading(true);
    setStorageError('');
    try {
      const list = await browseFirebaseStorageImages();
      setStorageItems(list);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.toLowerCase().includes('unauthorized') || msg.toLowerCase().includes('permission')) {
        setStorageError(
          'Cannot list Storage images yet. Please apply the provided storage.rules in Firebase Console → Storage → Rules.'
        );
      } else {
        setStorageError(`Could not browse Firebase Storage: ${msg}`);
      }
    } finally {
      setStorageLoading(false);
    }
  }

  function handleSelectStorageImage(item: StorageImageItem) {
    if (images.some((img) => img.url === item.url)) return;
    if (images.length >= 12) {
      setUploadError('Each cake can have up to 12 photos.');
      return;
    }
    const added: EditorImage = {
      url: item.url,
      storagePath: item.fullPath,
      title: '',
      alt: '',
      manualTitle: false,
      manualAlt: false,
    };
    const resolvedCover = coverImageUrl || item.url;
    const nextImages = [...images, added];
    setImages(nextImages);
    if (!coverImageUrl) {
      setCoverImageUrl(resolvedCover);
    }
    void generateSeoForTargets([added], {
      forceOverwrite: false,
      syncCakeFieldsIfEligible: true,
      snapshotImages: nextImages,
      snapshotCoverUrl: resolvedCover,
    });
  }

  async function generateSeoForTargets(
    targetImages: EditorImage[],
    options: {
      forceOverwrite: boolean;
      syncCakeFieldsIfEligible: boolean;
      snapshotImages?: EditorImage[];
      snapshotCoverUrl?: string;
      isFullRegenerate?: boolean;
    }
  ) {
    if (targetImages.length === 0) return;
    const targetUrls = new Set(targetImages.map((img) => img.url));
    const allCurrentImages = options.snapshotImages || imagesRef.current;
    const activeCover = options.snapshotCoverUrl ?? coverUrlRef.current;

    if (options.isFullRegenerate) {
      setRegeneratingAllSeo(true);
    }
    setAiError('');
    setImages((prev) =>
      prev.map((img) => (targetUrls.has(img.url) ? { ...img, seoLoading: true } : img))
    );

    try {
      const existingTitles = allCurrentImages
        .filter((img) => !targetUrls.has(img.url) && img.title?.trim())
        .map((img) => img.title!.trim());

      const payloadImages = targetImages.map((img, idx) => {
        const fullIdx = allCurrentImages.findIndex((item) => item.url === img.url);
        return {
          ...(img.aiDataUrl
            ? { data: img.aiDataUrl, mimeType: 'image/jpeg' }
            : { url: img.url }),
          isCover: img.url === activeCover,
          angleNumber: fullIdx >= 0 ? fullIdx + 1 : idx + 1,
        };
      });

      const response = await fetch('/api/admin/generate-image-seo', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${pinToken}`,
        },
        body: JSON.stringify({
          images: payloadImages,
          context: {
            occasion,
            tiers,
            gender: showGender ? gender : '',
            tags: selectedTags,
            existingTitles,
          },
        }),
      });

      const data = (await response.json()) as {
        items?: (AiImageSeoSuggestion | null)[];
        error?: string;
      };

      if (!response.ok || !Array.isArray(data.items)) {
        throw new Error(data.error || 'Could not generate image titles and alt text.');
      }

      const generatedByUrl = new Map<string, AiImageSeoSuggestion>();
      targetImages.forEach((img, idx) => {
        const res = data.items?.[idx];
        if (res && (res.title || res.alt)) {
          generatedByUrl.set(img.url, res);
        }
      });

      setImages((prev) =>
        prev.map((img) => {
          const gen = generatedByUrl.get(img.url);
          if (!gen) {
            return targetUrls.has(img.url) ? { ...img, seoLoading: false } : img;
          }
          const applyTitle =
            Boolean(gen.title) &&
            (options.forceOverwrite || (!img.manualTitle && !img.title?.trim()));
          const applyAlt =
            Boolean(gen.alt) &&
            (options.forceOverwrite || (!img.manualAlt && !img.alt?.trim()));
          return {
            ...img,
            title: applyTitle ? gen.title : img.title,
            alt: applyAlt ? gen.alt : img.alt,
            manualTitle: options.forceOverwrite ? false : img.manualTitle,
            manualAlt: options.forceOverwrite ? false : img.manualAlt,
            seoLoading: false,
          };
        })
      );

      if (options.syncCakeFieldsIfEligible) {
        const coverSuggestion =
          generatedByUrl.get(activeCover) || generatedByUrl.get(targetImages[0].url);
        if (coverSuggestion) {
          if (
            coverSuggestion.title &&
            (options.forceOverwrite || (!titleManualRef.current && !titleRef.current.trim()))
          ) {
            setTitle(coverSuggestion.title);
            if (options.forceOverwrite) setTitleManuallyEdited(false);
          }
          if (
            coverSuggestion.alt &&
            (options.forceOverwrite || (!altManualRef.current && !altRef.current.trim()))
          ) {
            setAlt(coverSuggestion.alt);
            if (options.forceOverwrite) setAltManuallyEdited(false);
          }
        }
      }
    } catch (err) {
      setImages((prev) =>
        prev.map((img) => (targetUrls.has(img.url) ? { ...img, seoLoading: false } : img))
      );
      setAiError(
        err instanceof Error ? err.message : 'Could not generate image titles and alt text.'
      );
    } finally {
      if (options.isFullRegenerate) {
        setRegeneratingAllSeo(false);
      }
    }
  }

  function handleMoveImage(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= images.length) return;
    setImages((prev) => {
      const copy = [...prev];
      const [moved] = copy.splice(index, 1);
      copy.splice(target, 0, moved);
      return copy;
    });
  }

  function handleRemoveImage(index: number) {
    setImages((prev) => {
      const removed = prev[index];
      const next = prev.filter((_, i) => i !== index);
      if (removed && removed.url === coverImageUrl) {
        setCoverImageUrl(next[0]?.url || '');
      }
      return next;
    });
  }

  function handleUpdateImageField(
    index: number,
    field: 'title' | 'alt',
    value: string
  ) {
    setImages((prev) =>
      prev.map((img, i) =>
        i === index
          ? {
              ...img,
              [field]: value,
              ...(field === 'title' ? { manualTitle: true } : { manualAlt: true }),
            }
          : img
      )
    );
  }

  async function handleAnalyseWithGemini() {
    if (images.length === 0) {
      setAiError('Upload or select at least one photo before running AI analysis.');
      return;
    }

    setAnalysing(true);
    setAiError('');
    setAiSummary('');
    setAiCustomSuggestions([]);

    try {
      const payloadImages = images.slice(0, 6).map((img) =>
        img.aiDataUrl
          ? { data: img.aiDataUrl, mimeType: 'image/jpeg' }
          : { url: img.url }
      );

      const response = await fetch('/api/admin/analyse-cake', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${pinToken}`,
        },
        body: JSON.stringify({
          images: payloadImages,
          availableTags: tags.map((t) => ({ name: t.name, group: t.group })),
        }),
      });

      const data = (await response.json()) as {
        suggestion?: AiCakeSuggestion;
        error?: string;
      };

      if (!response.ok || !data.suggestion) {
        throw new Error(data.error || 'AI analysis failed.');
      }

      const s = data.suggestion;
      if (s.occasion) setOccasion(s.occasion);
      if (s.tiers) setTiers(s.tiers);
      if (s.occasion && isGenderEligibleOccasion(s.occasion)) {
        setGender(s.gender || '');
      } else if (s.occasion) {
        setGender('');
      }
      if (s.tags.length > 0) {
        setSelectedTags((prev) => {
          const merged = [...prev];
          const seen = new Set(merged.map((t) => normaliseTagKey(t)));
          for (const tag of s.tags) {
            const key = normaliseTagKey(tag);
            if (!seen.has(key) && merged.length < 30) {
              seen.add(key);
              merged.push(tag);
            }
          }
          return merged;
        });
      }

      // Preserve existing manually written main title & alt text unless empty
      if (s.title && !titleManualRef.current && !titleRef.current.trim()) {
        setTitle(s.title);
      }
      if (s.alt && !altManualRef.current && !altRef.current.trim()) {
        setAlt(s.alt);
      }

      // Fill empty per-image titles & alt text while keeping manually written ones intact
      if (Array.isArray(s.imageSeo) && s.imageSeo.length > 0) {
        setImages((prev) =>
          prev.map((img, idx) => {
            const seo = s.imageSeo?.[idx];
            if (!seo) return img;
            return {
              ...img,
              title: !img.manualTitle && !img.title?.trim() && seo.title ? seo.title : img.title,
              alt: !img.manualAlt && !img.alt?.trim() && seo.alt ? seo.alt : img.alt,
            };
          })
        );
      }

      setAiCustomSuggestions(s.customTags || []);
      setAiSummary(
        s.summary ||
          'AI suggestions have been filled into the fields below. Existing manually written titles and alt text were kept — use “Regenerate with AI” to refresh them.'
      );
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Could not analyse cake photos.');
    } finally {
      setAnalysing(false);
    }
  }

  async function handleAcceptCustomSuggestion(suggestion: {
    name: string;
    group: TagGroupId;
  }) {
    setAddingQuickTag(true);
    try {
      const exists = tags.some(
        (t) =>
          t.group === suggestion.group &&
          normaliseTagKey(t.name) === normaliseTagKey(suggestion.name)
      );
      if (!exists) {
        await createTagRecord(suggestion.name, suggestion.group, adminUid, false);
        await onTagsUpdated();
      }
      if (!selectedTagKeys.has(normaliseTagKey(suggestion.name))) {
        setSelectedTags((prev) => [...prev, suggestion.name].slice(0, 30));
      }
      setAiCustomSuggestions((prev) =>
        prev.filter((item) => normaliseTagKey(item.name) !== normaliseTagKey(suggestion.name))
      );
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Could not add custom tag.');
    } finally {
      setAddingQuickTag(false);
    }
  }

  async function handleQuickAddTag() {
    const trimmed = quickTagName.trim();
    if (!trimmed) return;
    setAddingQuickTag(true);
    setFormError('');
    try {
      const exists = tags.some(
        (t) =>
          t.group === quickTagGroup &&
          normaliseTagKey(t.name) === normaliseTagKey(trimmed)
      );
      if (!exists) {
        await createTagRecord(trimmed, quickTagGroup, adminUid, false);
        await onTagsUpdated();
      }
      if (!selectedTagKeys.has(normaliseTagKey(trimmed))) {
        setSelectedTags((prev) => [...prev, trimmed].slice(0, 30));
      }
      setQuickTagName('');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not add tag.');
    } finally {
      setAddingQuickTag(false);
    }
  }

  async function handleSave(publish: boolean) {
    setFormError('');

    if (images.length === 0) {
      setFormError('Please upload or select at least one photo for this cake.');
      return;
    }
    if (!occasion) {
      setFormError('Please select an occasion for this cake.');
      return;
    }
    if (!tiers) {
      setFormError('Please select the number of tiers.');
      return;
    }
    if (!title.trim()) {
      setFormError('Please enter a title for this cake.');
      return;
    }
    if (!alt.trim()) {
      setFormError('Please enter descriptive alt text for accessibility and SEO.');
      return;
    }

    setSaving(true);
    try {
      const otherPaths = new Set<string>();
      for (const other of allCakes) {
        if (other.id === initialCake?.id) continue;
        for (const img of other.images) {
          if (img.storagePath) otherPaths.add(img.storagePath);
        }
      }

      const localBlobMap = new Map<string, { blob: Blob; mimeType: string }>();
      for (const img of images) {
        if (img.storagePath && img.localBlob) {
          localBlobMap.set(img.storagePath, {
            blob: img.localBlob,
            mimeType: img.mimeType || 'image/webp',
          });
        }
      }

      const preparedImages: GalleryCakeImage[] = images.map((img) => ({
        url: img.url,
        storagePath: img.storagePath || '',
        title: img.title?.trim() || title.trim(),
        alt: img.alt?.trim() || alt.trim(),
      }));

      const synced = await syncCakeImagesVisibility({
        images: preparedImages,
        coverImageUrl: coverImageUrl || images[0].url,
        targetPublished: publish,
        pinToken,
        sharedPathsInOtherCakes: otherPaths,
        localBlobMap,
      });

      const savedId = await saveCakeRecord(
        {
          id: initialCake?.id,
          title: title.trim(),
          alt: alt.trim(),
          occasion,
          tiers,
          gender: showGender ? gender : '',
          tags: selectedTags,
          images: synced.images,
          coverImageUrl: synced.coverImageUrl,
          published: publish,
          displayOrder,
        },
        adminUid
      );

      await synced.cleanupOldPaths();
      await onSaved(savedId, publish);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not save cake entry.');
    } finally {
      setSaving(false);
    }
  }

  const filteredStorageItems = useMemo(() => {
    const q = storageSearch.trim().toLowerCase();
    if (!q) return storageItems;
    return storageItems.filter(
      (item) =>
        item.name.toLowerCase().includes(q) || item.folder.toLowerCase().includes(q)
    );
  }, [storageItems, storageSearch]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="display text-2xl text-[#4a3039]">
            {initialCake ? 'Edit Cake Entry' : 'Add New Cake'}
          </h2>
          <div className="mt-1 text-sm text-[#775762]">
            Upload one or multiple photos for a single cake, run Gemini AI analysis, review the
            suggestions, and save as a draft or publish straight to the gallery.
          </div>
        </div>
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#d6aab9] bg-white px-4 py-2 text-sm font-semibold text-[#6c3d50] hover:bg-[#f8e5ec] transition-colors"
          >
            <X className="h-4 w-4" />
            <span>Cancel</span>
          </button>
        )}
      </div>

      {/* Step 1: Photos (Upload + Browse Storage + Reorder + Cover) */}
      <section className="rounded-2xl border border-[#ead7df] bg-white p-5 sm:p-6 shadow-[0_8px_30px_rgba(147,94,114,0.06)] space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="text-xs font-bold uppercase tracking-[0.14em] text-[#916176]">
              1. Cake Photos
            </span>
            <h3 className="mt-1 text-base font-semibold text-[#4a3039]">
              Upload new images or choose from Firebase Storage
            </h3>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleOpenStorageBrowser}
              className="inline-flex h-10 items-center gap-2 rounded-xl border border-[#d6aab9] bg-[#fdf7fa] px-3.5 text-xs font-semibold text-[#7c2e4e] hover:bg-[#f8e5ec] transition-colors"
            >
              <FolderOpen className="h-4 w-4" />
              <span>Browse Storage</span>
            </button>
            <button
              type="button"
              onClick={handleAnalyseWithGemini}
              disabled={analysing || images.length === 0}
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#a23860] px-4 text-xs font-semibold text-white! hover:bg-[#862747] disabled:opacity-50 transition-colors"
            >
              {analysing ? (
                <>
                  <LoaderCircle className="h-4 w-4 animate-spin" />
                  <span>Analysing {images.length} photo{images.length === 1 ? '' : 's'}…</span>
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" />
                  <span>Analyse with Gemini AI</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Upload Dropzone */}
        <label className="relative flex min-h-[126px] cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-[#d7b1c2] bg-[#fdf8fb] p-5 text-center transition-colors hover:border-[#a23860] hover:bg-[#fcf0f5]">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
            multiple
            disabled={uploading}
            onChange={(e) => handleFileUpload(e.target.files)}
            className="sr-only"
          />
          {uploading ? (
            <div className="flex items-center gap-2.5 text-sm font-medium text-[#a23860]">
              <LoaderCircle className="h-5 w-5 animate-spin" />
              <span>Optimising and uploading privately to /gallery/drafts/…</span>
            </div>
          ) : (
            <>
              <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#f5e3ec] text-[#a23860]">
                <Upload className="h-5 w-5" />
              </div>
              <div className="text-sm text-[#4a3039]">
                <strong className="font-semibold text-[#a23860]">Click to upload cake photos</strong>{' '}
                or select multiple angles at once
              </div>
              <div className="text-xs text-[#866875]">
                New uploads start privately in <span className="font-mono">/gallery/drafts/</span>{' '}
                and move to <span className="font-mono">/gallery/published/</span> when you publish
                · Up to 12 photos per cake
              </div>
            </>
          )}
        </label>

        {uploadError && (
          <div className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-[#f5ccd4] bg-[#fff0f2] px-4 py-3 text-sm text-[#a1243d]">
            <div className="flex items-start gap-2">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{uploadError}</span>
            </div>
            <button
              type="button"
              onClick={onShowStorageRulesHelp}
              className="text-xs font-semibold underline underline-offset-2 text-[#a1243d]"
            >
              View Storage Rules setup
            </button>
          </div>
        )}

        {/* Selected Photos Strip with Per-Image Editable SEO Titles & Alt Text */}
        {images.length > 0 && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#775762]">
              <span>
                {images.length} photo{images.length === 1 ? '' : 's'} attached — each photo has its
                own editable SEO title (~40–60 chars) and accessible alt text (~80–125 chars).
              </span>
              <button
                type="button"
                disabled={regeneratingAllSeo || images.some((i) => i.seoLoading)}
                onClick={() =>
                  void generateSeoForTargets(images, {
                    forceOverwrite: true,
                    syncCakeFieldsIfEligible: true,
                    isFullRegenerate: true,
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#d6aab9] bg-[#fdf5f8] px-3 py-1.5 text-xs font-semibold text-[#8c2d52] hover:bg-[#f7e2ec] disabled:opacity-50 transition-colors"
              >
                {regeneratingAllSeo ? (
                  <>
                    <LoaderCircle className="h-3.5 w-3.5 animate-spin" />
                    <span>Regenerating all…</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>Regenerate All with AI</span>
                  </>
                )}
              </button>
            </div>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {images.map((img, index) => {
                const isCover = img.url === coverImageUrl;
                const folderLabel = img.storagePath?.startsWith(GALLERY_PUBLISHED_PREFIX)
                  ? 'Published'
                  : img.storagePath?.startsWith(GALLERY_DRAFTS_PREFIX)
                    ? 'Private Draft'
                    : '';
                const imgTitleLen = (img.title || '').trim().length;
                const imgAltLen = (img.alt || '').trim().length;

                return (
                  <div
                    key={`${img.url}-${index}`}
                    className={`overflow-hidden rounded-2xl border transition-all ${
                      isCover
                        ? 'border-[#a23860] ring-2 ring-[#a23860]/15 bg-[#fdf5f8]'
                        : 'border-[#eadde3] bg-[#fdfafc]'
                    }`}
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-[150px_1fr]">
                      {/* Thumbnail & Controls */}
                      <div className="flex flex-col border-b sm:border-b-0 sm:border-r border-[#efe0e7]">
                        <div className="relative aspect-[4/4.2] bg-[#f4eaef]">
                          <img
                            src={img.url}
                            alt={img.alt || `Cake photo ${index + 1}`}
                            className="h-full w-full object-cover"
                          />
                          {isCover && (
                            <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-md bg-[#a23860] px-2 py-0.5 text-[0.68rem] font-semibold text-white!">
                              <Star className="h-3 w-3 fill-current" />
                              Cover
                            </span>
                          )}
                          {folderLabel && (
                            <span
                              className={`absolute left-2 bottom-2 rounded-md px-1.5 py-0.5 text-[0.64rem] font-semibold text-white! ${
                                folderLabel === 'Published' ? 'bg-[#2f6848]/88' : 'bg-[#4a3039]/82'
                              }`}
                            >
                              {folderLabel}
                            </span>
                          )}
                          <span className="absolute right-2 top-2 rounded-md bg-black/55 px-1.5 py-0.5 text-[0.68rem] font-medium text-white! tabular-nums">
                            {index + 1}/{images.length}
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-1 p-2 bg-white/70">
                          <button
                            type="button"
                            onClick={() => setCoverImageUrl(img.url)}
                            disabled={isCover}
                            className={`rounded-lg px-2 py-1 text-[0.7rem] font-semibold transition-colors ${
                              isCover
                                ? 'text-[#a23860] opacity-70 cursor-default'
                                : 'text-[#6c3d50] hover:bg-[#f6e4ec]'
                            }`}
                          >
                            {isCover ? 'Cover' : 'Set cover'}
                          </button>

                          <div className="flex items-center gap-0.5">
                            <button
                              type="button"
                              onClick={() => handleMoveImage(index, -1)}
                              disabled={index === 0}
                              aria-label="Move photo left"
                              className="flex h-7 w-7 items-center justify-center rounded-md text-[#6e4a59] hover:bg-[#f6e4ec] disabled:opacity-30"
                            >
                              <ArrowLeft className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleMoveImage(index, 1)}
                              disabled={index === images.length - 1}
                              aria-label="Move photo right"
                              className="flex h-7 w-7 items-center justify-center rounded-md text-[#6e4a59] hover:bg-[#f6e4ec] disabled:opacity-30"
                            >
                              <ArrowRight className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRemoveImage(index)}
                              aria-label="Remove photo from cake"
                              className="flex h-7 w-7 items-center justify-center rounded-md text-[#9e475d] hover:bg-[#ffeef1] hover:text-[#b32438]"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>

                      {/* Editable Per-Image SEO Title & Alt Text */}
                      <div className="p-3.5 space-y-2.5 flex flex-col justify-between">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[0.7rem] font-bold uppercase tracking-[0.1em] text-[#8d6174]">
                            Photo {index + 1} SEO &amp; Accessibility
                          </span>
                          <button
                            type="button"
                            disabled={Boolean(img.seoLoading) || regeneratingAllSeo}
                            onClick={() =>
                              void generateSeoForTargets([img], {
                                forceOverwrite: true,
                                syncCakeFieldsIfEligible: isCover,
                              })
                            }
                            className="inline-flex items-center gap-1 rounded-lg border border-[#dfcad4] bg-white px-2.5 py-1 text-[0.7rem] font-semibold text-[#8c2d52] hover:bg-[#f8e5ec] disabled:opacity-50 transition-colors"
                          >
                            {img.seoLoading ? (
                              <>
                                <LoaderCircle className="h-3 w-3 animate-spin" />
                                <span>Generating…</span>
                              </>
                            ) : (
                              <>
                                <Sparkles className="h-3 w-3" />
                                <span>Regenerate with AI</span>
                              </>
                            )}
                          </button>
                        </div>

                        <div className="space-y-1">
                          <div className="flex items-center justify-between text-[0.72rem]">
                            <label
                              htmlFor={`photo-title-${index}`}
                              className="font-semibold text-[#5f3c4b]"
                            >
                              Image Title
                            </label>
                            <span
                              className={`tabular-nums ${getCharCountTone(imgTitleLen, 38, 64)}`}
                            >
                              {imgTitleLen} chars (40–60)
                            </span>
                          </div>
                          <input
                            id={`photo-title-${index}`}
                            type="text"
                            value={img.title || ''}
                            onChange={(e) =>
                              handleUpdateImageField(index, 'title', e.target.value)
                            }
                            maxLength={140}
                            placeholder={
                              img.seoLoading
                                ? 'Generating SEO-friendly title…'
                                : 'SEO title for this specific angle…'
                            }
                            className="h-9 w-full rounded-lg border border-[#e6d5dc] bg-white px-2.5 text-xs text-[#4a3039] focus:outline-2 focus:outline-[#a23860]"
                          />
                        </div>

                        <div className="space-y-1">
                          <div className="flex items-center justify-between text-[0.72rem]">
                            <label
                              htmlFor={`photo-alt-${index}`}
                              className="font-semibold text-[#5f3c4b]"
                            >
                              Alt Text
                            </label>
                            <span
                              className={`tabular-nums ${getCharCountTone(imgAltLen, 78, 130)}`}
                            >
                              {imgAltLen} chars (80–125)
                            </span>
                          </div>
                          <textarea
                            id={`photo-alt-${index}`}
                            rows={2}
                            value={img.alt || ''}
                            onChange={(e) =>
                              handleUpdateImageField(index, 'alt', e.target.value)
                            }
                            maxLength={320}
                            placeholder={
                              img.seoLoading
                                ? 'Generating accessible description…'
                                : 'Descriptive alt text for this photo…'
                            }
                            className="w-full rounded-lg border border-[#e6d5dc] bg-white px-2.5 py-1.5 text-xs leading-relaxed text-[#4a3039] focus:outline-2 focus:outline-[#a23860]"
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Storage Browser Inline Drawer */}
        {storageBrowserOpen && (
          <div className="rounded-2xl border border-[#dfcad4] bg-[#fdf9fb] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#4a3039]">
                <ImagePlus className="h-4 w-4 text-[#a23860]" />
                <span>Existing Images in Firebase Storage</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleOpenStorageBrowser}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#dfcad4] bg-white px-2.5 py-1 text-xs font-medium text-[#6c3d50] hover:bg-[#f8e5ec]"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Refresh
                </button>
                <button
                  type="button"
                  onClick={() => setStorageBrowserOpen(false)}
                  className="rounded-lg p-1 text-[#775762] hover:bg-[#f3e4eb]"
                  aria-label="Close Storage browser"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <input
              type="search"
              value={storageSearch}
              onChange={(e) => setStorageSearch(e.target.value)}
              placeholder="Search filenames or folders…"
              className="h-9 w-full rounded-lg border border-[#eadde3] bg-white px-3 text-xs text-[#4a3039]"
            />

            {storageLoading ? (
              <div className="flex items-center justify-center gap-2 py-8 text-sm text-[#775762]">
                <LoaderCircle className="h-4 w-4 animate-spin text-[#a23860]" />
                <span>Loading existing Firebase Storage images…</span>
              </div>
            ) : storageError ? (
              <div className="rounded-xl border border-[#f5ccd4] bg-[#fff0f2] p-3.5 text-xs text-[#a1243d] space-y-2">
                <div>{storageError}</div>
                <button
                  type="button"
                  onClick={onShowStorageRulesHelp}
                  className="font-semibold underline underline-offset-2 text-[#a1243d]"
                >
                  Open Storage Rules instructions
                </button>
              </div>
            ) : filteredStorageItems.length === 0 ? (
              <div className="py-6 text-center text-xs text-[#866875]">
                No images found in Firebase Storage yet. Upload your first photo above to save it
                privately into <span className="font-mono">/gallery/drafts/</span>.
              </div>
            ) : (
              <div className="grid max-h-[280px] grid-cols-3 gap-2.5 overflow-y-auto pr-1 sm:grid-cols-4 md:grid-cols-6">
                {filteredStorageItems.map((item) => {
                  const alreadyAdded = images.some((img) => img.url === item.url);
                  return (
                    <button
                      key={item.fullPath}
                      type="button"
                      onClick={() => handleSelectStorageImage(item)}
                      disabled={alreadyAdded}
                      className={`group relative overflow-hidden rounded-xl border text-left transition-all ${
                        alreadyAdded
                          ? 'border-[#547664] opacity-70 cursor-default'
                          : 'border-[#eadde3] hover:border-[#a23860]'
                      }`}
                    >
                      <div className="aspect-square bg-[#f4eaef]">
                        <img
                          src={item.url}
                          alt={item.name}
                          loading="lazy"
                          className="h-full w-full object-cover"
                        />
                      </div>
                      <div className="truncate bg-white px-1.5 py-1 text-[0.68rem] text-[#5e404d]">
                        {item.name}
                      </div>
                      {alreadyAdded && (
                        <span className="absolute right-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-[#547664] text-white!">
                          <Check className="h-3 w-3" />
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* AI Summary / Error */}
        {aiError && (
          <div className="flex items-start gap-2 rounded-xl border border-[#f5ccd4] bg-[#fff0f2] px-4 py-3 text-sm text-[#a1243d]">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{aiError}</span>
          </div>
        )}

        {aiSummary && (
          <div className="rounded-xl border border-[#d6e6dc] bg-[#eff7f2] px-4 py-3 text-sm text-[#355643] space-y-2">
            <div className="flex items-start gap-2">
              <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-[#48755b]" />
              <div>
                <strong className="font-semibold">AI suggestions ready for review:</strong>{' '}
                {aiSummary}
              </div>
            </div>
            {aiCustomSuggestions.length > 0 && (
              <div className="pt-1 flex flex-wrap items-center gap-2">
                <span className="text-xs font-medium text-[#476b56]">
                  Optional new custom tags:
                </span>
                {aiCustomSuggestions.map((s) => (
                  <button
                    key={`${s.group}-${s.name}`}
                    type="button"
                    disabled={addingQuickTag}
                    onClick={() => handleAcceptCustomSuggestion(s)}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#a8ccb6] bg-white px-2.5 py-1 text-xs font-semibold text-[#2f543e] hover:bg-[#e5f3ea]"
                  >
                    <Plus className="h-3 w-3" />
                    <span>{s.name}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Step 2: Categories & SEO Metadata */}
      <section className="rounded-2xl border border-[#ead7df] bg-white p-5 sm:p-6 shadow-[0_8px_30px_rgba(147,94,114,0.06)] space-y-5">
        <div>
          <span className="text-xs font-bold uppercase tracking-[0.14em] text-[#916176]">
            2. Cake Categories &amp; Details
          </span>
          <h3 className="mt-1 text-base font-semibold text-[#4a3039]">
            Review and edit classification, title and alt text
          </h3>
        </div>

        {/* Occasion */}
        <div className="space-y-2">
          <label className="block text-sm font-semibold text-[#5f3c4b]">
            Occasion <span className="text-[#a23860]">*</span>
          </label>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-6">
            {MEDIA_OCCASIONS.map((item) => {
              const active = occasion === item;
              return (
                <button
                  key={item}
                  type="button"
                  onClick={() => {
                    setOccasion(item);
                    if (!isGenderEligibleOccasion(item)) {
                      setGender('');
                    }
                  }}
                  className={`h-11 rounded-xl border px-3 text-sm font-medium transition-all ${
                    active
                      ? 'border-[#a23860] bg-[#fdf0f5] text-[#7c2144] font-semibold shadow-sm'
                      : 'border-[#eadde3] bg-[#fdf9fb] text-[#4a3039] hover:border-[#d39fb3]'
                  }`}
                >
                  {item}
                </button>
              );
            })}
          </div>
        </div>

        {/* Tiers & Gender */}
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          <div className="space-y-2">
            <label className="block text-sm font-semibold text-[#5f3c4b]">
              Number of tiers <span className="text-[#a23860]">*</span>
            </label>
            <div className="grid grid-cols-5 gap-2">
              {MEDIA_TIERS.map((tierOption) => {
                const active = tiers === tierOption;
                return (
                  <button
                    key={tierOption}
                    type="button"
                    onClick={() => setTiers(tierOption)}
                    className={`h-11 rounded-xl border text-sm font-medium transition-all tabular-nums ${
                      active
                        ? 'border-[#a23860] bg-[#fdf0f5] text-[#7c2144] font-semibold shadow-sm'
                        : 'border-[#eadde3] bg-[#fdf9fb] text-[#4a3039] hover:border-[#d39fb3]'
                    }`}
                  >
                    {tierOption}
                  </button>
                );
              })}
            </div>
          </div>

          {showGender && (
            <div className="space-y-2">
              <label className="block text-sm font-semibold text-[#5f3c4b]">
                Gender <span className="text-xs font-normal text-[#886e79]">(optional · Birthday &amp; Baby Shower)</span>
              </label>
              <div className="grid grid-cols-4 gap-2">
                {(['', ...MEDIA_GENDERS] as const).map((g) => {
                  const active = gender === g;
                  return (
                    <button
                      key={g || 'none'}
                      type="button"
                      onClick={() => setGender(g)}
                      className={`h-11 rounded-xl border px-2 text-sm font-medium transition-all ${
                        active
                          ? 'border-[#a23860] bg-[#fdf0f5] text-[#7c2144] font-semibold shadow-sm'
                          : 'border-[#eadde3] bg-[#fdf9fb] text-[#4a3039] hover:border-[#d39fb3]'
                      }`}
                    >
                      {g || 'None'}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* SEO Title & Alt Text */}
        <div className="space-y-4 border-t border-[#f3e6ec] pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs text-[#775762]">
              Primary gallery card title &amp; alt text — automatically generated from your photos
              and refined using your selected occasion, tiers and tags.
            </div>
            <button
              type="button"
              disabled={images.length === 0 || regeneratingAllSeo || images.some((i) => i.seoLoading)}
              onClick={() =>
                void generateSeoForTargets(images, {
                  forceOverwrite: true,
                  syncCakeFieldsIfEligible: true,
                  isFullRegenerate: true,
                })
              }
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#d6aab9] bg-[#fdf5f8] px-3.5 text-xs font-semibold text-[#8c2d52] hover:bg-[#f7e2ec] disabled:opacity-50 transition-colors"
            >
              {regeneratingAllSeo ? (
                <>
                  <LoaderCircle className="h-3.5 w-3.5 animate-spin" />
                  <span>Regenerating…</span>
                </>
              ) : (
                <>
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>Regenerate with AI</span>
                </>
              )}
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="cake-editor-title" className="block text-sm font-semibold text-[#5f3c4b]">
                  Cake Title (SEO-friendly) <span className="text-[#a23860]">*</span>
                </label>
                <span className={`text-xs tabular-nums ${getCharCountTone(title.trim().length, 38, 64)}`}>
                  {title.trim().length} chars (40–60)
                </span>
              </div>
              <input
                id="cake-editor-title"
                type="text"
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  setTitleManuallyEdited(true);
                }}
                maxLength={140}
                placeholder="e.g. Pastel Princess Two-Tier Birthday Cake Leeds"
                className="h-11 w-full rounded-xl border border-[#eadde3] bg-[#fdf9fb] px-3.5 text-sm text-[#4a3039] focus:outline-2 focus:outline-[#a23860]"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="cake-editor-order" className="block text-sm font-semibold text-[#5f3c4b]">
                Display Priority <span className="text-xs font-normal text-[#886e79]">(lower appears first)</span>
              </label>
              <input
                id="cake-editor-order"
                type="number"
                min={0}
                max={100000}
                value={displayOrder}
                onChange={(e) => setDisplayOrder(Number(e.target.value) || 0)}
                className="h-11 w-full rounded-xl border border-[#eadde3] bg-[#fdf9fb] px-3.5 text-sm text-[#4a3039] tabular-nums focus:outline-2 focus:outline-[#a23860]"
              />
            </div>

            <div className="md:col-span-2 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="cake-editor-alt" className="block text-sm font-semibold text-[#5f3c4b]">
                  Primary Image Alt Text <span className="text-[#a23860]">*</span>
                </label>
                <span className={`text-xs tabular-nums ${getCharCountTone(alt.trim().length, 78, 130)}`}>
                  {alt.trim().length} chars (80–125)
                </span>
              </div>
              <textarea
                id="cake-editor-alt"
                rows={2}
                value={alt}
                onChange={(e) => {
                  setAlt(e.target.value);
                  setAltManuallyEdited(true);
                }}
                maxLength={320}
                placeholder="Describe the cake design, colours, theme and details for screen readers and Google search…"
                className="w-full rounded-xl border border-[#eadde3] bg-[#fdf9fb] px-3.5 py-2.5 text-sm text-[#4a3039] focus:outline-2 focus:outline-[#a23860]"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Step 3: Tags (6 Groups) */}
      <section className="rounded-2xl border border-[#ead7df] bg-white p-5 sm:p-6 shadow-[0_8px_30px_rgba(147,94,114,0.06)] space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="text-xs font-bold uppercase tracking-[0.14em] text-[#916176]">
              3. Tags ({selectedTags.length} selected)
            </span>
            <h3 className="mt-1 text-base font-semibold text-[#4a3039]">
              Select all relevant themes, cultural styles and age groups
            </h3>
          </div>
          {selectedTags.length > 0 && (
            <button
              type="button"
              onClick={() => setSelectedTags([])}
              className="text-xs font-semibold text-[#a23860] hover:underline"
            >
              Clear selected tags
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {TAG_GROUPS.map((group) => {
            const groupTags = tags.filter((t) => t.group === group.id);
            return (
              <div
                key={group.id}
                className="rounded-xl border border-[#f0e2e8] bg-[#fdfafc] p-4 space-y-2.5"
              >
                <div className="flex items-center gap-1.5 text-sm font-semibold text-[#4a3039]">
                  <span aria-hidden="true">{group.emoji}</span>
                  <span>{group.label}</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {groupTags.map((tag) => {
                    const isSelected = selectedTagKeys.has(normaliseTagKey(tag.name));
                    return (
                      <button
                        key={tag.id}
                        type="button"
                        onClick={() => toggleTag(tag.name)}
                        className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                          isSelected
                            ? 'border-[#a23860] bg-[#a23860] text-white!'
                            : 'border-[#e8d6df] bg-white text-[#573946] hover:border-[#c98da5] hover:bg-[#fdf2f6]'
                        }`}
                      >
                        {isSelected && <Check className="h-3 w-3" />}
                        <span>{tag.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>

        {/* Inline Quick Custom Tag Add */}
        <div className="rounded-xl border border-[#f0e2e8] bg-[#fdf9fb] p-3.5">
          <div className="mb-2 text-xs font-semibold text-[#694552]">
            Need a new tag not listed above?
          </div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              type="text"
              value={quickTagName}
              onChange={(e) => setQuickTagName(e.target.value)}
              placeholder="New custom tag name…"
              maxLength={80}
              className="h-10 flex-1 rounded-lg border border-[#eadde3] bg-white px-3 text-xs text-[#4a3039]"
            />
            <select
              value={quickTagGroup}
              onChange={(e) => setQuickTagGroup(e.target.value as TagGroupId)}
              aria-label="Custom tag group"
              className="h-10 rounded-lg border border-[#eadde3] bg-white px-2.5 text-xs text-[#4a3039]"
            >
              {TAG_GROUPS.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.emoji} {g.shortLabel}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={addingQuickTag || !quickTagName.trim()}
              onClick={handleQuickAddTag}
              className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg border border-[#d6aab9] bg-white px-3.5 text-xs font-semibold text-[#8c2d52] hover:bg-[#f8e5ec] disabled:opacity-50"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add &amp; Select</span>
            </button>
          </div>
        </div>
      </section>

      {/* Validation Error & Publish / Draft Actions */}
      {formError && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-[#f5ccd4] bg-[#fff0f2] px-4 py-3 text-sm text-[#a1243d]"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{formError}</span>
        </div>
      )}

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-end">
        <button
          type="button"
          disabled={saving}
          onClick={() => handleSave(false)}
          className="inline-flex h-12 items-center justify-center gap-2 rounded-full border border-[#d6aab9] bg-white px-6 text-sm font-semibold text-[#6c3d50] hover:bg-[#f8e5ec] disabled:opacity-60 transition-colors"
        >
          {saving ? <LoaderCircle className="h-4 w-4 animate-spin" /> : null}
          <span>Save as Draft</span>
        </button>
        <button
          type="button"
          disabled={saving}
          onClick={() => handleSave(true)}
          className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-[#a23860] px-7 text-sm font-semibold text-white! shadow-[0_6px_18px_rgba(162,56,96,0.22)] hover:bg-[#862747] disabled:opacity-60 transition-colors"
        >
          {saving ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
          <span>{initialCake ? 'Save & Publish Changes' : 'Publish to Gallery'}</span>
        </button>
      </div>
    </div>
  );
}
