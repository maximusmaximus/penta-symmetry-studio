'use client';

import { useEffect, useState } from 'react';
import { Globe, Lock, LogIn, X } from 'lucide-react';
import { InfoPopover } from './InfoPopover';

interface SaveModalProps {
  previewUrl: string | null;
  cloudActive: boolean;
  signedIn: boolean;
  saving: boolean;
  onClose: () => void;
  onSave: (title: string, isPublic: boolean) => void;
  onSignIn: () => void;
}

export function SaveModal({
  previewUrl,
  cloudActive,
  signedIn,
  saving,
  onClose,
  onSave,
  onSignIn,
}: SaveModalProps) {
  const needsSignIn = cloudActive && !signedIn;
  const [title, setTitle] = useState('');
  const [isPublic, setIsPublic] = useState(true);

  useEffect(() => {
    function handleKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onClose]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave(title.trim() || 'Untitled Pattern', isPublic);
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Save pattern"
        className="w-full max-w-sm rounded-3xl border border-white/15 bg-zinc-950/95 p-5 text-zinc-100 shadow-2xl"
      >
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-semibold text-white">Save</h2>
            <span className="rounded-full border border-white/10 bg-white/5 px-2 py-0.5 text-[10px] text-zinc-300">
              {cloudActive && signedIn ? 'Account' : 'This browser'}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <InfoPopover
              placement="bottom"
              title="Save & Publish"
              items={
                cloudActive
                  ? [
                      'Sign in to save your designs and publish them on the site.',
                      'Public designs appear in the community gallery.',
                    ]
                  : [
                      'Your design saves right in this browser for now.',
                      'Sign in once enabled to save online and publish on the site.',
                    ]
              }
            />
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="flex h-7 w-7 items-center justify-center rounded-full text-zinc-400 transition hover:bg-white/10 hover:text-white"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="mb-4 aspect-square w-full overflow-hidden rounded-2xl border border-white/10 bg-zinc-900">
          {previewUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={previewUrl} alt="Pattern preview" className="h-full w-full object-cover" />
          ) : (
            <div className="flex h-full items-center justify-center text-xs text-zinc-500">…</div>
          )}
        </div>

        <div className="mb-3 flex items-center gap-2">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={80}
            placeholder="Title"
            aria-label="Pattern title"
            className="min-w-0 flex-1 rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-sm text-white placeholder-zinc-500 focus:border-purple-400 focus:outline-none"
          />
          <button
            type="button"
            onClick={() => setIsPublic((v) => !v)}
            aria-pressed={isPublic}
            aria-label={isPublic ? 'Public gallery' : 'Private'}
            title={isPublic ? 'Public' : 'Private'}
            className={`flex h-9 shrink-0 items-center gap-1.5 rounded-xl border px-3 text-xs transition ${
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
            <span className="hidden sm:inline">{isPublic ? 'Public' : 'Private'}</span>
          </button>
        </div>

        {needsSignIn && (
          <div className="mb-3 rounded-2xl border border-white/10 bg-white/5 p-3">
            <p className="mb-2 text-xs leading-relaxed text-zinc-300">
              Sign in to save to your account and publish on the site. Or save right in this
              browser below.
            </p>
            <button
              type="button"
              onClick={onSignIn}
              disabled={saving}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/20 bg-white/10 py-2 text-xs font-medium text-white transition hover:bg-white/15 disabled:opacity-50"
            >
              <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Sign in</span>
            </button>
          </div>
        )}

        <button
          type="submit"
          disabled={saving || !previewUrl}
          className="w-full rounded-xl bg-white py-2.5 text-sm font-medium text-zinc-950 transition hover:bg-zinc-200 disabled:opacity-50"
        >
          {saving
            ? 'Saving…'
            : needsSignIn
              ? 'Save in this browser'
              : cloudActive
                ? isPublic
                  ? 'Save & Publish'
                  : 'Save Private'
                : 'Save'}
        </button>
      </form>
    </div>
  );
}
