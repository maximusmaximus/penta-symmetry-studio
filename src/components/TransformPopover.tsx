'use client';

import { RotateCcw, Trash2 } from 'lucide-react';
import {
  BACKGROUND_SWATCHES,
  DEFAULT_IMAGE_TRANSFORM,
  type ImageTransform,
} from '@/lib/engine/types';
import type { SectionId } from '@/lib/geometry/constants';
import { FUNDAMENTAL_DOMAINS } from '@/lib/geometry/domains';
import { InfoPopover } from './InfoPopover';

interface TransformPopoverProps {
  sectionId: SectionId;
  hasImage: boolean;
  transform: ImageTransform;
  backgroundColor: string;
  onStartGesture: () => void;
  onChangeTransform: (patch: Partial<ImageTransform>) => void;
  onRemoveImage: () => void;
  onChangeBackground: (hex: string) => void;
}

export function TransformPopover({
  sectionId,
  hasImage,
  transform,
  backgroundColor,
  onStartGesture,
  onChangeTransform,
  onRemoveImage,
  onChangeBackground,
}: TransformPopoverProps) {
  const domain = FUNDAMENTAL_DOMAINS[sectionId];

  return (
    <div
      role="dialog"
      aria-label={`${domain.label} adjust`}
      className="fixed bottom-[7rem] left-1/2 z-30 w-[calc(100vw-2rem)] max-w-xs -translate-x-1/2 rounded-2xl border border-white/15 bg-zinc-950/90 p-3.5 text-zinc-100 shadow-2xl backdrop-blur-xl sm:bottom-[8rem]"
    >
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span
            className="h-3 w-3 rounded-full ring-2 ring-white/25"
            style={{ backgroundColor: domain.color }}
            aria-hidden="true"
          />
          <span className="text-xs font-medium tracking-wide text-white">{domain.label}</span>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={!hasImage}
            onClick={() => {
              onStartGesture();
              onChangeTransform({ ...DEFAULT_IMAGE_TRANSFORM });
            }}
            aria-label="Reset transform"
            title="Reset"
            className="flex h-7 w-7 items-center justify-center rounded-full text-zinc-300 transition hover:bg-white/10 hover:text-white disabled:opacity-30"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            disabled={!hasImage}
            onClick={onRemoveImage}
            aria-label="Remove section image"
            title="Remove"
            className="flex h-7 w-7 items-center justify-center rounded-full text-zinc-300 transition hover:bg-red-500/20 hover:text-red-300 disabled:opacity-30"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <InfoPopover
            title="Adjust"
            items={[
              'Drag on canvas to pan the selected image.',
              'Pinch with two fingers to zoom and twist to rotate.',
              'Use scroll to zoom, Shift + scroll to rotate, or R to reset.',
            ]}
          />
        </div>
      </div>

      <div className="space-y-3">
        <label className="block">
          <div className="mb-1 flex items-center justify-between text-[11px] text-zinc-400">
            <span>Scale</span>
            <span className="tabular-nums text-zinc-200">{Math.round(transform.scale * 100)}%</span>
          </div>
          <input
            type="range"
            min={0.35}
            max={4}
            step={0.01}
            disabled={!hasImage}
            title="Double-click to reset to 100%"
            value={transform.scale}
            onPointerDown={onStartGesture}
            onKeyDown={onStartGesture}
            onDoubleClick={() => {
              if (!hasImage) return;
              onStartGesture();
              onChangeTransform({ scale: 1 });
            }}
            onChange={(e) => onChangeTransform({ scale: Number(e.target.value) })}
            className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-white/15 accent-purple-400 disabled:opacity-40"
          />
        </label>

        <label className="block">
          <div className="mb-1 flex items-center justify-between text-[11px] text-zinc-400">
            <span>Rotate</span>
            <span className="tabular-nums text-zinc-200">{Math.round(transform.rotationDeg)}°</span>
          </div>
          <input
            type="range"
            min={-180}
            max={180}
            step={1}
            disabled={!hasImage}
            title="Double-click to reset to 0°"
            value={transform.rotationDeg}
            onPointerDown={onStartGesture}
            onKeyDown={onStartGesture}
            onDoubleClick={() => {
              if (!hasImage) return;
              onStartGesture();
              onChangeTransform({ rotationDeg: 0 });
            }}
            onChange={(e) => onChangeTransform({ rotationDeg: Number(e.target.value) })}
            className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-white/15 accent-purple-400 disabled:opacity-40"
          />
        </label>

        <div className="flex items-center justify-between border-t border-white/10 pt-2.5">
          <span className="text-[11px] text-zinc-400">Canvas</span>
          <div className="flex items-center gap-2">
            {BACKGROUND_SWATCHES.map((hex) => {
              const selected = backgroundColor.toLowerCase() === hex.toLowerCase();
              return (
                <button
                  key={hex}
                  type="button"
                  onClick={() => onChangeBackground(hex)}
                  aria-label={`Background ${hex}`}
                  aria-pressed={selected}
                  className={`h-5 w-5 rounded-full border transition ${
                    selected
                      ? 'scale-110 border-white ring-2 ring-purple-400/70'
                      : 'border-white/25 hover:scale-105'
                  }`}
                  style={{ backgroundColor: hex }}
                />
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
