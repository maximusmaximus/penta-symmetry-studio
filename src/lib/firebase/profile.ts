import { deleteUser, type User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  runTransaction,
  serverTimestamp,
  updateDoc,
  where,
  type Timestamp,
} from 'firebase/firestore';
import { deleteObject, getDownloadURL, listAll, ref, uploadBytes } from 'firebase/storage';
import { getFirebaseDb, getFirebaseStorage, isFirebaseConfigured } from './config';
import { resolveDesignStorageFolder } from './designFields';

export interface UserProfile {
  uid: string;
  /** Chosen display username (immutable once set). Never sourced from Google displayName/email. */
  username: string;
  usernameLower: string;
  isPublic: boolean;
  avatarUrl: string | null;
  avatarPath: string | null;
  createdAt: number;
  updatedAt: number;
}

const USERNAME_PATTERN = /^[A-Za-z0-9_]{3,20}$/;

const RESERVED_USERNAMES = new Set([
  'admin',
  'administrator',
  'api',
  'anonymous',
  'delete',
  'help',
  'mod',
  'moderator',
  'null',
  'official',
  'penta',
  'root',
  'studio',
  'support',
  'system',
  'undefined',
]);

export function sanitizeUsernameInput(raw: string): string {
  return raw.trim().replace(/^@+/, '');
}

export function validateUsername(
  raw: string,
): { ok: true; username: string; usernameLower: string } | { ok: false; error: string } {
  const clean = sanitizeUsernameInput(raw);
  if (clean.length < 3) {
    return { ok: false, error: 'Username must be at least 3 characters.' };
  }
  if (clean.length > 20) {
    return { ok: false, error: 'Username must be 20 characters or fewer.' };
  }
  if (!USERNAME_PATTERN.test(clean)) {
    return { ok: false, error: 'Use only letters, numbers, and underscores.' };
  }
  const lower = clean.toLowerCase();
  if (RESERVED_USERNAMES.has(lower)) {
    return { ok: false, error: 'That username is reserved. Pick another one.' };
  }
  return { ok: true, username: clean, usernameLower: lower };
}

function toTimestampMs(raw: unknown): number {
  if (typeof raw === 'number') return raw;
  if (raw && typeof (raw as Timestamp).toMillis === 'function') {
    return (raw as Timestamp).toMillis();
  }
  return Date.now();
}

function isObjectNotFound(err: unknown): boolean {
  return (err as { code?: unknown } | null)?.code === 'storage/object-not-found';
}

export async function getUserProfile(uid: string): Promise<UserProfile | null> {
  const db = getFirebaseDb();
  if (!isFirebaseConfigured() || !db || !uid) return null;
  const snap = await getDoc(doc(db, 'users', uid));
  if (!snap.exists()) return null;
  const data = snap.data();
  const username = typeof data.username === 'string' ? data.username : '';
  if (!username) return null;
  return {
    uid,
    username,
    usernameLower:
      typeof data.usernameLower === 'string' ? data.usernameLower : username.toLowerCase(),
    isPublic: data.isPublic !== false,
    avatarUrl: typeof data.avatarUrl === 'string' && data.avatarUrl ? data.avatarUrl : null,
    avatarPath: typeof data.avatarPath === 'string' && data.avatarPath ? data.avatarPath : null,
    createdAt: toTimestampMs(data.createdAt),
    updatedAt: toTimestampMs(data.updatedAt),
  };
}

export async function isUsernameAvailable(raw: string): Promise<boolean> {
  const check = validateUsername(raw);
  if (!check.ok) return false;
  const db = getFirebaseDb();
  if (!isFirebaseConfigured() || !db) return true;
  const snap = await getDoc(doc(db, 'usernames', check.usernameLower));
  return !snap.exists();
}

export async function claimPermanentUsername(
  user: User,
  rawUsername: string,
  isPublic: boolean,
): Promise<UserProfile> {
  const check = validateUsername(rawUsername);
  if (!check.ok) throw new Error(check.error);

  const db = getFirebaseDb();
  if (!isFirebaseConfigured() || !db) {
    throw new Error('Account profiles are not available right now.');
  }

  const userRef = doc(db, 'users', user.uid);
  const handleRef = doc(db, 'usernames', check.usernameLower);

  await runTransaction(db, async (tx) => {
    const existingUser = await tx.get(userRef);
    if (existingUser.exists()) {
      throw new Error('Your username is already permanently set and cannot be changed.');
    }
    const existingHandle = await tx.get(handleRef);
    if (existingHandle.exists()) {
      throw new Error('That username is already taken. Try another one.');
    }
    tx.set(handleRef, {
      uid: user.uid,
      createdAt: serverTimestamp(),
    });
    tx.set(userRef, {
      uid: user.uid,
      username: check.username,
      usernameLower: check.usernameLower,
      isPublic,
      avatarUrl: null,
      avatarPath: null,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  });

  const now = Date.now();
  return {
    uid: user.uid,
    username: check.username,
    usernameLower: check.usernameLower,
    isPublic,
    avatarUrl: null,
    avatarPath: null,
    createdAt: now,
    updatedAt: now,
  };
}

export async function updateProfileVisibility(uid: string, isPublic: boolean): Promise<void> {
  const db = getFirebaseDb();
  if (!isFirebaseConfigured() || !db) {
    throw new Error('Account profiles are not available right now.');
  }
  await updateDoc(doc(db, 'users', uid), {
    isPublic,
    updatedAt: serverTimestamp(),
  });
}

/**
 * Center-crops any uploaded image into a crisp square JPEG (<= 256x256 px) for profile avatars.
 */
export async function cropAvatarSquareBlob(file: Blob, size = 256): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  try {
    const side = Math.min(bitmap.width, bitmap.height);
    const sx = Math.floor((bitmap.width - side) / 2);
    const sy = Math.floor((bitmap.height - side) / 2);

    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Could not process image.');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bitmap, sx, sy, side, side, 0, 0, size, size);

    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (blob) => (blob ? resolve(blob) : reject(new Error('Could not encode profile image.'))),
        'image/jpeg',
        0.86,
      );
    });
  } finally {
    bitmap.close();
  }
}

export async function uploadProfileAvatar(
  uid: string,
  file: Blob,
): Promise<{ avatarUrl: string; avatarPath: string }> {
  const db = getFirebaseDb();
  const storage = getFirebaseStorage();
  if (!isFirebaseConfigured() || !db || !storage) {
    throw new Error('Profile uploads are not available right now.');
  }

  const avatarBlob = await cropAvatarSquareBlob(file, 256);
  const avatarPath = `avatars/${uid}/avatar.jpg`;
  const avatarRef = ref(storage, avatarPath);
  await uploadBytes(avatarRef, avatarBlob, { contentType: 'image/jpeg' });
  const rawUrl = await getDownloadURL(avatarRef);
  // Append a cache-buster query param so replacing the avatar refreshes immediately everywhere.
  const avatarUrl = `${rawUrl}${rawUrl.includes('?') ? '&' : '?'}v=${Date.now()}`;

  await updateDoc(doc(db, 'users', uid), {
    avatarUrl,
    avatarPath,
    updatedAt: serverTimestamp(),
  });

  return { avatarUrl, avatarPath };
}

export async function removeProfileAvatar(uid: string, avatarPath: string | null): Promise<void> {
  const db = getFirebaseDb();
  const storage = getFirebaseStorage();
  if (!isFirebaseConfigured() || !db || !storage) {
    throw new Error('Profile updates are not available right now.');
  }

  const targetPath = avatarPath || `avatars/${uid}/avatar.jpg`;
  try {
    await deleteObject(ref(storage, targetPath));
  } catch (err) {
    if (!isObjectNotFound(err)) throw err;
  }

  await updateDoc(doc(db, 'users', uid), {
    avatarUrl: null,
    avatarPath: null,
    updatedAt: serverTimestamp(),
  });
}

async function deleteFolderRecursive(folderPath: string): Promise<void> {
  const storage = getFirebaseStorage();
  if (!storage) return;
  const listed = await listAll(ref(storage, folderPath));
  await Promise.all(
    listed.items.map(async (item) => {
      try {
        await deleteObject(item);
      } catch (err) {
        if (!isObjectNotFound(err)) throw err;
      }
    }),
  );
  for (const prefix of listed.prefixes) {
    await deleteFolderRecursive(prefix.fullPath);
  }
}

/**
 * Checks whether the current session sign-in is fresh enough (< 4 minutes) to delete the
 * account without hitting `auth/requires-recent-login` halfway through cleanup.
 */
export function needsRecentLoginForDelete(user: User): boolean {
  const lastSignIn = user.metadata?.lastSignInTime;
  if (!lastSignIn) return true;
  const ageMs = Date.now() - Date.parse(lastSignIn);
  return !Number.isFinite(ageMs) || ageMs > 4 * 60 * 1000;
}

/**
 * Permanently deletes every saved design (files + docs), profile avatar, username reservation,
 * user profile record, and finally the authenticated account itself.
 */
export async function deleteEntireAccount(user: User, profile: UserProfile | null): Promise<void> {
  const db = getFirebaseDb();
  const storage = getFirebaseStorage();
  if (!isFirebaseConfigured() || !db || !storage) {
    throw new Error('Account deletion is not available right now.');
  }

  // 1. Delete all designs owned by this user in batches (files first, then docs).
  for (let round = 0; round < 20; round++) {
    const q = query(collection(db, 'designs'), where('authorId', '==', user.uid), limit(50));
    const snap = await getDocs(q);
    if (snap.empty) break;

    for (const d of snap.docs) {
      const data = d.data();
      const folder = resolveDesignStorageFolder(
        {
          storagePath: typeof data.storagePath === 'string' ? data.storagePath : undefined,
          previewUrl: typeof data.previewUrl === 'string' ? data.previewUrl : '',
          authorId: typeof data.authorId === 'string' ? data.authorId : user.uid,
        },
        user.uid,
      );
      if (folder) {
        try {
          await deleteFolderRecursive(folder);
        } catch {
          // Continue removing remaining data cleanly.
        }
      }
      await deleteDoc(doc(db, 'designs', d.id));
    }
  }

  // 2. Delete uploaded avatar files (best-effort).
  try {
    await deleteFolderRecursive(`avatars/${user.uid}`);
  } catch {
    // No avatar folder or already removed.
  }

  // 3. Release permanent username reservation and delete profile document.
  if (profile?.usernameLower) {
    try {
      await deleteDoc(doc(db, 'usernames', profile.usernameLower));
    } catch {
      // Handle may already have been released.
    }
  }
  try {
    await deleteDoc(doc(db, 'users', user.uid));
  } catch {
    // Profile doc may not have been created yet.
  }

  // 4. Delete the auth account itself.
  await deleteUser(user);
}
