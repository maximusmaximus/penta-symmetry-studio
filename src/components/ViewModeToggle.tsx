'use client';

import { LayoutGrid, Pentagon } from 'lucide-react';
import type { ViewMode } from '@/lib/engine/types';

interface ViewModeToggleProps {
  viewMode: ViewMode;
  onChangeMode: (mode: ViewMode) => void;
}

export function ViewModeToggle({ viewMode, onChangeMode }: ViewModeToggleProps) {
  return (
    <div
      role="tablist"
      aria-label="Editing mode"
      className="fixed bottom-[4.25rem] left-1/2 z-30 flex -translate-x-1/2 items-center gap-1 rounded-full border border-white/15 bg-zinc-950/80 p-1 shadow-xl backdrop-blur-xl sm:bottom-[5rem]"
    >
      <button
        type="button"
        role="tab"
        aria-selected={viewMode === 'compose'}
        onClick={() => onChangeMode('compose')}
        className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400 ${
          viewMode === 'compose'
            ? 'bg-white text-zinc-950 shadow-sm'
            : 'text-zinc-300 hover:bg-white/10 hover:text-white'
        }`}
      >
        <Pentagon className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Single</span>
      </button>

      <button
        type="button"
        role="tab"
        aria-selected={viewMode === 'tile'}
        onClick={() => onChangeMode('tile')}
        className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400 ${
          viewMode === 'tile'
            ? 'bg-teal-400 text-zinc-950 shadow-sm'
            : 'text-zinc-300 hover:bg-white/10 hover:text-white'
        }`}
      >
        <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Tile</span>
      </button>
    </div>
  );
}
