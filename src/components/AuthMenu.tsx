'use client';

import { useEffect, useRef, useState } from 'react';
import { Check, LogIn, LogOut } from 'lucide-react';
import { buildProfileUrl } from '@/lib/export/shareCards';
import { useAuth } from './AuthProvider';
import { InfoPopover } from './InfoPopover';
import { XeroEmoji } from './XeroEmoji';

interface AuthMenuProps {
  onOpenProfile: () => void;
  onNotify: (message: string) => void;
}

export function AuthMenu({ onOpenProfile, onNotify }: AuthMenuProps) {
  const { user, profile, loading, firebaseReady, signIn, signOut } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const [copiedProfile, setCopiedProfile] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    function handlePointer(e: PointerEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    }
    function handleKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setMenuOpen(false);
    }
    window.addEventListener('pointerdown', handlePointer);
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('pointerdown', handlePointer);
      window.removeEventListener('keydown', handleKey);
    };
  }, [menuOpen]);

  const handleCopyProfileLink = async () => {
    if (!profile?.isPublic) return;
    const url = buildProfileUrl(profile.usernameLower);
    try {
      await navigator.clipboard.writeText(url);
      setCopiedProfile(true);
      onNotify(`Copied @${profile.username} profile link`);
      window.setTimeout(() => setCopiedProfile(false), 1800);
    } catch {
      onNotify('Could not copy link');
    }
  };

  if (loading) {
    return <div className="h-9 w-9 animate-pulse rounded-full bg-white/10" />;
  }

  if (!firebaseReady || !user) {
    return (
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => {
            if (!firebaseReady) {
              onNotify('Sign in is coming soon — designs save right in your browser.');
              return;
            }
            void signIn();
          }}
          aria-label="Sign in to save and publish"
          className="flex h-9 items-center gap-2 rounded-full border border-white/15 bg-zinc-950/75 px-3.5 text-xs font-medium text-white shadow-lg backdrop-blur-xl transition hover:border-white/30 hover:bg-zinc-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400"
        >
          <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="hidden sm:inline">Sign in</span>
        </button>
        <InfoPopover
          placement="bottom"
          title="Sign in"
          items={[
            'Sign in to pick a permanent username, save your designs, and publish on the site.',
            'Your Google name, email, and photo are never shown publicly.',
          ]}
        />
      </div>
    );
  }

  // Strictly use chosen profile username & uploaded avatar (never Google displayName/email/photoURL).
  const initial = profile?.username?.[0]?.toUpperCase() ?? '?';
  const label = profile ? `@${profile.username}` : 'Set username';

  return (
    <div ref={menuRef} className="relative flex items-center gap-1.5">
      {profile?.isPublic && (
        <button
          type="button"
          onClick={() => void handleCopyProfileLink()}
          aria-label="Copy public profile link"
          title={`Copy link to @${profile.username}`}
          className="flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-zinc-950/75 text-zinc-200 shadow-lg backdrop-blur-xl transition hover:border-teal-400/50 hover:bg-zinc-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400"
        >
          {copiedProfile ? (
            <Check className="h-4 w-4 text-emerald-400" aria-hidden="true" />
          ) : (
            <XeroEmoji code="1f517" size={16} />
          )}
        </button>
      )}

      <button
        type="button"
        onClick={() => setMenuOpen((v) => !v)}
        aria-expanded={menuOpen}
        aria-label="Account menu"
        className="flex h-9 w-9 items-center justify-center overflow-hidden rounded-full border border-white/20 bg-zinc-900 shadow-lg transition hover:border-white/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400"
      >
        {profile?.avatarUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={profile.avatarUrl} alt={label} className="h-full w-full object-cover" />
        ) : (
          <span className="text-xs font-semibold text-teal-300">{initial}</span>
        )}
      </button>

      {menuOpen && (
        <div
          role="menu"
          className="absolute right-0 top-full z-40 mt-2 w-52 rounded-2xl border border-white/15 bg-zinc-950/95 p-2 text-zinc-200 shadow-2xl backdrop-blur-xl"
        >
          <div className="mb-1.5 flex items-center justify-between gap-2 px-2.5 py-1">
            <span className="truncate text-xs font-medium text-white">{label}</span>
            {profile && (
              <XeroEmoji code={profile.isPublic ? '1f310' : '1f512'} size={13} />
            )}
          </div>
          {profile && (
            <>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  onOpenProfile();
                }}
                className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-xs text-zinc-200 transition hover:bg-white/10 hover:text-white"
              >
                <XeroEmoji code="1f464" size={14} />
                <span>Profile</span>
              </button>
              {profile.isPublic && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    void handleCopyProfileLink();
                  }}
                  className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-xs text-zinc-200 transition hover:bg-white/10 hover:text-white"
                >
                  <XeroEmoji code="1f517" size={14} />
                  <span>Copy profile link</span>
                </button>
              )}
            </>
          )}
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setMenuOpen(false);
              void signOut();
            }}
            className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-xs text-zinc-200 transition hover:bg-white/10 hover:text-white"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Sign out</span>
          </button>
        </div>
      )}
    </div>
  );
}
