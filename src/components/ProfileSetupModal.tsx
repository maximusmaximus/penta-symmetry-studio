'use client';

import { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import { AlertTriangle, Check, Globe, Lock } from 'lucide-react';
import {
  claimPermanentUsername,
  isUsernameAvailable,
  validateUsername,
  type UserProfile,
} from '@/lib/firebase/profile';

interface ProfileSetupModalProps {
  user: User;
  onComplete: (profile: UserProfile) => void;
  onSignOut: () => void;
}

export function ProfileSetupModal({ user, onComplete, onSignOut }: ProfileSetupModalProps) {
  const [input, setInput] = useState('');
  const [isPublic, setIsPublic] = useState(true);
  const [checking, setChecking] = useState(false);
  const [availability, setAvailability] = useState<'idle' | 'available' | 'taken' | 'invalid'>('idle');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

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
      const profile = await claimPermanentUsername(user, validation.username, isPublic);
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
        <div className="mb-3">
          <h2 className="text-base font-semibold text-white">Choose your username</h2>
          <p className="mt-1 text-xs leading-relaxed text-zinc-400">
            Pick a unique display handle. Your Google account name and email are never shown
            publicly.
          </p>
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
            {isPublic ? (
              <Globe className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Lock className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>{isPublic ? 'Public' : 'Private'}</span>
          </button>
        </div>

        {/* Permanent username warning */}
        <div className="mb-4 flex items-start gap-2.5 rounded-2xl border border-amber-400/30 bg-amber-500/10 p-3 text-[11px] leading-relaxed text-amber-100">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />
          <span>
            <strong>Permanent choice:</strong> once you set your username, it cannot be changed
            later. Double-check your spelling before continuing.
          </span>
        </div>

        <div className="flex flex-col gap-2">
          <button
            type="submit"
            disabled={!canSubmit}
            className="w-full rounded-xl bg-white py-2.5 text-sm font-semibold text-zinc-950 transition hover:bg-zinc-200 disabled:opacity-45"
          >
            {submitting
              ? 'Saving...'
              : validation.ok
                ? `Lock in @${validation.username}`
                : 'Lock in username'}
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
