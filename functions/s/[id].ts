interface PagesFunctionContext {
  request: Request;
  params: Record<string, string | string[] | undefined>;
  env: Record<string, string | undefined>;
}

interface FirestoreField {
  stringValue?: string;
  booleanValue?: boolean;
}

interface FirestoreDoc {
  fields?: Record<string, FirestoreField>;
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function safeHttpsUrl(raw: string): string {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:' ? parsed.toString() : '';
  } catch {
    return '';
  }
}

function modelLabel(id: string): string {
  if (id === 'heptagon') return 'Heptagon (7-gon)';
  if (id === 'nonagon') return 'Nonagon (9-gon)';
  return 'Pentagon (5-gon)';
}

function renderShareHtml(params: {
  title: string;
  description: string;
  canonicalUrl: string;
  studioUrl: string;
  ogImage: string;
  xImage: string;
  authorLabel: string;
  badge: string;
  found: boolean;
}): string {
  const t = escapeHtml(params.title);
  const d = escapeHtml(params.description);
  const c = escapeHtml(params.canonicalUrl);
  const s = escapeHtml(params.studioUrl);
  const og = escapeHtml(params.ogImage);
  const xi = escapeHtml(params.xImage);
  const a = escapeHtml(params.authorLabel);
  const b = escapeHtml(params.badge);

  const imageMeta = og
    ? `
  <meta property="og:image" content="${og}" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />`
    : '';
  const xImageMeta = xi
    ? `
  <meta name="twitter:image" content="${xi}" />`
    : '';
  const previewBlock = params.found && (og || xi)
    ? `<img src="${og || xi}" alt="${t}" style="width:100%;height:auto;border-radius:18px;border:1px solid rgba(255,255,255,0.14);display:block;margin-bottom:20px;" />`
    : '';

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${t} | Penta Symmetry Studio</title>
  <meta name="description" content="${d}" />
  <meta property="og:type" content="website" />
  <meta property="og:site_name" content="Penta Symmetry Studio" />
  <meta property="og:url" content="${c}" />
  <meta property="og:title" content="${t}" />
  <meta property="og:description" content="${d}" />${imageMeta}
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${t}" />
  <meta name="twitter:description" content="${d}" />${xImageMeta}
</head>
<body style="margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#0a0b0e;color:#f4f4f5;font-family:system-ui,-apple-system,Segoe UI,sans-serif;padding:24px;box-sizing:border-box;">
  <main style="width:100%;max-width:680px;background:rgba(24,24,27,0.85);border:1px solid rgba(255,255,255,0.12);border-radius:28px;padding:24px;box-shadow:0 24px 80px rgba(0,0,0,0.6);">
    ${previewBlock}
    <h1 style="margin:0 0 6px;font-size:24px;line-height:1.25;">${t}</h1>
    <p style="margin:0 0 18px;font-size:14px;color:#a1a1aa;">${a ? `${a} &middot; ` : ''}${b}</p>
    <a href="${s}" style="display:inline-flex;align-items:center;justify-content:center;padding:12px 22px;border-radius:999px;background:#ffffff;color:#09090b;text-decoration:none;font-size:14px;font-weight:600;">Open in Studio</a>
  </main>
</body>
</html>`;
}

export async function onRequestGet(context: PagesFunctionContext): Promise<Response> {
  const rawId = context.params.id;
  const designId = Array.isArray(rawId) ? rawId[0] ?? '' : rawId ?? '';
  const url = new URL(context.request.url);
  const origin = url.origin;
  const cleanId = designId.trim();

  const fallbackStudioUrl = `${origin}/`;
  const canonicalUrl = `${origin}/s/${encodeURIComponent(cleanId)}`;

  if (!cleanId || !/^[A-Za-z0-9_-]{3,128}$/.test(cleanId)) {
    return new Response(
      renderShareHtml({
        title: 'Penta Symmetry Studio',
        description: 'Design congruent pentagonal, heptagonal, and nonagonal symmetry art.',
        canonicalUrl: fallbackStudioUrl,
        studioUrl: fallbackStudioUrl,
        ogImage: '',
        xImage: '',
        authorLabel: '',
        badge: 'Interactive symmetry design studio',
        found: false,
      }),
      { status: 404, headers: { 'content-type': 'text/html; charset=utf-8' } },
    );
  }

  const projectId = context.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || 'penta-symmetry-studio';
  const docUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/(default)/documents/designs/${encodeURIComponent(cleanId)}`;

  let doc: FirestoreDoc | null = null;
  try {
    const res = await fetch(docUrl);
    if (res.ok) {
      doc = (await res.json()) as FirestoreDoc;
    }
  } catch {
    doc = null;
  }

  const fields = doc?.fields;
  const isPublic = fields?.isPublic?.booleanValue === true;
  if (!fields || !isPublic) {
    return new Response(
      renderShareHtml({
        title: 'Design unavailable',
        description: 'This design is private or has been removed.',
        canonicalUrl,
        studioUrl: fallbackStudioUrl,
        ogImage: '',
        xImage: '',
        authorLabel: '',
        badge: 'Private or removed',
        found: false,
      }),
      { status: 404, headers: { 'content-type': 'text/html; charset=utf-8' } },
    );
  }

  const title = (fields.title?.stringValue || 'Untitled Pattern').slice(0, 80);
  const authorRaw = (fields.authorName?.stringValue || 'Creator').replace(/^@+/, '').slice(0, 32);
  const modelId = fields.modelId?.stringValue || 'pentagon';
  const tiled = fields.viewMode?.stringValue === 'tile';
  const preview = safeHttpsUrl(fields.previewUrl?.stringValue || '');
  const ogCard = safeHttpsUrl(fields.ogCardUrl?.stringValue || '') || preview;
  const xCard = safeHttpsUrl(fields.xCardUrl?.stringValue || '') || ogCard;
  const badge = `${modelLabel(modelId)}${tiled ? ' · Tiled' : ''}`;
  const description = `Created by @${authorRaw} in Penta Symmetry Studio (${badge}). Open and remix the symmetry pattern.`;

  return new Response(
    renderShareHtml({
      title,
      description,
      canonicalUrl,
      studioUrl: `${origin}/?design=${encodeURIComponent(cleanId)}`,
      ogImage: ogCard,
      xImage: xCard,
      authorLabel: `@${authorRaw}`,
      badge,
      found: true,
    }),
    {
      status: 200,
      headers: {
        'content-type': 'text/html; charset=utf-8',
        'cache-control': 'public, max-age=300',
      },
    },
  );
}
