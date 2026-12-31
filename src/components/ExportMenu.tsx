'use client';

import {
  FileCode2,
  FileImage,
  FileText,
  Image as ImageIcon,
  Layers,
  RectangleHorizontal,
  RectangleVertical,
  Square,
} from 'lucide-react';
import {
  EXPORT_DPI_OPTIONS,
  MAX_EXPORT_INCHES,
  MIN_EXPORT_INCHES,
  applyExportOrientation,
  applyExportPreset,
  getVisibleExportPresets,
  inferOrientation,
  resolveExportSpec,
  type ExportDpi,
  type ExportOrientation,
  type ExportPresetId,
  type ExportSettings,
} from '@/lib/export/options';
import { InfoPopover } from './InfoPopover';

export type ExportFormat = 'pdf' | 'jpg' | 'png' | 'psd' | 'svg';

interface ExportMenuProps {
  tiled: boolean;
  settings: ExportSettings;
  exporting: ExportFormat | null;
  progress: number;
  onChangeSettings: (next: ExportSettings) => void;
  onExport: (format: ExportFormat) => void;
}

const ORIENTATION_ITEMS: readonly {
  id: ExportOrientation;
  label: string;
  icon: typeof Square;
}[] = [
  { id: 'square', label: 'Square', icon: Square },
  { id: 'portrait', label: 'Portrait', icon: RectangleVertical },
  { id: 'landscape', label: 'Landscape', icon: RectangleHorizontal },
];

const EXPORT_ITEMS: readonly {
  format: ExportFormat;
  label: string;
  meta: string;
  icon: typeof FileText;
  span?: boolean;
}[] = [
  { format: 'pdf', label: 'PDF', meta: 'Print', icon: FileText },
  { format: 'jpg', label: 'JPG', meta: 'Photo', icon: ImageIcon },
  { format: 'png', label: 'PNG', meta: 'Lossless', icon: FileImage },
  { format: 'psd', label: 'PSD', meta: 'Layers', icon: Layers },
  { format: 'svg', label: 'SVG', meta: 'Vector', icon: FileCode2, span: true },
];

export function ExportMenu({
  tiled,
  settings,
  exporting,
  progress,
  onChangeSettings,
  onExport,
}: ExportMenuProps) {
  const spec = resolveExportSpec(settings);

  const handleCustomChange = (field: 'widthIn' | 'heightIn', raw: string) => {
    const parsed = Number(raw);
    if (!Number.isFinite(parsed)) return;
    const clamped = Math.max(MIN_EXPORT_INCHES, Math.min(MAX_EXPORT_INCHES, parsed));
    const widthIn = field === 'widthIn' ? clamped : settings.widthIn;
    const heightIn = field === 'heightIn' ? clamped : settings.heightIn;
    onChangeSettings({
      ...settings,
      presetId: 'custom',
      widthIn,
      heightIn,
      orientation: inferOrientation(widthIn, heightIn),
    });
  };

  return (
    <div
      role="dialog"
      aria-label="Download options"
      className="fixed bottom-[7rem] left-1/2 z-30 max-h-[calc(100dvh-8.5rem)] w-[calc(100vw-2rem)] max-w-sm -translate-x-1/2 overflow-y-auto rounded-2xl border border-white/15 bg-zinc-950/92 p-3.5 text-zinc-100 shadow-2xl backdrop-blur-xl sm:bottom-[8rem]"
    >
      {/* Header readout + info */}
      <div className="mb-3 flex items-center justify-between gap-2 px-0.5">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-white">
            <span>{spec.sizeLabel}</span>
            {tiled && (
              <span className="rounded-full bg-teal-500/20 px-1.5 py-0.5 text-[10px] font-medium text-teal-200">
                Tiled
              </span>
            )}
          </div>
          <div className="text-[10px] tabular-nums text-zinc-400">
            {spec.widthPx}×{spec.heightPx} px · {spec.dpi} DPI
          </div>
        </div>
        <InfoPopover
          placement="bottom"
          title="Export Specs"
          items={[
            'Pick Square, Portrait, or Landscape to flip dimensions automatically.',
            'PDF, JPG & PNG embed exact DPI metadata; oversized posters scale safely.',
            'PSD keeps separate raster layers; SVG exports editable vector masks.',
          ]}
        />
      </div>

      {/* Orientation toggle */}
      <div
        role="radiogroup"
        aria-label="Orientation"
        className="mb-2.5 grid grid-cols-3 gap-1 rounded-xl border border-white/10 bg-white/5 p-1"
      >
        {ORIENTATION_ITEMS.map(({ id, label, icon: Icon }) => {
          const selected = settings.orientation === id;
          return (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => onChangeSettings(applyExportOrientation(settings, id))}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-[11px] font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400 ${
                selected ? 'bg-white text-zinc-950 shadow-sm' : 'text-zinc-300 hover:bg-white/10 hover:text-white'
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{label}</span>
            </button>
          );
        })}
      </div>

      {/* Dimension presets */}
      <div className="mb-2.5 flex flex-wrap gap-1" role="radiogroup" aria-label="Dimensions">
        {getVisibleExportPresets(settings.orientation).map((preset) => {
          const selected = settings.presetId === preset.id;
          const label =
            preset.isSquare || settings.orientation === 'square'
              ? `${preset.shortIn}×${preset.shortIn}`
              : settings.orientation === 'landscape'
                ? `${preset.longIn}×${preset.shortIn}`
                : `${preset.shortIn}×${preset.longIn}`;
          return (
            <button
              key={preset.id}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => onChangeSettings(applyExportPreset(settings, preset.id))}
              className={`flex-1 rounded-lg border px-2 py-1 text-[11px] tabular-nums transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400 ${
                selected
                  ? 'border-purple-400/70 bg-purple-500/25 font-medium text-white'
                  : 'border-white/10 bg-white/5 text-zinc-300 hover:border-white/25 hover:text-white'
              }`}
            >
              {label}
            </button>
          );
        })}
        <button
          type="button"
          role="radio"
          aria-checked={settings.presetId === 'custom'}
          onClick={() => onChangeSettings(applyExportPreset(settings, 'custom' as ExportPresetId))}
          className={`flex-1 rounded-lg border px-2 py-1 text-[11px] transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400 ${
            settings.presetId === 'custom'
              ? 'border-purple-400/70 bg-purple-500/25 font-medium text-white'
              : 'border-white/10 bg-white/5 text-zinc-300 hover:border-white/25 hover:text-white'
          }`}
        >
          Custom
        </button>
      </div>

      {/* Custom W x H inputs (only when Custom is selected) */}
      {settings.presetId === 'custom' && (
        <div className="mb-2.5 grid grid-cols-2 gap-2">
          <label className="flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1.5 text-[11px]">
            <span className="text-zinc-400">W</span>
            <input
              type="number"
              min={MIN_EXPORT_INCHES}
              max={MAX_EXPORT_INCHES}
              step={0.5}
              aria-label="Width in inches"
              value={settings.widthIn}
              onChange={(e) => handleCustomChange('widthIn', e.target.value)}
              className="min-w-0 flex-1 bg-transparent text-right tabular-nums text-white focus:outline-none"
            />
            <span className="text-zinc-500">&quot;</span>
          </label>
          <label className="flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1.5 text-[11px]">
            <span className="text-zinc-400">H</span>
            <input
              type="number"
              min={MIN_EXPORT_INCHES}
              max={MAX_EXPORT_INCHES}
              step={0.5}
              aria-label="Height in inches"
              value={settings.heightIn}
              onChange={(e) => handleCustomChange('heightIn', e.target.value)}
              className="min-w-0 flex-1 bg-transparent text-right tabular-nums text-white focus:outline-none"
            />
            <span className="text-zinc-500">&quot;</span>
          </label>
        </div>
      )}

      {/* DPI chips */}
      <div className="mb-3 flex items-center justify-between gap-2 border-b border-white/10 pb-2.5">
        <span className="text-[10px] font-medium uppercase tracking-wider text-zinc-400">DPI</span>
        <div className="flex items-center gap-1" role="radiogroup" aria-label="Resolution DPI">
          {EXPORT_DPI_OPTIONS.map((dpi: ExportDpi) => {
            const selected = settings.dpi === dpi;
            return (
              <button
                key={dpi}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => onChangeSettings({ ...settings, dpi })}
                className={`rounded-full border px-2.5 py-0.5 text-[10px] tabular-nums transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400 ${
                  selected
                    ? 'border-white/40 bg-white text-zinc-950 font-semibold'
                    : 'border-white/10 bg-white/5 text-zinc-300 hover:border-white/25 hover:text-white'
                }`}
              >
                {dpi}
              </button>
            );
          })}
        </div>
      </div>

      {/* Format buttons */}
      <div className="grid grid-cols-2 gap-2" role="menu" aria-label="Download format">
        {EXPORT_ITEMS.map(({ format, label, meta, icon: Icon, span }) => {
          const isBusy = exporting === format;
          return (
            <button
              key={format}
              type="button"
              role="menuitem"
              disabled={exporting !== null}
              onClick={() => onExport(format)}
              className={`flex items-center gap-2.5 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-left transition hover:border-white/25 hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400 disabled:opacity-50 ${
                span ? 'col-span-2 justify-center' : ''
              }`}
            >
              <Icon className="h-4 w-4 shrink-0 text-purple-300" aria-hidden="true" />
              <div className="min-w-0">
                <div className="text-xs font-semibold text-white">
                  {isBusy ? `${Math.round(progress * 100)}%` : label}
                </div>
                <div className="text-[10px] text-zinc-400">{meta}</div>
              </div>
            </button>
          );
        })}
      </div>

      {exporting !== null && (
        <div
          className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-white/10"
          role="progressbar"
          aria-valuenow={Math.round(progress * 100)}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <div
            className="h-full rounded-full bg-gradient-to-r from-purple-500 via-amber-400 to-teal-400 transition-[width] duration-150"
            style={{ width: `${Math.max(4, Math.round(progress * 100))}%` }}
          />
        </div>
      )}
    </div>
  );
}
