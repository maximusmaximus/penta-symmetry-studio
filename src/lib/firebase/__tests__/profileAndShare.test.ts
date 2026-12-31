import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildShareUrls } from '@/lib/export/shareCards';
import { onRequestGet } from '../../../../functions/s/[id]';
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
      'https://maximusmaximus.github.io',
      '/penta-symmetry-studio',
    );
    expect(cloud.ogShareUrl).toBe('https://penta-symmetry-studio.pages.dev/s/abc123');
    expect(cloud.directUrl).toBe(
      'https://maximusmaximus.github.io/penta-symmetry-studio/?design=abc123',
    );

    const local = buildShareUrls('local-1', 'local', 'https://penta-symmetry-studio.pages.dev', '');
    expect(local.ogShareUrl).toBe('https://penta-symmetry-studio.pages.dev/?design=local-1');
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
