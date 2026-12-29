'use client';

import { RotateCcw } from 'lucide-react';
import { DEFAULT_TILE_SETTINGS, type TileSettings } from '@/lib/engine/types';
import { InfoPopover } from './InfoPopover';

interface TileControlsProps {
  tile: TileSettings;
  onStartGesture: () => void;
  onChangeTile: (patch: Partial<TileSettings>) => void;
}

export function TileControls({ tile, onStartGesture, onChangeTile }: TileControlsProps) {
  const repeatsApprox = (1 / Math.max(0.15, tile.scale)).toFixed(1).replace(/\.0$/, '');

  return (
    <div
      role="region"
      aria-label="Tile scale"
      className="fixed bottom-20 left-1/2 z-30 flex w-[calc(100vw-2rem)] max-w-xs -translate-x-1/2 items-center gap-2.5 rounded-full border border-white/15 bg-zinc-950/85 px-3.5 py-2 text-zinc-100 shadow-2xl backdrop-blur-xl sm:bottom-24"
    >
      <span className="shrink-0 text-[11px] font-medium tabular-nums text-zinc-200">
        {repeatsApprox}×
      </span>

      <input
        type="range"
        min={0.15}
        max={1}
        step={0.01}
        aria-label="Tile scale"
        value={tile.scale}
        onPointerDown={onStartGesture}
        onKeyDown={onStartGesture}
        onChange={(e) => onChangeTile({ scale: Number(e.target.value) })}
        className="h-1.5 min-w-0 flex-1 cursor-pointer appearance-none rounded-full bg-white/15 accent-teal-400"
      />

      <span className="w-9 shrink-0 text-right text-[11px] tabular-nums text-zinc-400">
        {Math.round(tile.scale * 100)}%
      </span>

      <button
        type="button"
        onClick={() => {
          onStartGesture();
          onChangeTile({ ...DEFAULT_TILE_SETTINGS, layout: tile.layout });
        }}
        aria-label="Reset tile scale and position"
        title="Reset"
        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-zinc-300 transition hover:bg-white/10 hover:text-white"
      >
        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
      </button>

      <InfoPopover
        title="Tiled View"
        items={[
          'Drag to shift the repeat; scroll or pinch to scale.',
          'Choose Grid, Brick, or Mirror repeat in the bar below.',
          'Save or export creates the tiled 11×11" print file.',
        ]}
      />
    </div>
  );
}
