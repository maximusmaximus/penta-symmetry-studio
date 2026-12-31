'use client';

import { Link2, RotateCcw, Unlink2 } from 'lucide-react';
import {
  DEFAULT_TILE_SETTINGS,
  TILE_ALIGN_PRESETS,
  type TileSettings,
} from '@/lib/engine/types';
import type { PolygonModelId } from '@/lib/geometry/constants';
import { POLYGON_MODELS } from '@/lib/geometry/models';
import { InfoPopover } from './InfoPopover';

interface TileControlsProps {
  modelId: PolygonModelId;
  tile: TileSettings;
  onStartGesture: () => void;
  onChangeTile: (patch: Partial<TileSettings>) => void;
}

function formatPct(val: number): string {
  const pct = Math.round(val * 100);
  return pct > 0 ? `+${pct}%` : `${pct}%`;
}

function CenteredSlider({
  ariaLabel,
  value,
  onStartGesture,
  onChange,
  onDoubleClickReset,
}: {
  ariaLabel: string;
  value: number;
  onStartGesture: () => void;
  onChange: (next: number) => void;
  onDoubleClickReset: () => void;
}) {
  return (
    <div className="relative flex items-center">
      <span
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-1/2 h-2.5 w-px -translate-x-1/2 -translate-y-1/2 bg-white/40"
      />
      <input
        type="range"
        min={-0.5}
        max={0.5}
        step={0.01}
        aria-label={ariaLabel}
        title="Double-click to reset to 0%"
        value={value}
        onPointerDown={onStartGesture}
        onKeyDown={onStartGesture}
        onDoubleClick={onDoubleClickReset}
        onChange={(e) => onChange(Number(e.target.value))}
        className="relative h-1.5 w-full cursor-pointer appearance-none rounded-full bg-white/15 accent-teal-400"
      />
    </div>
  );
}

export function TileControls({ modelId, tile, onStartGesture, onChangeTile }: TileControlsProps) {
  const modelMeta = POLYGON_MODELS[modelId];
  const avgFactor = Math.max(0.5, 1 + (tile.gapX + tile.gapY) / 2);
  const repeatsApprox = (1 / Math.max(0.12, tile.scale * avgFactor))
    .toFixed(1)
    .replace(/\.0$/, '');

  const handleGapX = (next: number) => {
    if (tile.gapLinked) {
      onChangeTile({ gapX: next, gapY: next });
    } else {
      onChangeTile({ gapX: next });
    }
  };

  const handleGapY = (next: number) => {
    if (tile.gapLinked) {
      onChangeTile({ gapX: next, gapY: next });
    } else {
      onChangeTile({ gapY: next });
    }
  };

  const resetGapX = () => {
    onStartGesture();
    if (tile.gapLinked) {
      onChangeTile({ gapX: 0, gapY: 0 });
    } else {
      onChangeTile({ gapX: 0 });
    }
  };

  const resetGapY = () => {
    onStartGesture();
    if (tile.gapLinked) {
      onChangeTile({ gapX: 0, gapY: 0 });
    } else {
      onChangeTile({ gapY: 0 });
    }
  };

  const resetRowShift = () => {
    onStartGesture();
    onChangeTile({ rowShift: 0 });
  };

  const resetColShift = () => {
    onStartGesture();
    onChangeTile({ colShift: 0 });
  };

  const resetRotation = () => {
    onStartGesture();
    onChangeTile({ rotationDeg: 0 });
  };

  const toggleLink = () => {
    onStartGesture();
    if (tile.gapLinked) {
      onChangeTile({ gapLinked: false });
    } else {
      onChangeTile({ gapLinked: true, gapY: tile.gapX });
    }
  };

  const isPresetActive = (preset: (typeof TILE_ALIGN_PRESETS)[number]) =>
    Math.abs(tile.gapX - preset.patch.gapX) < 0.005 &&
    Math.abs(tile.gapY - preset.patch.gapY) < 0.005 &&
    Math.abs(tile.rowShift - preset.patch.rowShift) < 0.005 &&
    Math.abs(tile.colShift - preset.patch.colShift) < 0.005;

  return (
    <div
      role="region"
      aria-label="Tile controls"
      className="fixed bottom-[7rem] left-1/2 z-30 max-h-[46dvh] w-[calc(100vw-2rem)] max-w-sm -translate-x-1/2 overflow-y-auto rounded-2xl border border-white/15 bg-zinc-950/85 px-3.5 py-2.5 text-zinc-100 shadow-2xl backdrop-blur-xl sm:bottom-[8rem]"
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
          aria-label="Reset tile scale, spacing, shifts, rotation, and position"
          title="Reset"
          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-zinc-300 transition hover:bg-white/10 hover:text-white"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
        </button>

        <InfoPopover
          title={`${modelMeta.label} Alignment`}
          items={[
            'Drag to shift the pattern; pinch to scale and twist to rotate.',
            'Presets snap to exact ratios: Flush (0%), Golden (-19%), Drop (50% row), Overlap (-38% / -25%), and Airy (+18%).',
            'Unlink X/Y to tune horizontal and vertical spacing separately. Double-click any spacing, shift, or Rotate slider to reset it to 0.',
            `Turn rotates adjacent tiles by ${modelMeta.rotationLabel}.`,
          ]}
        />
      </div>

      {/* Row 2: Quick mathematical alignment snaps */}
      <div
        role="group"
        aria-label="Alignment presets"
        className="mt-2 flex items-center gap-1 border-t border-white/10 pt-2"
      >
        {TILE_ALIGN_PRESETS.map((preset) => {
          const active = isPresetActive(preset);
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => {
                onStartGesture();
                onChangeTile({ ...preset.patch });
              }}
              aria-pressed={active}
              className={`min-w-0 flex-1 rounded-full px-1.5 py-1 text-[10px] font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400 ${
                active
                  ? 'bg-teal-400 text-zinc-950'
                  : 'bg-white/5 text-zinc-300 hover:bg-white/15 hover:text-white'
              }`}
            >
              {preset.label}
            </button>
          );
        })}
      </div>

      {/* Row 3: Spacing X / Link / Spacing Y */}
      <div className="mt-2 grid grid-cols-[1fr_auto_1fr] items-end gap-2 border-t border-white/10 pt-2">
        <label className="flex flex-col gap-1">
          <div className="flex items-center justify-between text-[10px] text-zinc-400">
            <span>Gap X</span>
            <span className={`tabular-nums ${tile.gapX < 0 ? 'text-teal-300' : 'text-zinc-200'}`}>
              {formatPct(tile.gapX)}
            </span>
          </div>
          <CenteredSlider
            ariaLabel="Horizontal spacing or overlap"
            value={tile.gapX}
            onStartGesture={onStartGesture}
            onChange={handleGapX}
            onDoubleClickReset={resetGapX}
          />
        </label>

        <button
          type="button"
          onClick={toggleLink}
          aria-pressed={tile.gapLinked}
          aria-label={tile.gapLinked ? 'Unlink X and Y spacing' : 'Link X and Y spacing'}
          title={tile.gapLinked ? 'Unlink X/Y' : 'Link X/Y'}
          className={`-mb-0.5 flex h-6 w-6 items-center justify-center rounded-full border transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400 ${
            tile.gapLinked
              ? 'border-teal-400/50 bg-teal-400/15 text-teal-300 hover:bg-teal-400/25'
              : 'border-white/15 bg-white/5 text-zinc-400 hover:bg-white/15 hover:text-white'
          }`}
        >
          {tile.gapLinked ? (
            <Link2 className="h-3 w-3" aria-hidden="true" />
          ) : (
            <Unlink2 className="h-3 w-3" aria-hidden="true" />
          )}
        </button>

        <label className="flex flex-col gap-1">
          <div className="flex items-center justify-between text-[10px] text-zinc-400">
            <span>Gap Y</span>
            <span className={`tabular-nums ${tile.gapY < 0 ? 'text-teal-300' : 'text-zinc-200'}`}>
              {formatPct(tile.gapY)}
            </span>
          </div>
          <CenteredSlider
            ariaLabel="Vertical spacing or overlap"
            value={tile.gapY}
            onStartGesture={onStartGesture}
            onChange={handleGapY}
            onDoubleClickReset={resetGapY}
          />
        </label>
      </div>

      {/* Row 4: Row Shift & Col Shift */}
      <div className="mt-2 grid grid-cols-2 gap-3 border-t border-white/10 pt-2">
        <label className="flex flex-col gap-1">
          <div className="flex items-center justify-between text-[10px] text-zinc-400">
            <span>Row Shift</span>
            <span className={`tabular-nums ${Math.abs(tile.rowShift) > 0.005 ? 'text-teal-300' : 'text-zinc-200'}`}>
              {formatPct(tile.rowShift)}
            </span>
          </div>
          <CenteredSlider
            ariaLabel="Alternate row horizontal offset"
            value={tile.rowShift}
            onStartGesture={onStartGesture}
            onChange={(rowShift) => onChangeTile({ rowShift })}
            onDoubleClickReset={resetRowShift}
          />
        </label>

        <label className="flex flex-col gap-1">
          <div className="flex items-center justify-between text-[10px] text-zinc-400">
            <span>Col Shift</span>
            <span className={`tabular-nums ${Math.abs(tile.colShift) > 0.005 ? 'text-teal-300' : 'text-zinc-200'}`}>
              {formatPct(tile.colShift)}
            </span>
          </div>
          <CenteredSlider
            ariaLabel="Alternate column vertical offset"
            value={tile.colShift}
            onStartGesture={onStartGesture}
            onChange={(colShift) => onChangeTile({ colShift })}
            onDoubleClickReset={resetColShift}
          />
        </label>
      </div>

      {/* Row 5: Whole-pattern Rotation */}
      <label className="mt-2 flex flex-col gap-1 border-t border-white/10 pt-2">
        <div className="flex items-center justify-between text-[10px] text-zinc-400">
          <span>Rotate</span>
          <span className="tabular-nums text-zinc-200">{Math.round(tile.rotationDeg)}°</span>
        </div>
        <div className="relative flex items-center">
          <span
            aria-hidden="true"
            className="pointer-events-none absolute left-1/2 top-1/2 h-2.5 w-px -translate-x-1/2 -translate-y-1/2 bg-white/40"
          />
          <input
            type="range"
            min={-180}
            max={180}
            step={1}
            aria-label="Tile rotation"
            title="Double-click to reset to 0°"
            value={tile.rotationDeg}
            onPointerDown={onStartGesture}
            onKeyDown={onStartGesture}
            onDoubleClick={resetRotation}
            onChange={(e) => onChangeTile({ rotationDeg: Number(e.target.value) })}
            className="relative h-1.5 w-full cursor-pointer appearance-none rounded-full bg-white/15 accent-teal-400"
          />
        </div>
      </label>
    </div>
  );
}
