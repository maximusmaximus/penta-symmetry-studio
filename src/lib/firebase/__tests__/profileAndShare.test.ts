import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildProfileUrl, buildShareUrls } from '@/lib/export/shareCards';
import { onRequestGet } from '../../../../functions/s/[id]';
import { onRequestGet as onProfileRequestGet } from '../../../../functions/u/[username]';
import { validateUsername } from '../profile';

describe('permanent username validation', () => {
  it('accepts valid handles and strips leading @ and whitespace', () => {
    expect(validateUsername('  @Hex_Artist_99  ')).toEqual({
      ok: true,
      username: 'Hex_Artist_99',
      usernameLower: 'hex_artist_99',
    });
  });

  it('rejects too-short, too-long, illegal characters, and reserved handles', () => {
    expect(validateUsername('ab').ok).toBe(false);
    expect(validateUsername('a'.repeat(21)).ok).toBe(false);
    expect(validateUsername('bad-name!').ok).toBe(false);
    expect(validateUsername('admin').ok).toBe(false);
    expect(validateUsername('Penta').ok).toBe(false);
  });
});

describe('share link builder', () => {
  it('uses pages.dev /s/<id> edge card links for cloud saves and ?design= locally', () => {
    const cloud = buildShareUrls(
      'abc123',
      'cloud',
      'https://penta-symmetry-studio.pages.dev',
      '',
    );
    expect(cloud.ogShareUrl).toBe('https://penta-symmetry-studio.pages.dev/s/abc123');
    expect(cloud.directUrl).toBe(
      'https://penta-symmetry-studio.pages.dev/?design=abc123',
    );

    const subpath = buildShareUrls('abc123', 'cloud', 'https://example.com', '/studio');
    expect(subpath.ogShareUrl).toBe('https://penta-symmetry-studio.pages.dev/s/abc123');
    expect(subpath.directUrl).toBe('https://example.com/studio/?design=abc123');

    const local = buildShareUrls('local-1', 'local', 'https://penta-symmetry-studio.pages.dev', '');
    expect(local.ogShareUrl).toBe('https://penta-symmetry-studio.pages.dev/?design=local-1');

    expect(buildProfileUrl('Hex_Artist')).toBe('https://penta-symmetry-studio.pages.dev/u/hex_artist');
  });
});

describe('Cloudflare Pages /u/[username] public profile endpoint', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders public profile with avatar and public designs', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes('/usernames/hex_artist')) {
          return { ok: true, json: async () => ({ fields: { uid: { stringValue: 'uid-1' } } }) };
        }
        if (url.includes('/users/uid-1')) {
          return {
            ok: true,
            json: async () => ({
              fields: {
                username: { stringValue: 'Hex_Artist' },
                isPublic: { booleanValue: true },
                avatarUrl: { stringValue: 'https://example.com/avatar.jpg' },
              },
            }),
          };
        }
        return {
          ok: true,
          json: async () => [
            {
              document: {
                name: 'projects/p/databases/(default)/documents/designs/d1',
                fields: {
                  title: { stringValue: 'Lotus Core' },
                  previewUrl: { stringValue: 'https://example.com/d1.jpg' },
                },
              },
            },
          ],
        };
      }),
    );

    const res = await onProfileRequestGet({
      request: new Request('https://penta-symmetry-studio.pages.dev/u/hex_artist'),
      params: { username: 'hex_artist' },
      env: { NEXT_PUBLIC_FIREBASE_PROJECT_ID: 'penta-symmetry-studio' },
    });
    expect(res.status).toBe(200);
    const html = await res.text();
    expect(html).toContain('@Hex_Artist');
    expect(html).toContain('https://example.com/avatar.jpg');
    expect(html).toContain('Lotus Core');
  });

  it('returns 404 for private profiles without leaking details', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes('/usernames/secret_user')) {
          return { ok: true, json: async () => ({ fields: { uid: { stringValue: 'uid-2' } } }) };
        }
        return {
          ok: true,
          json: async () => ({
            fields: {
              username: { stringValue: 'Secret_User' },
              isPublic: { booleanValue: false },
              avatarUrl: { stringValue: 'https://example.com/secret-avatar.jpg' },
            },
          }),
        };
      }),
    );

    const res = await onProfileRequestGet({
      request: new Request('https://penta-symmetry-studio.pages.dev/u/secret_user'),
      params: { username: 'secret_user' },
      env: { NEXT_PUBLIC_FIREBASE_PROJECT_ID: 'penta-symmetry-studio' },
    });
    expect(res.status).toBe(404);
    const html = await res.text();
    expect(html).not.toContain('Secret_User');
    expect(html).not.toContain('secret-avatar.jpg');
  });
});

describe('Cloudflare Pages /s/[id] OG & X.com card endpoint', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('serves escaped OG (1200x630) and X.com card meta tags for public designs', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        json: async () => ({
          fields: {
            title: { stringValue: 'Lotus "Gold" <Star>' },
            authorName: { stringValue: 'sym_maker' },
            modelId: { stringValue: 'heptagon' },
            viewMode: { stringValue: 'tile' },
            isPublic: { booleanValue: true },
            previewUrl: { stringValue: 'https://example.com/preview.jpg' },
            ogCardUrl: { stringValue: 'https://example.com/og.jpg' },
            xCardUrl: { stringValue: 'https://example.com/x-card.jpg' },
          },
        }),
      })),
    );

    const res = await onRequestGet({
      request: new Request('https://penta-symmetry-studio.pages.dev/s/abc123'),
      params: { id: 'abc123' },
      env: { NEXT_PUBLIC_FIREBASE_PROJECT_ID: 'penta-symmetry-studio' },
    });

    expect(res.status).toBe(200);
    const html = await res.text();
    expect(html).toContain('property="og:image" content="https://example.com/og.jpg"');
    expect(html).toContain('property="og:image:width" content="1200"');
    expect(html).toContain('property="og:image:height" content="630"');
    expect(html).toContain('name="twitter:card" content="summary_large_image"');
    expect(html).toContain('name="twitter:image" content="https://example.com/x-card.jpg"');
    expect(html).toContain('Lotus &quot;Gold&quot; &lt;Star&gt;');
    expect(html).toContain('@sym_maker');
    expect(html).toContain('/?design=abc123');
  });

  it('returns 404 without leaking private design details', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        json: async () => ({
          fields: {
            title: { stringValue: 'Secret Draft' },
            authorName: { stringValue: 'private_user' },
            isPublic: { booleanValue: false },
            previewUrl: { stringValue: 'https://example.com/secret.jpg' },
          },
        }),
      })),
    );

    const res = await onRequestGet({
      request: new Request('https://penta-symmetry-studio.pages.dev/s/priv123'),
      params: { id: 'priv123' },
      env: { NEXT_PUBLIC_FIREBASE_PROJECT_ID: 'penta-symmetry-studio' },
    });

    expect(res.status).toBe(404);
    const html = await res.text();
    expect(html).not.toContain('Secret Draft');
    expect(html).not.toContain('private_user');
    expect(html).not.toContain('secret.jpg');
  });
});
