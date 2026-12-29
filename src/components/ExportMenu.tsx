'use client';

import { FileCode2, FileImage, FileText, Image as ImageIcon, Layers } from 'lucide-react';
import { InfoPopover } from './InfoPopover';

export type ExportFormat = 'pdf' | 'jpg' | 'png' | 'psd' | 'svg';

interface ExportMenuProps {
  tiled: boolean;
  exporting: ExportFormat | null;
  progress: number;
  onExport: (format: ExportFormat) => void;
}

const EXPORT_ITEMS: readonly {
  format: ExportFormat;
  label: string;
  meta: string;
  icon: typeof FileText;
  span?: boolean;
}[] = [
  { format: 'pdf', label: 'PDF', meta: '350 DPI', icon: FileText },
  { format: 'jpg', label: 'JPG', meta: '350 DPI', icon: ImageIcon },
  { format: 'png', label: 'PNG', meta: '3850px', icon: FileImage },
  { format: 'psd', label: 'PSD', meta: 'Layers', icon: Layers },
  { format: 'svg', label: 'SVG', meta: 'Vector', icon: FileCode2, span: true },
];

export function ExportMenu({ tiled, exporting, progress, onExport }: ExportMenuProps) {
  return (
    <div
      role="menu"
      aria-label="Export options"
      className="fixed bottom-[7rem] left-1/2 z-30 w-[calc(100vw-2rem)] max-w-xs -translate-x-1/2 rounded-2xl border border-white/15 bg-zinc-950/90 p-3 text-zinc-100 shadow-2xl backdrop-blur-xl sm:bottom-[8rem]"
    >
      <div className="mb-2.5 flex items-center justify-between px-1">
        <span className="text-xs font-medium tracking-wide text-white">
          {tiled ? '11×11" · Tiled' : '11×11"'}
        </span>
        <InfoPopover
          title="Export Specs"
          items={[
            'PDF: 792×792 pt print page at 350 DPI (3850 px).',
            'JPG & PNG: High-res 3850×3850 px tagged at 350 DPI.',
            'PSD: Layered file (Core, Star, Shield, Field). SVG: Editable vector masks.',
          ]}
        />
      </div>

      <div className="grid grid-cols-2 gap-2">
        {EXPORT_ITEMS.map(({ format, label, meta, icon: Icon, span }) => {
          const isBusy = exporting === format;
          return (
            <button
              key={format}
              type="button"
              role="menuitem"
              disabled={exporting !== null}
              onClick={() => onExport(format)}
              className={`flex items-center gap-2.5 rounded-xl border border-white/10 bg-white/5 px-3 py-2.5 text-left transition hover:border-white/25 hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400 disabled:opacity-50 ${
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
