'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Expand,
  RotateCcw,
  SlidersHorizontal,
} from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  MEDIA_GENDERS,
  MEDIA_OCCASIONS,
  MEDIA_TIERS,
  TAG_GROUPS,
  buildFallbackGalleryCakes,
  getOrderedCakeImages,
  isGenderEligibleOccasion,
  normaliseTagKey,
  type GalleryCakeRecord,
  type GalleryTagRecord,
  type MediaGender,
  type MediaOccasion,
  type MediaTiers,
  type TagGroupId,
} from '@/lib/media-taxonomy';
import { fetchPublicTags, fetchPublishedCakes } from '@/lib/media-store';

function GalleryCakeCard({
  cake,
  onOpen,
}: {
  cake: GalleryCakeRecord;
  onOpen: (photoIndex: number) => void;
}) {
  const orderedImages = useMemo(() => getOrderedCakeImages(cake), [cake]);
  const [slideIndex, setSlideIndex] = useState(0);
  const touchStartX = useRef<number | null>(null);
  const didSwipe = useRef(false);

  const safeIndex = slideIndex < orderedImages.length ? slideIndex : 0;
  const activeImage = orderedImages[safeIndex] || {
    url: cake.coverImageUrl,
    title: cake.title,
    alt: cake.alt,
    storagePath: '',
  };
  const activeTitle = activeImage.title?.trim() || cake.title;
  const activeAlt = activeImage.alt?.trim() || cake.alt;
  const hasMultiple = orderedImages.length > 1;

  function stepPhoto(delta: number, e?: React.MouseEvent) {
    if (e) {
      e.stopPropagation();
      e.preventDefault();
    }
    setSlideIndex((prev) => (prev + delta + orderedImages.length) % orderedImages.length);
  }

  function handleTouchStart(e: React.TouchEvent) {
    if (!hasMultiple) return;
    touchStartX.current = e.touches[0]?.clientX ?? null;
    didSwipe.current = false;
  }

  function handleTouchEnd(e: React.TouchEvent) {
    if (!hasMultiple || touchStartX.current === null) return;
    const endX = e.changedTouches[0]?.clientX ?? touchStartX.current;
    const diff = touchStartX.current - endX;
    touchStartX.current = null;
    if (Math.abs(diff) > 36) {
      didSwipe.current = true;
      stepPhoto(diff > 0 ? 1 : -1);
    }
  }

  function handleCardActivate() {
    if (didSwipe.current) {
      didSwipe.current = false;
      return;
    }
    onOpen(safeIndex);
  }

  return (
    <div
      className="cake-photo group relative select-none"
      role="button"
      tabIndex={0}
      aria-label={`View ${activeTitle}${hasMultiple ? ` (${orderedImages.length} photos)` : ''}`}
      onClick={handleCardActivate}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onOpen(safeIndex);
        }
      }}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      <img
        src={activeImage.url}
        width="600"
        height="770"
        title={activeTitle}
        alt={activeAlt}
        loading="lazy"
      />

      {hasMultiple && (
        <>
          {/* Photo Counter */}
          <span className="pointer-events-none absolute right-2.5 top-2.5 z-10 rounded-full bg-black/55 px-2.5 py-0.5 text-[0.7rem] font-semibold tracking-wide text-white! tabular-nums backdrop-blur-xs">
            {safeIndex + 1}/{orderedImages.length}
          </span>

          {/* Slider Arrows */}
          <button
            type="button"
            aria-label={`Previous photo of ${cake.title}`}
            onClick={(e) => stepPhoto(-1, e)}
            className="absolute left-2 top-1/2 z-10 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-white/88 text-[#4a3039] shadow-md opacity-90 sm:opacity-0 sm:group-hover:opacity-100 focus:opacity-100 hover:bg-white transition-all"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            aria-label={`Next photo of ${cake.title}`}
            onClick={(e) => stepPhoto(1, e)}
            className="absolute right-2 top-1/2 z-10 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-white/88 text-[#4a3039] shadow-md opacity-90 sm:opacity-0 sm:group-hover:opacity-100 focus:opacity-100 hover:bg-white transition-all"
          >
            <ChevronRight className="h-4 w-4" />
          </button>

          {/* Dot Indicators */}
          <div
            className="absolute bottom-11 left-1/2 z-10 flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-black/35 px-2 py-1 backdrop-blur-xs"
            onClick={(e) => e.stopPropagation()}
          >
            {orderedImages.map((img, i) => (
              <button
                key={`${img.url}-${i}`}
                type="button"
                aria-label={`Show photo ${i + 1} of ${cake.title}`}
                onClick={(e) => {
                  e.stopPropagation();
                  setSlideIndex(i);
                }}
                className={`h-1.5 rounded-full transition-all ${
                  i === safeIndex ? 'w-4 bg-white' : 'w-1.5 bg-white/60 hover:bg-white/90'
                }`}
              />
            ))}
          </div>
        </>
      )}

      <span className="photo-overlay">
        <span>{activeTitle}</span>
        <Expand />
      </span>
    </div>
  );
}

export function DynamicGallery() {
  const [cakes, setCakes] = useState<GalleryCakeRecord[]>(() => buildFallbackGalleryCakes());
  const [tagDirectory, setTagDirectory] = useState<GalleryTagRecord[]>([]);

  // Active AND filters
  const [selectedOccasion, setSelectedOccasion] = useState<'' | MediaOccasion>('');
  const [selectedGender, setSelectedGender] = useState<'' | MediaGender>('');
  const [selectedTiers, setSelectedTiers] = useState<'' | MediaTiers>('');
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [showTagDrawer, setShowTagDrawer] = useState(false);

  // Lightbox state
  const [selectedCakeIndex, setSelectedCakeIndex] = useState<number | null>(null);
  const [lightboxPhotoIndex, setLightboxPhotoIndex] = useState<number>(0);
  const lightboxTouchX = useRef<number | null>(null);

  useEffect(() => {
    let active = true;
    async function loadLiveGallery() {
      try {
        const [publishedCakes, publicTags] = await Promise.all([
          fetchPublishedCakes(),
          fetchPublicTags(),
        ]);
        if (!active) return;
        // Only switch from legacy fallback once at least one cake is published in Firestore
        if (publishedCakes.length > 0) {
          setCakes(publishedCakes);
        }
        if (publicTags.length > 0) {
          setTagDirectory(publicTags);
        }
      } catch {
        // Silently keep the 11 legacy cakes if Firestore is temporarily unreachable
      }
    }
    void loadLiveGallery();
    return () => {
      active = false;
    };
  }, []);

  // Derive ONLY filter options that exist in published cakes
  const availableOccasions = useMemo(() => {
    const present = new Set(cakes.map((c) => c.occasion));
    return MEDIA_OCCASIONS.filter((o) => present.has(o));
  }, [cakes]);

  const availableTiers = useMemo(() => {
    const present = new Set(cakes.map((c) => c.tiers));
    return MEDIA_TIERS.filter((t) => present.has(t));
  }, [cakes]);

  const availableGenders = useMemo(() => {
    const eligibleCakes = selectedOccasion
      ? cakes.filter((c) => c.occasion === selectedOccasion)
      : cakes;
    const present = new Set(eligibleCakes.map((c) => c.gender).filter(Boolean));
    return MEDIA_GENDERS.filter((g) => present.has(g));
  }, [cakes, selectedOccasion]);

  const showGenderRow =
    availableGenders.length > 0 &&
    (!selectedOccasion || isGenderEligibleOccasion(selectedOccasion));

  // Build tag lookup by group (only tags actually present on at least 1 published cake)
  const tagGroupLookup = useMemo(() => {
    const map = new Map<string, TagGroupId>();
    for (const tag of tagDirectory) {
      map.set(normaliseTagKey(tag.name), tag.group);
    }
    return map;
  }, [tagDirectory]);

  const availableTagsByGroup = useMemo(() => {
    const tagMap = new Map<string, string>(); // normalised key -> display label
    for (const cake of cakes) {
      for (const rawTag of cake.tags) {
        const trimmed = rawTag.trim();
        const key = normaliseTagKey(trimmed);
        if (trimmed && !tagMap.has(key)) {
          tagMap.set(key, trimmed);
        }
      }
    }

    const grouped = new Map<TagGroupId | 'other', string[]>();
    for (const [key, displayName] of tagMap.entries()) {
      const groupId = tagGroupLookup.get(key) || 'birthday-themes';
      const bucket = grouped.get(groupId) ?? [];
      bucket.push(displayName);
      grouped.set(groupId, bucket);
    }

    return TAG_GROUPS.map((group) => ({
      ...group,
      tags: (grouped.get(group.id) ?? []).sort((a, b) => a.localeCompare(b)),
    })).filter((g) => g.tags.length > 0);
  }, [cakes, tagGroupLookup]);

  const totalAvailableTagCount = useMemo(
    () => availableTagsByGroup.reduce((sum, g) => sum + g.tags.length, 0),
    [availableTagsByGroup]
  );

  // Strict AND multi-criteria filtering
  const filteredCakes = useMemo(() => {
    const selectedTagKeys = selectedTags.map((t) => normaliseTagKey(t));
    return cakes.filter((cake) => {
      if (selectedOccasion && cake.occasion !== selectedOccasion) return false;
      if (selectedGender && cake.gender !== selectedGender) return false;
      if (selectedTiers && cake.tiers !== selectedTiers) return false;
      if (selectedTagKeys.length > 0) {
        const cakeTagKeys = new Set(cake.tags.map((t) => normaliseTagKey(t)));
        for (const reqKey of selectedTagKeys) {
          if (!cakeTagKeys.has(reqKey)) return false;
        }
      }
      return true;
    });
  }, [cakes, selectedOccasion, selectedGender, selectedTiers, selectedTags]);

  const activeFilterCount =
    (selectedOccasion ? 1 : 0) +
    (selectedGender ? 1 : 0) +
    (selectedTiers ? 1 : 0) +
    selectedTags.length;

  function resetAllFilters() {
    setSelectedOccasion('');
    setSelectedGender('');
    setSelectedTiers('');
    setSelectedTags([]);
  }

  function toggleTagFilter(tagName: string) {
    const key = normaliseTagKey(tagName);
    setSelectedTags((prev) => {
      const exists = prev.some((t) => normaliseTagKey(t) === key);
      if (exists) {
        return prev.filter((t) => normaliseTagKey(t) !== key);
      }
      return [...prev, tagName];
    });
  }

  // Lightbox navigation
  const activeLightboxCake =
    selectedCakeIndex !== null && filteredCakes[selectedCakeIndex]
      ? filteredCakes[selectedCakeIndex]
      : null;

  const activeLightboxImages = useMemo(
    () => (activeLightboxCake ? getOrderedCakeImages(activeLightboxCake) : []),
    [activeLightboxCake]
  );

  const safeLightboxPhotoIndex =
    lightboxPhotoIndex < activeLightboxImages.length ? lightboxPhotoIndex : 0;

  const prevCake = () => {
    if (filteredCakes.length === 0) return;
    setLightboxPhotoIndex(0);
    setSelectedCakeIndex((v) =>
      v === null ? 0 : (v - 1 + filteredCakes.length) % filteredCakes.length
    );
  };

  const nextCake = () => {
    if (filteredCakes.length === 0) return;
    setLightboxPhotoIndex(0);
    setSelectedCakeIndex((v) => (v === null ? 0 : (v + 1) % filteredCakes.length));
  };

  useEffect(() => {
    if (selectedCakeIndex === null || filteredCakes.length === 0) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        if (
          activeLightboxImages.length > 1 &&
          safeLightboxPhotoIndex < activeLightboxImages.length - 1
        ) {
          setLightboxPhotoIndex((i) => i + 1);
        } else {
          setLightboxPhotoIndex(0);
          setSelectedCakeIndex((v) =>
            v === null ? 0 : (v + 1) % filteredCakes.length
          );
        }
      }
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        if (activeLightboxImages.length > 1 && safeLightboxPhotoIndex > 0) {
          setLightboxPhotoIndex((i) => i - 1);
        } else {
          setLightboxPhotoIndex(0);
          setSelectedCakeIndex((v) =>
            v === null ? 0 : (v - 1 + filteredCakes.length) % filteredCakes.length
          );
        }
      }
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [
    selectedCakeIndex,
    filteredCakes.length,
    activeLightboxImages.length,
    safeLightboxPhotoIndex,
  ]);

  return (
    <div className="space-y-8">
      {/* Dynamic Filter Bar */}
      <div className="rounded-3xl border border-[#eedae3] bg-[#fdf8fa] p-4 sm:p-6 space-y-4">
        {/* Top Row: Occasions + Theme/Tag Toggle */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setSelectedOccasion('');
              }}
              className={`rounded-full border px-3.5 py-1.5 text-xs sm:text-sm font-medium transition-colors ${
                selectedOccasion === ''
                  ? 'border-[#a23860] bg-[#a23860] text-white!'
                  : 'border-[#e6d2db] bg-white text-[#5d3c4a] hover:border-[#c98da5]'
              }`}
            >
              All Cakes
            </button>
            {availableOccasions.map((occ) => {
              const active = selectedOccasion === occ;
              return (
                <button
                  key={occ}
                  type="button"
                  onClick={() => {
                    const nextOcc = active ? '' : occ;
                    setSelectedOccasion(nextOcc);
                    if (nextOcc && !isGenderEligibleOccasion(nextOcc)) {
                      setSelectedGender('');
                    }
                  }}
                  className={`rounded-full border px-3.5 py-1.5 text-xs sm:text-sm font-medium transition-colors ${
                    active
                      ? 'border-[#a23860] bg-[#a23860] text-white!'
                      : 'border-[#e6d2db] bg-white text-[#5d3c4a] hover:border-[#c98da5]'
                  }`}
                >
                  {occ}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            {totalAvailableTagCount > 0 && (
              <button
                type="button"
                onClick={() => setShowTagDrawer((prev) => !prev)}
                aria-expanded={showTagDrawer}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  showTagDrawer || selectedTags.length > 0
                    ? 'border-[#a23860] bg-[#fdf0f5] text-[#8c2d52]'
                    : 'border-[#dfcad4] bg-white text-[#6a4453] hover:bg-[#faf1f5]'
                }`}
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                <span>
                  Themes &amp; Tags
                  {selectedTags.length > 0 ? ` (${selectedTags.length})` : ''}
                </span>
              </button>
            )}

            {activeFilterCount > 0 && (
              <button
                type="button"
                onClick={resetAllFilters}
                className="inline-flex items-center gap-1 rounded-full border border-[#e3cad5] bg-white px-3 py-1.5 text-xs font-semibold text-[#8c2d52] hover:bg-[#f9e6ee] transition-colors"
              >
                <RotateCcw className="h-3 w-3" />
                <span>Reset</span>
              </button>
            )}
          </div>
        </div>

        {/* Secondary Row: Tiers & Gender (only options present in published cakes) */}
        {(availableTiers.length > 1 || showGenderRow) && (
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2.5 border-t border-[#f2e2e9] pt-3.5 text-xs">
            {availableTiers.length > 1 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-semibold uppercase tracking-[0.12em] text-[#8d6174] mr-1">
                  Tiers
                </span>
                {availableTiers.map((tier) => {
                  const active = selectedTiers === tier;
                  return (
                    <button
                      key={tier}
                      type="button"
                      onClick={() => setSelectedTiers(active ? '' : tier)}
                      className={`rounded-lg border px-2.5 py-1 font-medium transition-colors tabular-nums ${
                        active
                          ? 'border-[#a23860] bg-[#a23860] text-white!'
                          : 'border-[#e6d2db] bg-white text-[#5d3c4a] hover:border-[#c98da5]'
                      }`}
                    >
                      {tier} {tier === '1' ? 'tier' : 'tiers'}
                    </button>
                  );
                })}
              </div>
            )}

            {showGenderRow && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-semibold uppercase tracking-[0.12em] text-[#8d6174] mr-1">
                  For
                </span>
                {availableGenders.map((g) => {
                  const active = selectedGender === g;
                  return (
                    <button
                      key={g}
                      type="button"
                      onClick={() => setSelectedGender(active ? '' : g)}
                      className={`rounded-lg border px-2.5 py-1 font-medium transition-colors ${
                        active
                          ? 'border-[#a23860] bg-[#a23860] text-white!'
                          : 'border-[#e6d2db] bg-white text-[#5d3c4a] hover:border-[#c98da5]'
                      }`}
                    >
                      {g}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Expandable 6-Group Tag Drawer (only shows tags used by published cakes) */}
        {showTagDrawer && availableTagsByGroup.length > 0 && (
          <div className="border-t border-[#f2e2e9] pt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
            {availableTagsByGroup.map((group) => (
              <div key={group.id} className="space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#5b3b49]">
                  <span aria-hidden="true">{group.emoji}</span>
                  <span>{group.label}</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {group.tags.map((tagName) => {
                    const active = selectedTags.some(
                      (t) => normaliseTagKey(t) === normaliseTagKey(tagName)
                    );
                    return (
                      <button
                        key={tagName}
                        type="button"
                        onClick={() => toggleTagFilter(tagName)}
                        className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                          active
                            ? 'border-[#a23860] bg-[#a23860] text-white!'
                            : 'border-[#e6d2db] bg-white text-[#5d3c4a] hover:border-[#c98da5]'
                        }`}
                      >
                        {tagName}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Active Filter Summary */}
        {activeFilterCount > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#f2e2e9] pt-3 text-xs text-[#7d5867]">
            <div className="flex flex-wrap items-center gap-1.5">
              <span>
                Showing <strong className="text-[#4a3039] tabular-nums">{filteredCakes.length}</strong> of{' '}
                <strong className="text-[#4a3039] tabular-nums">{cakes.length}</strong> cakes
              </span>
              {selectedTags.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => toggleTagFilter(tag)}
                  className="inline-flex items-center gap-1 rounded-md bg-[#f5dfe8] px-2 py-0.5 font-semibold text-[#7d2447] hover:bg-[#edd0dc]"
                >
                  <span>{tag}</span>
                  <span aria-hidden="true">×</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Cake Grid (Preserving exact .photo-grid and .cake-photo look & feel) */}
      {filteredCakes.length === 0 ? (
        <div className="rounded-3xl border border-[#eedae3] bg-[#fdf9fb] px-6 py-14 text-center space-y-3">
          <div className="display text-2xl text-[#4a3039]">
            No cakes match all of those filters yet
          </div>
          <div className="mx-auto max-w-md text-sm text-[#775762]">
            Every Aryana cake is made bespoke to order — even if it is not photographed here yet,
            we can design it for your celebration.
          </div>
          <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={resetAllFilters}
              className="btn btn-secondary"
            >
              Reset Filters
            </button>
            <a href="/order" className="btn btn-primary">
              Enquire About a Bespoke Design
            </a>
          </div>
        </div>
      ) : (
        <div className="photo-grid">
          {filteredCakes.map((cake, idx) => (
            <GalleryCakeCard
              key={cake.id}
              cake={cake}
              onOpen={(photoIdx) => {
                setSelectedCakeIndex(idx);
                setLightboxPhotoIndex(photoIdx);
              }}
            />
          ))}
        </div>
      )}

      {/* Lightbox Dialog with Multi-Photo Support */}
      <Dialog
        open={activeLightboxCake !== null}
        onOpenChange={(open) => {
          if (!open) {
            setSelectedCakeIndex(null);
            setLightboxPhotoIndex(0);
          }
        }}
      >
        <DialogContent className="cake-lightbox">
          {activeLightboxCake && (
            <>
              <div className="space-y-1 pr-8">
                <DialogTitle className="lightbox-title">
                  {activeLightboxImages[safeLightboxPhotoIndex]?.title?.trim() ||
                    activeLightboxCake.title}
                </DialogTitle>
                <div className="text-xs text-[#8a6473]">
                  {activeLightboxCake.occasion} · {activeLightboxCake.tiers}{' '}
                  {activeLightboxCake.tiers === '1' ? 'tier' : 'tiers'}
                  {activeLightboxCake.gender ? ` · ${activeLightboxCake.gender}` : ''}
                </div>
              </div>
              <DialogDescription className="sr-only">
                A real cake by Aryana Cakery. Use the arrow keys or buttons to browse photos and
                cakes. Press Escape to close.
              </DialogDescription>

              <div
                className="relative"
                onTouchStart={(e) => {
                  lightboxTouchX.current = e.touches[0]?.clientX ?? null;
                }}
                onTouchEnd={(e) => {
                  if (activeLightboxImages.length <= 1 || lightboxTouchX.current === null) return;
                  const endX = e.changedTouches[0]?.clientX ?? lightboxTouchX.current;
                  const diff = lightboxTouchX.current - endX;
                  lightboxTouchX.current = null;
                  if (Math.abs(diff) > 36) {
                    setLightboxPhotoIndex(
                      (i) =>
                        (i + (diff > 0 ? 1 : -1) + activeLightboxImages.length) %
                        activeLightboxImages.length
                    );
                  }
                }}
              >
                <img
                  className="lightbox-image"
                  src={activeLightboxImages[safeLightboxPhotoIndex]?.url || activeLightboxCake.coverImageUrl}
                  title={
                    activeLightboxImages[safeLightboxPhotoIndex]?.title?.trim() ||
                    activeLightboxCake.title
                  }
                  alt={
                    activeLightboxImages[safeLightboxPhotoIndex]?.alt?.trim() ||
                    activeLightboxCake.alt
                  }
                />

                {activeLightboxImages.length > 1 && (
                  <>
                    <button
                      type="button"
                      aria-label="Previous angle"
                      onClick={() =>
                        setLightboxPhotoIndex(
                          (i) =>
                            (i - 1 + activeLightboxImages.length) % activeLightboxImages.length
                        )
                      }
                      className="absolute left-3 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-[#4a3039] shadow-md hover:bg-white transition-colors"
                    >
                      <ChevronLeft className="h-5 w-5" />
                    </button>
                    <button
                      type="button"
                      aria-label="Next angle"
                      onClick={() =>
                        setLightboxPhotoIndex((i) => (i + 1) % activeLightboxImages.length)
                      }
                      className="absolute right-3 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-[#4a3039] shadow-md hover:bg-white transition-colors"
                    >
                      <ChevronRight className="h-5 w-5" />
                    </button>
                    <span className="absolute right-3 top-3 rounded-full bg-black/60 px-2.5 py-0.5 text-xs font-semibold text-white! tabular-nums">
                      Photo {safeLightboxPhotoIndex + 1} of {activeLightboxImages.length}
                    </span>
                  </>
                )}
              </div>

              {/* Thumbnail Strip for Multi-Photo Cakes */}
              {activeLightboxImages.length > 1 && (
                <div className="flex items-center justify-center gap-2 overflow-x-auto py-1">
                  {activeLightboxImages.map((img, i) => (
                    <button
                      key={`${img.url}-${i}`}
                      type="button"
                      onClick={() => setLightboxPhotoIndex(i)}
                      aria-label={`View ${img.title?.trim() || `photo ${i + 1}`}`}
                      className={`h-12 w-12 shrink-0 overflow-hidden rounded-lg border-2 transition-all ${
                        i === safeLightboxPhotoIndex
                          ? 'border-[#a23860] scale-105'
                          : 'border-transparent opacity-65 hover:opacity-100'
                      }`}
                    >
                      <img
                        src={img.url}
                        title={img.title?.trim() || activeLightboxCake.title}
                        alt={img.alt?.trim() || activeLightboxCake.title}
                        className="h-full w-full object-cover"
                      />
                    </button>
                  ))}
                </div>
              )}

              <div className="lightbox-controls">
                <button type="button" onClick={prevCake} aria-label="Previous cake">
                  <ArrowLeft />
                </button>
                <div className="text-xs text-[#7c5a68] tabular-nums">
                  {(selectedCakeIndex ?? 0) + 1} of {filteredCakes.length}
                </div>
                <a
                  href={'/order?inspiration=' + encodeURIComponent(activeLightboxCake.title)}
                  className="text-link"
                >
                  Love this style? <ArrowUpRight />
                </a>
                <button type="button" onClick={nextCake} aria-label="Next cake">
                  <ArrowRight />
                </button>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
