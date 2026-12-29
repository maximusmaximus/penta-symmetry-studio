'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  applySnapshot,
  captureSnapshot,
  createHistoryStack,
  findOrphanedAssets,
  pushHistorySnapshot,
  stepRedo,
  stepUndo,
  type HistoryStack,
} from '@/lib/engine/history';
import {
  blobToDataUrl,
  createDemoArtSet,
  disposeSectionAsset,
  loadImageFromBlob,
} from '@/lib/engine/imageLoader';
import { renderPreviewBlob } from '@/lib/engine/highResRenderer';
import {
  createInitialStudioState,
  DEFAULT_IMAGE_TRANSFORM,
  type ImageTransform,
  type StudioState,
  type TileLayout,
  type TileSettings,
} from '@/lib/engine/types';
import { exportJpg } from '@/lib/export/exportJpg';
import { exportPdf } from '@/lib/export/exportPdf';
import { exportPng } from '@/lib/export/exportPng';
import { exportPsd } from '@/lib/export/exportPsd';
import { exportSvg } from '@/lib/export/exportSvg';
import {
  deleteDesign,
  fetchPublicGallery,
  fetchUserDesigns,
  loadDesignIntoStudio,
  saveDesign,
  type DesignRecord,
} from '@/lib/firebase/gallery';
import { SECTION_IDS, type SectionId } from '@/lib/geometry/constants';
import { FUNDAMENTAL_DOMAINS } from '@/lib/geometry/domains';
import { AuthMenu } from './AuthMenu';
import { useAuth } from './AuthProvider';
import { ExportMenu, type ExportFormat } from './ExportMenu';
import { FloatingToolbar } from './FloatingToolbar';
import { GalleryModal } from './GalleryModal';
import { InfoPopover } from './InfoPopover';
import { SaveModal } from './SaveModal';
import { StudioCanvas } from './StudioCanvas';
import { TileControls } from './TileControls';
import { TransformPopover } from './TransformPopover';
import { UndoRedoControls } from './UndoRedoControls';
import { ViewModeToggle } from './ViewModeToggle';

export function StudioShell() {
  const { user, firebaseReady, signIn } = useAuth();
  const [state, setState] = useState<StudioState>(() => createInitialStudioState());
  const stateRef = useRef(state);
  stateRef.current = state;

  const [history, setHistory] = useState<HistoryStack>(() => createHistoryStack());
  const historyRef = useRef(history);
  historyRef.current = history;

  const [openPanel, setOpenPanel] = useState<'adjust' | 'export' | null>(null);
  const [exporting, setExporting] = useState<ExportFormat | null>(null);
  const [exportProgress, setExportProgress] = useState(0);

  const [saveOpen, setSaveOpen] = useState(false);
  const [savePreviewUrl, setSavePreviewUrl] = useState<string | null>(null);
  const [savePreviewBlob, setSavePreviewBlob] = useState<Blob | null>(null);
  const [saving, setSaving] = useState(false);

  const [galleryOpen, setGalleryOpen] = useState(false);
  const [galleryTab, setGalleryTab] = useState<'community' | 'mine'>('community');
  const [galleryItems, setGalleryItems] = useState<DesignRecord[]>([]);
  const [galleryLoading, setGalleryLoading] = useState(false);

  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const demoSeedRef = useRef(0);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const toolbarWrapRef = useRef<HTMLDivElement>(null);
  const panelWrapRef = useRef<HTMLDivElement>(null);

  const notify = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2800);
  }, []);

  // Click anywhere outside an open floating popover (Adjust / Export) to close it.
  useEffect(() => {
    if (!openPanel) return;

    function handlePointerDown(e: PointerEvent) {
      const target = e.target as Node | null;
      if (!target) return;
      if (panelWrapRef.current?.contains(target)) return;
      if (toolbarWrapRef.current?.contains(target)) return;
      setOpenPanel(null);
      if (target instanceof HTMLCanvasElement) {
        // Swallow this click so dismissing a popover never nudges or re-selects the canvas.
        e.stopPropagation();
      }
    }

    window.addEventListener('pointerdown', handlePointerDown, true);
    return () => window.removeEventListener('pointerdown', handlePointerDown, true);
  }, [openPanel]);

  // Dispose every unique ImageBitmap / objectUrl referenced by live state or history on unmount.
  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
      const unique = new Set<NonNullable<StudioState['sections'][SectionId]['asset']>>();
      const allSnapshots = [
        captureSnapshot(stateRef.current),
        ...historyRef.current.past,
        ...historyRef.current.future,
      ];
      for (const snap of allSnapshots) {
        for (const id of SECTION_IDS) {
          const asset = snap.sections[id].asset;
          if (asset) unique.add(asset);
        }
      }
      unique.forEach((asset) => disposeSectionAsset(asset));
    };
  }, []);

  // Record a snapshot of the current state onto the undo stack before mutating.
  const recordHistoryPoint = useCallback(() => {
    const snap = captureSnapshot(stateRef.current);
    const { stack: nextStack, evicted } = pushHistorySnapshot(historyRef.current, snap);
    historyRef.current = nextStack;
    setHistory(nextStack);
    if (evicted.length > 0) {
      const orphans = findOrphanedAssets(evicted, snap, nextStack);
      orphans.forEach((asset) => disposeSectionAsset(asset));
    }
  }, []);

  const handleUndo = useCallback(() => {
    const currentSnap = captureSnapshot(stateRef.current);
    const { stack: nextStack, target } = stepUndo(historyRef.current, currentSnap);
    if (!target) return;
    historyRef.current = nextStack;
    setHistory(nextStack);
    setState((prev) => applySnapshot(prev, target));
  }, []);

  const handleRedo = useCallback(() => {
    const currentSnap = captureSnapshot(stateRef.current);
    const { stack: nextStack, target } = stepRedo(historyRef.current, currentSnap);
    if (!target) return;
    historyRef.current = nextStack;
    setHistory(nextStack);
    setState((prev) => applySnapshot(prev, target));
  }, []);

  const handleSelectSection = useCallback((id: SectionId) => {
    setState((prev) => (prev.activeSection === id ? prev : { ...prev, activeSection: id }));
  }, []);

  const handleUpdateTransform = useCallback((id: SectionId, patch: Partial<ImageTransform>) => {
    setState((prev) => ({
      ...prev,
      sections: {
        ...prev.sections,
        [id]: {
          ...prev.sections[id],
          transform: { ...prev.sections[id].transform, ...patch },
        },
      },
    }));
  }, []);

  const handleUpdateTile = useCallback((patch: Partial<TileSettings>) => {
    setState((prev) => ({
      ...prev,
      tile: { ...prev.tile, ...patch },
    }));
  }, []);

  const handleLoadFileIntoSection = useCallback(
    async (id: SectionId, file: File) => {
      try {
        const asset = await loadImageFromBlob(file, file.name);
        recordHistoryPoint();
        setState((prev) => ({
          ...prev,
          activeSection: id,
          sections: {
            ...prev.sections,
            [id]: {
              asset,
              transform: { ...DEFAULT_IMAGE_TRANSFORM },
            },
          },
        }));
        notify(`${FUNDAMENTAL_DOMAINS[id].label} updated`);
      } catch {
        notify('Could not read image');
      }
    },
    [notify, recordHistoryPoint],
  );

  const handleRemoveImage = useCallback(
    (id: SectionId) => {
      if (!stateRef.current.sections[id].asset) return;
      recordHistoryPoint();
      setState((prev) => ({
        ...prev,
        sections: {
          ...prev.sections,
          [id]: { asset: null, transform: { ...DEFAULT_IMAGE_TRANSFORM } },
        },
      }));
    },
    [recordHistoryPoint],
  );

  const handleDemoArt = useCallback(async () => {
    demoSeedRef.current += 1;
    try {
      const assets = await createDemoArtSet(demoSeedRef.current);
      recordHistoryPoint();
      setState((prev) => {
        const nextSections = { ...prev.sections };
        for (const id of SECTION_IDS) {
          nextSections[id] = {
            asset: assets[id],
            transform: { ...DEFAULT_IMAGE_TRANSFORM },
          };
        }
        return { ...prev, sections: nextSections };
      });
    } catch {
      notify('Preset failed');
    }
  }, [notify, recordHistoryPoint]);

  const handleChangeBackground = useCallback(
    (hex: string) => {
      if (stateRef.current.backgroundColor === hex) return;
      recordHistoryPoint();
      setState((prev) => ({ ...prev, backgroundColor: hex }));
    },
    [recordHistoryPoint],
  );

  const handleChangeTileLayout = useCallback(
    (layout: TileLayout) => {
      if (stateRef.current.tile.layout === layout) return;
      recordHistoryPoint();
      setState((prev) => ({ ...prev, tile: { ...prev.tile, layout } }));
    },
    [recordHistoryPoint],
  );

  const handleEnterTileView = useCallback(() => {
    setOpenPanel(null);
    setState((prev) => ({ ...prev, viewMode: 'tile' }));
  }, []);

  const handleExitTileView = useCallback(() => {
    setOpenPanel(null);
    setState((prev) => ({ ...prev, viewMode: 'compose' }));
  }, []);

  const handleExport = useCallback(
    async (format: ExportFormat) => {
      setExporting(format);
      setExportProgress(0.05);
      const isTiled = stateRef.current.viewMode === 'tile';
      const labelSuffix = isTiled ? ' (tiled)' : '';
      try {
        if (format === 'pdf') {
          const res = await exportPdf(stateRef.current, setExportProgress);
          notify(
            res.fallbackUsed
              ? `PDF saved${labelSuffix} · ${res.actualSize}px`
              : `PDF saved${labelSuffix} · 350 DPI`,
          );
        } else if (format === 'jpg') {
          const res = await exportJpg(stateRef.current, setExportProgress);
          notify(
            res.fallbackUsed
              ? `JPG saved${labelSuffix} · ${res.actualSize}px`
              : `JPG saved${labelSuffix} · 350 DPI`,
          );
        } else if (format === 'psd') {
          const res = await exportPsd(stateRef.current, setExportProgress);
          notify(
            res.fallbackUsed
              ? `PSD saved${labelSuffix} · ${res.actualSize}px`
              : `PSD saved${labelSuffix} · 350 DPI`,
          );
        } else if (format === 'svg') {
          await exportSvg(stateRef.current, setExportProgress);
          notify(`SVG saved${labelSuffix} · 11×11"`);
        } else {
          const res = await exportPng(stateRef.current, setExportProgress);
          notify(
            res.fallbackUsed
              ? `PNG saved${labelSuffix} · ${res.actualSize}px`
              : `PNG saved${labelSuffix} · 350 DPI`,
          );
        }
        setOpenPanel(null);
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Export failed');
      } finally {
        setExporting(null);
        setExportProgress(0);
      }
    },
    [notify],
  );

  const handleOpenSave = useCallback(async () => {
    setOpenPanel(null);
    setSaveOpen(true);
    setSavePreviewUrl(null);
    setSavePreviewBlob(null);
    try {
      const blob = await renderPreviewBlob(stateRef.current, 640);
      const url = await blobToDataUrl(blob);
      setSavePreviewBlob(blob);
      setSavePreviewUrl(url);
    } catch {
      notify('Preview failed');
    }
  }, [notify]);

  const handleConfirmSave = useCallback(
    async (title: string, isPublic: boolean) => {
      if (!savePreviewBlob) return;
      let activeUser = user;
      if (firebaseReady && !activeUser) {
        activeUser = await signIn();
        if (!activeUser) return;
      }
      setSaving(true);
      try {
        const record = await saveDesign({
          state: stateRef.current,
          title,
          isPublic,
          user: activeUser,
          previewBlob: savePreviewBlob,
        });
        setSaveOpen(false);
        notify(
          record.storageMode === 'cloud'
            ? isPublic
              ? 'Published to gallery'
              : 'Saved to your account'
            : 'Saved in this browser',
        );
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Save failed');
      } finally {
        setSaving(false);
      }
    },
    [firebaseReady, notify, savePreviewBlob, signIn, user],
  );

  const loadGallery = useCallback(
    async (tab: 'community' | 'mine') => {
      setGalleryLoading(true);
      try {
        const list =
          tab === 'community' ? await fetchPublicGallery() : await fetchUserDesigns(user?.uid ?? null);
        setGalleryItems(list);
      } catch {
        notify('Gallery load failed');
      } finally {
        setGalleryLoading(false);
      }
    },
    [notify, user?.uid],
  );

  const handleGallerySignIn = useCallback(async () => {
    if (!firebaseReady) {
      notify('Sign in is coming soon — designs save right in your browser.');
      return;
    }
    const nextUser = await signIn();
    if (nextUser) {
      setGalleryLoading(true);
      try {
        const list = await fetchUserDesigns(nextUser.uid);
        setGalleryItems(list);
      } finally {
        setGalleryLoading(false);
      }
    }
  }, [firebaseReady, notify, signIn]);

  const handleOpenGallery = useCallback(() => {
    setOpenPanel(null);
    setGalleryOpen(true);
    void loadGallery(galleryTab);
  }, [galleryTab, loadGallery]);

  const handleChangeGalleryTab = useCallback(
    (tab: 'community' | 'mine') => {
      setGalleryTab(tab);
      void loadGallery(tab);
    },
    [loadGallery],
  );

  const handleLoadDesign = useCallback(
    async (design: DesignRecord) => {
      try {
        const loaded = await loadDesignIntoStudio(design);
        recordHistoryPoint();
        setState((prev) => {
          const nextSections = { ...prev.sections };
          for (const id of SECTION_IDS) {
            if (loaded.assets[id]) {
              nextSections[id] = {
                asset: loaded.assets[id] ?? null,
                transform: loaded.transforms[id] ?? { ...DEFAULT_IMAGE_TRANSFORM },
              };
            }
          }
          return {
            ...prev,
            backgroundColor: loaded.backgroundColor,
            sections: nextSections,
          };
        });
        notify(`Loaded ${design.title}`);
      } catch {
        notify('Could not open design');
      }
    },
    [notify, recordHistoryPoint],
  );

  const handleDeleteDesign = useCallback(
    async (design: DesignRecord) => {
      try {
        await deleteDesign(design, user);
        setGalleryItems((prev) => prev.filter((item) => item.id !== design.id));
        notify('Deleted');
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Delete failed');
      }
    },
    [notify, user],
  );

  // Global keyboard shortcuts (ignored inside text inputs).
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;

      const isMod = e.metaKey || e.ctrlKey;
      if (isMod && !e.altKey) {
        const k = e.key.toLowerCase();
        if (k === 'z' && !e.shiftKey) {
          e.preventDefault();
          handleUndo();
          return;
        }
        if ((k === 'z' && e.shiftKey) || k === 'y') {
          e.preventDefault();
          handleRedo();
          return;
        }
      }

      if (isMod || e.altKey) return;

      if (saveOpen || galleryOpen) return;

      if (stateRef.current.viewMode === 'compose') {
        if (e.key === '1') handleSelectSection('purple');
        else if (e.key === '2') handleSelectSection('gold');
        else if (e.key === '3') handleSelectSection('red');
        else if (e.key === '4') handleSelectSection('teal');
        else if (e.key.toLowerCase() === 'u') fileInputRef.current?.click();
        else if (e.key.toLowerCase() === 'r') {
          recordHistoryPoint();
          handleUpdateTransform(stateRef.current.activeSection, DEFAULT_IMAGE_TRANSFORM);
        } else if (e.key === 'Enter' && target?.tagName !== 'BUTTON') {
          handleEnterTileView();
        }
      }

      if (e.key.toLowerCase() === 'g') {
        setState((prev) => ({ ...prev, showGuides: !prev.showGuides }));
      } else if (e.key === 'Escape') {
        if (openPanel) {
          setOpenPanel(null);
        } else if (stateRef.current.viewMode === 'tile') {
          handleExitTileView();
        }
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    galleryOpen,
    handleEnterTileView,
    handleExitTileView,
    handleRedo,
    handleSelectSection,
    handleUndo,
    handleUpdateTransform,
    openPanel,
    recordHistoryPoint,
    saveOpen,
  ]);

  const filledSections = useMemo(
    () => ({
      purple: Boolean(state.sections.purple.asset),
      gold: Boolean(state.sections.gold.asset),
      red: Boolean(state.sections.red.asset),
      teal: Boolean(state.sections.teal.asset),
    }),
    [state.sections],
  );

  const hasAnyImage = SECTION_IDS.some((id) => filledSections[id]);
  const activeSectionState = state.sections[state.activeSection];

  return (
    <main className="relative h-dvh w-screen overflow-hidden bg-[#0a0b0e]">
      <StudioCanvas
        state={state}
        onSelectSection={handleSelectSection}
        onUpdateTransform={handleUpdateTransform}
        onUpdateTile={handleUpdateTile}
        onGestureStart={recordHistoryPoint}
        onDropImage={handleLoadFileIntoSection}
      />

      {/* Minimal top-left brand mark + info icon */}
      <header className="pointer-events-none fixed left-4 top-4 z-20 flex items-center gap-2 sm:left-5 sm:top-5">
        <div className="pointer-events-auto flex items-center gap-2 rounded-full border border-white/15 bg-zinc-950/65 px-2.5 py-1.5 backdrop-blur-xl">
          <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" aria-hidden="true">
            <polygon points="12,2 21.5,8.9 17.9,20.1 6.1,20.1 2.5,8.9" fill="#14b8a6" opacity="0.85" />
            <polygon points="12,6 17.7,10.1 15.5,16.9 8.5,16.9 6.3,10.1" fill="#f59e0b" />
            <polygon points="12,9.5 14.9,11.6 13.8,15 10.2,15 9.1,11.6" fill="#9333ea" />
          </svg>
          <span className="text-xs font-semibold tracking-wide text-white">Penta</span>
          <InfoPopover
            placement="bottom"
            align="left"
            title="Penta Symmetry Studio"
            items={[
              'Upload images into the 4 shapes to build a 5-fold pattern.',
              'Tap ✓ when finished to tile, scale, and save or export.',
              'Sign in to save your designs and publish them on the site.',
            ]}
          />
        </div>
      </header>

      {/* Top-right account pill */}
      <div className="fixed right-4 top-4 z-20 sm:right-5 sm:top-5">
        <AuthMenu onNotify={notify} />
      </div>

      {/* Large Undo (left) & Redo (right) buttons visible in both views */}
      <UndoRedoControls
        canUndo={history.past.length > 0}
        canRedo={history.future.length > 0}
        onUndo={handleUndo}
        onRedo={handleRedo}
      />

      {/* Subtle empty-state preset trigger (only in compose view) */}
      {state.viewMode === 'compose' && !hasAnyImage && (
        <button
          type="button"
          onClick={() => void handleDemoArt()}
          className="fixed left-1/2 top-1/2 z-10 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/20 bg-zinc-950/60 px-4 py-2 text-xs font-medium text-white shadow-xl backdrop-blur-md transition hover:scale-105 hover:border-white/40 hover:bg-zinc-900/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400"
        >
          Try Preset
        </button>
      )}

      {/* Floating popovers above bottom dock (click off anywhere to close) */}
      <div ref={panelWrapRef}>
        {state.viewMode === 'compose' && openPanel === 'adjust' && (
          <TransformPopover
            sectionId={state.activeSection}
            hasImage={Boolean(activeSectionState.asset)}
            transform={activeSectionState.transform}
            backgroundColor={state.backgroundColor}
            onStartGesture={recordHistoryPoint}
            onChangeTransform={(patch) => handleUpdateTransform(state.activeSection, patch)}
            onRemoveImage={() => handleRemoveImage(state.activeSection)}
            onChangeBackground={handleChangeBackground}
          />
        )}

        {state.viewMode === 'tile' && openPanel === null && (
          <TileControls
            tile={state.tile}
            onStartGesture={recordHistoryPoint}
            onChangeTile={handleUpdateTile}
          />
        )}

        {openPanel === 'export' && (
          <ExportMenu
            tiled={state.viewMode === 'tile'}
            exporting={exporting}
            progress={exportProgress}
            onExport={(fmt) => void handleExport(fmt)}
          />
        )}
      </div>

      {/* Hidden file picker */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="sr-only"
        aria-label="Upload section image file"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void handleLoadFileIntoSection(stateRef.current.activeSection, file);
          e.target.value = '';
        }}
      />

      <div ref={toolbarWrapRef}>
        <ViewModeToggle
          viewMode={state.viewMode}
          onChangeMode={(mode) => {
            if (mode === 'tile') handleEnterTileView();
            else handleExitTileView();
          }}
        />

        <FloatingToolbar
          viewMode={state.viewMode}
          activeSection={state.activeSection}
          filledSections={filledSections}
          showGuides={state.showGuides}
          tileLayout={state.tile.layout}
          openPanel={openPanel}
          onSelectSection={handleSelectSection}
          onUploadClick={() => fileInputRef.current?.click()}
          onToggleAdjust={() => setOpenPanel((p) => (p === 'adjust' ? null : 'adjust'))}
          onToggleGuides={() => setState((prev) => ({ ...prev, showGuides: !prev.showGuides }))}
          onEnterTileView={handleEnterTileView}
          onExitTileView={handleExitTileView}
          onChangeTileLayout={handleChangeTileLayout}
          onOpenSave={() => void handleOpenSave()}
          onOpenGallery={handleOpenGallery}
          onToggleExport={() => setOpenPanel((p) => (p === 'export' ? null : 'export'))}
        />
      </div>

      {saveOpen && (
        <SaveModal
          previewUrl={savePreviewUrl}
          cloudActive={firebaseReady}
          saving={saving}
          onClose={() => setSaveOpen(false)}
          onSave={(title, isPublic) => void handleConfirmSave(title, isPublic)}
        />
      )}

      {galleryOpen && (
        <GalleryModal
          tab={galleryTab}
          items={galleryItems}
          loading={galleryLoading}
          currentUserId={user?.uid ?? null}
          onChangeTab={handleChangeGalleryTab}
          onSignIn={() => void handleGallerySignIn()}
          onLoad={(design) => void handleLoadDesign(design)}
          onDelete={(design) => void handleDeleteDesign(design)}
          onClose={() => setGalleryOpen(false)}
        />
      )}

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-none fixed left-1/2 top-16 z-50 -translate-x-1/2 rounded-full border border-white/15 bg-zinc-950/90 px-3.5 py-1.5 text-xs font-medium text-white shadow-xl backdrop-blur-xl sm:top-5"
        >
          {toast}
        </div>
      )}
    </main>
  );
}
