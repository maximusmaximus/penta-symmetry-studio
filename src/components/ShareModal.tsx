'use client';

import { useEffect, useMemo, useState } from 'react';
import { Check, Copy, Download, ExternalLink, X } from 'lucide-react';
import { triggerBlobDownload } from '@/lib/export/download';
import {
  buildShareUrls,
  generateShareCards,
  type GeneratedShareCards,
} from '@/lib/export/shareCards';
import type { DesignRecord } from '@/lib/firebase/gallery';

interface ShareModalProps {
  design: DesignRecord;
  initialCards?: { ogBlob: Blob; xBlob: Blob } | null;
  onNotify: (message: string) => void;
  onClose: () => void;
}

export function ShareModal({ design, initialCards, onNotify, onClose }: ShareModalProps) {
  const [variant, setVariant] = useState<'og' | 'x'>('og');
  const [copied, setCopied] = useState(false);
  const [cards, setCards] = useState<GeneratedShareCards | null>(null);
  const [loadingCards, setLoadingCards] = useState(false);

  const shareUrls = useMemo(() => {
    const origin = typeof window !== 'undefined' ? window.location.origin : undefined;
    const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? '';
    return buildShareUrls(design.id, design.storageMode, origin, basePath);
  }, [design.id, design.storageMode]);

  useEffect(() => {
    function handleKey(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    }
    window.addEventListener('keydown', handleKey, true);
    return () => window.removeEventListener('keydown', handleKey, true);
  }, [onClose]);

  useEffect(() => {
    let active = true;
    let created: GeneratedShareCards | null = null;

    if (initialCards) {
      created = {
        ogBlob: initialCards.ogBlob,
        xBlob: initialCards.xBlob,
        ogUrl: URL.createObjectURL(initialCards.ogBlob),
        xUrl: URL.createObjectURL(initialCards.xBlob),
      };
      setCards(created);
      return () => {
        if (created) {
          URL.revokeObjectURL(created.ogUrl);
          URL.revokeObjectURL(created.xUrl);
        }
      };
    }

    if (design.ogCardUrl && design.xCardUrl) {
      return;
    }

    setLoadingCards(true);
    generateShareCards({
      previewSource: design.previewUrl,
      title: design.title,
      authorUsername: design.authorName,
      modelId: design.modelId,
      tiled: design.viewMode === 'tile',
      backgroundColor: design.backgroundColor,
    })
      .then((res) => {
        if (!active) {
          URL.revokeObjectURL(res.ogUrl);
          URL.revokeObjectURL(res.xUrl);
          return;
        }
        created = res;
        setCards(res);
      })
      .catch(() => {
        // Preview falls back cleanly to raw saved image URLs.
      })
      .finally(() => {
        if (active) setLoadingCards(false);
      });

    return () => {
      active = false;
      if (created) {
        URL.revokeObjectURL(created.ogUrl);
        URL.revokeObjectURL(created.xUrl);
      }
    };
  }, [design, initialCards]);

  const activeImgUrl =
    variant === 'og'
      ? (cards?.ogUrl ?? design.ogCardUrl ?? design.previewUrl)
      : (cards?.xUrl ?? design.xCardUrl ?? design.previewUrl);

  const shareLink = design.isPublic ? shareUrls.ogShareUrl : shareUrls.directUrl;
  const tweetText = `${design.title} — created with Penta Symmetry Studio`;
  const xIntentUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(tweetText)}&url=${encodeURIComponent(shareLink)}`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareLink);
      setCopied(true);
      onNotify('Share link copied');
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      onNotify('Could not copy link');
    }
  };

  const handleDownloadCard = async (kind: 'og' | 'x') => {
    const slug = design.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'pattern';
    const fileName = kind === 'og' ? `${slug}-og-1200x630.jpg` : `${slug}-x-1600x900.jpg`;
    const localBlob = kind === 'og' ? cards?.ogBlob : cards?.xBlob;
    if (localBlob) {
      triggerBlobDownload(localBlob, fileName);
      return;
    }
    const remoteUrl = kind === 'og' ? design.ogCardUrl : design.xCardUrl;
    if (remoteUrl) {
      try {
        const res = await fetch(remoteUrl);
        if (res.ok) {
          triggerBlobDownload(await res.blob(), fileName);
          return;
        }
      } catch {
        // Fall through to client-side regeneration.
      }
    }
    try {
      const fresh = await generateShareCards({
        previewSource: design.previewUrl,
        title: design.title,
        authorUsername: design.authorName,
        modelId: design.modelId,
        tiled: design.viewMode === 'tile',
        backgroundColor: design.backgroundColor,
      });
      triggerBlobDownload(kind === 'og' ? fresh.ogBlob : fresh.xBlob, fileName);
      URL.revokeObjectURL(fresh.ogUrl);
      URL.revokeObjectURL(fresh.xUrl);
    } catch {
      onNotify('Could not download share card');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Share pattern"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg overflow-hidden rounded-3xl border border-white/15 bg-zinc-950/95 p-5 text-zinc-100 shadow-2xl"
      >
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-white">Share</h2>
            <p className="text-[11px] text-zinc-400">
              {design.isPublic
                ? 'Ready to share with automatic OG & X.com preview cards.'
                : 'This pattern is private. Switch it to Public in Profile to enable link previews.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close share dialog"
            className="flex h-8 w-8 items-center justify-center rounded-full text-zinc-400 transition hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Card variant toggle */}
        <div
          role="radiogroup"
          aria-label="Share card format"
          className="mb-3 grid grid-cols-2 gap-1 rounded-xl border border-white/10 bg-white/5 p-1"
        >
          <button
            type="button"
            role="radio"
            aria-checked={variant === 'og'}
            onClick={() => setVariant('og')}
            className={`rounded-lg py-1.5 text-xs font-medium transition ${
              variant === 'og' ? 'bg-white text-zinc-950' : 'text-zinc-300 hover:text-white'
            }`}
          >
            OG Card (1200x630)
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={variant === 'x'}
            onClick={() => setVariant('x')}
            className={`rounded-lg py-1.5 text-xs font-medium transition ${
              variant === 'x' ? 'bg-white text-zinc-950' : 'text-zinc-300 hover:text-white'
            }`}
          >
            X.com Card (1600x900)
          </button>
        </div>

        {/* Card preview */}
        <div
          className={`mb-3 w-full overflow-hidden rounded-2xl border border-white/10 bg-zinc-900 ${
            variant === 'og' ? 'aspect-[1200/630]' : 'aspect-[16/9]'
          }`}
        >
          {loadingCards && !activeImgUrl ? (
            <div className="flex h-full items-center justify-center text-xs text-zinc-500">
              Generating card...
            </div>
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={activeImgUrl}
              alt={`${design.title} ${variant === 'og' ? 'OG' : 'X.com'} share card`}
              className="h-full w-full object-cover"
            />
          )}
        </div>

        {/* Share URL row */}
        <div className="mb-3 flex items-center gap-2">
          <input
            type="text"
            readOnly
            value={shareLink}
            aria-label="Share URL"
            className="min-w-0 flex-1 rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs text-zinc-200 focus:outline-none"
          />
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="flex h-9 shrink-0 items-center gap-1.5 rounded-xl bg-white px-3 text-xs font-semibold text-zinc-950 transition hover:bg-zinc-200"
          >
            {copied ? (
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>{copied ? 'Copied' : 'Copy'}</span>
          </button>
        </div>

        {/* Card download & X share actions */}
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => void handleDownloadCard(variant)}
            className="flex items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/5 py-2 text-xs font-medium text-white transition hover:bg-white/15"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Download {variant === 'og' ? 'OG' : 'X'} Card</span>
          </button>
          <a
            href={xIntentUrl}
            target="_blank"
            rel="noopener noreferrer"
            className={`flex items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-medium transition ${
              design.isPublic
                ? 'border-teal-400/40 bg-teal-500/15 text-teal-200 hover:bg-teal-500/25'
                : 'pointer-events-none border-white/10 bg-white/5 text-zinc-500'
            }`}
          >
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Post on X</span>
          </a>
        </div>
      </div>
    </div>
  );
}
