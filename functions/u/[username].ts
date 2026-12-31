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
  name?: string;
  fields?: Record<string, FirestoreField>;
}

interface QueryRow {
  document?: FirestoreDoc;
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

function renderNotFound(origin: string): Response {
  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>Profile unavailable | Penta Symmetry Studio</title>
</head>
<body style="margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#0a0b0e;color:#f4f4f5;font-family:system-ui,-apple-system,Segoe UI,sans-serif;padding:24px;box-sizing:border-box;">
  <main style="text-align:center;max-width:420px;background:rgba(24,24,27,0.85);border:1px solid rgba(255,255,255,0.12);border-radius:24px;padding:28px;">
    <h1 style="margin:0 0 8px;font-size:20px;">Profile unavailable</h1>
    <p style="margin:0 0 20px;font-size:13px;color:#a1a1aa;">This profile is private or does not exist.</p>
    <a href="${escapeHtml(`${origin}/`)}" style="display:inline-block;padding:10px 20px;border-radius:999px;background:#fff;color:#09090b;text-decoration:none;font-size:13px;font-weight:600;">Open Studio</a>
  </main>
</body>
</html>`;
  return new Response(html, {
    status: 404,
    headers: { 'content-type': 'text/html; charset=utf-8' },
  });
}

export async function onRequestGet(context: PagesFunctionContext): Promise<Response> {
  const raw = context.params.username;
  const handleInput = (Array.isArray(raw) ? raw[0] ?? '' : raw ?? '').trim().replace(/^@+/, '').toLowerCase();
  const url = new URL(context.request.url);
  const origin = url.origin;

  if (!/^[a-z0-9_]{3,20}$/.test(handleInput)) {
    return renderNotFound(origin);
  }

  const projectId = context.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || 'penta-symmetry-studio';
  const baseApi = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/(default)/documents`;

  // 1. Resolve handle -> uid via public username reservation record.
  let uid = '';
  try {
    const hRes = await fetch(`${baseApi}/usernames/${encodeURIComponent(handleInput)}`);
    if (!hRes.ok) return renderNotFound(origin);
    const hDoc = (await hRes.json()) as FirestoreDoc;
    uid = hDoc.fields?.uid?.stringValue || '';
  } catch {
    return renderNotFound(origin);
  }
  if (!uid) return renderNotFound(origin);

  // 2. Fetch profile and enforce Public visibility strictly.
  let profileDoc: FirestoreDoc | null = null;
  try {
    const pRes = await fetch(`${baseApi}/users/${encodeURIComponent(uid)}`);
    if (!pRes.ok) return renderNotFound(origin);
    profileDoc = (await pRes.json()) as FirestoreDoc;
  } catch {
    return renderNotFound(origin);
  }
  const pFields = profileDoc?.fields;
  if (!pFields || pFields.isPublic?.booleanValue !== true) {
    return renderNotFound(origin);
  }

  const username = (pFields.username?.stringValue || handleInput).slice(0, 20);
  const avatarUrl = safeHttpsUrl(pFields.avatarUrl?.stringValue || '');

  // 3. Query public designs owned by this user.
  let designs: { id: string; title: string; previewUrl: string; ogCardUrl: string }[] = [];
  try {
    const qRes = await fetch(`${baseApi}:runQuery`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        structuredQuery: {
          from: [{ collectionId: 'designs' }],
          where: {
            compositeFilter: {
              op: 'AND',
              filters: [
                {
                  fieldFilter: {
                    field: { fieldPath: 'authorId' },
                    op: 'EQUAL',
                    value: { stringValue: uid },
                  },
                },
                {
                  fieldFilter: {
                    field: { fieldPath: 'isPublic' },
                    op: 'EQUAL',
                    value: { booleanValue: true },
                  },
                },
              ],
            },
          },
          orderBy: [{ field: { fieldPath: 'createdAt' }, direction: 'DESCENDING' }],
          limit: 24,
        },
      }),
    });
    if (qRes.ok) {
      const rows = (await qRes.json()) as QueryRow[];
      designs = rows
        .map((row) => {
          const doc = row.document;
          const id = doc?.name?.split('/').pop() || '';
          const f = doc?.fields;
          if (!id || !f) return null;
          const previewUrl = safeHttpsUrl(f.previewUrl?.stringValue || '');
          const ogCardUrl = safeHttpsUrl(f.ogCardUrl?.stringValue || '');
          return {
            id,
            title: (f.title?.stringValue || 'Untitled Pattern').slice(0, 80),
            previewUrl,
            ogCardUrl,
          };
        })
        .filter((d): d is NonNullable<typeof d> => d !== null && Boolean(d.previewUrl));
    }
  } catch {
    designs = [];
  }

  const canonical = `${origin}/u/${encodeURIComponent(handleInput)}`;
  const ogImg = designs[0]?.ogCardUrl || avatarUrl || designs[0]?.previewUrl || '';
  const desc = `${designs.length} public symmetry pattern${designs.length === 1 ? '' : 's'} by @${username} in Penta Symmetry Studio.`;

  const avatarMarkup = avatarUrl
    ? `<img src="${escapeHtml(avatarUrl)}" alt="@${escapeHtml(username)}" style="width:72px;height:72px;border-radius:999px;object-fit:cover;border:1px solid rgba(255,255,255,0.2);" />`
    : `<div style="width:72px;height:72px;border-radius:999px;background:#18181b;border:1px solid rgba(255,255,255,0.2);display:flex;align-items:center;justify-content:center;font-size:28px;font-weight:700;color:#5ee6d2;">${escapeHtml(username[0]?.toUpperCase() || 'U')}</div>`;

  const gridMarkup =
    designs.length === 0
      ? `<p style="color:#71717a;font-size:14px;">No public patterns yet.</p>`
      : `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:14px;">${designs
          .map(
            (d) =>
              `<a href="${escapeHtml(`${origin}/s/${encodeURIComponent(d.id)}`)}" style="text-decoration:none;color:inherit;background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.1);border-radius:18px;overflow:hidden;display:block;"><img src="${escapeHtml(d.previewUrl)}" alt="${escapeHtml(d.title)}" style="width:100%;aspect-ratio:1/1;object-fit:cover;display:block;" /><div style="padding:10px 12px;font-size:13px;font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(d.title)}</div></a>`,
          )
          .join('')}</div>`;

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>@${escapeHtml(username)} | Penta Symmetry Studio</title>
  <meta name="description" content="${escapeHtml(desc)}" />
  <meta property="og:type" content="profile" />
  <meta property="og:site_name" content="Penta Symmetry Studio" />
  <meta property="og:url" content="${escapeHtml(canonical)}" />
  <meta property="og:title" content="@${escapeHtml(username)} | Penta Symmetry Studio" />
  <meta property="og:description" content="${escapeHtml(desc)}" />
  ${ogImg ? `<meta property="og:image" content="${escapeHtml(ogImg)}" />` : ''}
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="@${escapeHtml(username)} | Penta Symmetry Studio" />
  <meta name="twitter:description" content="${escapeHtml(desc)}" />
  ${ogImg ? `<meta name="twitter:image" content="${escapeHtml(ogImg)}" />` : ''}
</head>
<body style="margin:0;min-height:100vh;background:#0a0b0e;color:#f4f4f5;font-family:system-ui,-apple-system,Segoe UI,sans-serif;padding:28px 18px;box-sizing:border-box;">
  <main style="max-width:860px;margin:0 auto;">
    <header style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:16px;margin-bottom:28px;padding-bottom:20px;border-bottom:1px solid rgba(255,255,255,0.1);">
      <div style="display:flex;align-items:center;gap:16px;">
        ${avatarMarkup}
        <div>
          <h1 style="margin:0;font-size:24px;">@${escapeHtml(username)}</h1>
          <p style="margin:4px 0 0;font-size:13px;color:#a1a1aa;">${escapeHtml(desc)}</p>
        </div>
      </div>
      <a href="${escapeHtml(`${origin}/`)}" style="padding:10px 18px;border-radius:999px;background:#fff;color:#09090b;text-decoration:none;font-size:13px;font-weight:600;">Open Studio</a>
    </header>
    ${gridMarkup}
  </main>
</body>
</html>`;

  return new Response(html, {
    status: 200,
    headers: {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'public, max-age=180',
    },
  });
}
