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
  const repeatsApprox = (1 / Math.max(0.15, tile.scale * (1 + tile.gap)))
    .toFixed(1)
    .replace(/\.0$/, '');

  return (
    <div
      role="region"
      aria-label="Tile controls"
      className="fixed bottom-[7rem] left-1/2 z-30 w-[calc(100vw-2rem)] max-w-sm -translate-x-1/2 rounded-2xl border border-white/15 bg-zinc-950/85 px-3.5 py-2.5 text-zinc-100 shadow-2xl backdrop-blur-xl sm:bottom-[8rem]"
    >
      {/* Row 1: Tile Scale */}
      <div className="flex items-center gap-2.5">
        <span className="w-8 shrink-0 text-[11px] font-medium tabular-nums text-zinc-200">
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
          aria-label="Reset tile scale, gap, rotation, and position"
          title="Reset"
          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-zinc-300 transition hover:bg-white/10 hover:text-white"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
        </button>

        <InfoPopover
          title="Tiled View"
          items={[
            'Drag to shift the honeycomb; scroll or pinch to scale.',
            'Adjust Gap for even spacing along all 6 hex sides, or Rotate.',
            'Save or export produces the exact hex-tiled 11×11" file.',
          ]}
        />
      </div>

      {/* Row 2: Gap & Rotation */}
      <div className="mt-2 grid grid-cols-2 gap-3 border-t border-white/10 pt-2">
        <label className="flex flex-col gap-1">
          <div className="flex items-center justify-between text-[10px] text-zinc-400">
            <span>Gap</span>
            <span className="tabular-nums text-zinc-200">{Math.round(tile.gap * 100)}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={0.35}
            step={0.01}
            aria-label="Tile gap"
            value={tile.gap}
            onPointerDown={onStartGesture}
            onKeyDown={onStartGesture}
            onChange={(e) => onChangeTile({ gap: Number(e.target.value) })}
            className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-white/15 accent-teal-400"
          />
        </label>

        <label className="flex flex-col gap-1">
          <div className="flex items-center justify-between text-[10px] text-zinc-400">
            <span>Rotate</span>
            <span className="tabular-nums text-zinc-200">{Math.round(tile.rotationDeg)}°</span>
          </div>
          <input
            type="range"
            min={-180}
            max={180}
            step={1}
            aria-label="Tile rotation"
            value={tile.rotationDeg}
            onPointerDown={onStartGesture}
            onKeyDown={onStartGesture}
            onChange={(e) => onChangeTile({ rotationDeg: Number(e.target.value) })}
            className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-white/15 accent-teal-400"
          />
        </label>
      </div>
    </div>
  );
}
