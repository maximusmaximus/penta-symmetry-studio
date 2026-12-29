'use client';

import { Redo2, Undo2 } from 'lucide-react';

interface UndoRedoControlsProps {
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
}

export function UndoRedoControls({ canUndo, canRedo, onUndo, onRedo }: UndoRedoControlsProps) {
  const baseClass =
    'fixed top-1/2 z-20 flex h-12 w-12 -translate-y-1/2 items-center justify-center rounded-full border border-white/20 bg-zinc-950/75 text-white shadow-2xl backdrop-blur-xl transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400 sm:h-14 sm:w-14';
  const activeClass = 'hover:scale-105 hover:border-white/40 hover:bg-zinc-900/90 active:scale-95';
  const disabledClass = 'cursor-not-allowed opacity-30';

  return (
    <>
      <button
        type="button"
        onClick={onUndo}
        disabled={!canUndo}
        aria-label="Undo (Ctrl+Z)"
        title="Undo (Ctrl+Z)"
        className={`${baseClass} left-3 sm:left-6 ${canUndo ? activeClass : disabledClass}`}
      >
        <Undo2 className="h-5 w-5 sm:h-6 sm:w-6" aria-hidden="true" />
      </button>

      <button
        type="button"
        onClick={onRedo}
        disabled={!canRedo}
        aria-label="Redo (Ctrl+Shift+Z)"
        title="Redo (Ctrl+Shift+Z)"
        className={`${baseClass} right-3 sm:right-6 ${canRedo ? activeClass : disabledClass}`}
      >
        <Redo2 className="h-5 w-5 sm:h-6 sm:w-6" aria-hidden="true" />
      </button>
    </>
  );
}
