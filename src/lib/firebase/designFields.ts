const PATH_SEGMENT = /^[A-Za-z0-9._-]+$/;

/** True when `path` is exactly `designs/<owner>/<designKey>` for one of the given owner ids. */
export function isOwnedDesignFolder(path: unknown, ownerIds: readonly string[]): path is string {
  if (typeof path !== 'string') return false;
  const parts = path.split('/');
  if (parts.length !== 3 || parts[0] !== 'designs') return false;
  const [, owner, key] = parts;
  if (!PATH_SEGMENT.test(owner) || !PATH_SEGMENT.test(key)) return false;
  if (owner === '.' || owner === '..' || key === '.' || key === '..') return false;
  return ownerIds.filter(Boolean).includes(owner);
}

/** Extracts `designs/<owner>/<designKey>` from a stored download URL, or null. */
export function designFolderFromPreviewUrl(url: unknown): string | null {
  if (typeof url !== 'string' || !url) return null;
  const encoded = url.match(/designs%2F([^%/?#]+)%2F([^%/?#]+)%2F/i);
  if (encoded) return `designs/${encoded[1]}/${encoded[2]}`;
  let decoded = url;
  try {
    decoded = decodeURIComponent(url);
  } catch {
    // Keep the original string if it isn't valid percent-encoding.
  }
  const plain = decoded.match(/(?:^|\/)designs\/([^/?#]+)\/([^/?#]+)\//);
  if (plain) return `designs/${plain[1]}/${plain[2]}`;
  return null;
}

/**
 * Picks the storage folder to clean up for a design: the stored storagePath when valid,
 * otherwise the folder parsed from previewUrl (older docs). Only folders owned by the
 * current user / design author are accepted.
 */
export function resolveDesignStorageFolder(
  design: { storagePath?: string; previewUrl: string; authorId: string },
  currentUid: string,
): string | null {
  const owners = [currentUid, design.authorId];
  if (isOwnedDesignFolder(design.storagePath, owners)) return design.storagePath;
  const fromUrl = designFolderFromPreviewUrl(design.previewUrl);
  if (isOwnedDesignFolder(fromUrl, owners)) return fromUrl;
  return null;
}
