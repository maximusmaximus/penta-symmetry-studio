'use client';

import { useEffect, useState } from 'react';
import { Globe, LogIn, Share2, Trash2, User, X } from 'lucide-react';
import type { DesignRecord } from '@/lib/firebase/gallery';
import { InfoPopover } from './InfoPopover';

interface GalleryModalProps {
  tab: 'community' | 'mine';
  items: DesignRecord[];
  loading: boolean;
  currentUserId: string | null;
  onChangeTab: (tab: 'community' | 'mine') => void;
  onSignIn: () => void;
  onLoad: (design: DesignRecord) => void;
  onShare: (design: DesignRecord) => void;
  onDelete: (design: DesignRecord) => void;
  onClose: () => void;
}

export function GalleryModal({
  tab,
  items,
  loading,
  currentUserId,
  onChangeTab,
  onSignIn,
  onLoad,
  onShare,
  onDelete,
  onClose,
}: GalleryModalProps) {
  const [selected, setSelected] = useState<DesignRecord | null>(null);

  useEffect(() => {
    function handleKey(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        if (selected) setSelected(null);
        else onClose();
      }
    }
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onClose, selected]);

  const canDelete = (item: DesignRecord) =>
    item.storageMode === 'local' || (item.storageMode === 'cloud' && item.authorId === currentUserId);

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-4 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Gallery"
        className="flex max-h-[85vh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border border-white/15 bg-zinc-950/95 text-zinc-100 shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-3.5">
          <div className="flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 p-1">
            <button
              type="button"
              onClick={() => onChangeTab('community')}
              aria-pressed={tab === 'community'}
              className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-xs transition ${
                tab === 'community' ? 'bg-white text-zinc-950 font-medium' : 'text-zinc-300 hover:text-white'
              }`}
            >
              <Globe className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Community</span>
            </button>
            <button
              type="button"
              onClick={() => onChangeTab('mine')}
              aria-pressed={tab === 'mine'}
              className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-xs transition ${
                tab === 'mine' ? 'bg-white text-zinc-950 font-medium' : 'text-zinc-300 hover:text-white'
              }`}
            >
              <User className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Mine</span>
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <InfoPopover
              placement="bottom"
              title="Gallery"
              items={[
                'Tap any pattern to preview or load it onto the canvas.',
                'Sign in to save your designs and publish them on the site.',
              ]}
            />
            <button
              type="button"
              onClick={onClose}
              aria-label="Close gallery"
              className="flex h-7 w-7 items-center justify-center rounded-full text-zinc-400 transition hover:bg-white/10 hover:text-white"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="overflow-y-auto p-5">
          {loading ? (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="aspect-square animate-pulse rounded-2xl bg-white/5" />
              ))}
            </div>
          ) : items.length === 0 ? (
            <div className="flex min-h-[12rem] flex-col items-center justify-center gap-3 px-4 py-8 text-center">
              {tab === 'mine' && !currentUserId ? (
                <>
                  <p className="max-w-xs text-xs text-zinc-300">
                    Sign in to save or view your saved art.
                  </p>
                  <button
                    type="button"
                    onClick={onSignIn}
                    className="flex items-center gap-2 rounded-full bg-white px-4 py-2 text-xs font-medium text-zinc-950 transition hover:bg-zinc-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400"
                  >
                    <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Sign in</span>
                  </button>
                </>
              ) : (
                <div className="text-xs text-zinc-500">
                  {tab === 'mine' ? 'No saved art yet.' : 'Empty'}
                </div>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
              {items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSelected(item)}
                  className="group relative overflow-hidden rounded-2xl border border-white/10 bg-white/5 text-left transition hover:border-white/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400"
                >
                  <div className="aspect-square w-full overflow-hidden bg-zinc-900">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={item.previewUrl}
                      alt={item.title}
                      className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2 px-2.5 py-2">
                    <div className="min-w-0">
                      <div className="truncate text-xs font-medium text-white">{item.title}</div>
                      <div className="truncate text-[10px] text-zinc-400">{item.authorName}</div>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {selected && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          onClick={(e) => {
            e.stopPropagation();
            setSelected(null);
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-3xl border border-white/15 bg-zinc-950 p-4 text-zinc-100 shadow-2xl"
          >
            <div className="mb-3 aspect-square overflow-hidden rounded-2xl border border-white/10 bg-zinc-900">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={selected.previewUrl} alt={selected.title} className="h-full w-full object-cover" />
            </div>
            <div className="mb-4 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="truncate text-sm font-semibold text-white">{selected.title}</div>
                <div className="truncate text-xs text-zinc-400">
                  {selected.storageMode === 'cloud' && !selected.authorName.startsWith('@')
                    ? `@${selected.authorName}`
                    : selected.authorName}
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    onShare(selected);
                    setSelected(null);
                  }}
                  aria-label="Share design"
                  title="Share"
                  className="flex h-8 w-8 items-center justify-center rounded-full text-zinc-300 transition hover:bg-white/10 hover:text-white"
                >
                  <Share2 className="h-4 w-4" aria-hidden="true" />
                </button>
                {canDelete(selected) && (
                  <button
                    type="button"
                    onClick={() => {
                      onDelete(selected);
                      setSelected(null);
                    }}
                    aria-label="Delete design"
                    className="flex h-8 w-8 items-center justify-center rounded-full text-zinc-400 transition hover:bg-red-500/20 hover:text-red-300"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="flex-1 rounded-xl border border-white/15 bg-white/5 py-2 text-xs text-zinc-200 transition hover:bg-white/10"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => {
                  onLoad(selected);
                  setSelected(null);
                  onClose();
                }}
                className="flex-1 rounded-xl bg-white py-2 text-xs font-medium text-zinc-950 transition hover:bg-zinc-200"
              >
                Open
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
