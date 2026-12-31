'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import { Check, Share2, X } from 'lucide-react';
import { buildProfileUrl } from '@/lib/export/shareCards';
import {
  renderSingleShapePreviewBlob,
  type DesignRecord,
} from '@/lib/firebase/gallery';
import {
  deleteEntireAccount,
  needsRecentLoginForDelete,
  removeProfileAvatar,
  updateProfileVisibility,
  uploadProfileAvatar,
  type UserProfile,
} from '@/lib/firebase/profile';
import { XeroEmoji } from './XeroEmoji';

interface ProfileModalProps {
  user: User;
  profile: UserProfile;
  designs: DesignRecord[];
  designsLoading: boolean;
  onProfileChange: (next: UserProfile) => void;
  onOpenDesign: (design: DesignRecord) => void;
  onShareDesign: (design: DesignRecord) => void;
  onDeleteDesign: (design: DesignRecord) => void;
  onToggleDesignVisibility: (design: DesignRecord, isPublic: boolean) => void;
  onReauthenticate: () => Promise<void>;
  onAccountDeleted: () => void;
  onNotify: (message: string) => void;
  onClose: () => void;
}

export function ProfileModal({
  user,
  profile,
  designs,
  designsLoading,
  onProfileChange,
  onOpenDesign,
  onShareDesign,
  onDeleteDesign,
  onToggleDesignVisibility,
  onReauthenticate,
  onAccountDeleted,
  onNotify,
  onClose,
}: ProfileModalProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [busyAvatar, setBusyAvatar] = useState(false);
  const [busyVisibility, setBusyVisibility] = useState(false);
  const [copiedProfile, setCopiedProfile] = useState(false);
  const [deleteStepOpen, setDeleteStepOpen] = useState(false);
  const [confirmHandle, setConfirmHandle] = useState('');
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [singleThumbs, setSingleThumbs] = useState<Record<string, string>>({});
  const singleThumbUrlsRef = useRef<Record<string, string>>({});
  const singleThumbBlobsRef = useRef<Record<string, Blob>>({});

  // Every saved design offers its initial single (non-tiled) shape for display & profile icon selection.
  const singleDesigns = useMemo(
    () => designs.filter((d) => Boolean(d.singlePreviewUrl || d.previewUrl)),
    [designs],
  );

  // Lazily render single-shape thumbnails for older tiled saves lacking `singlePreviewUrl`.
  useEffect(() => {
    let cancelled = false;
    const missing = designs.filter(
      (d) =>
        d.viewMode === 'tile' &&
        !d.singlePreviewUrl &&
        !singleThumbUrlsRef.current[d.id],
    );
    if (missing.length === 0) return;

    (async () => {
      for (const design of missing) {
        if (cancelled) return;
        try {
          const blob = await renderSingleShapePreviewBlob(design, 256);
          if (cancelled) return;
          const url = URL.createObjectURL(blob);
          singleThumbBlobsRef.current[design.id] = blob;
          singleThumbUrlsRef.current[design.id] = url;
          setSingleThumbs((prev) => ({ ...prev, [design.id]: url }));
        } catch {
          // Keep existing preview URL as fallback if CORS/asset loading fails.
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [designs]);

  // Revoke generated thumbnail object URLs on unmount.
  useEffect(() => {
    const urlsRef = singleThumbUrlsRef;
    const blobsRef = singleThumbBlobsRef;
    return () => {
      Object.values(urlsRef.current).forEach((url) => URL.revokeObjectURL(url));
      urlsRef.current = {};
      blobsRef.current = {};
    };
  }, []);

  const getSingleShapeSrc = (design: DesignRecord): string =>
    design.singlePreviewUrl ??
    (design.viewMode !== 'tile' ? design.previewUrl : singleThumbs[design.id]) ??
    design.previewUrl;

  useEffect(() => {
    function handleKey(e: KeyboardEvent) {
      if (e.key === 'Escape' && !deletingAccount) {
        if (deleteStepOpen) setDeleteStepOpen(false);
        else onClose();
      }
    }
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [deleteStepOpen, deletingAccount, onClose]);

  const handleCopyProfileLink = async () => {
    if (!profile.isPublic) return;
    try {
      await navigator.clipboard.writeText(buildProfileUrl(profile.usernameLower));
      setCopiedProfile(true);
      onNotify(`Copied @${profile.username} profile link`);
      window.setTimeout(() => setCopiedProfile(false), 1800);
    } catch {
      onNotify('Could not copy link');
    }
  };

  const handleUploadAvatar = async (file: Blob) => {
    setBusyAvatar(true);
    try {
      const updated = await uploadProfileAvatar(user.uid, file);
      onProfileChange({
        ...profile,
        avatarUrl: updated.avatarUrl,
        avatarPath: updated.avatarPath,
        updatedAt: Date.now(),
      });
      onNotify('Profile photo updated');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not update photo');
    } finally {
      setBusyAvatar(false);
    }
  };

  const handleUseSingleDesignAsAvatar = async (design: DesignRecord) => {
    setBusyAvatar(true);
    try {
      let blob: Blob;
      if (design.singlePreviewUrl) {
        const res = await fetch(design.singlePreviewUrl);
        if (!res.ok) throw new Error('Could not load saved image.');
        blob = await res.blob();
      } else if (singleThumbBlobsRef.current[design.id]) {
        blob = singleThumbBlobsRef.current[design.id];
      } else if (design.viewMode === 'tile') {
        blob = await renderSingleShapePreviewBlob(design, 256);
      } else {
        const res = await fetch(design.previewUrl);
        if (!res.ok) throw new Error('Could not load saved image.');
        blob = await res.blob();
      }
      const updated = await uploadProfileAvatar(user.uid, blob);
      onProfileChange({
        ...profile,
        avatarUrl: updated.avatarUrl,
        avatarPath: updated.avatarPath,
        updatedAt: Date.now(),
      });
      onNotify(`Profile icon set to "${design.title}"`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not set profile icon');
    } finally {
      setBusyAvatar(false);
    }
  };

  const handleRemoveAvatar = async () => {
    setBusyAvatar(true);
    try {
      await removeProfileAvatar(user.uid, profile.avatarPath);
      onProfileChange({
        ...profile,
        avatarUrl: null,
        avatarPath: null,
        updatedAt: Date.now(),
      });
      onNotify('Profile photo removed');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not remove photo');
    } finally {
      setBusyAvatar(false);
    }
  };

  const handleToggleProfilePublic = async () => {
    const nextPublic = !profile.isPublic;
    setBusyVisibility(true);
    try {
      await updateProfileVisibility(user.uid, nextPublic);
      onProfileChange({ ...profile, isPublic: nextPublic, updatedAt: Date.now() });
      onNotify(nextPublic ? 'Profile is now public' : 'Profile is now private');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not update privacy');
    } finally {
      setBusyVisibility(false);
    }
  };

  const handleConfirmDeleteAccount = async () => {
    if (confirmHandle.trim().replace(/^@+/, '').toLowerCase() !== profile.usernameLower) {
      return;
    }
    setDeletingAccount(true);
    try {
      if (needsRecentLoginForDelete(user)) {
        await onReauthenticate();
      }
      await deleteEntireAccount(user, profile);
      onAccountDeleted();
    } catch (err) {
      const code = (err as { code?: unknown } | null)?.code;
      if (code === 'auth/requires-recent-login') {
        try {
          await onReauthenticate();
          await deleteEntireAccount(user, profile);
          onAccountDeleted();
          return;
        } catch {
          onNotify('Please confirm sign-in again to delete your account.');
        }
      } else if (code === 'auth/popup-closed-by-user') {
        onNotify('Account deletion cancelled.');
      } else {
        onNotify(err instanceof Error ? err.message : 'Could not delete account.');
      }
    } finally {
      setDeletingAccount(false);
    }
  };

  const handleMatches =
    confirmHandle.trim().replace(/^@+/, '').toLowerCase() === profile.usernameLower;

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
      onClick={() => {
        if (!deletingAccount) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Account profile"
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[88dvh] w-full max-w-xl flex-col overflow-hidden rounded-3xl border border-white/15 bg-zinc-950/95 text-zinc-100 shadow-2xl"
      >
        {/* Header with optional Copy Link when Public */}
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <XeroEmoji code="1f464" size={18} />
            <h2 className="text-sm font-semibold text-white">Profile</h2>
          </div>
          <div className="flex items-center gap-1.5">
            {profile.isPublic && (
              <button
                type="button"
                onClick={() => void handleCopyProfileLink()}
                aria-label="Copy public profile link"
                title="Copy profile link"
                className="inline-flex h-8 items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3 text-[11px] font-medium text-zinc-200 transition hover:border-teal-400/50 hover:bg-white/15 hover:text-white"
              >
                {copiedProfile ? (
                  <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                ) : (
                  <XeroEmoji code="1f517" size={13} />
                )}
                <span>{copiedProfile ? 'Copied' : 'Copy link'}</span>
              </button>
            )}
            <button
              type="button"
              disabled={deletingAccount}
              onClick={onClose}
              aria-label="Close profile"
              className="flex h-8 w-8 items-center justify-center rounded-full text-zinc-400 transition hover:bg-white/10 hover:text-white disabled:opacity-40"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Scrollable body */}
        <div className="space-y-5 overflow-y-auto px-5 py-4">
          {/* Identity & Avatar */}
          <div className="flex flex-wrap items-center gap-4">
            <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-full border border-white/20 bg-zinc-900">
              {profile.avatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={profile.avatarUrl}
                  alt={`@${profile.username} avatar`}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-xl font-semibold text-teal-300">
                  {profile.username[0]?.toUpperCase() ?? 'U'}
                </div>
              )}
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <span className="truncate text-base font-semibold text-white">
                  @{profile.username}
                </span>
                <span
                  title="Permanent username — cannot be changed"
                  className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/5 px-2 py-0.5 text-[10px] text-zinc-400"
                >
                  <XeroEmoji code="1f512" size={11} />
                  <span>Locked</span>
                </span>
              </div>
              <p className="mt-0.5 text-[11px] text-zinc-400">
                Permanent username. Your Google name and email are never displayed.
              </p>

              <div className="mt-2 flex flex-wrap items-center gap-2">
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/*"
                  className="sr-only"
                  aria-label="Upload profile image"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) void handleUploadAvatar(file);
                    e.target.value = '';
                  }}
                />
                <button
                  type="button"
                  disabled={busyAvatar}
                  onClick={() => fileRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[11px] font-medium text-white transition hover:bg-white/20 disabled:opacity-50"
                >
                  <XeroEmoji code="1f4f7" size={13} />
                  <span>{busyAvatar ? 'Updating...' : 'Change photo'}</span>
                </button>
                {profile.avatarUrl && (
                  <button
                    type="button"
                    disabled={busyAvatar}
                    onClick={() => void handleRemoveAvatar()}
                    className="rounded-full px-2.5 py-1 text-[11px] text-zinc-400 transition hover:bg-white/10 hover:text-zinc-200 disabled:opacity-50"
                  >
                    Remove
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Pick the initial single shape from any saved design as profile icon */}
          {singleDesigns.length > 0 && (
            <section className="rounded-2xl border border-white/10 bg-white/5 p-3">
              <div className="mb-2 flex items-center gap-1.5 text-[11px] font-medium text-zinc-200">
                <XeroEmoji code="1f3a8" size={13} />
                <span>Or pick a saved initial shape as your icon</span>
              </div>
              <div className="flex gap-2 overflow-x-auto pb-1">
                {singleDesigns.map((design) => (
                  <button
                    key={design.id}
                    type="button"
                    disabled={busyAvatar}
                    title={`Use "${design.title}" initial shape as profile icon`}
                    aria-label={`Use ${design.title} initial shape as profile icon`}
                    onClick={() => void handleUseSingleDesignAsAvatar(design)}
                    className="group relative h-12 w-12 shrink-0 overflow-hidden rounded-full border border-white/15 bg-zinc-900 transition hover:scale-105 hover:border-teal-400 disabled:opacity-45"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={getSingleShapeSrc(design)}
                      alt={`${design.title} initial shape`}
                      className="h-full w-full object-cover"
                    />
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* Profile visibility */}
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/5 px-4 py-3">
            <div>
              <div className="text-xs font-medium text-white">
                {profile.isPublic ? 'Public profile' : 'Private profile'}
              </div>
              <div className="text-[11px] text-zinc-400">
                {profile.isPublic
                  ? 'Your handle and public designs are visible to everyone.'
                  : 'Your profile link is hidden. Toggle individual designs below to keep them private.'}
              </div>
            </div>
            <button
              type="button"
              disabled={busyVisibility}
              onClick={() => void handleToggleProfilePublic()}
              aria-pressed={profile.isPublic}
              className={`flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition disabled:opacity-50 ${
                profile.isPublic
                  ? 'border-teal-400/40 bg-teal-500/15 text-teal-200'
                  : 'border-white/15 bg-white/5 text-zinc-300'
              }`}
            >
              <XeroEmoji code={profile.isPublic ? '1f310' : '1f512'} size={13} />
              <span>{profile.isPublic ? 'Public' : 'Private'}</span>
            </button>
          </div>

          {/* Saved content management */}
          <section className="border-t border-white/10 pt-4">
            <div className="mb-2.5 flex items-center gap-1.5">
              <XeroEmoji code="1f5bc" size={14} />
              <h3 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-300">
                Your Content ({designs.length})
              </h3>
            </div>

            {designsLoading ? (
              <div className="space-y-2">
                {Array.from({ length: 2 }).map((_, i) => (
                  <div key={i} className="h-14 animate-pulse rounded-2xl bg-white/5" />
                ))}
              </div>
            ) : designs.length === 0 ? (
              <p className="rounded-2xl border border-white/10 bg-white/5 px-4 py-5 text-center text-xs text-zinc-500">
                No saved patterns yet.
              </p>
            ) : (
              <ul className="space-y-2">
                {designs.map((design) => (
                  <li
                    key={design.id}
                    className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/5 p-2"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onOpenDesign(design);
                        onClose();
                      }}
                      title={
                        design.viewMode === 'tile'
                          ? 'Initial shape used to make this tile (click to open)'
                          : 'Open pattern'
                      }
                      className="relative h-11 w-11 shrink-0 overflow-hidden rounded-xl bg-zinc-900"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={getSingleShapeSrc(design)}
                        alt={
                          design.viewMode === 'tile'
                            ? `${design.title} initial shape`
                            : design.title
                        }
                        className="h-full w-full object-cover"
                      />
                    </button>

                    <div className="min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={() => {
                          onOpenDesign(design);
                          onClose();
                        }}
                        className="block max-w-full truncate text-left text-xs font-medium text-white hover:underline"
                      >
                        {design.title}
                      </button>
                      <div className="text-[10px] text-zinc-400">
                        {design.isPublic ? 'Public' : 'Private'}
                        {design.viewMode === 'tile' ? ' · Tiled' : ' · Single'}
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        disabled={busyAvatar}
                        onClick={() => void handleUseSingleDesignAsAvatar(design)}
                        title="Use this initial shape as profile icon"
                        aria-label={`Use ${design.title} initial shape as profile icon`}
                        className="flex h-7 w-7 items-center justify-center rounded-full text-zinc-300 transition hover:bg-teal-500/20 hover:text-teal-200 disabled:opacity-45"
                      >
                        <XeroEmoji code="1f3a8" size={13} />
                      </button>
                      <button
                        type="button"
                        onClick={() => onToggleDesignVisibility(design, !design.isPublic)}
                        title={design.isPublic ? 'Make private' : 'Make public'}
                        aria-label={design.isPublic ? `Make ${design.title} private` : `Make ${design.title} public`}
                        className="flex h-7 w-7 items-center justify-center rounded-full text-zinc-300 transition hover:bg-white/10 hover:text-white"
                      >
                        <XeroEmoji code={design.isPublic ? '1f310' : '1f512'} size={13} />
                      </button>
                      <button
                        type="button"
                        onClick={() => onShareDesign(design)}
                        title="Share & social cards"
                        aria-label={`Share ${design.title}`}
                        className="flex h-7 w-7 items-center justify-center rounded-full text-zinc-300 transition hover:bg-white/10 hover:text-white"
                      >
                        <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteDesign(design)}
                        title="Delete"
                        aria-label={`Delete ${design.title}`}
                        className="flex h-7 w-7 items-center justify-center rounded-full text-zinc-400 transition hover:bg-red-500/20 hover:text-red-300"
                      >
                        <XeroEmoji code="1f5d1" size={14} />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Danger Zone: Delete account */}
          <section className="rounded-2xl border border-red-500/25 bg-red-500/5 p-3.5">
            <div className="flex items-start gap-2.5">
              <XeroEmoji code="26a0" size={16} className="mt-0.5" />
              <div className="min-w-0 flex-1">
                <h3 className="text-xs font-semibold text-red-200">Delete account</h3>
                <p className="mt-0.5 text-[11px] leading-relaxed text-red-200/75">
                  Permanently deletes your account, username reservation, profile photo, and every
                  saved design and uploaded image. This cannot be undone.
                </p>

                {!deleteStepOpen ? (
                  <button
                    type="button"
                    onClick={() => setDeleteStepOpen(true)}
                    className="mt-2.5 rounded-full border border-red-400/40 bg-red-500/15 px-3 py-1.5 text-[11px] font-medium text-red-200 transition hover:bg-red-500/30"
                  >
                    Delete my account
                  </button>
                ) : (
                  <div className="mt-3 space-y-2">
                    <label className="block text-[11px] text-red-100">
                      Type <strong>{profile.username}</strong> to confirm permanent deletion:
                      <input
                        type="text"
                        value={confirmHandle}
                        onChange={(e) => setConfirmHandle(e.target.value)}
                        placeholder={profile.username}
                        className="mt-1.5 w-full rounded-xl border border-red-400/40 bg-black/40 px-3 py-1.5 text-xs text-white placeholder-zinc-500 focus:border-red-400 focus:outline-none"
                      />
                    </label>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={!handleMatches || deletingAccount}
                        onClick={() => void handleConfirmDeleteAccount()}
                        className="rounded-xl bg-red-500 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-red-400 disabled:opacity-40"
                      >
                        {deletingAccount ? 'Deleting...' : 'Delete permanently'}
                      </button>
                      <button
                        type="button"
                        disabled={deletingAccount}
                        onClick={() => {
                          setDeleteStepOpen(false);
                          setConfirmHandle('');
                        }}
                        className="rounded-xl px-3 py-1.5 text-xs text-zinc-300 transition hover:bg-white/10"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
