'use client';

import {
  Bookmark,
  Download,
  Hexagon,
  LayoutGrid,
  SlidersHorizontal,
  Sparkles,
  Upload,
} from 'lucide-react';
import { SECTION_IDS, type SectionId } from '@/lib/geometry/constants';
import { FUNDAMENTAL_DOMAINS } from '@/lib/geometry/domains';
import { InfoPopover } from './InfoPopover';

interface FloatingToolbarProps {
  activeSection: SectionId;
  filledSections: Record<SectionId, boolean>;
  showGuides: boolean;
  openPanel: 'adjust' | 'export' | null;
  onSelectSection: (id: SectionId) => void;
  onUploadClick: () => void;
  onToggleAdjust: () => void;
  onToggleGuides: () => void;
  onDemoArt: () => void;
  onOpenSave: () => void;
  onOpenGallery: () => void;
  onToggleExport: () => void;
}

export function FloatingToolbar({
  activeSection,
  filledSections,
  showGuides,
  openPanel,
  onSelectSection,
  onUploadClick,
  onToggleAdjust,
  onToggleGuides,
  onDemoArt,
  onOpenSave,
  onOpenGallery,
  onToggleExport,
}: FloatingToolbarProps) {
  return (
    <nav
      aria-label="Studio toolbar"
      className="fixed bottom-4 left-1/2 z-30 flex max-w-[calc(100vw-1rem)] -translate-x-1/2 items-center gap-1 rounded-full border border-white/15 bg-zinc-950/80 px-2 py-1.5 shadow-2xl backdrop-blur-xl sm:bottom-6 sm:gap-1.5 sm:px-3"
    >
      {/* 4 fundamental symmetry regions */}
      <div className="flex items-center gap-1" role="radiogroup" aria-label="Symmetry sections">
        {SECTION_IDS.map((id) => {
          const domain = FUNDAMENTAL_DOMAINS[id];
          const selected = activeSection === id;
          const filled = filledSections[id];
          return (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={selected}
              aria-label={`${domain.label} (${domain.hotkey})`}
              title={`${domain.label} (${domain.hotkey})`}
              onClick={() => onSelectSection(id)}
              className={`relative flex h-8 w-8 items-center justify-center rounded-full transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400 sm:h-9 sm:w-9 ${
                selected ? 'bg-white/15 ring-2 ring-white/75' : 'hover:bg-white/10'
              }`}
            >
              <span
                className="h-4 w-4 rounded-full transition-transform"
                style={{
                  backgroundColor: domain.color,
                  transform: selected ? 'scale(1.08)' : 'scale(0.95)',
                  opacity: filled || selected ? 1 : 0.65,
                }}
              />
              {filled && (
                <span
                  aria-hidden="true"
                  className="absolute bottom-1 right-1 h-1.5 w-1.5 rounded-full bg-white ring-1 ring-zinc-950"
                />
              )}
            </button>
          );
        })}
      </div>

      <span className="mx-0.5 h-5 w-px shrink-0 bg-white/15" aria-hidden="true" />

      <button
        type="button"
        onClick={onUploadClick}
        aria-label="Upload image (U)"
        title="Upload (U)"
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-zinc-200 transition hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400 sm:h-9 sm:w-9"
      >
        <Upload className="h-4 w-4" aria-hidden="true" />
      </button>

      <button
        type="button"
        onClick={onToggleAdjust}
        aria-pressed={openPanel === 'adjust'}
        aria-label="Adjust section"
        title="Adjust"
        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400 sm:h-9 sm:w-9 ${
          openPanel === 'adjust'
            ? 'bg-white text-zinc-950'
            : 'text-zinc-200 hover:bg-white/10 hover:text-white'
        }`}
      >
        <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
      </button>

      <button
        type="button"
        onClick={onToggleGuides}
        aria-pressed={showGuides}
        aria-label="Toggle guides (G)"
        title="Guides (G)"
        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400 sm:h-9 sm:w-9 ${
          showGuides
            ? 'bg-white/15 text-white'
            : 'text-zinc-400 hover:bg-white/10 hover:text-white'
        }`}
      >
        <Hexagon className="h-4 w-4" aria-hidden="true" />
      </button>

      <button
        type="button"
        onClick={onDemoArt}
        aria-label="Load demo art"
        title="Preset"
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-zinc-200 transition hover:bg-white/10 hover:text-amber-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400 sm:h-9 sm:w-9"
      >
        <Sparkles className="h-4 w-4" aria-hidden="true" />
      </button>

      <span className="mx-0.5 h-5 w-px shrink-0 bg-white/15" aria-hidden="true" />

      <button
        type="button"
        onClick={onOpenSave}
        aria-label="Save pattern"
        title="Save"
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-zinc-200 transition hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400 sm:h-9 sm:w-9"
      >
        <Bookmark className="h-4 w-4" aria-hidden="true" />
      </button>

      <button
        type="button"
        onClick={onOpenGallery}
        aria-label="Open gallery"
        title="Gallery"
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-zinc-200 transition hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400 sm:h-9 sm:w-9"
      >
        <LayoutGrid className="h-4 w-4" aria-hidden="true" />
      </button>

      <button
        type="button"
        onClick={onToggleExport}
        aria-pressed={openPanel === 'export'}
        aria-label="Export pattern"
        title="Export"
        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400 sm:h-9 sm:w-9 ${
          openPanel === 'export'
            ? 'bg-purple-500 text-white'
            : 'text-zinc-200 hover:bg-white/10 hover:text-white'
        }`}
      >
        <Download className="h-4 w-4" aria-hidden="true" />
      </button>

      <div className="ml-0.5 shrink-0">
        <InfoPopover
          title="Penta Symmetry"
          items={[
            'Keys 1–4 pick Core, Star, Shield, or Field.',
            'Click a region + U (or drag/drop) to upload art.',
            '5-fold 72°/144° rotations + mirror reflections apply live.',
          ]}
        />
      </div>
    </nav>
  );
}
