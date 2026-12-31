# Penta Symmetry Studio

Full-viewport design studio for creating 4-part congruent polygon symmetry patterns (`5`, `7`, and `9`-gon). Upload an image into any region and watch rotational symmetry, reflections, and seamless tiling render in real time.

Default print export is locked to **11 × 11 inches at 350 DPI** (`3850 × 3850 px`, `792 × 792 pt` PDF page).

## Live Sites

| Host | URL | Notes |
|------|-----|-------|
| **Cloudflare Pages** (Primary) | [penta-symmetry-studio.pages.dev](https://penta-symmetry-studio.pages.dev/) | Edge OG/X.com share cards (`/s/<id>`), public profiles (`/u/<username>`), COOP popup headers |
| **GitHub Pages** (Mirror) | [maximusmaximus.github.io/penta-symmetry-studio](https://maximusmaximus.github.io/penta-symmetry-studio/) | Full static studio, sign-in, gallery, exports, subpath-safe models & icons |

> Public profile links (`/u/<username>`) and social share links (`/s/<id>`) route through Cloudflare Pages from both deployments so previews and cards always work.

## Contents

- [Features](#features)
- [Architecture](#architecture)
- [Geometry & Symmetry](#geometry--symmetry)
- [Export Specs & Limitations](#export-specs--limitations)
- [Local Development](#local-development)
- [Firebase Setup](#firebase-setup)
- [Deployment & CI/CD](#deployment--cicd)
- [Keyboard Shortcuts](#keyboard-shortcuts)
- [Privacy, Attribution & License](#privacy-attribution--license)

---

## Features

### 1. Geometry & Composition
- **Exact 4-part congruent models (`5 | 7 | 9`)**: Derived from [`dtq1997/polygon-dissection`](https://github.com/dtq1997/polygon-dissection) (`Apache-2.0`) — inline **Pentagon** (`4π/5 = 144°`, 28 components + 2 holes per layer), plus lazy-loaded **Heptagon** (`6π/7 ≈ 154.3°`, `public/models/heptagon.json`) and **Nonagon** (`8π/9 = 160°`, `public/models/nonagon.json`).
- **One-tap layer workflow**: Selecting a layer highlights it and flashes **Upload**; drag and drop directly onto any polygon region; filled swatches show a top-left **X** badge to clear.
- **Direct manipulation & history**: Drag to pan, scroll/pinch to zoom, `Shift + scroll` or two-finger twist to rotate, double-click sliders to reset, and use large left/right **Undo / Redo** controls across both views.

### 2. Repeating Tiling & Alignment
- Toggle between **Single** and **Tile** (`✓` or `Enter`) anytime.
- **4 repeat modes**: **Interlock**, **Upright**, **Mirror**, and **Turn** (`4π/5`, `6π/7`, or `8π/9` rotation).
- **Golden-ratio snaps**: **Flush**, **Golden**, **Drop**, **Overlap**, and **Airy**.
- **Precision sliders**: Scale (`15%–100%`), linked or independent **Gap X / Gap Y** (`-50%` overlap to `+50%` spacing), alternate **Row Shift / Col Shift** (`-50%` to `+50%`), and lattice **Rotate** (`-180°–180°`).
- Saved designs persist the active model (`5`/`7`/`9`), `Single`/`Tile` mode, and full tiling alignment settings.

### 3. Profiles, Privacy & Sharing
- **Permanent `@username` accounts**: First-time Google sign-in prompts for a unique 3–20 character username (with an explicit warning that it cannot be changed), optional avatar upload, and initial **Public / Private** setting. Your Google name, email, and Google photo are never shown publicly.
- **Profile modal & public pages**: Change your avatar or **pick any saved single non-tiled pattern as your icon**, toggle **Public / Private**, copy your public profile link (`/u/<username>`), manage/delete saved designs, or permanently delete your account (with re-auth and full data removal).
- **Share view & social cards**: Every saved design includes a copyable link plus downloadable **`1200×630` OG** and **`1600×900` X.com** cards. Public designs also get server-rendered meta tags at `/s/<id>` on Cloudflare Pages.
- **Zero-config fallback**: When cloud variables are omitted, the app runs seamlessly with browser-local storage and starter presets.

### 4. Client-Side Print Exports
- **Orientations & sizes**: **Square / Portrait / Landscape**, presets (`11×11"`, `8×10"`, `11×14"`, `16×20"`, `18×24"`), **Custom W×H"** (`1–48 in`), and **150 / 300 / 350 DPI**.
- **Formats**: **PDF** (`pdf-lib`), **JPG** (JFIF `APP0` DPI stamped), **PNG** (`pHYs` DPI chunk), **PSD** (layered via `ag-psd`), and **SVG** (Illustrator-native vectors with `<clipPath>` and `<pattern>` repeats).

### 5. Minimal UI & Built-In Guide
- Icon-first floating dock with bundled [`Xero Emoji`](https://github.com/maximusmaximus/xeroemoji) SVGs (`public/xero-emoji/`, subpath-safe for GitHub Pages and Cloudflare Pages).
- Built-in **Info (`i`)** modal covering controls, tiling, Terms & Conditions, data collection/removal, research credits, and source/live site links.
- Click outside any popover or modal to dismiss; full keyboard & ARIA support.

---

## Architecture

| Layer | Technology | Role |
|-------|------------|------|
| Framework | Next.js 15 (App Router) + TypeScript | Static export (`output: 'export'`) into `out/` |
| Styling | Tailwind CSS v4 | Minimal dark glass floating chrome |
| Rendering | HTML Canvas + `Path2D` + `OffscreenCanvas` | Crisp DPR preview (`≤ 3×`), memory-safe high-res export |
| Exports | `pdf-lib`, `ag-psd`, native SVG, pure-TS PNG `pHYs` | 100% client-side generation |
| Auth & Data | Firebase (Auth + Firestore + Storage) | Google Sign-In, profiles, cloud gallery & avatars |
| Edge Routes | Cloudflare Pages Functions (`functions/`) | `/s/<id>` OG/X.com meta pages & `/u/<username>` profiles |
| Hosting & CI | Cloudflare Pages + GitHub Pages + Actions | Automated checks, PR previews, dual production deploys |

---

## Geometry & Symmetry

Exact coordinates come from **[`dtq1997/polygon-dissection`](https://github.com/dtq1997/polygon-dissection)** (`Apache-2.0`). In the default pentagon (`src/lib/geometry/pentagonData.ts`), `Q(τ)` coordinates (`τ = (√5 − 1) / 2`) form 28 dissolved components + 2 holes per part (`25.00%` area each). Horizontal reflection swaps `Purple ↔ Gold` and `Red ↔ Teal`; `4π/5` (`144°`) rotations map `Red → Purple` (CW) and `Teal → Gold` (CCW).

| Key | Layer | Color | Relationship |
|-----|-------|-------|--------------|
| `1` | Purple | `#6E5CC0` | `4π/5` CW rotation of Red (`25.00%`) |
| `2` | Gold | `#E0A22E` | Mirror of Purple / `4π/5` CCW of Teal (`25.00%`) |
| `3` | Red | `#D34754` | Exact `Q(τ)` prototype (`25.00%`) |
| `4` | Teal | `#1B9488` | Mirror of Red (`25.00%`) |

See [`src/lib/geometry/domains.ts`](src/lib/geometry/domains.ts), [`src/lib/geometry/models.ts`](src/lib/geometry/models.ts), and [`src/lib/geometry/symmetry.ts`](src/lib/geometry/symmetry.ts).

---

## Export Specs & Limitations

- **Default math**: `11 in × 350 DPI = 3850 px` | `11 in × 72 pt/in = 792 pt`.
- **Memory safety**: High-res exports render offscreen, yield between layers, release buffers immediately, and step down automatically (`3850 → 2750 → 2200 px`) on constrained devices.
- **Browser PSD limitations (`ag-psd`)**: Outputs clipped raster layers (no live vector masks or smart objects); devices reporting `navigator.deviceMemory <= 4` start at `2750 px` (~250 DPI). Use **SVG** for infinitely editable vector paths.

---

## Local Development

```bash
npm install
cp .env.example .env.local   # Optional: leave blank for local browser storage mode
npm run dev
```

| Script | Purpose |
|--------|---------|
| `npm run dev` | Start local Next.js dev server |
| `npm run typecheck` | Run strict TypeScript check (`tsc --noEmit`) |
| `npm run lint` | Run ESLint (`eslint .`) |
| `npm test` | Run Vitest unit tests (geometry, tiling, exports, profiles, edge routes) |
| `npm run build` | Build static export into `out/` (root base path for Cloudflare Pages) |
| `NEXT_PUBLIC_BASE_PATH=/penta-symmetry-studio npm run build` | Build subpath export matching GitHub Pages |
| `npm run cf:deploy` | Deploy `out/` manually with Wrangler |

---

## Firebase Setup

All client-side variables are documented in [`.env.example`](.env.example):

```env
NEXT_PUBLIC_FIREBASE_API_KEY=
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=
NEXT_PUBLIC_FIREBASE_PROJECT_ID=
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=
NEXT_PUBLIC_FIREBASE_APP_ID=
```

1. Create a Firebase project and register a Web App to obtain the 6 config keys above.
2. Enable **Authentication → Sign-in method → Google** and add authorized domains (`localhost`, `maximusmaximus.github.io`, `penta-symmetry-studio.pages.dev`).
3. Create **Firestore Database** and **Cloud Storage**, then deploy:
   - [`firestore.rules`](firestore.rules) — public read for `isPublic == true` profiles/designs, immutable usernames, owner-only write/delete
   - [`storage.rules`](storage.rules) — public read, owner-only design uploads (`< 5 MB`) and avatars (`< 1 MB`)
4. Create these composite indexes on `designs`:
   - `isPublic` (ASC) + `createdAt` (DESC) — Community gallery
   - `authorId` (ASC) + `createdAt` (DESC) — Mine / Profile list
   - `authorId` (ASC) + `isPublic` (ASC) + `createdAt` (DESC) — Public profile pages (`/u/<username>`)

---

## Deployment & CI/CD

Workflow: [`.github/workflows/ci-deploy.yml`](.github/workflows/ci-deploy.yml) runs `npm ci` → `typecheck` → `lint` → `test` → `build` on every push and PR to `main`.

### Cloudflare Pages (Primary)
- **GitHub Actions**: Deploys `out/` + `functions/` on `main` (Production) and same-repo PRs (Preview) via Wrangler.
- **Headers**: [`public/_headers`](public/_headers) sets `Cross-Origin-Opener-Policy: same-origin-allow-popups` and `X-Content-Type-Options: nosniff`.
- **Direct dashboard settings** (if connecting manually): Framework preset `Next.js (Static HTML Export)`, production branch `main`, build command `npm run build`, output directory `out`.

### GitHub Pages (Mirror)
- **GitHub Actions (`deploy-pages`)**: Rebuilds on `main` with `NEXT_PUBLIC_BASE_PATH=/penta-symmetry-studio`, creates `out/.nojekyll`, and publishes directly to [maximusmaximus.github.io/penta-symmetry-studio](https://maximusmaximus.github.io/penta-symmetry-studio/).
- Static assets (`public/models/*.json` and `public/xero-emoji/*.svg`) automatically resolve via `getPublicAssetUrl()`.

### Required GitHub Secrets

| Secret | Required For |
|--------|--------------|
| `CLOUDFLARE_API_TOKEN` | Cloudflare Pages deploy (`Cloudflare Pages: Edit`) |
| `CLOUDFLARE_ACCOUNT_ID` | Cloudflare Pages deploy |
| `NEXT_PUBLIC_FIREBASE_*` (6 keys) | Cloud sign-in, profiles, and gallery in builds |

Optional variable: `CLOUDFLARE_PAGES_PROJECT` (defaults to `penta-symmetry-studio`).

---

## Keyboard Shortcuts

| Key | Action |
|-----|--------|
| `1`–`4` | Select Purple / Gold / Red / Teal layer (flashes Upload) |
| `U` | Upload image to active layer |
| `G` | Toggle symmetry guides / tile borders |
| `R` | Reset active layer transform |
| `Enter` | Switch to Tile View (`✓`) |
| `Ctrl/Cmd+Z` | Undo |
| `Ctrl/Cmd+Shift+Z` / `Ctrl+Y` | Redo |
| `Esc` | Close open panel/modal or return to Single View |

---

## Privacy, Attribution & License

- **Privacy & Terms**: Documented inside the app's **Info (`i`)** modal — your Google name, email, and photo are never displayed publicly; users can delete individual items or permanently delete their entire account from **Profile**.
- **Polygon dissection coordinates**: [`dtq1997/polygon-dissection`](https://github.com/dtq1997/polygon-dissection) (`Apache-2.0`).
- **UI icons (`public/xero-emoji/`, pinned `v1.0.2`)**: **Xero Emoji** by Max Infeld, [`CC BY 4.0`](https://github.com/maximusmaximus/xeroemoji).
- **Application code**: **MIT**.
