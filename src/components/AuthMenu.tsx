'use client';

import { useEffect, useRef, useState } from 'react';
import { LogIn, LogOut } from 'lucide-react';
import { useAuth } from './AuthProvider';
import { InfoPopover } from './InfoPopover';

interface AuthMenuProps {
  onNotify: (message: string) => void;
}

export function AuthMenu({ onNotify }: AuthMenuProps) {
  const { user, loading, firebaseReady, signIn, signOut } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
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
            'Sign in to save your designs and publish them on the site.',
            'Until you sign in, your work stays saved right in this browser.',
          ]}
        />
      </div>
    );
  }

  return (
    <div ref={menuRef} className="relative">
      <button
        type="button"
        onClick={() => setMenuOpen((v) => !v)}
        aria-expanded={menuOpen}
        aria-label="Account menu"
        className="flex h-9 w-9 items-center justify-center overflow-hidden rounded-full border border-white/20 bg-zinc-900 shadow-lg transition hover:border-white/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400"
      >
        {user.photoURL ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={user.photoURL} alt={user.displayName ?? 'User'} className="h-full w-full object-cover" />
        ) : (
          <span className="text-xs font-semibold text-white">
            {(user.displayName ?? user.email ?? 'U')[0].toUpperCase()}
          </span>
        )}
      </button>

      {menuOpen && (
        <div
          role="menu"
          className="absolute right-0 top-full z-40 mt-2 w-44 rounded-2xl border border-white/15 bg-zinc-950/95 p-2 text-zinc-200 shadow-2xl backdrop-blur-xl"
        >
          <div className="mb-1.5 truncate px-2.5 py-1 text-xs font-medium text-white">
            {user.displayName ?? user.email}
          </div>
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
