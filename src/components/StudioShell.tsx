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
  DEFAULT_EXPORT_SETTINGS,
  resolveExportSpec,
  type ExportSettings,
} from '@/lib/export/options';
import { generateShareCards } from '@/lib/export/shareCards';
import {
  deleteDesign,
  fetchPublicDesignById,
  fetchPublicGallery,
  fetchUserDesigns,
  loadDesignIntoStudio,
  saveDesign,
  updateDesignVisibility,
  type DesignRecord,
} from '@/lib/firebase/gallery';
import { MODEL_IDS, SECTION_IDS, type PolygonModelId, type SectionId } from '@/lib/geometry/constants';
import { FUNDAMENTAL_DOMAINS } from '@/lib/geometry/domains';
import { isModelReady, loadDissectionModel, POLYGON_MODELS } from '@/lib/geometry/models';
import { Info, Loader2 } from 'lucide-react';
import { AuthMenu } from './AuthMenu';
import { useAuth } from './AuthProvider';
import { ExportMenu, type ExportFormat } from './ExportMenu';
import { FloatingToolbar } from './FloatingToolbar';
import { GalleryModal } from './GalleryModal';
import { ProfileModal } from './ProfileModal';
import { ProfileSetupModal } from './ProfileSetupModal';
import { SaveModal } from './SaveModal';
import { ShareModal } from './ShareModal';
import { StudioCanvas } from './StudioCanvas';
import { StudioDocsModal } from './StudioDocsModal';
import { TileControls } from './TileControls';
import { TransformPopover } from './TransformPopover';
import { UndoRedoControls } from './UndoRedoControls';
import { ViewModeToggle } from './ViewModeToggle';

export function StudioShell() {
  const {
    user,
    profile,
    needsUsername,
    firebaseReady,
    authError,
    signIn,
    signInPopupOnly,
    signOut,
    reauthenticate,
    setProfile,
    clearError,
  } = useAuth();
  const [state, setState] = useState<StudioState>(() => createInitialStudioState());
  const stateRef = useRef(state);
  stateRef.current = state;

  const [history, setHistory] = useState<HistoryStack>(() => createHistoryStack());
  const historyRef = useRef(history);
  historyRef.current = history;

  const [openPanel, setOpenPanel] = useState<'adjust' | 'export' | null>(null);
  const [exportSettings, setExportSettings] = useState<ExportSettings>(DEFAULT_EXPORT_SETTINGS);
  const [exporting, setExporting] = useState<ExportFormat | null>(null);
  const [exportProgress, setExportProgress] = useState(0);

  const [saveOpen, setSaveOpen] = useState(false);
  const [savePreviewUrl, setSavePreviewUrl] = useState<string | null>(null);
  const [savePreviewBlob, setSavePreviewBlob] = useState<Blob | null>(null);
  const [saving, setSaving] = useState(false);

  const [galleryOpen, setGalleryOpen] = useState(false);
  const [docsOpen, setDocsOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [profileDesigns, setProfileDesigns] = useState<DesignRecord[]>([]);
  const [profileDesignsLoading, setProfileDesignsLoading] = useState(false);
  const [shareState, setShareState] = useState<{
    design: DesignRecord;
    initialCards?: { ogBlob: Blob; xBlob: Blob } | null;
  } | null>(null);
  const [loadingModel, setLoadingModel] = useState<PolygonModelId | null>(null);
  const [galleryTab, setGalleryTab] = useState<'community' | 'mine'>('community');
  const [galleryItems, setGalleryItems] = useState<DesignRecord[]>([]);
  const [galleryLoading, setGalleryLoading] = useState(false);

  const [toast, setToast] = useState<string | null>(null);
  const [uploadFlashKey, setUploadFlashKey] = useState(0);
  const toastTimerRef = useRef<number | null>(null);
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

  // Show sign-in problems (including a redirect sign-in that didn't finish) as a toast.
  useEffect(() => {
    if (!authError) return;
    notify(authError);
    clearError();
  }, [authError, notify, clearError]);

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
    setUploadFlashKey((k) => k + 1);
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

  const handleChangeModel = useCallback(
    async (nextId: PolygonModelId) => {
      if (stateRef.current.modelId === nextId || loadingModel) return;
      if (!isModelReady(nextId)) {
        setLoadingModel(nextId);
        try {
          await loadDissectionModel(nextId);
        } catch {
          notify(`Could not load ${POLYGON_MODELS[nextId].label} model`);
          setLoadingModel(null);
          return;
        } finally {
          setLoadingModel(null);
        }
      }
      recordHistoryPoint();
      setState((prev) => ({ ...prev, modelId: nextId }));
    },
    [loadingModel, notify, recordHistoryPoint],
  );

  const handleExitTileView = useCallback(() => {
    setOpenPanel(null);
    setState((prev) => ({ ...prev, viewMode: 'compose' }));
  }, []);

  const handleExport = useCallback(
    async (format: ExportFormat) => {
      setExporting(format);
      setExportProgress(0.05);
      const spec = resolveExportSpec(exportSettings);
      const isTiled = stateRef.current.viewMode === 'tile';
      const labelSuffix = isTiled ? ' (tiled)' : '';
      try {
        if (stateRef.current.modelId !== 'pentagon') {
          await loadDissectionModel(stateRef.current.modelId);
        }
        if (format === 'pdf') {
          const res = await exportPdf(stateRef.current, setExportProgress, spec);
          notify(`PDF saved${labelSuffix} · ${res.actualWidth}×${res.actualHeight}`);
        } else if (format === 'jpg') {
          const res = await exportJpg(stateRef.current, setExportProgress, spec);
          notify(`JPG saved${labelSuffix} · ${res.actualWidth}×${res.actualHeight}`);
        } else if (format === 'psd') {
          const res = await exportPsd(stateRef.current, setExportProgress, spec);
          notify(`PSD saved${labelSuffix} · ${res.actualWidth}×${res.actualHeight}`);
        } else if (format === 'svg') {
          await exportSvg(stateRef.current, setExportProgress, spec);
          notify(`SVG saved${labelSuffix} · ${spec.sizeLabel}`);
        } else {
          const res = await exportPng(stateRef.current, setExportProgress, spec);
          notify(`PNG saved${labelSuffix} · ${res.actualWidth}×${res.actualHeight}`);
        }
        setOpenPanel(null);
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Export failed');
      } finally {
        setExporting(null);
        setExportProgress(0);
      }
    },
    [exportSettings, notify],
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
      if (user && !profile) {
        notify('Choose your permanent username first.');
        return;
      }
      // Never start a sign-in from Save: a redirect fallback would reload the page and lose
      // unsaved work. Signed-out users save in this browser, or sign in from the Save dialog
      // with a pop-up first.
      const activeUser = user;
      const authorUsername = activeUser ? profile?.username : 'Local Browser';
      const authorAvatarUrl = activeUser ? profile?.avatarUrl ?? null : null;
      setSaving(true);
      try {
        let singlePreviewBlob: Blob | null = null;
        let fullPatternBlob: Blob = savePreviewBlob;
        if (stateRef.current.viewMode === 'tile') {
          try {
            singlePreviewBlob = await renderPreviewBlob(
              { ...stateRef.current, viewMode: 'compose', showGuides: false },
              512,
            );
          } catch {
            // Non-fatal: Profile modal can lazily render the initial shape if needed.
          }
        } else {
          // Render the tiled full pattern so share card backgrounds always showcase the full repeat.
          try {
            fullPatternBlob = await renderPreviewBlob(
              { ...stateRef.current, viewMode: 'tile', showGuides: false },
              960,
            );
          } catch {
            fullPatternBlob = savePreviewBlob;
          }
        }

        let generatedCards: { ogBlob: Blob; xBlob: Blob } | null = null;
        try {
          const cards = await generateShareCards({
            previewSource: savePreviewBlob,
            backgroundSource: fullPatternBlob,
            shapeSource: singlePreviewBlob ?? savePreviewBlob,
            title,
            authorUsername: authorUsername || 'Creator',
            modelId: stateRef.current.modelId,
            tiled: stateRef.current.viewMode === 'tile',
            backgroundColor: stateRef.current.backgroundColor,
          });
          URL.revokeObjectURL(cards.ogUrl);
          URL.revokeObjectURL(cards.xUrl);
          generatedCards = { ogBlob: cards.ogBlob, xBlob: cards.xBlob };
        } catch {
          // Non-fatal: still save the design cleanly even if card generation fails.
        }

        const record = await saveDesign({
          state: stateRef.current,
          title,
          isPublic,
          user: activeUser,
          previewBlob: savePreviewBlob,
          singlePreviewBlob,
          authorUsername,
          authorAvatarUrl,
          ogBlob: isPublic ? generatedCards?.ogBlob ?? null : null,
          xBlob: isPublic ? generatedCards?.xBlob ?? null : null,
        });
        setSaveOpen(false);
        setShareState({ design: record, initialCards: generatedCards });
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
    [notify, profile, savePreviewBlob, user],
  );

  const handleSaveModalSignIn = useCallback(async () => {
    if (!firebaseReady) {
      notify('Sign in is coming soon — designs save right in your browser.');
      return;
    }
    const nextUser = await signInPopupOnly();
    if (nextUser) notify('Signed in. You can now save to your account.');
  }, [firebaseReady, notify, signInPopupOnly]);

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
            // Layers missing from the saved design are cleared so the opened design matches exactly.
            nextSections[id] = {
              asset: loaded.assets[id] ?? null,
              transform: loaded.transforms[id] ?? { ...DEFAULT_IMAGE_TRANSFORM },
            };
          }
          return {
            ...prev,
            modelId: loaded.modelId,
            viewMode: loaded.viewMode,
            tile: loaded.tile,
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
        setProfileDesigns((prev) => prev.filter((item) => item.id !== design.id));
        notify('Deleted');
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Delete failed');
      }
    },
    [notify, user],
  );

  const handleOpenProfile = useCallback(async () => {
    setOpenPanel(null);
    setGalleryOpen(false);
    setProfileOpen(true);
    setProfileDesignsLoading(true);
    try {
      const list = await fetchUserDesigns(user?.uid ?? null);
      setProfileDesigns(list);
    } catch {
      notify('Could not load saved patterns');
    } finally {
      setProfileDesignsLoading(false);
    }
  }, [notify, user?.uid]);

  const handleToggleDesignVisibility = useCallback(
    async (design: DesignRecord, nextPublic: boolean) => {
      try {
        await updateDesignVisibility(design, nextPublic, user);
        setProfileDesigns((prev) =>
          prev.map((item) => (item.id === design.id ? { ...item, isPublic: nextPublic } : item)),
        );
        setGalleryItems((prev) =>
          prev.map((item) => (item.id === design.id ? { ...item, isPublic: nextPublic } : item)),
        );
        notify(nextPublic ? 'Now public' : 'Now private');
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Could not update visibility');
      }
    },
    [notify, user],
  );

  // Auto-open a shared design link (`?design=<id>`).
  const loadedQueryDesignRef = useRef(false);
  useEffect(() => {
    if (loadedQueryDesignRef.current || typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const sharedId = params.get('design');
    if (!sharedId) return;
    loadedQueryDesignRef.current = true;
    void fetchPublicDesignById(sharedId).then((design) => {
      if (!design) {
        notify('Shared design is private or unavailable');
        return;
      }
      void handleLoadDesign(design);
    });
  }, [handleLoadDesign, notify]);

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

      if (saveOpen || galleryOpen || docsOpen) return;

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
    docsOpen,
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
            <polygon points="12,2 21.5,8.9 17.9,20.1 6.1,20.1 2.5,8.9" fill="#1B9488" />
            <polygon points="12,2 12,12 2.5,8.9" fill="#6E5CC0" />
            <polygon points="12,2 21.5,8.9 12,12" fill="#E0A22E" />
            <polygon points="12,12 21.5,8.9 17.9,20.1" fill="#D34754" />
          </svg>
          <span className="text-xs font-semibold tracking-wide text-white">
            {POLYGON_MODELS[state.modelId].label}
          </span>
          <span className="h-3.5 w-px bg-white/15" aria-hidden="true" />
          <div role="radiogroup" aria-label="Polygon dissection model" className="flex items-center gap-0.5">
            {MODEL_IDS.map((id) => {
              const meta = POLYGON_MODELS[id];
              const selected = state.modelId === id;
              const isBusy = loadingModel === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  disabled={loadingModel !== null}
                  aria-label={`${meta.label} (${meta.sides} sides, ${meta.rotationLabel})`}
                  title={`${meta.label} · ${meta.rotationLabel}`}
                  onClick={() => void handleChangeModel(id)}
                  className={`flex h-6 min-w-6 items-center justify-center rounded-full px-1.5 text-[11px] font-medium tabular-nums transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400 disabled:opacity-60 ${
                    selected
                      ? 'bg-teal-400 text-zinc-950'
                      : 'text-zinc-300 hover:bg-white/15 hover:text-white'
                  }`}
                >
                  {isBusy ? (
                    <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                  ) : (
                    meta.shortLabel
                  )}
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={() => {
              setOpenPanel(null);
              setDocsOpen(true);
            }}
            aria-label="Open guide and features"
            title="Info & Docs"
            className="flex h-7 w-7 items-center justify-center rounded-full border border-white/15 bg-white/5 text-zinc-300 transition hover:border-white/30 hover:bg-white/15 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400"
          >
            <Info className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </header>

      {/* Top-right account pill */}
      <div className="fixed right-4 top-4 z-20 sm:right-5 sm:top-5">
        <AuthMenu onOpenProfile={() => void handleOpenProfile()} onNotify={notify} />
      </div>

      {/* Large Undo (left) & Redo (right) buttons visible in both views */}
      <UndoRedoControls
        canUndo={history.past.length > 0}
        canRedo={history.future.length > 0}
        onUndo={handleUndo}
        onRedo={handleRedo}
      />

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
            modelId={state.modelId}
            tile={state.tile}
            onStartGesture={recordHistoryPoint}
            onChangeTile={handleUpdateTile}
          />
        )}

        {openPanel === 'export' && (
          <ExportMenu
            tiled={state.viewMode === 'tile'}
            settings={exportSettings}
            exporting={exporting}
            progress={exportProgress}
            onChangeSettings={setExportSettings}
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
          modelId={state.modelId}
          viewMode={state.viewMode}
          activeSection={state.activeSection}
          filledSections={filledSections}
          showGuides={state.showGuides}
          tileLayout={state.tile.layout}
          openPanel={openPanel}
          uploadFlashKey={uploadFlashKey}
          onSelectSection={handleSelectSection}
          onRemoveSectionImage={(id) => {
            handleRemoveImage(id);
            notify(`${FUNDAMENTAL_DOMAINS[id].label} cleared`);
          }}
          onUploadClick={() => fileInputRef.current?.click()}
          onToggleAdjust={() => setOpenPanel((p) => (p === 'adjust' ? null : 'adjust'))}
          onToggleGuides={() => setState((prev) => ({ ...prev, showGuides: !prev.showGuides }))}
          onEnterTileView={handleEnterTileView}
          onExitTileView={handleExitTileView}
          onChangeTileLayout={handleChangeTileLayout}
          onOpenSave={() => void handleOpenSave()}
          onOpenGallery={handleOpenGallery}
          onToggleExport={() => setOpenPanel((p) => (p === 'export' ? null : 'export'))}
          onOpenDocs={() => {
            setOpenPanel(null);
            setDocsOpen(true);
          }}
        />
      </div>

      {docsOpen && <StudioDocsModal onClose={() => setDocsOpen(false)} />}

      {saveOpen && (
        <SaveModal
          previewUrl={savePreviewUrl}
          cloudActive={firebaseReady}
          signedIn={Boolean(user)}
          saving={saving}
          onClose={() => setSaveOpen(false)}
          onSave={(title, isPublic) => void handleConfirmSave(title, isPublic)}
          onSignIn={() => void handleSaveModalSignIn()}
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
          onShare={(design) => setShareState({ design, initialCards: null })}
          onDelete={(design) => void handleDeleteDesign(design)}
          onClose={() => setGalleryOpen(false)}
        />
      )}

      {profileOpen && user && profile && (
        <ProfileModal
          user={user}
          profile={profile}
          designs={profileDesigns}
          designsLoading={profileDesignsLoading}
          onProfileChange={setProfile}
          onOpenDesign={(design) => void handleLoadDesign(design)}
          onShareDesign={(design) => setShareState({ design, initialCards: null })}
          onDeleteDesign={(design) => void handleDeleteDesign(design)}
          onToggleDesignVisibility={(design, nextPublic) =>
            void handleToggleDesignVisibility(design, nextPublic)
          }
          onReauthenticate={reauthenticate}
          onAccountDeleted={() => {
            setProfileOpen(false);
            setProfile(null);
            setProfileDesigns([]);
            setGalleryItems([]);
            notify('Account and all saved content deleted.');
          }}
          onNotify={notify}
          onClose={() => setProfileOpen(false)}
        />
      )}

      {shareState && (
        <ShareModal
          design={shareState.design}
          initialCards={shareState.initialCards}
          onNotify={notify}
          onClose={() => setShareState(null)}
        />
      )}

      {needsUsername && user && (
        <ProfileSetupModal
          user={user}
          onComplete={(created) => {
            setProfile(created);
            notify(`Welcome, @${created.username}`);
          }}
          onSignOut={() => void signOut()}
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
