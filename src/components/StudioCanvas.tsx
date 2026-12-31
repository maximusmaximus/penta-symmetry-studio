'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  getPentagonFrame,
  getPentagonLatticeMetrics,
  renderSymmetryPattern,
  stampTiledSurface,
} from '@/lib/engine/renderer';
import type { ImageTransform, StudioState, TileSettings } from '@/lib/engine/types';
import type { SectionId } from '@/lib/geometry/constants';
import { FUNDAMENTAL_DOMAINS } from '@/lib/geometry/domains';
import { POLYGON_MODELS } from '@/lib/geometry/models';
import { hitTestSection } from '@/lib/geometry/symmetry';

interface StudioCanvasProps {
  state: StudioState;
  onSelectSection: (id: SectionId) => void;
  onUpdateTransform: (id: SectionId, patch: Partial<ImageTransform>) => void;
  onUpdateTile: (patch: Partial<TileSettings>) => void;
  onGestureStart: () => void;
  onDropImage: (id: SectionId, file: File) => void;
}

function wrapAngleDeg(deg: number): number {
  let a = deg % 360;
  if (a > 180) a -= 360;
  if (a < -180) a += 360;
  return a;
}

export function StudioCanvas({
  state,
  onSelectSection,
  onUpdateTransform,
  onUpdateTile,
  onGestureStart,
  onDropImage,
}: StudioCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const tileCacheRef = useRef<{ canvas: HTMLCanvasElement; key: string } | null>(null);
  const assetIdsRef = useRef<WeakMap<object, number>>(new WeakMap());
  const nextAssetIdRef = useRef(1);

  const stateRef = useRef(state);
  stateRef.current = state;

  const sizeRef = useRef({ width: 1, height: 1, dpr: 1 });
  const rafRef = useRef<number | null>(null);

  const dragRef = useRef<{
    pointerId: number;
    mode: 'compose' | 'tile';
    section: SectionId;
    startX: number;
    startY: number;
    startOffsetX: number;
    startOffsetY: number;
    moved: boolean;
    capturedHistory: boolean;
  } | null>(null);

  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchStartRef = useRef<{
    mode: 'compose' | 'tile';
    distance: number;
    angleRad: number;
    scale: number;
    rotationDeg: number;
    section: SectionId;
  } | null>(null);
  const wheelGestureRef = useRef<{ active: boolean; timer: number | null }>({
    active: false,
    timer: null,
  });

  const [dragHoverSection, setDragHoverSection] = useState<SectionId | null>(null);

  const getAssetCacheId = (obj: object | null): number => {
    if (!obj) return 0;
    let id = assetIdsRef.current.get(obj);
    if (!id) {
      id = nextAssetIdRef.current++;
      assetIdsRef.current.set(obj, id);
    }
    return id;
  };

  const getOrRenderTileCanvas = useCallback(
    (current: StudioState, width: number, height: number, dpr: number): HTMLCanvasElement => {
      const tileDisplayPx = Math.min(width, height) * current.tile.scale;
      // Quantize resolution buckets slightly so smooth scaling stays silky 60fps.
      const desired = Math.min(1024, Math.max(256, Math.ceil((tileDisplayPx * dpr) / 128) * 128));
      const parts: string[] = [current.modelId, String(desired)];
      for (const id of ['purple', 'gold', 'red', 'teal'] as const) {
        const s = current.sections[id];
        parts.push(
          `${getAssetCacheId(s.asset)}:${s.transform.offsetX.toFixed(3)}:${s.transform.offsetY.toFixed(3)}:${s.transform.scale.toFixed(3)}:${s.transform.rotationDeg.toFixed(1)}`,
        );
      }
      const key = parts.join('|');

      if (tileCacheRef.current && tileCacheRef.current.key === key) {
        return tileCacheRef.current.canvas;
      }

      const off = tileCacheRef.current?.canvas ?? document.createElement('canvas');
      if (off.width !== desired || off.height !== desired) {
        off.width = desired;
        off.height = desired;
      }
      const ctx = off.getContext('2d');
      if (ctx) {
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        // Render strictly transparent outside the 5 pentagon edges so negative-gap overlaps layer cleanly!
        renderSymmetryPattern(ctx, {
          width: desired,
          height: desired,
          state: current,
          skipBackground: true,
          showGuides: false,
          showEmptyTints: true,
          highlightActive: false,
          originX: desired / 2,
          originY: desired / 2,
          scale: desired / 2,
        });
      }

      tileCacheRef.current = { canvas: off, key };
      return off;
    },
    [],
  );

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const current = stateRef.current;
    const { width, height, dpr } = sizeRef.current;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    if (current.viewMode === 'tile') {
      const tileSurface = getOrRenderTileCanvas(current, width, height, dpr);
      stampTiledSurface(ctx, tileSurface, width, height, current.tile, {
        backgroundColor: current.backgroundColor,
        showTileBorders: current.showGuides,
        modelId: current.modelId,
      });
      return;
    }

    renderSymmetryPattern(ctx, {
      width,
      height,
      state: current,
      showGuides: current.showGuides,
      showEmptyTints: true,
      highlightActive: true,
    });
  }, [getOrRenderTileCanvas]);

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

    const wheelGesture = wheelGestureRef.current;

    return () => {
      ro.disconnect();
      window.removeEventListener('orientationchange', syncSize);
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
      }
      if (wheelGesture.timer !== null) {
        window.clearTimeout(wheelGesture.timer);
      }
      if (tileCacheRef.current) {
        tileCacheRef.current.canvas.width = 0;
        tileCacheRef.current.canvas.height = 0;
        tileCacheRef.current = null;
      }
    };
  }, [scheduleDraw]);

  const toNormalizedCoords = (clientX: number, clientY: number) => {
    const { width, height } = sizeRef.current;
    const frame = getPentagonFrame(width, height, 0.44, stateRef.current.modelId);
    return {
      x: (clientX - frame.originX) / Math.max(1, frame.scale),
      y: (clientY - frame.originY) / Math.max(1, frame.scale),
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.currentTarget.setPointerCapture(e.pointerId);
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    const current = stateRef.current;

    if (pointersRef.current.size === 2) {
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const angleRad = Math.atan2(pts[1].y - pts[0].y, pts[1].x - pts[0].x);
      onGestureStart();
      if (current.viewMode === 'tile') {
        pinchStartRef.current = {
          mode: 'tile',
          distance: Math.max(10, dist),
          angleRad,
          scale: current.tile.scale,
          rotationDeg: current.tile.rotationDeg,
          section: current.activeSection,
        };
      } else {
        const section = current.activeSection;
        const secTransform = current.sections[section].transform;
        pinchStartRef.current = {
          mode: 'compose',
          distance: Math.max(10, dist),
          angleRad,
          scale: secTransform.scale,
          rotationDeg: secTransform.rotationDeg,
          section,
        };
      }
      dragRef.current = null;
      return;
    }

    if (current.viewMode === 'tile') {
      dragRef.current = {
        pointerId: e.pointerId,
        mode: 'tile',
        section: current.activeSection,
        startX: e.clientX,
        startY: e.clientY,
        startOffsetX: current.tile.offsetX,
        startOffsetY: current.tile.offsetY,
        moved: false,
        capturedHistory: false,
      };
      return;
    }

    const norm = toNormalizedCoords(e.clientX, e.clientY);
    const hit = hitTestSection(norm.x, norm.y, current.modelId);
    if (!hit) {
      dragRef.current = null;
      return;
    }
    onSelectSection(hit);

    const active = current.sections[hit];
    dragRef.current = {
      pointerId: e.pointerId,
      mode: 'compose',
      section: hit,
      startX: e.clientX,
      startY: e.clientY,
      startOffsetX: active.transform.offsetX,
      startOffsetY: active.transform.offsetY,
      moved: false,
      capturedHistory: false,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!pointersRef.current.has(e.pointerId)) return;
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointersRef.current.size === 2 && pinchStartRef.current) {
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const angleRad = Math.atan2(pts[1].y - pts[0].y, pts[1].x - pts[0].x);
      const ratio = dist / pinchStartRef.current.distance;
      const deltaDeg = ((angleRad - pinchStartRef.current.angleRad) * 180) / Math.PI;
      const nextRotationDeg = wrapAngleDeg(pinchStartRef.current.rotationDeg + deltaDeg);

      if (pinchStartRef.current.mode === 'tile') {
        const nextScale = Math.max(0.15, Math.min(1.0, pinchStartRef.current.scale * ratio));
        onUpdateTile({ scale: nextScale, rotationDeg: Math.round(nextRotationDeg) });
      } else {
        if (!stateRef.current.sections[pinchStartRef.current.section].asset) return;
        const nextScale = Math.max(0.35, Math.min(4, pinchStartRef.current.scale * ratio));
        onUpdateTransform(pinchStartRef.current.section, {
          scale: nextScale,
          rotationDeg: Math.round(nextRotationDeg),
        });
      }
      return;
    }

    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    if (!drag.moved && Math.hypot(dx, dy) < 3) return;
    drag.moved = true;

    const { width, height } = sizeRef.current;

    if (drag.mode === 'tile') {
      if (!drag.capturedHistory) {
        drag.capturedHistory = true;
        onGestureStart();
      }
      const tile = stateRef.current.tile;
      const { dx: stepX, dy: stepY } = getPentagonLatticeMetrics(
        Math.min(width, height),
        tile,
        stateRef.current.modelId,
      );
      const rad = (-tile.rotationDeg * Math.PI) / 180;
      const localDx = dx * Math.cos(rad) - dy * Math.sin(rad);
      const localDy = dx * Math.sin(rad) + dy * Math.cos(rad);
      onUpdateTile({
        offsetX: drag.startOffsetX + localDx / Math.max(24, stepX),
        offsetY: drag.startOffsetY + localDy / Math.max(24, stepY),
      });
      return;
    }

    const sectionState = stateRef.current.sections[drag.section];
    if (!sectionState.asset) return;

    if (!drag.capturedHistory) {
      drag.capturedHistory = true;
      onGestureStart();
    }

    const frame = getPentagonFrame(width, height, 0.44, stateRef.current.modelId);
    const bounds = POLYGON_MODELS[stateRef.current.modelId].bounds;
    const denomX = Math.max(24, bounds.width * frame.scale);
    const denomY = Math.max(24, bounds.height * frame.scale);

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
    const current = stateRef.current;
    if (current.viewMode === 'compose') {
      if (!current.sections[current.activeSection].asset) return;
    }
    e.preventDefault();

    if (!wheelGestureRef.current.active) {
      wheelGestureRef.current.active = true;
      onGestureStart();
    }
    if (wheelGestureRef.current.timer !== null) {
      window.clearTimeout(wheelGestureRef.current.timer);
    }
    wheelGestureRef.current.timer = window.setTimeout(() => {
      wheelGestureRef.current.active = false;
      wheelGestureRef.current.timer = null;
    }, 320);

    if (e.shiftKey) {
      const stepDeg = e.deltaY < 0 ? 4 : -4;
      if (current.viewMode === 'tile') {
        onUpdateTile({ rotationDeg: Math.round(wrapAngleDeg(current.tile.rotationDeg + stepDeg)) });
        return;
      }
      const active = current.activeSection;
      const nextRot = wrapAngleDeg(current.sections[active].transform.rotationDeg + stepDeg);
      onUpdateTransform(active, { rotationDeg: Math.round(nextRot) });
      return;
    }

    const factor = e.deltaY < 0 ? 1.07 : 1 / 1.07;
    if (current.viewMode === 'tile') {
      const nextScale = Math.max(0.15, Math.min(1.0, current.tile.scale * factor));
      onUpdateTile({ scale: nextScale });
      return;
    }

    const active = current.activeSection;
    const nextScale = Math.max(0.35, Math.min(4, current.sections[active].transform.scale * factor));
    onUpdateTransform(active, { scale: nextScale });
  };

  const handleDragOver = (e: React.DragEvent<HTMLCanvasElement>) => {
    if (stateRef.current.viewMode === 'tile') return;
    if (!e.dataTransfer.types.includes('Files')) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
    const norm = toNormalizedCoords(e.clientX, e.clientY);
    const hit = hitTestSection(norm.x, norm.y, stateRef.current.modelId);
    if (hit && hit !== dragHoverSection) {
      setDragHoverSection(hit);
      onSelectSection(hit);
    } else if (!hit && dragHoverSection) {
      setDragHoverSection(null);
    }
  };

  const handleDragLeave = () => {
    setDragHoverSection(null);
  };

  const handleDrop = (e: React.DragEvent<HTMLCanvasElement>) => {
    if (stateRef.current.viewMode === 'tile') return;
    e.preventDefault();
    const norm = toNormalizedCoords(e.clientX, e.clientY);
    const hit =
      hitTestSection(norm.x, norm.y, stateRef.current.modelId) ?? stateRef.current.activeSection;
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
        aria-label={
          state.viewMode === 'tile'
            ? 'Tiled pentagonal symmetry preview. Drag to pan the repeat, scroll or pinch to scale tiles.'
            : 'Interactive pentagonal symmetry canvas. Click a region to select, drag to pan, scroll to zoom, or drop an image file.'
        }
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onWheel={handleWheel}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`fixed inset-0 h-dvh w-screen touch-none select-none ${
          state.viewMode === 'tile' ? 'cursor-grab active:cursor-grabbing' : 'cursor-crosshair'
        }`}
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
