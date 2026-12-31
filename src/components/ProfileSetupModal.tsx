'use client';

import { useEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import { Check } from 'lucide-react';
import {
  claimPermanentUsername,
  isUsernameAvailable,
  uploadProfileAvatar,
  validateUsername,
  type UserProfile,
} from '@/lib/firebase/profile';
import { XeroEmoji } from './XeroEmoji';

interface ProfileSetupModalProps {
  user: User;
  onComplete: (profile: UserProfile) => void;
  onSignOut: () => void;
}

export function ProfileSetupModal({ user, onComplete, onSignOut }: ProfileSetupModalProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [input, setInput] = useState('');
  const [isPublic, setIsPublic] = useState(true);
  const [pendingAvatar, setPendingAvatar] = useState<File | null>(null);
  const [pendingAvatarUrl, setPendingAvatarUrl] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const [availability, setAvailability] = useState<'idle' | 'available' | 'taken' | 'invalid'>('idle');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    return () => {
      if (pendingAvatarUrl) URL.revokeObjectURL(pendingAvatarUrl);
    };
  }, [pendingAvatarUrl]);

  useEffect(() => {
    if (!input.trim()) {
      setAvailability('idle');
      setError(null);
      return;
    }
    const validation = validateUsername(input);
    if (!validation.ok) {
      setAvailability('invalid');
      setError(validation.error);
      return;
    }
    setError(null);
    let cancelled = false;
    setChecking(true);
    const timer = window.setTimeout(async () => {
      try {
        const free = await isUsernameAvailable(validation.username);
        if (cancelled) return;
        setAvailability(free ? 'available' : 'taken');
        if (!free) setError('That username is already taken.');
      } catch {
        if (!cancelled) setAvailability('idle');
      } finally {
        if (!cancelled) setChecking(false);
      }
    }, 300);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [input]);

  const handlePickAvatar = (file: File) => {
    if (pendingAvatarUrl) URL.revokeObjectURL(pendingAvatarUrl);
    setPendingAvatar(file);
    setPendingAvatarUrl(URL.createObjectURL(file));
  };

  const handleClearAvatar = () => {
    if (pendingAvatarUrl) URL.revokeObjectURL(pendingAvatarUrl);
    setPendingAvatar(null);
    setPendingAvatarUrl(null);
  };

  const validation = validateUsername(input);
  const canSubmit = validation.ok && availability !== 'taken' && !checking && !submitting;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validation.ok) {
      setError(validation.error);
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      let profile = await claimPermanentUsername(user, validation.username, isPublic);
      if (pendingAvatar) {
        try {
          const uploaded = await uploadProfileAvatar(user.uid, pendingAvatar);
          profile = {
            ...profile,
            avatarUrl: uploaded.avatarUrl,
            avatarPath: uploaded.avatarPath,
            updatedAt: Date.now(),
          };
        } catch {
          // Username is already locked in; user can retry photo upload inside Profile.
        }
      }
      onComplete(profile);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save username.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md">
      <form
        onSubmit={handleSubmit}
        role="dialog"
        aria-modal="true"
        aria-label="Choose your permanent username"
        className="w-full max-w-sm rounded-3xl border border-white/15 bg-zinc-950/95 p-5 text-zinc-100 shadow-2xl"
      >
        <div className="mb-3 flex items-start gap-2.5">
          <XeroEmoji code="1f464" size={22} className="mt-0.5" />
          <div>
            <h2 className="text-base font-semibold text-white">Create your profile</h2>
            <p className="mt-0.5 text-xs leading-relaxed text-zinc-400">
              Pick a unique handle and optional icon. Your Google name and email are never shown
              publicly.
            </p>
          </div>
        </div>

        {/* Optional profile icon upload right on first login */}
        <div className="mb-3.5 flex items-center gap-3 rounded-2xl border border-white/10 bg-white/5 p-3">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full border border-white/20 bg-zinc-900">
            {pendingAvatarUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={pendingAvatarUrl}
                alt="Selected profile icon preview"
                className="h-full w-full object-cover"
              />
            ) : (
              <span className="text-sm font-semibold text-teal-300">
                {validation.ok ? validation.username[0].toUpperCase() : '?'}
              </span>
            )}
          </div>
          <div className="min-w-0 flex-1">
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="sr-only"
              aria-label="Upload profile icon"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handlePickAvatar(file);
                e.target.value = '';
              }}
            />
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[11px] font-medium text-white transition hover:bg-white/20"
              >
                <XeroEmoji code="1f4f7" size={14} />
                <span>{pendingAvatarUrl ? 'Change icon' : 'Upload icon'}</span>
              </button>
              {pendingAvatarUrl && (
                <button
                  type="button"
                  onClick={handleClearAvatar}
                  className="rounded-full px-2 py-1 text-[11px] text-zinc-400 transition hover:bg-white/10 hover:text-zinc-200"
                >
                  Remove
                </button>
              )}
            </div>
            <p className="mt-1 text-[10px] text-zinc-500">
              Optional. You can also pick a saved single pattern later.
            </p>
          </div>
        </div>

        <label className="mb-3 block">
          <span className="mb-1.5 block text-[11px] font-medium text-zinc-300">Username</span>
          <div className="flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-3 py-2 focus-within:border-teal-400">
            <span className="text-sm text-zinc-500">@</span>
            <input
              type="text"
              autoFocus
              value={input}
              onChange={(e) => setInput(e.target.value)}
              maxLength={20}
              placeholder="your_handle"
              aria-label="Permanent username"
              className="min-w-0 flex-1 bg-transparent text-sm text-white placeholder-zinc-500 focus:outline-none"
            />
            {availability === 'available' && !checking && (
              <Check className="h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />
            )}
          </div>
          <div className="mt-1.5 flex min-h-[1rem] items-center justify-between text-[11px]">
            {error ? (
              <span className="text-red-300">{error}</span>
            ) : checking ? (
              <span className="text-zinc-500">Checking availability...</span>
            ) : availability === 'available' ? (
              <span className="text-emerald-300">Available</span>
            ) : (
              <span className="text-zinc-500">3-20 letters, numbers, or underscores</span>
            )}
          </div>
        </label>

        {/* Public / Private initial profile visibility */}
        <div className="mb-3 flex items-center justify-between rounded-2xl border border-white/10 bg-white/5 px-3 py-2.5">
          <div className="min-w-0 pr-2">
            <div className="text-xs font-medium text-zinc-200">
              {isPublic ? 'Public profile' : 'Private profile'}
            </div>
            <div className="text-[10px] text-zinc-400">
              You can change this anytime in Profile.
            </div>
          </div>
          <button
            type="button"
            onClick={() => setIsPublic((v) => !v)}
            aria-pressed={isPublic}
            className={`flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-[11px] font-medium transition ${
              isPublic
                ? 'border-teal-400/40 bg-teal-500/15 text-teal-200'
                : 'border-white/15 bg-white/5 text-zinc-300'
            }`}
          >
            <XeroEmoji code={isPublic ? '1f310' : '1f512'} size={14} />
            <span>{isPublic ? 'Public' : 'Private'}</span>
          </button>
        </div>

        {/* Permanent username warning */}
        <div className="mb-4 flex items-start gap-2.5 rounded-2xl border border-amber-400/30 bg-amber-500/10 p-3 text-[11px] leading-relaxed text-amber-100">
          <XeroEmoji code="26a0" size={16} className="mt-0.5" />
          <span>
            <strong>Permanent choice:</strong> once you set your username, it cannot be changed
            later. Double-check your spelling before continuing.
          </span>
        </div>

        <div className="flex flex-col gap-2">
          <button
            type="submit"
            disabled={!canSubmit}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-white py-2.5 text-sm font-semibold text-zinc-950 transition hover:bg-zinc-200 disabled:opacity-45"
          >
            <XeroEmoji code="2705" size={16} />
            <span>
              {submitting
                ? 'Saving...'
                : validation.ok
                  ? `Lock in @${validation.username}`
                  : 'Lock in username'}
            </span>
          </button>
          <button
            type="button"
            onClick={onSignOut}
            disabled={submitting}
            className="w-full rounded-xl py-2 text-xs text-zinc-400 transition hover:bg-white/5 hover:text-zinc-200"
          >
            Sign out instead
          </button>
        </div>
      </form>
    </div>
  );
}
