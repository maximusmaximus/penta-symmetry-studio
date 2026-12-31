'use client';

import { getPublicAssetUrl } from '@/lib/geometry/models';

export type XeroEmojiCode =
  | '1f3a8' // artist palette (Composition & Layers)
  | '1f50d' // magnifying glass (Zoom, Rotate & Pan)
  | '1f536' // large orange diamond (Tiling & Alignment)
  | '2328' // keyboard (History & Shortcuts)
  | '1f464' // bust in silhouette (Profile / Account)
  | '1f4dc' // scroll (Terms & Conditions)
  | '1f512' // locked (Private / Data Removal / Locked username)
  | '1f4e5' // inbox tray (Download / Export)
  | '1f4da' // books (Research & Attribution)
  | '2764' // red heart (Made in SF footer)
  | '26a0' // warning (Permanent username / Delete account)
  | '1f517' // link (Copy profile link / Share link)
  | '1f310' // globe (Public)
  | '1f5d1' // wastebasket (Delete)
  | '2705' // check mark button (Done / Tile)
  | '1f4be' // floppy disk (Save)
  | '1f4e4' // outbox tray (Upload)
  | '1f5bc' // framed picture (Gallery)
  | '1f4f7' // camera (Change profile photo)
  | '2139' // information (Info & Docs)
  | '1f4e6' // package (Export formats)
  | '1f300'; // cyclone (Symmetry / Repeat)

interface XeroEmojiProps {
  code: XeroEmojiCode;
  size?: number;
  className?: string;
  alt?: string;
}

/**
 * Renders a pinned v1.0.2 Xero Emoji vector SVG bundled under `public/xero-emoji/`.
 * Xero Emoji by Max Infeld, CC BY 4.0 — https://github.com/maximusmaximus/xeroemoji
 */
export function XeroEmoji({ code, size = 16, className = '', alt = '' }: XeroEmojiProps) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={getPublicAssetUrl(`/xero-emoji/${code}.svg`)}
      alt={alt}
      aria-hidden={alt === '' ? true : undefined}
      width={size}
      height={size}
      draggable={false}
      className={`inline-block shrink-0 select-none align-middle ${className}`}
    />
  );
}
