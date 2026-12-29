'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { renderSymmetryPattern } from '@/lib/engine/renderer';
import type { ImageTransform, StudioState } from '@/lib/engine/types';
import type { SectionId } from '@/lib/geometry/constants';
import { FUNDAMENTAL_DOMAINS } from '@/lib/geometry/domains';
import { hitTestSection } from '@/lib/geometry/symmetry';

interface StudioCanvasProps {
  state: StudioState;
  onSelectSection: (id: SectionId) => void;
  onUpdateTransform: (id: SectionId, patch: Partial<ImageTransform>) => void;
  onDropImage: (id: SectionId, file: File) => void;
}

export function StudioCanvas({
  state,
  onSelectSection,
  onUpdateTransform,
  onDropImage,
}: StudioCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stateRef = useRef(state);
  stateRef.current = state;

  const sizeRef = useRef({ width: 1, height: 1, dpr: 1 });
  const rafRef = useRef<number | null>(null);

  const dragRef = useRef<{
    pointerId: number;
    section: SectionId;
    startX: number;
    startY: number;
    startOffsetX: number;
    startOffsetY: number;
    moved: boolean;
  } | null>(null);

  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchStartRef = useRef<{ distance: number; scale: number; section: SectionId } | null>(null);

  const [dragHoverSection, setDragHoverSection] = useState<SectionId | null>(null);

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const { width, height, dpr } = sizeRef.current;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    renderSymmetryPattern(ctx, {
      width,
      height,
      state: stateRef.current,
      showGuides: stateRef.current.showGuides,
      showEmptyTints: true,
      highlightActive: true,
    });
  }, []);

  const scheduleDraw = useCallback(() => {
    if (rafRef.current !== null) return;
    rafRef.current = window.requestAnimationFrame(() => {
      rafRef.current = null;
      draw();
    });
  }, [draw]);

  useEffect(() => {
    scheduleDraw();
  }, [state, scheduleDraw]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const syncSize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 3);
      const width = Math.max(1, rect.width);
      const height = Math.max(1, rect.height);
      sizeRef.current = { width, height, dpr };
      canvas.width = Math.max(1, Math.round(width * dpr));
      canvas.height = Math.max(1, Math.round(height * dpr));
      scheduleDraw();
    };

    syncSize();
    const ro = new ResizeObserver(syncSize);
    ro.observe(canvas);
    window.addEventListener('orientationchange', syncSize);

    return () => {
      ro.disconnect();
      window.removeEventListener('orientationchange', syncSize);
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
      }
    };
  }, [scheduleDraw]);

  const toNormalizedCoords = (clientX: number, clientY: number) => {
    const { width, height } = sizeRef.current;
    const scale = Math.min(width, height) / 2;
    return {
      x: (clientX - width / 2) / Math.max(1, scale),
      y: (clientY - height / 2) / Math.max(1, scale),
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.currentTarget.setPointerCapture(e.pointerId);
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointersRef.current.size === 2) {
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      const section = stateRef.current.activeSection;
      pinchStartRef.current = {
        distance: Math.max(10, dist),
        scale: stateRef.current.sections[section].transform.scale,
        section,
      };
      dragRef.current = null;
      return;
    }

    const norm = toNormalizedCoords(e.clientX, e.clientY);
    const hit = hitTestSection(norm.x, norm.y);
    onSelectSection(hit);

    const active = stateRef.current.sections[hit];
    dragRef.current = {
      pointerId: e.pointerId,
      section: hit,
      startX: e.clientX,
      startY: e.clientY,
      startOffsetX: active.transform.offsetX,
      startOffsetY: active.transform.offsetY,
      moved: false,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!pointersRef.current.has(e.pointerId)) return;
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointersRef.current.size === 2 && pinchStartRef.current) {
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      const nextScale = Math.max(
        0.35,
        Math.min(4, pinchStartRef.current.scale * (dist / pinchStartRef.current.distance)),
      );
      onUpdateTransform(pinchStartRef.current.section, { scale: nextScale });
      return;
    }

    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    if (!drag.moved && Math.hypot(dx, dy) < 3) return;
    drag.moved = true;

    const sectionState = stateRef.current.sections[drag.section];
    if (!sectionState.asset) return;

    const { width, height } = sizeRef.current;
    const canvasScale = Math.min(width, height) / 2;
    const bounds = FUNDAMENTAL_DOMAINS[drag.section].fitBounds;
    const denomX = Math.max(24, bounds.width * canvasScale);
    const denomY = Math.max(24, bounds.height * canvasScale);

    onUpdateTransform(drag.section, {
      offsetX: Math.max(-1.5, Math.min(1.5, drag.startOffsetX + dx / denomX)),
      offsetY: Math.max(-1.5, Math.min(1.5, drag.startOffsetY + dy / denomY)),
    });
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size < 2) {
      pinchStartRef.current = null;
    }
    if (dragRef.current?.pointerId === e.pointerId) {
      dragRef.current = null;
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    const active = stateRef.current.activeSection;
    if (!stateRef.current.sections[active].asset) return;
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.07 : 1 / 1.07;
    const nextScale = Math.max(0.35, Math.min(4, stateRef.current.sections[active].transform.scale * factor));
    onUpdateTransform(active, { scale: nextScale });
  };

  const handleDragOver = (e: React.DragEvent<HTMLCanvasElement>) => {
    if (!e.dataTransfer.types.includes('Files')) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
    const norm = toNormalizedCoords(e.clientX, e.clientY);
    const hit = hitTestSection(norm.x, norm.y);
    if (hit !== dragHoverSection) {
      setDragHoverSection(hit);
      onSelectSection(hit);
    }
  };

  const handleDragLeave = () => {
    setDragHoverSection(null);
  };

  const handleDrop = (e: React.DragEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const norm = toNormalizedCoords(e.clientX, e.clientY);
    const hit = hitTestSection(norm.x, norm.y);
    setDragHoverSection(null);
    const file = e.dataTransfer.files?.[0];
    if (file && file.type.startsWith('image/')) {
      onDropImage(hit, file);
    }
  };

  return (
    <>
      <canvas
        ref={canvasRef}
        role="img"
        aria-label="Interactive pentagonal symmetry canvas. Click a region to select, drag to pan, scroll to zoom, or drop an image file."
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onWheel={handleWheel}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className="fixed inset-0 h-dvh w-screen cursor-crosshair touch-none select-none"
      />
      {dragHoverSection && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-4 z-10 rounded-3xl border-2 border-dashed transition-colors"
          style={{ borderColor: FUNDAMENTAL_DOMAINS[dragHoverSection].accentLight }}
        />
      )}
    </>
  );
}
