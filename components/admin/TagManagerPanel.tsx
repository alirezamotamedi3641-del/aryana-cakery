'use client';

import { useMemo, useState } from 'react';
import { Check, Pencil, Plus, Search, Tag, Trash2, X } from 'lucide-react';
import {
  TAG_GROUPS,
  normaliseTagKey,
  type GalleryCakeRecord,
  type GalleryTagRecord,
  type TagGroupId,
} from '@/lib/media-taxonomy';
import {
  createTagRecord,
  deleteTagRecord,
  updateTagRecord,
} from '@/lib/media-store';

interface TagManagerPanelProps {
  tags: GalleryTagRecord[];
  cakes: GalleryCakeRecord[];
  adminUid: string;
  onTagsChanged: () => Promise<void>;
}

export function TagManagerPanel({
  tags,
  cakes,
  adminUid,
  onTagsChanged,
}: TagManagerPanelProps) {
  const [newTagName, setNewTagName] = useState('');
  const [newTagGroup, setNewTagGroup] = useState<TagGroupId>('birthday-themes');
  const [searchQuery, setSearchQuery] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editGroup, setEditGroup] = useState<TagGroupId>('birthday-themes');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const usageByTagKey = useMemo(() => {
    const counts = new Map<string, number>();
    for (const cake of cakes) {
      for (const tag of cake.tags) {
        const key = normaliseTagKey(tag);
        counts.set(key, (counts.get(key) ?? 0) + 1);
      }
    }
    return counts;
  }, [cakes]);

  async function handleAddTag(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    const trimmed = newTagName.trim();
    if (!trimmed) {
      setFeedback({ type: 'err', text: 'Please enter a tag name.' });
      return;
    }

    const existsInGroup = tags.some(
      (t) => t.group === newTagGroup && normaliseTagKey(t.name) === normaliseTagKey(trimmed)
    );
    if (existsInGroup) {
      setFeedback({ type: 'err', text: `“${trimmed}” already exists in this group.` });
      return;
    }

    setBusy(true);
    try {
      await createTagRecord(trimmed, newTagGroup, adminUid, false);
      setNewTagName('');
      await onTagsChanged();
      setFeedback({ type: 'ok', text: `Added tag “${trimmed}”.` });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not create tag.',
      });
    } finally {
      setBusy(false);
    }
  }

  function startEditing(tag: GalleryTagRecord) {
    setEditingId(tag.id);
    setEditName(tag.name);
    setEditGroup(tag.group);
    setConfirmDeleteId(null);
    setFeedback(null);
  }

  async function handleSaveEdit(tag: GalleryTagRecord) {
    setFeedback(null);
    const trimmed = editName.trim();
    if (!trimmed) {
      setFeedback({ type: 'err', text: 'Tag name cannot be empty.' });
      return;
    }

    const duplicate = tags.some(
      (t) =>
        t.id !== tag.id &&
        t.group === editGroup &&
        normaliseTagKey(t.name) === normaliseTagKey(trimmed)
    );
    if (duplicate) {
      setFeedback({ type: 'err', text: `“${trimmed}” already exists in that group.` });
      return;
    }

    setBusy(true);
    try {
      const affectedCakes =
        normaliseTagKey(tag.name) !== normaliseTagKey(trimmed)
          ? cakes
              .filter((c) =>
                c.tags.some((t) => normaliseTagKey(t) === normaliseTagKey(tag.name))
              )
              .map((c) => ({ id: c.id, oldName: tag.name, tags: c.tags }))
          : [];

      await updateTagRecord(tag.id, trimmed, editGroup, affectedCakes);
      setEditingId(null);
      await onTagsChanged();
      setFeedback({
        type: 'ok',
        text:
          affectedCakes.length > 0
            ? `Updated tag to “${trimmed}” and synced ${affectedCakes.length} cake${affectedCakes.length === 1 ? '' : 's'}.`
            : `Updated tag to “${trimmed}”.`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not update tag.',
      });
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(tag: GalleryTagRecord) {
    setBusy(true);
    setFeedback(null);
    try {
      await deleteTagRecord(tag.id);
      setConfirmDeleteId(null);
      await onTagsChanged();
      setFeedback({ type: 'ok', text: `Removed tag “${tag.name}”.` });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not remove tag.',
      });
    } finally {
      setBusy(false);
    }
  }

  const lowerSearch = searchQuery.trim().toLowerCase();

  return (
    <div className="space-y-6">
      {/* Add Custom Tag Bar */}
      <form
        onSubmit={handleAddTag}
        className="rounded-2xl border border-[#ead7df] bg-white p-5 shadow-[0_8px_30px_rgba(147,94,114,0.06)]"
      >
        <div className="mb-3 flex items-center gap-2 text-[#4a3039]">
          <Tag className="h-4 w-4 text-[#a23860]" />
          <span className="display text-lg font-medium">Create Custom Tag</span>
        </div>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-[1.2fr_1fr_auto]">
          <input
            type="text"
            value={newTagName}
            onChange={(e) => setNewTagName(e.target.value)}
            placeholder="e.g. Floral Arch, Halal-Friendly, Harry Potter…"
            maxLength={80}
            className="h-11 rounded-xl border border-[#eadde3] bg-[#fdf9fb] px-3.5 text-sm text-[#4a3039] placeholder:text-[#977b87] focus:outline-2 focus:outline-[#a23860]"
          />
          <select
            value={newTagGroup}
            onChange={(e) => setNewTagGroup(e.target.value as TagGroupId)}
            aria-label="Tag category group"
            className="h-11 rounded-xl border border-[#eadde3] bg-[#fdf9fb] px-3.5 text-sm text-[#4a3039] focus:outline-2 focus:outline-[#a23860]"
          >
            {TAG_GROUPS.map((group) => (
              <option key={group.id} value={group.id}>
                {group.emoji} {group.label}
              </option>
            ))}
          </select>
          <button
            type="submit"
            disabled={busy}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[#a23860] px-5 text-sm font-semibold text-white! hover:bg-[#862747] disabled:opacity-60 transition-colors whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            <span>Add Tag</span>
          </button>
        </div>

        {feedback && (
          <div
            role="status"
            className={`mt-3 rounded-xl px-3.5 py-2.5 text-sm ${
              feedback.type === 'ok'
                ? 'bg-[#eef6f1] text-[#335a43] border border-[#cde0d4]'
                : 'bg-[#fff0f2] text-[#a1243d] border border-[#f5ccd4]'
            }`}
          >
            {feedback.text}
          </div>
        )}
      </form>

      {/* Search Bar */}
      <div className="relative">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#916e7d]" />
        <input
          type="search"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Filter tags across all six groups…"
          className="h-11 w-full rounded-xl border border-[#ead7df] bg-white pl-10 pr-4 text-sm text-[#4a3039] placeholder:text-[#977b87] focus:outline-2 focus:outline-[#a23860]"
        />
      </div>

      {/* Six Tag Groups */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {TAG_GROUPS.map((group) => {
          const groupTags = tags.filter(
            (t) =>
              t.group === group.id &&
              (!lowerSearch || t.name.toLowerCase().includes(lowerSearch))
          );

          return (
            <div
              key={group.id}
              className="rounded-2xl border border-[#ead7df] bg-white p-5 shadow-[0_6px_24px_rgba(147,94,114,0.05)]"
            >
              <div className="mb-3.5 flex items-center justify-between gap-2 border-b border-[#f3e6ec] pb-3">
                <div className="flex items-center gap-2">
                  <span aria-hidden="true">{group.emoji}</span>
                  <span className="font-semibold text-[0.95rem] text-[#4a3039]">
                    {group.label}
                  </span>
                </div>
                <span className="text-xs text-[#8a6a78] tabular-nums">
                  {groupTags.length} tag{groupTags.length === 1 ? '' : 's'}
                </span>
              </div>

              {groupTags.length === 0 ? (
                <div className="py-4 text-center text-xs text-[#8e6f7d]">
                  No matching tags in this group.
                </div>
              ) : (
                <ul className="m-0 list-none space-y-2 p-0">
                  {groupTags.map((tag) => {
                    const usedCount = usageByTagKey.get(normaliseTagKey(tag.name)) ?? 0;
                    const isEditing = editingId === tag.id;
                    const isConfirmingDelete = confirmDeleteId === tag.id;

                    if (isEditing) {
                      return (
                        <li
                          key={tag.id}
                          className="rounded-xl border border-[#d6aab9] bg-[#fdf5f8] p-3 space-y-2.5"
                        >
                          <input
                            type="text"
                            value={editName}
                            onChange={(e) => setEditName(e.target.value)}
                            maxLength={80}
                            className="h-9 w-full rounded-lg border border-[#dfc1ce] bg-white px-3 text-sm text-[#4a3039]"
                          />
                          <div className="flex flex-wrap items-center gap-2">
                            <select
                              value={editGroup}
                              onChange={(e) => setEditGroup(e.target.value as TagGroupId)}
                              className="h-9 flex-1 rounded-lg border border-[#dfc1ce] bg-white px-2.5 text-xs text-[#4a3039]"
                            >
                              {TAG_GROUPS.map((g) => (
                                <option key={g.id} value={g.id}>
                                  {g.emoji} {g.label}
                                </option>
                              ))}
                            </select>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleSaveEdit(tag)}
                              className="inline-flex h-9 items-center gap-1 rounded-lg bg-[#a23860] px-3 text-xs font-semibold text-white! hover:bg-[#862747]"
                            >
                              <Check className="h-3.5 w-3.5" />
                              Save
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              className="inline-flex h-9 items-center gap-1 rounded-lg border border-[#dfcad4] bg-white px-2.5 text-xs text-[#6e4a59] hover:bg-[#f8ecf1]"
                            >
                              <X className="h-3.5 w-3.5" />
                              Cancel
                            </button>
                          </div>
                        </li>
                      );
                    }

                    return (
                      <li
                        key={tag.id}
                        className="flex items-center justify-between gap-2 rounded-xl border border-[#f2e6eb] bg-[#fdfafc] px-3 py-2 text-sm"
                      >
                        <div className="min-w-0 flex items-center gap-2">
                          <span className="truncate font-medium text-[#4a3039]">
                            {tag.name}
                          </span>
                          <span className="shrink-0 text-xs text-[#8d6e7c] tabular-nums">
                            · {usedCount} cake{usedCount === 1 ? '' : 's'}
                          </span>
                        </div>

                        {isConfirmingDelete ? (
                          <div className="flex shrink-0 items-center gap-1.5">
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleDelete(tag)}
                              className="rounded-lg bg-[#b32438] px-2.5 py-1 text-xs font-semibold text-white! hover:bg-[#8f1b2b]"
                            >
                              Remove
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="rounded-lg border border-[#e3d2da] bg-white px-2 py-1 text-xs text-[#6d4b5a]"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <div className="flex shrink-0 items-center gap-1">
                            <button
                              type="button"
                              onClick={() => startEditing(tag)}
                              aria-label={`Rename ${tag.name}`}
                              className="flex h-8 w-8 items-center justify-center rounded-lg text-[#7c5868] hover:bg-[#f6e4ec] hover:text-[#a23860] transition-colors"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setConfirmDeleteId(tag.id);
                                setEditingId(null);
                              }}
                              aria-label={`Delete ${tag.name}`}
                              className="flex h-8 w-8 items-center justify-center rounded-lg text-[#8d6274] hover:bg-[#ffeef1] hover:text-[#b32438] transition-colors"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
