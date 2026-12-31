import type { User } from 'firebase/auth';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  where,
  type Timestamp,
} from 'firebase/firestore';
import { deleteObject, getDownloadURL, listAll, ref, uploadBytes } from 'firebase/storage';
import {
  blobToDataUrl,
  compressBlobForCloud,
  createDemoArtSet,
  disposeSectionAsset,
  loadImageFromBlob,
} from '@/lib/engine/imageLoader';
import { renderPreviewBlob } from '@/lib/engine/highResRenderer';
import {
  createInitialStudioState,
  DEFAULT_IMAGE_TRANSFORM,
  DEFAULT_TILE_SETTINGS,
  normalizeTileSettings,
  type ImageTransform,
  type SectionAsset,
  type StudioState,
  type TileSettings,
  type ViewMode,
} from '@/lib/engine/types';
import { SECTION_IDS, type PolygonModelId, type SectionId } from '@/lib/geometry/constants';
import { isPolygonModelId, loadDissectionModel } from '@/lib/geometry/models';
import { getFirebaseDb, getFirebaseStorage, isFirebaseConfigured } from './config';
import {
  deleteLocalDesign,
  listLocalDesigns,
  saveLocalDesign,
  type StoredLocalDesign,
} from './localStore';

export interface DesignSectionMetadata {
  transform: ImageTransform;
  fileName: string;
  imageUrl?: string;
}

export interface DesignRecord {
  id: string;
  title: string;
  authorId: string;
  authorName: string;
  authorPhotoURL?: string | null;
  previewUrl: string;
  isPublic: boolean;
  createdAt: number;
  backgroundColor: string;
  modelId: PolygonModelId;
  viewMode: ViewMode;
  tile: TileSettings;
  sectionConfigs: Partial<Record<SectionId, DesignSectionMetadata>>;
  storageMode: 'cloud' | 'local' | 'demo';
  demoSeed?: number;
}

const DEMO_META: readonly { id: string; title: string; author: string; seed: number; bg: string }[] = [
  { id: 'demo-obsidian', title: 'Obsidian Lotus', author: 'Studio Preset', seed: 1, bg: '#0a0b0e' },
  { id: 'demo-solstice', title: 'Solstice Crown', author: 'Studio Preset', seed: 2, bg: '#18181b' },
  { id: 'demo-vermilion', title: 'Vermilion Prism', author: 'Studio Preset', seed: 3, bg: '#0a0b0e' },
  { id: 'demo-ivory', title: 'Ivory Star', author: 'Studio Preset', seed: 4, bg: '#f5f0e8' },
];

let cachedDemoGallery: DesignRecord[] | null = null;

async function buildDemoGallery(): Promise<DesignRecord[]> {
  if (cachedDemoGallery) return cachedDemoGallery;
  const results: DesignRecord[] = [];
  for (let i = 0; i < DEMO_META.length; i++) {
    const meta = DEMO_META[i];
    const art = await createDemoArtSet(meta.seed);
    const state = createInitialStudioState();
    state.backgroundColor = meta.bg;
    state.showGuides = false;
    for (const id of SECTION_IDS) {
      state.sections[id].asset = art[id];
    }
    try {
      const previewBlob = await renderPreviewBlob(state, 512);
      const previewUrl = await blobToDataUrl(previewBlob);
      results.push({
        id: meta.id,
        title: meta.title,
        authorId: 'studio',
        authorName: meta.author,
        previewUrl,
        isPublic: true,
        createdAt: Date.now() - (i + 1) * 86_400_000,
        backgroundColor: meta.bg,
        modelId: 'pentagon',
        viewMode: 'compose',
        tile: { ...DEFAULT_TILE_SETTINGS },
        sectionConfigs: {},
        storageMode: 'demo',
        demoSeed: meta.seed,
      });
    } finally {
      for (const id of SECTION_IDS) {
        disposeSectionAsset(art[id]);
      }
    }
  }
  cachedDemoGallery = results;
  return results;
}

function mapLocalToRecord(item: StoredLocalDesign): DesignRecord {
  const sectionConfigs: Partial<Record<SectionId, DesignSectionMetadata>> = {};
  for (const id of SECTION_IDS) {
    const cfg = item.sectionConfigs[id];
    if (cfg) {
      sectionConfigs[id] = {
        transform: cfg.transform,
        fileName: cfg.fileName,
        imageUrl: cfg.imageDataUrl,
      };
    }
  }
  return {
    id: item.id,
    title: item.title,
    authorId: item.authorId,
    authorName: item.authorName,
    previewUrl: item.previewDataUrl,
    isPublic: item.isPublic,
    createdAt: item.createdAt,
    backgroundColor: item.backgroundColor,
    modelId: isPolygonModelId(item.modelId) ? item.modelId : 'pentagon',
    viewMode: item.viewMode === 'tile' ? 'tile' : 'compose',
    tile: normalizeTileSettings(item.tile),
    sectionConfigs,
    storageMode: 'local',
  };
}

function toTimestampMs(raw: unknown): number {
  if (typeof raw === 'number') return raw;
  if (raw && typeof (raw as Timestamp).toMillis === 'function') {
    return (raw as Timestamp).toMillis();
  }
  return Date.now();
}

export async function saveDesign(params: {
  state: StudioState;
  title: string;
  isPublic: boolean;
  user: User | null;
  previewBlob: Blob;
}): Promise<DesignRecord> {
  const cleanTitle = params.title.trim().slice(0, 80) || 'Untitled Pattern';
  const db = getFirebaseDb();
  const storage = getFirebaseStorage();

  if (isFirebaseConfigured() && db && storage && params.user) {
    const userId = params.user.uid;
    const designKey = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    const previewRef = ref(storage, `designs/${userId}/${designKey}/preview.jpg`);
    await uploadBytes(previewRef, params.previewBlob, { contentType: 'image/jpeg' });
    const previewUrl = await getDownloadURL(previewRef);

    const sectionConfigs: Partial<Record<SectionId, DesignSectionMetadata>> = {};
    for (const id of SECTION_IDS) {
      const sec = params.state.sections[id];
      if (sec.asset?.sourceBlob) {
        const compressed = await compressBlobForCloud(sec.asset.sourceBlob, 1024, 0.85);
        const secRef = ref(storage, `designs/${userId}/${designKey}/${id}.jpg`);
        await uploadBytes(secRef, compressed, { contentType: 'image/jpeg' });
        const imageUrl = await getDownloadURL(secRef);
        sectionConfigs[id] = {
          transform: sec.transform,
          fileName: sec.asset.fileName,
          imageUrl,
        };
      }
    }

    const tileSnapshot = { ...params.state.tile };
    const docRef = await addDoc(collection(db, 'designs'), {
      title: cleanTitle,
      authorId: userId,
      authorName: params.user.displayName || 'Creator',
      authorPhotoURL: params.user.photoURL || null,
      previewUrl,
      isPublic: params.isPublic,
      backgroundColor: params.state.backgroundColor,
      modelId: params.state.modelId,
      viewMode: params.state.viewMode,
      tile: tileSnapshot,
      sectionConfigs,
      storagePath: `designs/${userId}/${designKey}`,
      createdAt: serverTimestamp(),
    });

    return {
      id: docRef.id,
      title: cleanTitle,
      authorId: userId,
      authorName: params.user.displayName || 'Creator',
      authorPhotoURL: params.user.photoURL || null,
      previewUrl,
      isPublic: params.isPublic,
      createdAt: Date.now(),
      backgroundColor: params.state.backgroundColor,
      modelId: params.state.modelId,
      viewMode: params.state.viewMode,
      tile: tileSnapshot,
      sectionConfigs,
      storageMode: 'cloud',
    };
  }

  // Local browser fallback (works seamlessly when Firebase keys are unset or user isn't signed in).
  const id = `local-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const previewDataUrl = await blobToDataUrl(params.previewBlob);
  const localSections: StoredLocalDesign['sectionConfigs'] = {};

  for (const sectionId of SECTION_IDS) {
    const sec = params.state.sections[sectionId];
    if (sec.asset?.sourceBlob) {
      const compressed = await compressBlobForCloud(sec.asset.sourceBlob, 768, 0.82);
      const imageDataUrl = await blobToDataUrl(compressed);
      localSections[sectionId] = {
        transform: { ...sec.transform },
        fileName: sec.asset.fileName,
        imageDataUrl,
      };
    }
  }

  const stored: StoredLocalDesign = {
    id,
    title: cleanTitle,
    authorId: 'local-user',
    authorName: 'Local Browser',
    isPublic: params.isPublic,
    createdAt: Date.now(),
    backgroundColor: params.state.backgroundColor,
    modelId: params.state.modelId,
    viewMode: params.state.viewMode,
    tile: { ...params.state.tile },
    previewDataUrl,
    sectionConfigs: localSections,
  };

  await saveLocalDesign(stored);
  return mapLocalToRecord(stored);
}

export async function fetchPublicGallery(): Promise<DesignRecord[]> {
  const db = getFirebaseDb();
  if (isFirebaseConfigured() && db) {
    try {
      const q = query(
        collection(db, 'designs'),
        where('isPublic', '==', true),
        orderBy('createdAt', 'desc'),
        limit(24),
      );
      const snap = await getDocs(q);
      const cloudItems = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          title: String(data.title ?? 'Untitled'),
          authorId: String(data.authorId ?? ''),
          authorName: String(data.authorName ?? 'Creator'),
          authorPhotoURL: (data.authorPhotoURL as string | null) ?? null,
          previewUrl: String(data.previewUrl ?? ''),
          isPublic: Boolean(data.isPublic),
          createdAt: toTimestampMs(data.createdAt),
          backgroundColor: String(data.backgroundColor ?? '#0a0b0e'),
          modelId: isPolygonModelId(data.modelId) ? data.modelId : ('pentagon' as PolygonModelId),
          viewMode: data.viewMode === 'tile' ? ('tile' as ViewMode) : ('compose' as ViewMode),
          tile: normalizeTileSettings(data.tile),
          sectionConfigs: (data.sectionConfigs as Partial<Record<SectionId, DesignSectionMetadata>>) ?? {},
          storageMode: 'cloud' as const,
        };
      });
      if (cloudItems.length > 0) return cloudItems;
    } catch {
      // Fall through to starter gallery if Firestore rules/index are still warming up.
    }
  }

  const localItems = (await listLocalDesigns()).filter((d) => d.isPublic).map(mapLocalToRecord);
  const demos = await buildDemoGallery();
  return [...localItems, ...demos];
}

export async function fetchUserDesigns(userId: string | null): Promise<DesignRecord[]> {
  const db = getFirebaseDb();
  if (isFirebaseConfigured() && db && userId) {
    try {
      const q = query(
        collection(db, 'designs'),
        where('authorId', '==', userId),
        orderBy('createdAt', 'desc'),
        limit(24),
      );
      const snap = await getDocs(q);
      return snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          title: String(data.title ?? 'Untitled'),
          authorId: String(data.authorId ?? userId),
          authorName: String(data.authorName ?? 'Creator'),
          authorPhotoURL: (data.authorPhotoURL as string | null) ?? null,
          previewUrl: String(data.previewUrl ?? ''),
          isPublic: Boolean(data.isPublic),
          createdAt: toTimestampMs(data.createdAt),
          backgroundColor: String(data.backgroundColor ?? '#0a0b0e'),
          modelId: isPolygonModelId(data.modelId) ? data.modelId : ('pentagon' as PolygonModelId),
          viewMode: data.viewMode === 'tile' ? ('tile' as ViewMode) : ('compose' as ViewMode),
          tile: normalizeTileSettings(data.tile),
          sectionConfigs: (data.sectionConfigs as Partial<Record<SectionId, DesignSectionMetadata>>) ?? {},
          storageMode: 'cloud' as const,
        };
      });
    } catch {
      return [];
    }
  }

  return (await listLocalDesigns()).map(mapLocalToRecord);
}

export async function deleteDesign(design: DesignRecord, user: User | null): Promise<void> {
  if (design.storageMode === 'local') {
    await deleteLocalDesign(design.id);
    return;
  }
  if (design.storageMode !== 'cloud') return;
  if (!user || user.uid !== design.authorId) {
    throw new Error('Only the owner can delete this design.');
  }

  const db = getFirebaseDb();
  const storage = getFirebaseStorage();
  if (!db || !storage) return;

  await deleteDoc(doc(db, 'designs', design.id));

  // Best-effort cleanup of stored files inside the user's folder.
  try {
    const match = design.previewUrl.match(/designs%2F([^%]+)%2F([^%]+)%2F/);
    if (match) {
      const folderRef = ref(storage, `designs/${match[1]}/${match[2]}`);
      const listed = await listAll(folderRef);
      await Promise.all(listed.items.map((item) => deleteObject(item)));
    }
  } catch {
    // Non-fatal if files were already removed.
  }
}

export async function loadDesignIntoStudio(
  design: DesignRecord,
): Promise<{
  backgroundColor: string;
  modelId: PolygonModelId;
  viewMode: ViewMode;
  tile: TileSettings;
  assets: Partial<Record<SectionId, SectionAsset>>;
  transforms: Partial<Record<SectionId, ImageTransform>>;
}> {
  const modelId: PolygonModelId = isPolygonModelId(design.modelId) ? design.modelId : 'pentagon';
  if (modelId !== 'pentagon') {
    await loadDissectionModel(modelId);
  }
  const viewMode: ViewMode = design.viewMode === 'tile' ? 'tile' : 'compose';
  const tile = normalizeTileSettings(design.tile);

  if (design.storageMode === 'demo' && design.demoSeed !== undefined) {
    const assets = await createDemoArtSet(design.demoSeed);
    const transforms: Partial<Record<SectionId, ImageTransform>> = {};
    for (const id of SECTION_IDS) {
      transforms[id] = { ...DEFAULT_IMAGE_TRANSFORM };
    }
    return { backgroundColor: design.backgroundColor, modelId, viewMode, tile, assets, transforms };
  }

  const assets: Partial<Record<SectionId, SectionAsset>> = {};
  const transforms: Partial<Record<SectionId, ImageTransform>> = {};

  for (const id of SECTION_IDS) {
    const cfg = design.sectionConfigs[id];
    if (!cfg) continue;
    transforms[id] = cfg.transform ?? { ...DEFAULT_IMAGE_TRANSFORM };
    if (cfg.imageUrl) {
      try {
        const res = await fetch(cfg.imageUrl);
        if (res.ok) {
          const blob = await res.blob();
          assets[id] = await loadImageFromBlob(blob, cfg.fileName || `${id}.jpg`);
        }
      } catch {
        // Skip unreadable image asset without failing the whole load.
      }
    }
  }

  return {
    backgroundColor: design.backgroundColor,
    modelId,
    viewMode,
    tile,
    assets,
    transforms,
  };
}
