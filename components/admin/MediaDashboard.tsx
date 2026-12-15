'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  Copy,
  Database,
  ExternalLink,
  Eye,
  EyeOff,
  Grid2x2,
  Images,
  KeyRound,
  LayoutDashboard,
  ListChecks,
  LoaderCircle,
  Lock,
  LogOut,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Tag,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { AUTHORISED_ADMIN_EMAILS, auth, googleProvider } from '@/lib/firebase';
import {
  LEGACY_GALLERY_SEEDS,
  MEDIA_GENDERS,
  MEDIA_OCCASIONS,
  MEDIA_TIERS,
  PREDEFINED_TAGS,
  buildTagDocId,
  normaliseTagKey,
  type GalleryCakeRecord,
  type GalleryTagRecord,
} from '@/lib/media-taxonomy';
import {
  addAuthorisedAdmin,
  deleteCakeRecord,
  fetchAllCakesAdmin,
  fetchAllTagsAdmin,
  fetchAuthorisedAdmins,
  importLegacyCakesAndPredefinedTags,
  removeAuthorisedAdmin,
  toggleCakePublished,
  verifyFirebaseAdmin,
  type AdminUserRecord,
} from '@/lib/media-store';
import { AdminErrorBoundary } from './AdminErrorBoundary';
import { CakeEditorForm } from './CakeEditorForm';
import { TagManagerPanel } from './TagManagerPanel';

type DashboardTab = 'overview' | 'library' | 'editor' | 'manage' | 'tags';

const STORAGE_RULES_SNIPPET = `rules_version = '2';

// Apply these rules in Firebase Console -> Storage -> Rules
// Project: aryana-cackery-leeds
// Bucket: aryana-cackery-leeds.firebasestorage.app

service firebase.storage {
  match /b/{bucket}/o {
    function isAuthorisedAdmin() {
      return request.auth != null
        && request.auth.token.email_verified == true
        && request.auth.token.email in [
          'alirezamotamedi3641@gmail.com'
        ];
    }

    function isValidGalleryImage() {
      return request.resource != null
        && request.resource.size <= 10 * 1024 * 1024
        && request.resource.contentType.matches('image/(jpeg|png|webp|gif|avif)');
    }

    // Known public media folder: existing hero video (direct get only, admin-only listing, read-only)
    match /videos/{allPaths=**} {
      allow get: if true;
      allow list: if isAuthorisedAdmin();
      allow write: if false;
    }

    // Known public media folder: website images if stored in /images/ (direct get only, admin-only listing, read-only)
    match /images/{allPaths=**} {
      allow get: if true;
      allow list: if isAuthorisedAdmin();
      allow write: if false;
    }

    // Known public media folder: published cake gallery images (direct get only, admin-only listing & management)
    match /gallery/published/{allPaths=**} {
      allow get: if true;
      allow list: if isAuthorisedAdmin();
      allow create, update: if isAuthorisedAdmin() && isValidGalleryImage();
      allow delete: if isAuthorisedAdmin();
    }

    // Private draft gallery images: strictly admin-only viewing, listing and management
    match /gallery/drafts/{allPaths=**} {
      allow get, list: if isAuthorisedAdmin();
      allow create, update: if isAuthorisedAdmin() && isValidGalleryImage();
      allow delete: if isAuthorisedAdmin();
    }

    // Default for all other folders and root files: admin-only read/list, no public access, no writes
    match /{allPaths=**} {
      allow get, list: if isAuthorisedAdmin();
      allow write: if false;
    }
  }
}`;

function MediaDashboardInner() {
  // Step 1: Server-side PIN session (kept in React memory only)
  const [pinInput, setPinInput] = useState('');
  const [pinToken, setPinToken] = useState<string | null>(null);
  const [pinLoading, setPinLoading] = useState(false);
  const [pinError, setPinError] = useState('');

  // Step 2: Firebase Google Sign-In & authorisation
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [adminCheckLoading, setAdminCheckLoading] = useState(false);
  const [isAuthorisedAdmin, setIsAuthorisedAdmin] = useState(false);
  const [isPrimaryAdmin, setIsPrimaryAdmin] = useState(false);
  const [authError, setAuthError] = useState('');

  // Dashboard data
  const [activeTab, setActiveTab] = useState<DashboardTab>('overview');
  const [cakes, setCakes] = useState<GalleryCakeRecord[]>([]);
  const [tags, setTags] = useState<GalleryTagRecord[]>([]);
  const [extraAdmins, setExtraAdmins] = useState<AdminUserRecord[]>([]);
  const [dataLoading, setDataLoading] = useState(false);
  const [dataError, setDataError] = useState('');
  const [banner, setBanner] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Editor & table state
  const [editingCake, setEditingCake] = useState<GalleryCakeRecord | null>(null);
  const [importingLegacy, setImportingLegacy] = useState(false);
  const [busyCakeId, setBusyCakeId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Library filter state
  const [searchQuery, setSearchQuery] = useState('');
  const [filterOccasion, setFilterOccasion] = useState('');
  const [filterGender, setFilterGender] = useState('');
  const [filterTiers, setFilterTiers] = useState('');
  const [filterTag, setFilterTag] = useState('');
  const [filterStatus, setFilterStatus] = useState<'all' | 'published' | 'draft'>('all');

  // Storage rules helper & Admin manager
  const [copiedRules, setCopiedRules] = useState(false);
  const [newAdminUid, setNewAdminUid] = useState('');
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [savingAdmin, setSavingAdmin] = useState(false);
  const storageRulesRef = useRef<HTMLDivElement>(null);

  // Observe Firebase Auth state
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      if (!user) {
        setIsAuthorisedAdmin(false);
        setIsPrimaryAdmin(false);
        return;
      }
      setAdminCheckLoading(true);
      try {
        const result = await verifyFirebaseAdmin(user);
        setIsAuthorisedAdmin(result.authorised);
        setIsPrimaryAdmin(result.isPrimary);
      } finally {
        setAdminCheckLoading(false);
      }
    });
    return () => unsubscribe();
  }, []);

  const loadDashboardData = useCallback(async () => {
    if (!pinToken || !firebaseUser || !isAuthorisedAdmin) return;
    setDataLoading(true);
    setDataError('');
    try {
      const [fetchedCakes, fetchedTags] = await Promise.all([
        fetchAllCakesAdmin(),
        fetchAllTagsAdmin(),
      ]);
      setCakes(fetchedCakes);
      setTags(fetchedTags);

      if (isPrimaryAdmin) {
        try {
          const adminsList = await fetchAuthorisedAdmins();
          setExtraAdmins(adminsList);
        } catch {
          // Non-critical if admins collection is empty
        }
      }
    } catch (err) {
      setDataError(
        err instanceof Error ? err.message : 'Could not load gallery records from Firestore.'
      );
    } finally {
      setDataLoading(false);
    }
  }, [pinToken, firebaseUser, isAuthorisedAdmin, isPrimaryAdmin]);

  useEffect(() => {
    if (pinToken && firebaseUser && isAuthorisedAdmin) {
      void loadDashboardData();
    }
  }, [pinToken, firebaseUser, isAuthorisedAdmin, loadDashboardData]);

  // PIN verification handler
  async function handlePinSubmit(e: React.FormEvent) {
    e.preventDefault();
    setPinError('');
    if (!pinInput.trim()) {
      setPinError('Please enter the access PIN.');
      return;
    }

    setPinLoading(true);
    try {
      const response = await fetch('/api/admin/pin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin: pinInput.trim() }),
      });
      const data = (await response.json()) as {
        authenticated?: boolean;
        token?: string;
        error?: string;
      };
      if (!response.ok || !data.authenticated || !data.token) {
        setPinError(data.error || 'Incorrect PIN. Please try again.');
        return;
      }
      setPinToken(data.token);
      setPinInput('');
    } catch {
      setPinError('Could not connect to the verification service. Please try again.');
    } finally {
      setPinLoading(false);
    }
  }

  async function handleGoogleSignIn() {
    setAuthError('');
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Google Sign-In did not complete.';
      if (!message.toLowerCase().includes('closed-by-user')) {
        setAuthError(message);
      }
    }
  }

  async function handleLockAndSignOut() {
    setPinToken(null);
    setBanner(null);
    setEditingCake(null);
    setActiveTab('overview');
    try {
      await fetch('/api/admin/pin', { method: 'DELETE' });
    } catch {
      // Ignore network error during logout
    }
    try {
      await signOut(auth);
    } catch {
      // Ignore sign out error
    }
  }

  // Legacy 11 cakes & 42 predefined tags import status
  const missingLegacyCount = useMemo(() => {
    const existingIds = new Set(cakes.map((c) => c.id));
    return LEGACY_GALLERY_SEEDS.filter((seed) => !existingIds.has(seed.id)).length;
  }, [cakes]);

  const missingTagCount = useMemo(() => {
    const existingIds = new Set(tags.map((t) => t.id));
    return PREDEFINED_TAGS.filter((t) => !existingIds.has(buildTagDocId(t.group, t.name))).length;
  }, [tags]);

  async function handleImportLegacy() {
    if (!firebaseUser) return;
    setImportingLegacy(true);
    setBanner(null);
    try {
      const existingCakeIds = new Set(cakes.map((c) => c.id));
      const existingTagIds = new Set(tags.map((t) => t.id));
      const { importedCakes, importedTags } = await importLegacyCakesAndPredefinedTags(
        firebaseUser.uid,
        existingCakeIds,
        existingTagIds
      );
      await loadDashboardData();
      setBanner({
        type: 'ok',
        text: `Imported ${importedCakes} existing cake${importedCakes === 1 ? '' : 's'} and ${importedTags} predefined tag${importedTags === 1 ? '' : 's'} into Firestore.`,
      });
    } catch (err) {
      setBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not import existing gallery items.',
      });
    } finally {
      setImportingLegacy(false);
    }
  }

  async function handleTogglePublish(cake: GalleryCakeRecord) {
    if (!pinToken) return;
    setBusyCakeId(cake.id);
    setBanner(null);
    try {
      await toggleCakePublished(cake, !cake.published, pinToken, cakes);
      await loadDashboardData();
      setBanner({
        type: 'ok',
        text: cake.published
          ? `“${cake.title}” has been unpublished and its gallery photos are now private in /gallery/drafts/.`
          : `“${cake.title}” is now live on the public gallery with its photos published in /gallery/published/.`,
      });
    } catch (err) {
      setBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not update publishing status.',
      });
    } finally {
      setBusyCakeId(null);
    }
  }

  async function handleDeleteCake(cake: GalleryCakeRecord) {
    setBusyCakeId(cake.id);
    setBanner(null);
    try {
      await deleteCakeRecord(cake.id);
      setConfirmDeleteId(null);
      if (editingCake?.id === cake.id) {
        setEditingCake(null);
      }
      await loadDashboardData();
      setBanner({
        type: 'ok',
        text: `Removed “${cake.title}” from the gallery database. Original image files in Storage remain untouched.`,
      });
    } catch (err) {
      setBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not delete cake record.',
      });
    } finally {
      setBusyCakeId(null);
    }
  }

  async function handleCopyStorageRules() {
    try {
      await navigator.clipboard.writeText(STORAGE_RULES_SNIPPET);
      setCopiedRules(true);
      setTimeout(() => setCopiedRules(false), 2500);
    } catch {
      setBanner({ type: 'err', text: 'Could not copy automatically — please select and copy the rules box below.' });
    }
  }

  async function handleAddAdmin(e: React.FormEvent) {
    e.preventDefault();
    if (!firebaseUser) return;
    if (!newAdminUid.trim() || !newAdminEmail.trim().includes('@')) {
      setBanner({ type: 'err', text: 'Please enter both a valid Firebase User UID and Google email address.' });
      return;
    }
    setSavingAdmin(true);
    setBanner(null);
    try {
      await addAuthorisedAdmin(newAdminUid, newAdminEmail, firebaseUser.uid);
      setNewAdminUid('');
      setNewAdminEmail('');
      await loadDashboardData();
      setBanner({ type: 'ok', text: `Authorised ${newAdminEmail.trim().toLowerCase()} as a gallery admin.` });
    } catch (err) {
      setBanner({ type: 'err', text: err instanceof Error ? err.message : 'Could not add authorised admin.' });
    } finally {
      setSavingAdmin(false);
    }
  }

  async function handleRemoveAdmin(uid: string) {
    setSavingAdmin(true);
    setBanner(null);
    try {
      await removeAuthorisedAdmin(uid);
      await loadDashboardData();
      setBanner({ type: 'ok', text: 'Removed admin access for that account.' });
    } catch (err) {
      setBanner({ type: 'err', text: err instanceof Error ? err.message : 'Could not remove admin.' });
    } finally {
      setSavingAdmin(false);
    }
  }

  function handleShowStorageRulesHelp() {
    setActiveTab('overview');
    setTimeout(() => {
      storageRulesRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 100);
  }

  // Metrics & filtered lists
  const publishedCount = useMemo(() => cakes.filter((c) => c.published).length, [cakes]);
  const draftCount = cakes.length - publishedCount;

  const filteredCakes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return cakes.filter((cake) => {
      if (filterStatus === 'published' && !cake.published) return false;
      if (filterStatus === 'draft' && cake.published) return false;
      if (filterOccasion && cake.occasion !== filterOccasion) return false;
      if (filterGender && cake.gender !== filterGender) return false;
      if (filterTiers && cake.tiers !== filterTiers) return false;
      if (
        filterTag &&
        !cake.tags.some((t) => normaliseTagKey(t) === normaliseTagKey(filterTag))
      ) {
        return false;
      }
      if (q) {
        const hay = `${cake.title} ${cake.alt} ${cake.occasion} ${cake.tags.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [cakes, searchQuery, filterStatus, filterOccasion, filterGender, filterTiers, filterTag]);

  const hasActiveFilters = Boolean(
    searchQuery || filterOccasion || filterGender || filterTiers || filterTag || filterStatus !== 'all'
  );

  // ---------------------------------------------------------
  // Gate 1: Server-side PIN Entry
  // ---------------------------------------------------------
  if (!pinToken) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-[#fdf3f7] via-[#fffcfd] to-[#f8ecf1] px-4 py-12 flex flex-col items-center justify-center">
        <div className="w-full max-w-md rounded-3xl border border-[#ead7df] bg-white p-7 sm:p-9 shadow-[0_20px_60px_rgba(120,66,89,0.1)]">
          <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#f9e8ef] text-[#a23860]">
            <Lock className="h-6 w-6" />
          </div>

          <div className="text-center">
            <div className="text-[0.7rem] font-bold uppercase tracking-[0.2em] text-[#9c637a]">
              Aryana Cakery · Private Studio
            </div>
            <h1 className="display mt-2 text-3xl text-[#4a3039]">Media Dashboard</h1>
            <div className="mt-2 text-sm text-[#775762]">
              Step 1 of 2: Enter your private studio PIN to unlock the admin workspace.
            </div>
          </div>

          <form onSubmit={handlePinSubmit} className="mt-7 space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="admin-pin-input" className="block text-xs font-semibold uppercase tracking-[0.12em] text-[#7c5363]">
                Access PIN
              </label>
              <div className="relative">
                <KeyRound className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9a7282]" />
                <input
                  id="admin-pin-input"
                  type="password"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  value={pinInput}
                  onChange={(e) => setPinInput(e.target.value)}
                  placeholder="Enter PIN"
                  maxLength={12}
                  autoFocus
                  className="h-12 w-full rounded-xl border border-[#e3cdd7] bg-[#fdf9fb] pl-10 pr-4 text-center text-lg tracking-[0.3em] text-[#4a3039] placeholder:tracking-normal placeholder:text-sm placeholder:text-[#9c7d8a] focus:outline-2 focus:outline-[#a23860]"
                />
              </div>
            </div>

            {pinError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-[#f5ccd4] bg-[#fff0f2] px-3.5 py-2.5 text-sm text-[#a1243d]"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{pinError}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={pinLoading}
              className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#a23860] px-6 text-sm font-semibold text-white! shadow-[0_8px_22px_rgba(162,56,96,0.24)] hover:bg-[#862747] disabled:opacity-60 transition-colors"
            >
              {pinLoading ? (
                <>
                  <LoaderCircle className="h-4 w-4 animate-spin" />
                  <span>Verifying PIN…</span>
                </>
              ) : (
                <span>Continue to Google Sign-In</span>
              )}
            </button>
          </form>

          <div className="mt-6 border-t border-[#f2e6eb] pt-5 text-center">
            <a
              href="/"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#8c5469]! hover:text-[#a23860]!"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Return to Aryana Cakery website</span>
            </a>
          </div>
        </div>
      </div>
    );
  }

  // ---------------------------------------------------------
  // Gate 2: Firebase Google Sign-In & Authorisation Check
  // ---------------------------------------------------------
  if (!authReady || adminCheckLoading) {
    return (
      <div className="min-h-screen bg-[#fffcfd] flex items-center justify-center p-6">
        <div className="flex items-center gap-3 rounded-2xl border border-[#ead7df] bg-white px-6 py-4 text-sm text-[#6b4856] shadow-sm">
          <LoaderCircle className="h-5 w-5 animate-spin text-[#a23860]" />
          <span>Checking authorised studio account…</span>
        </div>
      </div>
    );
  }

  if (!firebaseUser || !isAuthorisedAdmin) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-[#fdf3f7] via-[#fffcfd] to-[#f8ecf1] px-4 py-12 flex flex-col items-center justify-center">
        <div className="w-full max-w-md rounded-3xl border border-[#ead7df] bg-white p-7 sm:p-9 shadow-[0_20px_60px_rgba(120,66,89,0.1)] text-center">
          <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#eef6f1] text-[#3f6f52]">
            <ShieldCheck className="h-6 w-6" />
          </div>

          <div className="text-[0.7rem] font-bold uppercase tracking-[0.2em] text-[#9c637a]">
            Step 2 of 2 · PIN Verified
          </div>
          <h1 className="display mt-2 text-3xl text-[#4a3039]">Authorised Google Sign-In</h1>

          {firebaseUser && !isAuthorisedAdmin ? (
            <div className="mt-4 space-y-4">
              <div className="rounded-2xl border border-[#f5ccd4] bg-[#fff0f2] p-4 text-left text-sm text-[#98253d] space-y-2">
                <div className="font-semibold">This Google account is not authorised</div>
                <div>
                  Signed in as <strong>{firebaseUser.email}</strong>. Only explicitly authorised
                  Aryana Cakery studio accounts can manage gallery photos and Firestore data.
                </div>
                <div className="rounded-lg bg-white/80 p-2 text-xs text-[#6d3746] break-all font-mono">
                  UID: {firebaseUser.uid}
                </div>
                <div className="text-xs text-[#7d3749]">
                  If you would like this account to have admin access, share the UID above with the
                  primary studio admin to add it in the Overview settings.
                </div>
              </div>

              <button
                type="button"
                onClick={async () => {
                  await signOut(auth);
                  setAuthError('');
                }}
                className="flex h-11 w-full items-center justify-center gap-2 rounded-full border border-[#d6aab9] bg-white px-5 text-sm font-semibold text-[#6c3d50] hover:bg-[#f8e5ec] transition-colors"
              >
                <LogOut className="h-4 w-4" />
                <span>Sign out and try another Google account</span>
              </button>
            </div>
          ) : (
            <div className="mt-4 space-y-5">
              <div className="text-sm text-[#775762]">
                Sign in with your authorised Google account to upload images to Firebase Storage
                and edit live gallery cakes.
              </div>

              {authError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl border border-[#f5ccd4] bg-[#fff0f2] px-3.5 py-2.5 text-left text-sm text-[#a1243d]"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{authError}</span>
                </div>
              )}

              <button
                type="button"
                onClick={handleGoogleSignIn}
                className="flex h-12 w-full items-center justify-center gap-2.5 rounded-full bg-[#a23860] px-6 text-sm font-semibold text-white! shadow-[0_8px_22px_rgba(162,56,96,0.24)] hover:bg-[#862747] transition-colors"
              >
                <ShieldCheck className="h-4 w-4" />
                <span>Sign in with Google</span>
              </button>
            </div>
          )}

          <div className="mt-6 flex items-center justify-between border-t border-[#f2e6eb] pt-5 text-xs">
            <button
              type="button"
              onClick={handleLockAndSignOut}
              className="font-semibold text-[#8c5469] hover:text-[#a23860]"
            >
              Lock dashboard
            </button>
            <a
              href="/"
              className="font-semibold text-[#8c5469]! hover:text-[#a23860]!"
            >
              Back to website
            </a>
          </div>
        </div>
      </div>
    );
  }

  // ---------------------------------------------------------
  // Authenticated Private Admin Dashboard
  // ---------------------------------------------------------
  const navItems: { id: DashboardTab; label: string; icon: React.ReactNode; count?: number }[] = [
    { id: 'overview', label: 'Overview', icon: <LayoutDashboard className="h-4 w-4" /> },
    { id: 'library', label: 'Media Library', icon: <Grid2x2 className="h-4 w-4" />, count: cakes.length },
    {
      id: 'editor',
      label: editingCake ? 'Edit Cake' : 'Add New Cake',
      icon: <Plus className="h-4 w-4" />,
    },
    { id: 'manage', label: 'Manage Cakes', icon: <ListChecks className="h-4 w-4" />, count: cakes.length },
    { id: 'tags', label: 'Manage Tags', icon: <Tag className="h-4 w-4" />, count: tags.length },
  ];

  return (
    <div className="min-h-screen bg-[#fdf9fb] text-[#4a3039]">
      {/* Top Studio Header */}
      <header className="sticky top-0 z-30 border-b border-[#ead7df] bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#a23860] text-white!">
              <Images className="h-5 w-5" />
            </div>
            <div>
              <div className="display text-lg font-medium leading-tight text-[#4a3039]">
                Aryana Cakery Media Studio
              </div>
              <div className="text-xs text-[#866472]">
                Signed in as {firebaseUser.email}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <a
              href="/gallery"
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[#dfcad4] bg-white px-3.5 text-xs font-semibold text-[#6c3d50]! hover:bg-[#f8e5ec] transition-colors"
            >
              <span>View Live Gallery</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
            <button
              type="button"
              onClick={() => void loadDashboardData()}
              disabled={dataLoading}
              aria-label="Refresh data"
              className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[#dfcad4] bg-white text-[#6c3d50] hover:bg-[#f8e5ec] disabled:opacity-50 transition-colors"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${dataLoading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={handleLockAndSignOut}
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[#e5ccd6] bg-[#fdf3f7] px-3.5 text-xs font-semibold text-[#8c2d52] hover:bg-[#f8e1eb] transition-colors"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <nav
          aria-label="Media dashboard sections"
          className="mx-auto flex max-w-7xl items-center gap-1 overflow-x-auto px-4 pb-2.5 sm:px-6"
        >
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (item.id === 'editor' && activeTab !== 'editor') {
                    setEditingCake(null);
                  }
                  setActiveTab(item.id);
                }}
                className={`inline-flex shrink-0 items-center gap-2 rounded-xl px-3.5 py-2 text-xs sm:text-sm font-semibold transition-colors ${
                  active
                    ? 'bg-[#a23860] text-white!'
                    : 'text-[#6c4857] hover:bg-[#f8e9f0] hover:text-[#4a3039]'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
                {typeof item.count === 'number' && (
                  <span
                    className={`rounded-md px-1.5 py-0.5 text-[0.68rem] tabular-nums ${
                      active ? 'bg-white/20 text-white!' : 'bg-[#f4e5ec] text-[#7c4d61]'
                    }`}
                  >
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8 space-y-6">
        {/* Global Feedback Banner */}
        {banner && (
          <div
            role="status"
            className={`flex items-start justify-between gap-3 rounded-2xl border px-4 py-3 text-sm ${
              banner.type === 'ok'
                ? 'border-[#cde0d4] bg-[#eef6f1] text-[#335a43]'
                : 'border-[#f5ccd4] bg-[#fff0f2] text-[#a1243d]'
            }`}
          >
            <span>{banner.text}</span>
            <button
              type="button"
              onClick={() => setBanner(null)}
              className="text-xs font-semibold underline underline-offset-2 shrink-0"
            >
              Dismiss
            </button>
          </div>
        )}

        {dataError && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-2xl border border-[#f5ccd4] bg-[#fff0f2] px-4 py-3.5 text-sm text-[#a1243d]"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{dataError}</span>
          </div>
        )}

        {/* One-Click Import Banner if any of the 11 existing cakes or 42 predefined tags are not yet in Firestore */}
        {(missingLegacyCount > 0 || missingTagCount > 0) && !dataLoading && (
          <div className="flex flex-col gap-4 rounded-2xl border border-[#dfb4c6] bg-gradient-to-r from-[#fdf0f6] to-[#fff7fa] p-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.14em] text-[#a23860]">
                <Database className="h-3.5 w-3.5" />
                <span>Initial Gallery Migration Ready</span>
              </div>
              <div className="text-base font-semibold text-[#4a3039]">
                Import existing website cakes &amp; predefined tags into Firestore
              </div>
              <div className="text-xs sm:text-sm text-[#775762]">
                {missingLegacyCount > 0 && (
                  <span>
                    {missingLegacyCount} of {LEGACY_GALLERY_SEEDS.length} existing website cakes
                  </span>
                )}
                {missingLegacyCount > 0 && missingTagCount > 0 && ' and '}
                {missingTagCount > 0 && <span>{missingTagCount} predefined tags</span>} can be
                imported in one click. Existing images and gallery appearance are preserved.
              </div>
            </div>
            <button
              type="button"
              disabled={importingLegacy}
              onClick={handleImportLegacy}
              className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-full bg-[#a23860] px-5 text-sm font-semibold text-white! shadow-[0_6px_18px_rgba(162,56,96,0.22)] hover:bg-[#862747] disabled:opacity-60 transition-colors"
            >
              {importingLegacy ? (
                <>
                  <LoaderCircle className="h-4 w-4 animate-spin" />
                  <span>Importing…</span>
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" />
                  <span>Import Existing Cakes &amp; Tags</span>
                </>
              )}
            </button>
          </div>
        )}

        {/* 1. OVERVIEW TAB */}
        {activeTab === 'overview' && (
          <div className="space-y-6">
            {/* KPI Cards */}
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
              <div className="rounded-2xl border border-[#ead7df] bg-white p-5 shadow-[0_8px_24px_rgba(147,94,114,0.05)]">
                <div className="text-xs font-semibold uppercase tracking-[0.12em] text-[#8d6475]">
                  Total Cakes
                </div>
                <div className="display mt-2 text-4xl text-[#4a3039] tabular-nums">
                  {cakes.length}
                </div>
                <div className="mt-1 text-xs text-[#866875]">Single gallery items in Firestore</div>
              </div>
              <div className="rounded-2xl border border-[#d6e5dc] bg-white p-5 shadow-[0_8px_24px_rgba(147,94,114,0.05)]">
                <div className="text-xs font-semibold uppercase tracking-[0.12em] text-[#4c755d]">
                  Published Live
                </div>
                <div className="display mt-2 text-4xl text-[#2f5841] tabular-nums">
                  {publishedCount}
                </div>
                <div className="mt-1 text-xs text-[#698574]">Visible on /gallery right now</div>
              </div>
              <div className="rounded-2xl border border-[#ead7df] bg-white p-5 shadow-[0_8px_24px_rgba(147,94,114,0.05)]">
                <div className="text-xs font-semibold uppercase tracking-[0.12em] text-[#8d6475]">
                  Drafts
                </div>
                <div className="display mt-2 text-4xl text-[#7a4b5e] tabular-nums">
                  {draftCount}
                </div>
                <div className="mt-1 text-xs text-[#866875]">Hidden from public visitors</div>
              </div>
              <div className="rounded-2xl border border-[#ead7df] bg-white p-5 shadow-[0_8px_24px_rgba(147,94,114,0.05)]">
                <div className="text-xs font-semibold uppercase tracking-[0.12em] text-[#8d6475]">
                  Managed Tags
                </div>
                <div className="display mt-2 text-4xl text-[#4a3039] tabular-nums">
                  {tags.length}
                </div>
                <div className="mt-1 text-xs text-[#866875]">Across all 6 tag categories</div>
              </div>
            </div>

            {/* Quick Actions */}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <button
                type="button"
                onClick={() => {
                  setEditingCake(null);
                  setActiveTab('editor');
                }}
                className="flex items-start gap-4 rounded-2xl border border-[#dfb4c6] bg-[#fdf3f7] p-5 text-left transition-all hover:border-[#a23860] hover:shadow-md"
              >
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#a23860] text-white!">
                  <Plus className="h-5 w-5" />
                </div>
                <div>
                  <div className="font-semibold text-[#4a3039]">Add New Cake</div>
                  <div className="mt-1 text-xs leading-relaxed text-[#775762]">
                    Upload one or multiple cake photos, run Gemini AI tagging, and publish to
                    /gallery.
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('library')}
                className="flex items-start gap-4 rounded-2xl border border-[#ead7df] bg-white p-5 text-left transition-all hover:border-[#c98da5] hover:shadow-md"
              >
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#f7e5ee] text-[#a23860]">
                  <Grid2x2 className="h-5 w-5" />
                </div>
                <div>
                  <div className="font-semibold text-[#4a3039]">Browse Media Library</div>
                  <div className="mt-1 text-xs leading-relaxed text-[#775762]">
                    Search and filter all cakes visually, add extra angles, or edit SEO titles and
                    alt text.
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('tags')}
                className="flex items-start gap-4 rounded-2xl border border-[#ead7df] bg-white p-5 text-left transition-all hover:border-[#c98da5] hover:shadow-md"
              >
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#f7e5ee] text-[#a23860]">
                  <Tag className="h-5 w-5" />
                </div>
                <div>
                  <div className="font-semibold text-[#4a3039]">Organise Tags</div>
                  <div className="mt-1 text-xs leading-relaxed text-[#775762]">
                    Manage birthday themes, characters, sports, cultural styles, festivals and age
                    groups.
                  </div>
                </div>
              </button>
            </div>

            {/* Firebase Storage Rules & Instructions */}
            <div
              ref={storageRulesRef}
              className="rounded-2xl border border-[#ead7df] bg-white p-5 sm:p-6 shadow-[0_8px_24px_rgba(147,94,114,0.05)] space-y-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="text-xs font-bold uppercase tracking-[0.14em] text-[#916176]">
                    Firebase Storage Security Setup
                  </div>
                  <h2 className="display mt-1 text-xl text-[#4a3039]">
                    Apply Storage Rules for <span className="font-mono text-base">aryana-cackery-leeds</span>
                  </h2>
                  <div className="mt-1 text-xs sm:text-sm text-[#775762]">
                    Firestore security rules are already deployed automatically. To separate private
                    drafts (<span className="font-mono">/gallery/drafts/</span>) from published
                    photos (<span className="font-mono">/gallery/published/</span>) using{' '}
                    <span className="font-mono">allow get</span> (admin-only listing) while
                    preserving <span className="font-mono">/videos/</span> and existing media,
                    paste these rules into Firebase Console:
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleCopyStorageRules}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#d6aab9] bg-[#fdf5f8] px-3.5 text-xs font-semibold text-[#8c2d52] hover:bg-[#f7e2ec] transition-colors"
                >
                  {copiedRules ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>{copiedRules ? 'Copied!' : 'Copy storage.rules'}</span>
                </button>
              </div>

              <ol className="m-0 list-decimal pl-5 space-y-1 text-xs sm:text-sm text-[#5f404d]">
                <li>
                  Open{' '}
                  <a
                    href="https://console.firebase.google.com/project/aryana-cackery-leeds/storage/rules"
                    target="_blank"
                    rel="noreferrer"
                    className="font-semibold text-[#a23860]! underline underline-offset-2"
                  >
                    Firebase Console → Storage → Rules
                  </a>{' '}
                  for project <span className="font-mono">aryana-cackery-leeds</span>.
                </li>
                <li>Replace the rules editor content with the block below (also saved in <span className="font-mono">storage.rules</span>).</li>
                <li>Add any extra authorised admin emails inside the <span className="font-mono">isAuthorisedAdmin()</span> list if needed.</li>
                <li>Click <strong>Publish</strong> to activate immediately.</li>
              </ol>

              <pre className="max-h-[260px] overflow-auto rounded-xl border border-[#eadde3] bg-[#faf4f7] p-4 text-xs leading-relaxed text-[#4a3039] font-mono">
                {STORAGE_RULES_SNIPPET}
              </pre>
            </div>

            {/* Authorised Admin Accounts Management (Primary Admin Only) */}
            {isPrimaryAdmin && (
              <div className="rounded-2xl border border-[#ead7df] bg-white p-5 sm:p-6 shadow-[0_8px_24px_rgba(147,94,114,0.05)] space-y-4">
                <div className="flex items-center gap-2">
                  <Users className="h-4 w-4 text-[#a23860]" />
                  <h2 className="display text-xl text-[#4a3039]">Authorised Admin Accounts</h2>
                </div>

                <div className="text-xs sm:text-sm text-[#775762]">
                  Primary studio admin:{' '}
                  <strong className="text-[#4a3039]">{AUTHORISED_ADMIN_EMAILS.join(', ')}</strong>.
                  You can also authorise additional team Google accounts below using their Firebase
                  UID (shown if they attempt to sign in).
                </div>

                {extraAdmins.length > 0 && (
                  <ul className="m-0 list-none space-y-2 p-0">
                    {extraAdmins.map((admin) => (
                      <li
                        key={admin.uid}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#f0e2e8] bg-[#fdf9fb] px-3.5 py-2.5 text-sm"
                      >
                        <div>
                          <div className="font-semibold text-[#4a3039]">{admin.email}</div>
                          <div className="font-mono text-xs text-[#866875]">UID: {admin.uid}</div>
                        </div>
                        <button
                          type="button"
                          disabled={savingAdmin}
                          onClick={() => handleRemoveAdmin(admin.uid)}
                          className="rounded-lg border border-[#f0cad2] bg-white px-3 py-1.5 text-xs font-semibold text-[#b32438] hover:bg-[#fff0f2]"
                        >
                          Revoke
                        </button>
                      </li>
                    ))}
                  </ul>
                )}

                <form
                  onSubmit={handleAddAdmin}
                  className="grid grid-cols-1 gap-2.5 md:grid-cols-[1fr_1fr_auto]"
                >
                  <input
                    type="email"
                    value={newAdminEmail}
                    onChange={(e) => setNewAdminEmail(e.target.value)}
                    placeholder="Team member Google email"
                    className="h-10 rounded-xl border border-[#eadde3] bg-[#fdf9fb] px-3 text-xs sm:text-sm text-[#4a3039]"
                  />
                  <input
                    type="text"
                    value={newAdminUid}
                    onChange={(e) => setNewAdminUid(e.target.value)}
                    placeholder="Firebase User UID"
                    className="h-10 rounded-xl border border-[#eadde3] bg-[#fdf9fb] px-3 font-mono text-xs text-[#4a3039]"
                  />
                  <button
                    type="submit"
                    disabled={savingAdmin}
                    className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-[#a23860] px-4 text-xs font-semibold text-white! hover:bg-[#862747] disabled:opacity-60"
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    <span>Authorise Admin</span>
                  </button>
                </form>
              </div>
            )}
          </div>
        )}

        {/* 2. MEDIA LIBRARY TAB */}
        {activeTab === 'library' && (
          <div className="space-y-5">
            {/* Filters Bar */}
            <div className="rounded-2xl border border-[#ead7df] bg-white p-4 shadow-[0_6px_24px_rgba(147,94,114,0.05)] space-y-3">
              <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2 lg:grid-cols-6">
                <div className="relative lg:col-span-2">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#947281]" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search titles, themes, tags…"
                    className="h-10 w-full rounded-xl border border-[#eadde3] bg-[#fdf9fb] pl-9 pr-3 text-xs sm:text-sm text-[#4a3039]"
                  />
                </div>

                <select
                  value={filterStatus}
                  onChange={(e) =>
                    setFilterStatus(e.target.value as 'all' | 'published' | 'draft')
                  }
                  aria-label="Filter by status"
                  className="h-10 rounded-xl border border-[#eadde3] bg-[#fdf9fb] px-3 text-xs text-[#4a3039]"
                >
                  <option value="all">All statuses</option>
                  <option value="published">Published only</option>
                  <option value="draft">Drafts only</option>
                </select>

                <select
                  value={filterOccasion}
                  onChange={(e) => setFilterOccasion(e.target.value)}
                  aria-label="Filter by occasion"
                  className="h-10 rounded-xl border border-[#eadde3] bg-[#fdf9fb] px-3 text-xs text-[#4a3039]"
                >
                  <option value="">All occasions</option>
                  {MEDIA_OCCASIONS.map((o) => (
                    <option key={o} value={o}>
                      {o}
                    </option>
                  ))}
                </select>

                <select
                  value={filterTiers}
                  onChange={(e) => setFilterTiers(e.target.value)}
                  aria-label="Filter by tiers"
                  className="h-10 rounded-xl border border-[#eadde3] bg-[#fdf9fb] px-3 text-xs text-[#4a3039]"
                >
                  <option value="">All tiers</option>
                  {MEDIA_TIERS.map((t) => (
                    <option key={t} value={t}>
                      {t} {t === '1' ? 'tier' : 'tiers'}
                    </option>
                  ))}
                </select>

                <select
                  value={filterGender}
                  onChange={(e) => setFilterGender(e.target.value)}
                  aria-label="Filter by gender"
                  className="h-10 rounded-xl border border-[#eadde3] bg-[#fdf9fb] px-3 text-xs text-[#4a3039]"
                >
                  <option value="">All genders</option>
                  {MEDIA_GENDERS.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#7c5b69]">
                <div className="flex flex-wrap items-center gap-2">
                  <span>
                    Showing <strong className="text-[#4a3039] tabular-nums">{filteredCakes.length}</strong> of{' '}
                    <strong className="text-[#4a3039] tabular-nums">{cakes.length}</strong> cakes
                  </span>
                  {filterTag && (
                    <span className="inline-flex items-center gap-1 rounded-md bg-[#f8e4ec] px-2 py-0.5 font-semibold text-[#8c2d52]">
                      Tag: {filterTag}
                      <button
                        type="button"
                        onClick={() => setFilterTag('')}
                        className="ml-0.5 hover:text-[#4a3039]"
                        aria-label="Clear tag filter"
                      >
                        ×
                      </button>
                    </span>
                  )}
                </div>
                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setFilterOccasion('');
                      setFilterGender('');
                      setFilterTiers('');
                      setFilterTag('');
                      setFilterStatus('all');
                    }}
                    className="font-semibold text-[#a23860] hover:underline"
                  >
                    Reset filters
                  </button>
                )}
              </div>
            </div>

            {/* Cards Grid */}
            {filteredCakes.length === 0 ? (
              <div className="rounded-2xl border border-[#ead7df] bg-white px-6 py-12 text-center space-y-3">
                <div className="text-base font-semibold text-[#4a3039]">No cakes match these filters</div>
                <div className="text-sm text-[#775762]">
                  Try clearing a filter, importing the existing 11 website cakes, or adding a new cake.
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setEditingCake(null);
                    setActiveTab('editor');
                  }}
                  className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[#a23860] px-5 text-xs font-semibold text-white! hover:bg-[#862747]"
                >
                  <Plus className="h-4 w-4" />
                  <span>Add New Cake</span>
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {filteredCakes.map((cake) => (
                  <article
                    key={cake.id}
                    className="group flex flex-col overflow-hidden rounded-2xl border border-[#ead7df] bg-white shadow-[0_8px_24px_rgba(147,94,114,0.05)] transition-shadow hover:shadow-[0_14px_32px_rgba(147,94,114,0.12)]"
                  >
                    <div className="relative aspect-[4/4.4] bg-[#f4eaef] overflow-hidden">
                      <img
                        src={cake.coverImageUrl || cake.images[0]?.url}
                        alt={cake.alt}
                        loading="lazy"
                        className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                      />
                      <span
                        className={`absolute left-2.5 top-2.5 rounded-md px-2 py-0.5 text-[0.7rem] font-semibold ${
                          cake.published
                            ? 'bg-[#2f6848]/90 text-white!'
                            : 'bg-[#4a3039]/85 text-white!'
                        }`}
                      >
                        {cake.published ? 'Published' : 'Draft'}
                      </span>
                      {cake.images.length > 1 && (
                        <span className="absolute right-2.5 top-2.5 rounded-md bg-black/60 px-2 py-0.5 text-[0.7rem] font-semibold text-white! tabular-nums">
                          {cake.images.length} photos
                        </span>
                      )}
                    </div>

                    <div className="flex flex-1 flex-col p-4">
                      <div className="text-[0.7rem] font-semibold uppercase tracking-[0.12em] text-[#9b6178]">
                        {cake.occasion} · {cake.tiers} {cake.tiers === '1' ? 'tier' : 'tiers'}
                        {cake.gender ? ` · ${cake.gender}` : ''}
                      </div>
                      <h3 className="mt-1 line-clamp-2 text-sm font-semibold text-[#4a3039]">
                        {cake.title}
                      </h3>

                      {cake.tags.length > 0 && (
                        <div className="mt-2.5 flex flex-wrap gap-1">
                          {cake.tags.slice(0, 4).map((tag) => (
                            <button
                              key={tag}
                              type="button"
                              onClick={() => setFilterTag(tag)}
                              className="rounded-md bg-[#faf1f5] px-2 py-0.5 text-[0.68rem] font-medium text-[#75495a] hover:bg-[#f2dce6]"
                            >
                              {tag}
                            </button>
                          ))}
                          {cake.tags.length > 4 && (
                            <span className="px-1 text-[0.68rem] text-[#967382]">
                              +{cake.tags.length - 4}
                            </span>
                          )}
                        </div>
                      )}

                      <div className="mt-auto flex items-center justify-between gap-2 border-t border-[#f3e7ec] pt-3.5 mt-4">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingCake(cake);
                            setActiveTab('editor');
                          }}
                          className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#fdf0f5] px-3 text-xs font-semibold text-[#8c2d52] hover:bg-[#f7dce7]"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          <span>Edit</span>
                        </button>

                        <button
                          type="button"
                          disabled={busyCakeId === cake.id}
                          onClick={() => handleTogglePublish(cake)}
                          className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#e6d5dc] bg-white px-2.5 text-xs font-medium text-[#6c4857] hover:bg-[#fdf5f8] disabled:opacity-50"
                        >
                          {cake.published ? (
                            <>
                              <EyeOff className="h-3.5 w-3.5" />
                              <span>Unpublish</span>
                            </>
                          ) : (
                            <>
                              <Eye className="h-3.5 w-3.5" />
                              <span>Publish</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        )}

        {/* 3. ADD / EDIT CAKE TAB */}
        {activeTab === 'editor' && (
          <CakeEditorForm
            key={editingCake?.id || 'new-cake'}
            initialCake={editingCake}
            allCakes={cakes}
            tags={tags}
            adminUid={firebaseUser.uid}
            pinToken={pinToken}
            onSaved={async (_savedId, published) => {
              await loadDashboardData();
              setEditingCake(null);
              setActiveTab('manage');
              setBanner({
                type: 'ok',
                text: published
                  ? 'Cake saved and published! Its photos are now public in /gallery/published/ and live on /gallery.'
                  : 'Cake saved as a private draft with its photos stored privately in /gallery/drafts/.',
              });
            }}
            onTagsUpdated={async () => {
              const refreshedTags = await fetchAllTagsAdmin();
              setTags(refreshedTags);
            }}
            onCancel={
              editingCake
                ? () => {
                    setEditingCake(null);
                    setActiveTab('manage');
                  }
                : undefined
            }
            onShowStorageRulesHelp={handleShowStorageRulesHelp}
          />
        )}

        {/* 4. MANAGE CAKES TAB */}
        {activeTab === 'manage' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="display text-2xl text-[#4a3039]">Manage Gallery Cakes</h2>
                <div className="text-sm text-[#775762]">
                  Publish, unpublish, edit or remove gallery entries. Deleting removes only the
                  database entry and never deletes existing Storage media.
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setEditingCake(null);
                  setActiveTab('editor');
                }}
                className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[#a23860] px-5 text-xs font-semibold text-white! hover:bg-[#862747]"
              >
                <Plus className="h-4 w-4" />
                <span>Add New Cake</span>
              </button>
            </div>

            {cakes.length === 0 ? (
              <div className="rounded-2xl border border-[#ead7df] bg-white p-10 text-center text-sm text-[#775762]">
                No cakes in Firestore yet. Import the 11 existing website cakes above or click
                &ldquo;Add New Cake&rdquo;.
              </div>
            ) : (
              <div className="overflow-hidden rounded-2xl border border-[#ead7df] bg-white shadow-[0_8px_24px_rgba(147,94,114,0.05)]">
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-[#f0e2e8] bg-[#fdf7fa] text-xs font-bold uppercase tracking-[0.1em] text-[#865e6f]">
                        <th className="px-4 py-3.5">Cake</th>
                        <th className="px-4 py-3.5">Category</th>
                        <th className="px-4 py-3.5">Photos</th>
                        <th className="px-4 py-3.5">Status</th>
                        <th className="px-4 py-3.5 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#f3e7ec]">
                      {cakes.map((cake) => {
                        const isConfirming = confirmDeleteId === cake.id;
                        const isBusy = busyCakeId === cake.id;
                        return (
                          <tr key={cake.id} className="hover:bg-[#fdfafc] transition-colors">
                            <td className="px-4 py-3">
                              <div className="flex items-center gap-3 min-w-[220px]">
                                <img
                                  src={cake.coverImageUrl || cake.images[0]?.url}
                                  alt={cake.alt}
                                  loading="lazy"
                                  className="h-14 w-12 shrink-0 rounded-lg object-cover border border-[#eadde3]"
                                />
                                <div className="min-w-0">
                                  <div className="font-semibold text-[#4a3039] line-clamp-1">
                                    {cake.title}
                                  </div>
                                  <div className="mt-0.5 text-xs text-[#866875] line-clamp-1">
                                    {cake.tags.length > 0 ? cake.tags.join(', ') : 'No tags'}
                                  </div>
                                </div>
                              </div>
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap text-xs text-[#5f404d]">
                              <div className="font-semibold text-[#4a3039]">{cake.occasion}</div>
                              <div className="text-[#866875]">
                                {cake.tiers} {cake.tiers === '1' ? 'tier' : 'tiers'}
                                {cake.gender ? ` · ${cake.gender}` : ''}
                              </div>
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap text-xs text-[#6e4a59] tabular-nums">
                              {cake.images.length} photo{cake.images.length === 1 ? '' : 's'}
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap">
                              <span
                                className={`inline-flex items-center rounded-md px-2.5 py-1 text-xs font-semibold ${
                                  cake.published
                                    ? 'bg-[#e9f5ee] text-[#2c5d41]'
                                    : 'bg-[#f4eaef] text-[#7a5464]'
                                }`}
                              >
                                {cake.published ? 'Published' : 'Draft'}
                              </span>
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap text-right">
                              {isConfirming ? (
                                <div className="inline-flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => handleDeleteCake(cake)}
                                    className="rounded-lg bg-[#b32438] px-2.5 py-1.5 text-xs font-semibold text-white! hover:bg-[#8f1b2b]"
                                  >
                                    Confirm Delete
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteId(null)}
                                    className="rounded-lg border border-[#e3d2da] bg-white px-2.5 py-1.5 text-xs text-[#6d4b5a]"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              ) : (
                                <div className="inline-flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => handleTogglePublish(cake)}
                                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#e5d2db] bg-white px-2.5 text-xs font-semibold text-[#6c4857] hover:bg-[#fdf5f8] disabled:opacity-50"
                                  >
                                    {cake.published ? (
                                      <>
                                        <EyeOff className="h-3.5 w-3.5" />
                                        <span>Unpublish</span>
                                      </>
                                    ) : (
                                      <>
                                        <Eye className="h-3.5 w-3.5" />
                                        <span>Publish</span>
                                      </>
                                    )}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingCake(cake);
                                      setActiveTab('editor');
                                    }}
                                    className="inline-flex h-8 items-center gap-1 rounded-lg bg-[#fdf0f5] px-2.5 text-xs font-semibold text-[#8c2d52] hover:bg-[#f7dce7]"
                                  >
                                    <Pencil className="h-3.5 w-3.5" />
                                    <span>Edit</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteId(cake.id)}
                                    aria-label={`Delete ${cake.title}`}
                                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#916073] hover:bg-[#ffeef1] hover:text-[#b32438]"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}

        {/* 5. MANAGE TAGS TAB */}
        {activeTab === 'tags' && (
          <TagManagerPanel
            tags={tags}
            cakes={cakes}
            adminUid={firebaseUser.uid}
            onTagsChanged={async () => {
              await loadDashboardData();
            }}
          />
        )}
      </main>
    </div>
  );
}

export function MediaDashboard() {
  return (
    <AdminErrorBoundary>
      <MediaDashboardInner />
    </AdminErrorBoundary>
  );
}
