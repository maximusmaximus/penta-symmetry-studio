'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { Info, X } from 'lucide-react';

interface InfoPopoverProps {
  title: string;
  items: readonly string[];
  placement?: 'top' | 'bottom';
  align?: 'left' | 'center' | 'right';
  buttonLabel?: string;
}

export function InfoPopover({
  title,
  items,
  placement = 'top',
  align = 'right',
  buttonLabel,
}: InfoPopoverProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const panelId = useId();

  useEffect(() => {
    if (!open) return;

    function handleKey(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
      }
    }

    function handlePointer(e: PointerEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }

    window.addEventListener('keydown', handleKey, true);
    window.addEventListener('pointerdown', handlePointer);
    return () => {
      window.removeEventListener('keydown', handleKey, true);
      window.removeEventListener('pointerdown', handlePointer);
    };
  }, [open]);

  const verticalClass = placement === 'top' ? 'bottom-full mb-2.5' : 'top-full mt-2.5';
  const horizontalClass =
    align === 'left'
      ? 'left-0'
      : align === 'center'
        ? 'left-1/2 -translate-x-1/2'
        : 'right-0';

  return (
    <div ref={containerRef} className="relative inline-flex items-center">
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        aria-label={buttonLabel ?? `${title} info`}
        className="flex h-7 w-7 items-center justify-center rounded-full border border-white/15 bg-white/5 text-zinc-300 transition hover:border-white/30 hover:bg-white/15 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400"
      >
        <Info className="h-3.5 w-3.5" aria-hidden="true" />
      </button>

      {open && (
        <div
          id={panelId}
          role="dialog"
          aria-label={title}
          onClick={(e) => e.stopPropagation()}
          className={`absolute ${verticalClass} ${horizontalClass} z-50 w-64 max-w-[calc(100vw-2rem)] rounded-2xl border border-white/15 bg-zinc-950/95 p-3.5 text-left text-xs leading-relaxed text-zinc-200 shadow-2xl backdrop-blur-xl`}
        >
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="font-medium tracking-wide text-white">{title}</span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close info"
              className="flex h-5 w-5 items-center justify-center rounded-full text-zinc-400 transition hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400"
            >
              <X className="h-3 w-3" aria-hidden="true" />
            </button>
          </div>
          <ul className="space-y-1.5 text-zinc-300">
            {items.map((item, idx) => (
              <li key={idx} className="flex items-start gap-2">
                <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-purple-400" aria-hidden="true" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
