'use client';

import { useEffect } from 'react';
import { X } from 'lucide-react';
import { POLYGON_DISSECTION_REPO_URL } from '@/lib/geometry/constants';
import { XeroEmoji, type XeroEmojiCode } from './XeroEmoji';

interface StudioDocsModalProps {
  onClose: () => void;
}

const DOC_SECTIONS: readonly {
  emoji: XeroEmojiCode;
  heading: string;
  items: readonly string[];
}[] = [
  {
    emoji: '1f3a8',
    heading: 'Composition & Layers',
    items: [
      'Switch between three exact Lean-verified 4-part dissections in the top-left header: Pentagon (5, 4π/5), Heptagon (7, 6π/7), and Nonagon (9, 8π/9).',
      'Every model splits into 4 mutually congruent layers (Purple, Gold, Red, Teal — exact 25.00% area each), related by left-right reflection and (n-1)π/n rotation.',
      'Tap any shape on the canvas, click a color circle in the bottom bar, or press 1-4 to select a layer.',
      'The Upload icon flashes in the active layer color so you know where to add an image. You can also drag and drop a file directly onto any shape.',
      'When a layer has an image, an X button appears over the top-left of its color circle so you can clear it in one tap.',
    ],
  },
  {
    emoji: '1f50d',
    heading: 'Zoom, Rotate & Pan',
    items: [
      'Drag on the canvas to pan the selected layer image.',
      'Pinch with two fingers to zoom and twist with two fingers to rotate that layer simultaneously on touchscreens.',
      'Use mouse scroll to zoom, Shift + scroll to rotate, or open Adjust for Scale, Rotate, Reset, and Canvas background color. Double-click sliders to reset.',
    ],
  },
  {
    emoji: '1f536',
    heading: 'Tiling & Alignment',
    items: [
      'Switch between Single and Tile using the pill above the bottom menu, or press the Check button (Enter) when finished composing.',
      'Choose Interlock (alternating upright and 180° inverted polygons touching along parallel edges), Upright, Mirror (left-right reflection per row), or Turn (rotational repeat matching 4π/5, 6π/7, or 8π/9).',
      'Snap instantly to golden-ratio presets: Flush (0%), Golden (-19%), Drop (50% row stagger), Overlap (-38% / -25%), or Airy (+18%).',
      'Adjust Scale (15%-100%), linked or unlinked Gap X and Gap Y (-50% overlap to +50% spacing), alternate Row Shift and Col Shift (-50% to +50%), and overall Rotate (-180° to 180°). Double-click any spacing, shift, or Rotate slider to reset it to 0.',
      'Drag to shift the pattern, or pinch, twist, and scroll directly on the tiled canvas.',
    ],
  },
  {
    emoji: '2328',
    heading: 'History & Shortcuts',
    items: [
      'Large Undo (left) and Redo (right) buttons stay available in both Single and Tile views.',
      'Keys: 1-4 select layer, U upload, G guides/borders, R reset active layer, Enter tile view, Ctrl/Cmd+Z undo, Ctrl/Cmd+Shift+Z redo, Esc close panel.',
      'Click anywhere outside an open menu, popover, or modal to close it.',
    ],
  },
  {
    emoji: '1f464',
    heading: 'Save, Profiles & Sharing',
    items: [
      'Sign in to pick a permanent unique username and optional profile icon. Your Google name, email, and Google photo are never shown publicly.',
      'Open Profile from your account menu to upload a photo, pick any saved single core pattern as your icon, switch your profile between Public and Private, copy your public profile link, delete any saved pattern, or delete your account.',
      'Every saved design opens a Share view with a copyable link plus downloadable OG (1200x630) and X.com (1600x900) preview cards.',
    ],
  },
  {
    emoji: '1f4dc',
    heading: 'Terms & Conditions',
    items: [
      'You keep all rights to artwork you upload and compositions you create. By marking a pattern Public, you grant permission to display it in the public gallery and social preview cards.',
      'Do not upload unlawful, infringing, harmful, or abusive content. Public content may be removed if it violates these terms.',
      'The studio is provided as-is without warranties. Exports and browser-local saves run on your device.',
    ],
  },
  {
    emoji: '1f512',
    heading: 'Data Collected & Removal',
    items: [
      'What is collected: your sign-in account identifier (email used strictly for authentication, never displayed), your chosen permanent username, optional uploaded profile photo, artwork layer images you explicitly save, pattern settings (model, tiling, title, visibility), and browser-local storage if saving without signing in.',
      'No tracking ads or third-party data resale. Unsaved canvas edits stay strictly inside your browser.',
      'How to remove your data: delete individual designs anytime in Profile or Gallery -> Mine; flip any pattern or your profile to Private; or use Profile -> Delete account to permanently erase your account, username reservation, profile photo, and every saved design and uploaded image.',
    ],
  },
  {
    emoji: '1f4e5',
    heading: 'Download & Print Export',
    items: [
      'Choose Square, Portrait, or Landscape orientation to flip dimensions automatically.',
      'Pick 11x11", 8x10", 11x14", 16x20", 18x24", or Custom WxH" (1-48 in) at 150, 300, or 350 DPI.',
      'Formats: print-ready PDF, high-res JPG, lossless PNG (with DPI metadata), layered PSD, and editable vector SVG.',
      'Exports match your active view (Single pentagon or overlapping pentagon tiling). Large posters scale down safely if needed to prevent browser crashes.',
    ],
  },
];

export function StudioDocsModal({ onClose }: StudioDocsModalProps) {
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

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Penta Symmetry Studio documentation"
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[85dvh] w-full max-w-lg flex-col overflow-hidden rounded-3xl border border-white/15 bg-zinc-950/95 text-zinc-100 shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0" aria-hidden="true">
              <polygon points="12,2 21.5,8.9 17.9,20.1 6.1,20.1 2.5,8.9" fill="#1B9488" />
              <polygon points="12,2 12,12 2.5,8.9" fill="#6E5CC0" />
              <polygon points="12,2 21.5,8.9 12,12" fill="#E0A22E" />
              <polygon points="12,12 21.5,8.9 17.9,20.1" fill="#D34754" />
            </svg>
            <div>
              <h2 className="text-sm font-semibold tracking-wide text-white">
                Penta Symmetry Studio
              </h2>
              <p className="text-[11px] text-zinc-400">Guide &amp; Features</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close documentation"
            className="flex h-8 w-8 items-center justify-center rounded-full text-zinc-400 transition hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable docs body with Xero Emoji section breaks */}
        <div className="space-y-4 overflow-y-auto px-5 py-4 text-xs leading-relaxed">
          {DOC_SECTIONS.map((section, idx) => (
            <section
              key={section.heading}
              className={idx > 0 ? 'border-t border-white/10 pt-4' : ''}
            >
              <h3 className="mb-2 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-200">
                <XeroEmoji code={section.emoji} size={15} />
                <span>{section.heading}</span>
              </h3>
              <ul className="space-y-1.5 text-zinc-400">
                {section.items.map((item, i) => (
                  <li key={i} className="flex items-start gap-2.5">
                    <span
                      className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-zinc-500"
                      aria-hidden="true"
                    />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </section>
          ))}

          <section className="border-t border-white/10 pt-4">
            <h3 className="mb-2 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-200">
              <XeroEmoji code="1f4da" size={15} />
              <span>Research &amp; Attribution</span>
            </h3>
            <p className="text-zinc-400">
              Based on the research{' '}
              <a
                href={POLYGON_DISSECTION_REPO_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-zinc-200 underline decoration-white/30 underline-offset-2 transition hover:text-white hover:decoration-white"
              >
                github.com/dtq1997/polygon-dissection
              </a>{' '}
              (Apache-2.0 License). Exact Q(tau) coordinates and 4π/5 (144°), 6π/7, and 8π/9
              rotation isometries power the 4-part dissections and repeating tiling options.
            </p>
            <p className="mt-2 text-zinc-400">
              Icons include{' '}
              <a
                href="https://github.com/maximusmaximus/xeroemoji"
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-zinc-200 underline decoration-white/30 underline-offset-2 transition hover:text-white hover:decoration-white"
              >
                Xero Emoji by Max Infeld
              </a>{' '}
              (CC BY 4.0).
            </p>
            <p className="mt-2 text-zinc-400">
              Source &amp; live sites:{' '}
              <a
                href="https://github.com/maximusmaximus/penta-symmetry-studio"
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-zinc-200 underline decoration-white/30 underline-offset-2 transition hover:text-white hover:decoration-white"
              >
                github.com/maximusmaximus/penta-symmetry-studio
              </a>{' '}
              (MIT) ·{' '}
              <a
                href="https://penta-symmetry-studio.pages.dev/"
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-zinc-200 underline decoration-white/30 underline-offset-2 transition hover:text-white hover:decoration-white"
              >
                Cloudflare Pages
              </a>{' '}
              ·{' '}
              <a
                href="https://maximusmaximus.github.io/penta-symmetry-studio/"
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-zinc-200 underline decoration-white/30 underline-offset-2 transition hover:text-white hover:decoration-white"
              >
                GitHub Pages
              </a>
              .
            </p>
          </section>
        </div>

        {/* Footer */}
        <div className="border-t border-white/10 px-5 py-3 text-center text-[11px] text-zinc-400">
          Made in SF with{' '}
          <XeroEmoji code="2764" size={13} alt="love" className="-mt-0.5" />{' '}
          by{' '}
          <a
            href="https://maxi.grok.me"
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-zinc-200 underline decoration-white/30 underline-offset-2 transition hover:text-white hover:decoration-white"
          >
            maxi.grok.me
          </a>
        </div>
      </div>
    </div>
  );
}
