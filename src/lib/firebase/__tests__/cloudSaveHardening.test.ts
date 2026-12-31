import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  designFolderFromPreviewUrl,
  isOwnedDesignFolder,
  resolveDesignStorageFolder,
} from '../designFields';
import {
  POPUP_BLOCKED_MESSAGE,
  SIGN_IN_FAILED_MESSAGE,
  friendlyAuthErrorMessage,
  isCancelledSignIn,
  isPopupUnavailable,
} from '../authErrors';
import { DEFAULT_TILE_SETTINGS } from '@/lib/engine/types';

vi.mock('firebase/auth', () => ({
  GoogleAuthProvider: class {
    setCustomParameters() {}
  },
  deleteUser: vi.fn(),
  getRedirectResult: vi.fn(),
  onAuthStateChanged: vi.fn(),
  reauthenticateWithPopup: vi.fn(),
  signInWithPopup: vi.fn(),
  signInWithRedirect: vi.fn(),
  signOut: vi.fn(),
}));
vi.mock('firebase/firestore', () => ({
  addDoc: vi.fn(),
  collection: vi.fn(),
  deleteDoc: vi.fn(),
  doc: vi.fn(),
  getDoc: vi.fn(),
  getDocs: vi.fn(),
  limit: vi.fn(),
  orderBy: vi.fn(),
  query: vi.fn(),
  serverTimestamp: vi.fn(),
  updateDoc: vi.fn(),
  where: vi.fn(),
}));
vi.mock('firebase/storage', () => ({
  deleteObject: vi.fn(),
  getDownloadURL: vi.fn(),
  listAll: vi.fn(),
  ref: vi.fn((_storage: unknown, path: string) => ({ path })),
  uploadBytes: vi.fn(),
}));
vi.mock('../config', () => ({
  getFirebaseAuth: vi.fn(() => ({})),
  getFirebaseDb: vi.fn(() => ({})),
  getFirebaseStorage: vi.fn(() => ({})),
  isFirebaseConfigured: vi.fn(() => true),
}));

const BANNED = /firebase|indexeddb|NEXT_PUBLIC/i;

describe('friendly auth errors', () => {
  it('ignores user-cancelled sign-ins', () => {
    for (const code of ['auth/popup-closed-by-user', 'auth/user-cancelled', 'auth/cancelled-popup-request']) {
      expect(isCancelledSignIn({ code })).toBe(true);
      expect(friendlyAuthErrorMessage({ code })).toBeNull();
    }
  });

  it('maps known codes to plain messages', () => {
    expect(friendlyAuthErrorMessage({ code: 'auth/popup-blocked' })).toBe(POPUP_BLOCKED_MESSAGE);
    expect(friendlyAuthErrorMessage({ code: 'auth/unauthorized-domain' })).toMatch(/web address/);
    expect(friendlyAuthErrorMessage({ code: 'auth/operation-not-allowed' })).toMatch(/isn't turned on/);
    expect(friendlyAuthErrorMessage({ code: 'auth/network-request-failed' })).toMatch(/connection/);
    expect(isPopupUnavailable({ code: 'auth/popup-blocked' })).toBe(true);
    expect(isPopupUnavailable({ code: 'auth/network-request-failed' })).toBe(false);
  });

  it('falls back to a generic message and never returns raw provider strings', () => {
    const raw = { code: 'auth/internal-error', message: 'Firebase: Error (auth/internal-error).' };
    expect(friendlyAuthErrorMessage(raw)).toBe(SIGN_IN_FAILED_MESSAGE);
    expect(friendlyAuthErrorMessage(new Error('Firebase: boom'))).toBe(SIGN_IN_FAILED_MESSAGE);
    for (const code of [
      'auth/popup-blocked',
      'auth/unauthorized-domain',
      'auth/operation-not-allowed',
      'auth/network-request-failed',
      'auth/internal-error',
    ]) {
      expect(friendlyAuthErrorMessage({ code })).not.toMatch(BANNED);
    }
  });
});

describe('popup-only sign-in', () => {
  it('never falls back to redirect when the popup is blocked', async () => {
    const auth = await import('firebase/auth');
    vi.mocked(auth.signInWithPopup).mockRejectedValue({ code: 'auth/popup-blocked' });
    vi.mocked(auth.signInWithRedirect).mockClear();
    const { signInWithGooglePopupOnly, signInWithGoogle } = await import('../auth');
    await expect(signInWithGooglePopupOnly()).rejects.toMatchObject({ code: 'auth/popup-blocked' });
    expect(auth.signInWithRedirect).not.toHaveBeenCalled();

    // Header sign-in keeps the redirect fallback.
    await signInWithGoogle();
    expect(auth.signInWithRedirect).toHaveBeenCalledTimes(1);
  });
});

describe('design storage folder resolution', () => {
  const url =
    'https://firebasestorage.googleapis.com/v0/b/bucket/o/designs%2Fuser1%2F1700-abc%2Fpreview.jpg?alt=media&token=t';

  it('parses the folder from an encoded download URL', () => {
    expect(designFolderFromPreviewUrl(url)).toBe('designs/user1/1700-abc');
    expect(designFolderFromPreviewUrl('data:image/jpeg;base64,AAAA')).toBeNull();
  });

  it('validates ownership and shape', () => {
    expect(isOwnedDesignFolder('designs/user1/1700-abc', ['user1'])).toBe(true);
    expect(isOwnedDesignFolder('designs/other/1700-abc', ['user1'])).toBe(false);
    expect(isOwnedDesignFolder('designs/user1/..', ['user1'])).toBe(false);
    expect(isOwnedDesignFolder('designs/user1', ['user1'])).toBe(false);
    expect(isOwnedDesignFolder('designs/user1/a/b', ['user1'])).toBe(false);
  });

  it('prefers stored storagePath and falls back to previewUrl for older docs', () => {
    expect(
      resolveDesignStorageFolder(
        { storagePath: 'designs/user1/stored', previewUrl: url, authorId: 'user1' },
        'user1',
      ),
    ).toBe('designs/user1/stored');
    expect(resolveDesignStorageFolder({ previewUrl: url, authorId: 'user1' }, 'user1')).toBe(
      'designs/user1/1700-abc',
    );
    expect(
      resolveDesignStorageFolder(
        { storagePath: 'designs/evil/x', previewUrl: url, authorId: 'user1' },
        'user1',
      ),
    ).toBe('designs/user1/1700-abc');
    expect(
      resolveDesignStorageFolder({ previewUrl: 'data:image/jpeg;base64,AA', authorId: 'user1' }, 'user1'),
    ).toBeNull();
  });
});

describe('deleteDesign', () => {
  const baseDesign = {
    id: 'doc1',
    title: 'T',
    authorId: 'user1',
    authorName: 'A',
    previewUrl:
      'https://firebasestorage.googleapis.com/v0/b/bucket/o/designs%2Fuser1%2Fold%2Fpreview.jpg?alt=media',
    isPublic: true,
    createdAt: 0,
    backgroundColor: '#000',
    modelId: 'pentagon' as const,
    viewMode: 'compose' as const,
    tile: { ...DEFAULT_TILE_SETTINGS },
    sectionConfigs: {},
    storageMode: 'cloud' as const,
  };
  const user = { uid: 'user1' } as unknown as import('firebase/auth').User;

  async function setup() {
    const storage = await import('firebase/storage');
    const firestore = await import('firebase/firestore');
    vi.mocked(storage.listAll).mockReset();
    vi.mocked(storage.deleteObject).mockReset();
    vi.mocked(firestore.deleteDoc).mockReset();
    return { storage, firestore, gallery: await import('../gallery') };
  }

  it('uses storagePath, recurses into subfolders, ignores missing objects, then deletes the doc', async () => {
    const { storage, firestore, gallery } = await setup();
    const order: string[] = [];
    vi.mocked(storage.listAll).mockImplementation(async (r) => {
      const path = (r as unknown as { path: string }).path;
      if (path === 'designs/user1/key1') {
        return {
          items: [{ path: path + '/preview.jpg' }, { path: path + '/purple.jpg' }],
          prefixes: [{ path: path + '/nested' }],
        } as never;
      }
      return { items: [{ path: path + '/extra.jpg' }], prefixes: [] } as never;
    });
    vi.mocked(storage.deleteObject).mockImplementation(async (r) => {
      const path = (r as unknown as { path: string }).path;
      order.push('file:' + path);
      if (path.endsWith('purple.jpg')) throw { code: 'storage/object-not-found' };
    });
    vi.mocked(firestore.deleteDoc).mockImplementation(async () => {
      order.push('doc');
    });

    await gallery.deleteDesign({ ...baseDesign, storagePath: 'designs/user1/key1' }, user);

    expect(order).toEqual([
      'file:designs/user1/key1/preview.jpg',
      'file:designs/user1/key1/purple.jpg',
      'file:designs/user1/key1/nested/extra.jpg',
      'doc',
    ]);
  });

  it('falls back to previewUrl for older docs without storagePath', async () => {
    const { storage, firestore, gallery } = await setup();
    vi.mocked(storage.listAll).mockResolvedValue({ items: [], prefixes: [] } as never);
    await gallery.deleteDesign(baseDesign, user);
    expect((vi.mocked(storage.listAll).mock.calls[0][0] as unknown as { path: string }).path).toBe(
      'designs/user1/old',
    );
    expect(firestore.deleteDoc).toHaveBeenCalledTimes(1);
  });

  it('keeps the doc and reports a friendly error when file cleanup fails', async () => {
    const { storage, firestore, gallery } = await setup();
    vi.mocked(storage.listAll).mockRejectedValue(new Error('storage/unauthorized'));
    await expect(gallery.deleteDesign(baseDesign, user)).rejects.toThrow(
      gallery.DELETE_FILES_FAILED_MESSAGE,
    );
    expect(firestore.deleteDoc).not.toHaveBeenCalled();
  });

  it('aborts when no owned folder can be determined', async () => {
    const { storage, firestore, gallery } = await setup();
    await expect(gallery.deleteDesign({ ...baseDesign, previewUrl: '' }, user)).rejects.toThrow(
      gallery.DELETE_FILES_FAILED_MESSAGE,
    );
    expect(storage.listAll).not.toHaveBeenCalled();
    expect(firestore.deleteDoc).not.toHaveBeenCalled();
  });

  it('rejects non-owners', async () => {
    const { gallery } = await setup();
    await expect(
      gallery.deleteDesign(baseDesign, { uid: 'someone' } as unknown as import('firebase/auth').User),
    ).rejects.toThrow('Only the owner can delete this design.');
  });
});

describe('local fallback storage quota', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('throws a clear error instead of silently dropping the save', async () => {
    const store = new Map<string, string>();
    vi.stubGlobal('window', {
      indexedDB: {
        open() {
          throw new Error('unavailable');
        },
      },
      localStorage: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: () => {
          throw new Error('QuotaExceededError');
        },
      },
    });
    const { saveLocalDesign, LOCAL_STORAGE_FULL_MESSAGE } = await import('../localStore');
    await expect(
      saveLocalDesign({
        id: 'local-1',
        title: 'T',
        authorId: 'local-user',
        authorName: 'Local Browser',
        isPublic: false,
        createdAt: 0,
        backgroundColor: '#000',
        previewDataUrl: 'data:,',
        sectionConfigs: {},
      }),
    ).rejects.toThrow(LOCAL_STORAGE_FULL_MESSAGE);
    expect(LOCAL_STORAGE_FULL_MESSAGE).not.toMatch(BANNED);
  });
});

describe('saved design fields on load', () => {
  it('defaults and sanitizes modelId, viewMode and tile for older or invalid docs', async () => {
    const { loadDesignIntoStudio } = await import('../gallery');
    const base = {
      id: 'd',
      title: 'T',
      authorId: 'local-user',
      authorName: 'L',
      previewUrl: '',
      isPublic: false,
      createdAt: 0,
      backgroundColor: '#123456',
      sectionConfigs: {},
      storageMode: 'local' as const,
    };
    const loaded = await loadDesignIntoStudio({
      ...base,
      modelId: 'dodecagon' as never,
      viewMode: 'weird' as never,
      tile: { scale: 99, rotationDeg: 'x' } as never,
    });
    expect(loaded.modelId).toBe('pentagon');
    expect(loaded.viewMode).toBe('compose');
    expect(loaded.tile.scale).toBe(1);
    expect(loaded.tile.rotationDeg).toBe(DEFAULT_TILE_SETTINGS.rotationDeg);
  });
});
