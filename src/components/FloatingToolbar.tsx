'use client';

import {
  Bookmark,
  Check,
  Download,
  FlipHorizontal2,
  Info,
  LayoutGrid,
  Pencil,
  Pentagon,
  RotateCw,
  SlidersHorizontal,
  Upload,
  X,
} from 'lucide-react';
import type { TileLayout, ViewMode } from '@/lib/engine/types';
import { SECTION_IDS, type PolygonModelId, type SectionId } from '@/lib/geometry/constants';
import { FUNDAMENTAL_DOMAINS } from '@/lib/geometry/domains';
import { POLYGON_MODELS } from '@/lib/geometry/models';

function InterlockPentagonIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round" className={className} aria-hidden="true">
      <polygon points="8.5,4 14.5,8.4 12.2,15.4 4.8,15.4 2.5,8.4" />
      <polygon points="15.5,20 9.5,15.6 11.8,8.6 19.2,8.6 21.5,15.6" />
    </svg>
  );
}

interface FloatingToolbarProps {
  modelId: PolygonModelId;
  viewMode: ViewMode;
  activeSection: SectionId;
  filledSections: Record<SectionId, boolean>;
  showGuides: boolean;
  tileLayout: TileLayout;
  openPanel: 'adjust' | 'export' | null;
  uploadFlashKey: number;
  onSelectSection: (id: SectionId) => void;
  onRemoveSectionImage: (id: SectionId) => void;
  onUploadClick: () => void;
  onToggleAdjust: () => void;
  onToggleGuides: () => void;
  onEnterTileView: () => void;
  onExitTileView: () => void;
  onChangeTileLayout: (layout: TileLayout) => void;
  onOpenSave: () => void;
  onOpenGallery: () => void;
  onToggleExport: () => void;
  onOpenDocs: () => void;
}

const TILE_LAYOUTS: readonly {
  id: TileLayout;
  label: string;
  renderIcon: (className: string) => React.ReactNode;
}[] = [
  { id: 'interlock', label: 'Interlock', renderIcon: (cls) => <InterlockPentagonIcon className={cls} /> },
  { id: 'aligned', label: 'Upright', renderIcon: (cls) => <Pentagon className={cls} aria-hidden="true" /> },
  { id: 'mirror', label: 'Mirror', renderIcon: (cls) => <FlipHorizontal2 className={cls} aria-hidden="true" /> },
  { id: 'turn', label: 'Turn 4π/5 (144°)', renderIcon: (cls) => <RotateCw className={cls} aria-hidden="true" /> },
];

export function FloatingToolbar({
  modelId,
  viewMode,
  activeSection,
  filledSections,
  showGuides,
  tileLayout,
  openPanel,
  uploadFlashKey,
  onSelectSection,
  onRemoveSectionImage,
  onUploadClick,
  onToggleAdjust,
  onToggleGuides,
  onEnterTileView,
  onExitTileView,
  onChangeTileLayout,
  onOpenSave,
  onOpenGallery,
  onToggleExport,
  onOpenDocs,
}: FloatingToolbarProps) {
  return (
    <nav
      aria-label="Studio toolbar"
      className="fixed bottom-4 left-1/2 z-30 flex max-w-[calc(100vw-1rem)] -translate-x-1/2 items-center gap-1 rounded-full border border-white/15 bg-zinc-950/80 px-2 py-1.5 shadow-2xl backdrop-blur-xl sm:bottom-6 sm:gap-1.5 sm:px-3"
    >
      {viewMode === 'compose' ? (
        <>
          {/* 4 fundamental symmetry regions */}
          <div className="flex items-center gap-1" role="radiogroup" aria-label="Symmetry sections">
            {SECTION_IDS.map((id) => {
              const domain = FUNDAMENTAL_DOMAINS[id];
              const selected = activeSection === id;
              const filled = filledSections[id];
              return (
                <div key={id} className="relative flex items-center justify-center">
                  <button
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    aria-label={`${domain.label} (${domain.hotkey})`}
                    title={`${domain.label} (${domain.hotkey})`}
                    onClick={() => onSelectSection(id)}
                    className={`flex h-8 w-8 items-center justify-center rounded-full transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400 sm:h-9 sm:w-9 ${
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
                  </button>
                  {filled && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onRemoveSectionImage(id);
                      }}
                      aria-label={`Remove ${domain.label} image`}
                      title={`Remove ${domain.label} image`}
                      className="absolute -left-0.5 -top-0.5 z-10 flex h-4 w-4 items-center justify-center rounded-full border border-white/60 bg-zinc-950 text-white shadow transition hover:border-red-300 hover:bg-red-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400"
                    >
                      <X className="h-2.5 w-2.5 stroke-[2.75]" aria-hidden="true" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          <span className="mx-0.5 h-5 w-px shrink-0 bg-white/15" aria-hidden="true" />

          <button
            type="button"
            onClick={onUploadClick}
            aria-label={`Upload image for ${FUNDAMENTAL_DOMAINS[activeSection].label} (U)`}
            title={`Upload ${FUNDAMENTAL_DOMAINS[activeSection].label} (U)`}
            className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-zinc-100 transition hover:bg-white/15 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400 sm:h-9 sm:w-9"
          >
            {uploadFlashKey > 0 && (
              <span
                key={uploadFlashKey}
                aria-hidden="true"
                style={{ '--flash-color': FUNDAMENTAL_DOMAINS[activeSection].accentLight } as React.CSSProperties}
                className="animate-upload-flash pointer-events-none absolute inset-0 rounded-full"
              />
            )}
            <Upload className="relative h-4 w-4" aria-hidden="true" />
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
            <Pentagon className="h-4 w-4" aria-hidden="true" />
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

          <button
            type="button"
            onClick={onEnterTileView}
            aria-label="Done - tile and export (Enter)"
            title="Done - Tile"
            className="ml-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-zinc-950 shadow-lg shadow-emerald-500/25 transition hover:scale-105 hover:bg-emerald-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300 sm:h-9 sm:w-9"
          >
            <Check className="h-4 w-4 stroke-[2.75]" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={onOpenDocs}
            aria-label="Open documentation and features"
            title="Info & Docs"
            className="ml-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/5 text-zinc-300 transition hover:border-white/30 hover:bg-white/15 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400"
          >
            <Info className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </>
      ) : (
        <>
          <button
            type="button"
            onClick={onExitTileView}
            aria-label="Back to edit"
            title="Edit"
            className="flex h-8 items-center gap-1.5 rounded-full bg-white/10 px-3 text-xs font-medium text-white transition hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400 sm:h-9"
          >
            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Edit</span>
          </button>

          <span className="mx-0.5 h-5 w-px shrink-0 bg-white/15" aria-hidden="true" />

          <div className="flex items-center gap-1" role="radiogroup" aria-label="Pentagon tile layout">
            {TILE_LAYOUTS.map(({ id, label, renderIcon }) => {
              const selected = tileLayout === id;
              const resolvedLabel =
                id === 'turn' ? `Turn ${POLYGON_MODELS[modelId].rotationLabel}` : label;
              return (
                <button
                  key={id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  aria-label={resolvedLabel}
                  title={resolvedLabel}
                  onClick={() => onChangeTileLayout(id)}
                  className={`flex h-8 w-8 items-center justify-center rounded-full transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400 sm:h-9 sm:w-9 ${
                    selected
                      ? 'bg-teal-400 text-zinc-950'
                      : 'text-zinc-300 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  {renderIcon('h-4 w-4')}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={onToggleGuides}
            aria-pressed={showGuides}
            aria-label="Toggle tile borders (G)"
            title="Borders (G)"
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400 sm:h-9 sm:w-9 ${
              showGuides
                ? 'bg-white/15 text-white'
                : 'text-zinc-400 hover:bg-white/10 hover:text-white'
            }`}
          >
            <Pentagon className="h-4 w-4" aria-hidden="true" />
          </button>

          <span className="mx-0.5 h-5 w-px shrink-0 bg-white/15" aria-hidden="true" />

          <button
            type="button"
            onClick={onOpenSave}
            aria-label="Save tiled pattern"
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
            aria-label="Export tiled pattern"
            title="Export"
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400 sm:h-9 sm:w-9 ${
              openPanel === 'export'
                ? 'bg-purple-500 text-white'
                : 'text-zinc-200 hover:bg-white/10 hover:text-white'
            }`}
          >
            <Download className="h-4 w-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={onOpenDocs}
            aria-label="Open documentation and features"
            title="Info & Docs"
            className="ml-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/5 text-zinc-300 transition hover:border-white/30 hover:bg-white/15 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400"
          >
            <Info className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </>
      )}
    </nav>
  );
}
