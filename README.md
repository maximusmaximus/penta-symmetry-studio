# Penta Symmetry Studio

**Live Demo (GitHub Pages):** [maximusmaximus.github.io/penta-symmetry-studio](https://maximusmaximus.github.io/penta-symmetry-studio/)

Full-viewport design studio for creating pentagonal ($D_5$) symmetry patterns. Upload an image into any of the four minimal fundamental domain regions and watch 5-fold rotations (72° / 144°) and mirror reflections render in real time across the entire screen.

Default print export is locked to **11 × 11 inches at 350 DPI** (`3850 × 3850 px`, `792 × 792 pt` PDF page).

## Key Features

- **Exact 4-part congruent polygon models (`5 | 7 | 9`)**: Derived directly from [`dtq1997/polygon-dissection`](https://github.com/dtq1997/polygon-dissection) (`Apache-2.0`): inline **Pentagon** (`4π/5 = 144°`, `Q(τ)` coordinates, 28 components + 2 holes per layer), plus lazy-loaded **Heptagon** (`6π/7 ≈ 154.3°`, `public/models/heptagon.json`) and **Nonagon** (`8π/9 = 160°`, `public/models/nonagon.json`). All three split into 4 exact `25.00%` congruent layers (`Purple ↔ Gold`, `Red ↔ Teal`). Selecting any layer highlights it and flashes **Upload**; filled swatches show a top-left **X** badge to clear in one tap.
- **Pinch zoom, twist rotate & double-click resets**: Drag to pan, scroll or two-finger pinch to zoom, and two-finger twist (or `Shift + scroll`) to rotate the active layer image — or the entire lattice in Tile View. Double-click `Gap X`, `Gap Y`, `Row Shift`, `Col Shift`, `Rotate`, or Adjust sliders to snap cleanly back to defaults.
- **Full built-in documentation (`i`)**: Tapping the `i` button opens the complete guide, research attribution ([`dtq1997/polygon-dissection`](https://github.com/dtq1997/polygon-dissection)), Terms & Conditions, data collection & removal instructions, and feature overview using bundled [`Xero Emoji`](https://github.com/maximusmaximus/xeroemoji) SVGs (CC BY 4.0). Made in SF with love by [maxi.grok.me](https://maxi.grok.me).
- **Large Undo / Redo & click-off dismissal**: Prominent left/right Undo & Redo controls across both views (with `Ctrl/Cmd+Z` and `Ctrl/Cmd+Shift+Z`), gesture-level history coalescing, and click-anywhere-outside dismissal for every popover and modal.
- **Exact Repeating Tiling & Alignment (`✓` / `Single | Tile`)**: Switch anytime to Tiled View where your active `5`, `7`, or `9`-gon tiles in **Interlock** (alternating upright/inverted along flush parallel edges), **Upright**, **Mirror**, or **Turn** (`4π/5`, `6π/7`, or `8π/9` rotational repeat) — with golden-ratio presets (**Flush**, **Golden**, **Drop**, **Overlap**, **Airy**), scale (`15%–100%`), linked or independent **Gap X / Gap Y** (`-50%` overlap to `+50%` spacing), alternate **Row Shift / Col Shift** stagger (`-50%` to `+50%`), and overall **rotation** (`-180°–180°`).
- **Saved Model & Tiling State**: Saved designs persist your active polygon model (`5`/`7`/`9`), `Single`/`Tile` mode, and full tiling alignment settings so reopening restores the exact repeat.
- **Real-time responsive canvas**: Full-bleed `h-dvh` HTML Canvas with `ResizeObserver`, `devicePixelRatio` crispness (capped at 3×), seamless anti-aliasing bleed compensation, drag-to-pan, scroll/pinch-to-zoom, and drag-and-drop image upload directly onto any region.
- **Client-side print export pipeline** (with **Square / Portrait / Landscape** orientation, presets `11×11"`, `8×10"`, `11×14"`, `16×20"`, `18×24"`, **Custom W×H"**, and **150 / 300 / 350 DPI**):
  - **PDF** (`pdf-lib`): 792 × 792 pt square page embedding a 3850 × 3850 px JPEG (`q=0.92`) at true 350 DPI.
  - **JPG**: High-resolution 3850 × 3850 px JPEG (`q=0.95`) with JFIF `APP0` **350 DPI** metadata stamped in.
  - **PNG**: 3850 × 3850 px lossless PNG with an injected `pHYs` chunk (`13780` px/m = **350 DPI**).
  - **PSD** (`ag-psd`): Multi-layer PSD (`Background`, `Teal Field`, `Red Shields`, `Gold Petals`, `Purple Core`) with tight per-layer pixel bounds (and tiled per-layer output in Tiled View).
  - **SVG** (Illustrator-native): 11 × 11 in (`viewBox="0 0 792 792"`) vector document with named layers, `<clipPath>` masks, explicit $D_5$ transform groups, and `<pattern>` repeats when exported from Tiled View.
- **Permanent Usernames, Profiles & Share Cards**: Sign in with Google to pick a **permanent unique `@username`** (with optional avatar upload right on first login — your Google name, email, and photo are never shown). Open **Profile** from the top-right menu to change your photo (or pick any saved single non-tiled pattern as your icon), toggle **Public / Private**, copy your public profile link (`/u/<username>`), manage/delete saved content, or permanently delete your account. Every saved design includes a **Share** view with downloadable **`1200×630` OG** and **`1600×900` X.com** cards plus Cloudflare Pages edge routes (`/s/<id>` and `/u/<username>`). Falls back cleanly to browser-local storage and starter presets on previews without sign-in configured.
- **Ultra-minimal UI**: Icon-first floating bottom dock, keyboard shortcuts (`1`–`4`, `U`, `G`, `R`, `Enter`, `Ctrl/Cmd+Z`, `Esc`), ARIA labels, and progressive-disclosure `i` popovers for every view.

## Architecture & Hosting Choice

| Layer | Choice | Why |
|-------|--------|-----|
| Framework | Next.js 15 (App Router) + TypeScript | Static export (`output: 'export'`) generates a fast, zero-server bundle in `out/` |
| Styling | Tailwind CSS v4 | Utility-first minimal dark glass chrome |
| Rendering | HTML Canvas + `Path2D` + `OffscreenCanvas` | Exact clipping masks, crisp DPR preview, memory-safe high-res export |
| Export | `pdf-lib`, `ag-psd`, native SVG, pure-TS PNG `pHYs` | 100% client-side for speed and privacy |
| Auth & Gallery | Firebase (Auth + Firestore + Storage) | Managed Google OAuth, public/private rules, zero backend maintenance |
| Hosting & CI | **Cloudflare Pages** + GitHub Actions | Free unlimited bandwidth, instant PR previews, simple `out/` static deploy |

### Why Cloudflare Pages + Firebase (instead of Cloudflare-only)?

Next.js static export deployed on **Cloudflare Pages** pairs cleanly with **Firebase** because Google Sign-In, per-user Storage rules, and public gallery queries require zero custom Worker OAuth/session plumbing. If you ever prefer a **100% Cloudflare-native** backend later, you can replace `src/lib/firebase/` with Cloudflare **Pages Functions** + **D1** (metadata) + **R2** (images) + **Cloudflare Access / custom Google OAuth**, while keeping the geometry, renderer, export pipeline, and UI untouched.

> Note: `public/_headers` sets `Cross-Origin-Opener-Policy: same-origin-allow-popups` so Firebase Google Sign-In popups work reliably on Cloudflare Pages.

## Geometry, Symmetry & Research Attribution

Based on the research at **[`dtq1997/polygon-dissection`](https://github.com/dtq1997/polygon-dissection)** (`Apache-2.0 License`).

The regular pentagon is partitioned into 4 mutually congruent multi-polygon layers generated in [`src/lib/geometry/pentagonData.ts`](src/lib/geometry/pentagonData.ts) from the exact `Q(τ)` (`τ = (√5 - 1) / 2`) prototype coordinates in `Pentagon/Data.lean` (28 dissolved components + 2 interior holes per part, exact `25.00%` area each). Horizontal reflection swaps `Purple ↔ Gold` and `Red ↔ Teal`, while `4π/5` (`144°`) rotations around `(±τ·sin(72°)/4, -τ·cos(72°)/4)` map `Red → Purple` (CW) and `Teal → Gold` (CCW).

| Key | Layer | Color | Relationship |
|-----|-------|-------|--------------|
| `1` | Purple | `#6E5CC0` | `4π/5` CW rotation of Red (exact `25.00%` area) |
| `2` | Gold | `#E0A22E` | Horizontal mirror of Purple / `4π/5` CCW of Teal |
| `3` | Red | `#D34754` | Exact `Q(τ)` prototype layer (exact `25.00%` area) |
| `4` | Teal | `#1B9488` | Horizontal mirror of Red (exact `25.00%` area) |

See `src/lib/geometry/domains.ts` and `src/lib/geometry/symmetry.ts`.

## Export Specifications & Limitations

- **DPI Math**: `11 in × 350 DPI = 3850 px` | `11 in × 72 pt/in = 792 pt`.
- **Memory safety**: High-resolution exports use `OffscreenCanvas` (with `HTMLCanvasElement` fallback), yield to the main thread between section passes, release buffers immediately (`canvas.width = 0; canvas.height = 0`), and automatically step down (`3850 → 2750 → 2200 px`) on constrained devices rather than crashing the tab.
- **Browser PSD limitations (`ag-psd`)**:
  - Layers are rasterized pixels clipped to each symmetry region (live vector clipping masks and Photoshop smart objects are not emitted by browser-side `ag-psd` exports).
  - Devices reporting `navigator.deviceMemory <= 4` start at `2750 px` (~250 DPI) to avoid browser OOM kills.
  - For infinitely editable masks and vector paths, use the **SVG** export in Adobe Illustrator.

## Local Development

```bash
npm install
cp .env.example .env.local   # Optional: leave blank for local IndexedDB gallery mode
npm run dev
```

Available scripts:

- `npm run dev` — Start local Next.js dev server
- `npm run typecheck` — Run strict TypeScript check (`tsc --noEmit`)
- `npm run lint` — Run ESLint (`eslint .`)
- `npm test` — Run Vitest unit tests (geometry + PNG DPI + SVG builder)
- `npm run build` — Build static production export into `out/`
- `npm run cf:deploy` — Deploy `out/` manually with Wrangler

## Environment Variables & Firebase Setup

All client-side variables are documented in [`.env.example`](.env.example):

```env
NEXT_PUBLIC_FIREBASE_API_KEY=
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=
NEXT_PUBLIC_FIREBASE_PROJECT_ID=
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=
NEXT_PUBLIC_FIREBASE_APP_ID=
```

To enable Google Sign-In and the cloud community gallery:

1. Create a Firebase project and register a Web App to get the 6 config values above.
2. Enable **Authentication → Sign-in method → Google**, and add your local & Cloudflare Pages domains to **Authorized domains**.
3. Create **Firestore Database** and **Cloud Storage**, then deploy the included security rules:
   - [`firestore.rules`](firestore.rules) (public read for `isPublic == true` profiles/designs, immutable usernames, owner-only write/delete)
   - [`storage.rules`](storage.rules) (public read, owner-only design uploads under 5 MB and profile avatars under 1 MB)
4. Add composite Firestore indexes on `designs`:
   - `isPublic` (ASC) + `createdAt` (DESC) — Community gallery
   - `authorId` (ASC) + `createdAt` (DESC) — Mine / Profile list
   - `authorId` (ASC) + `isPublic` (ASC) + `createdAt` (DESC) — Public profile pages (`/u/<username>`)

When those variables are omitted, the app seamlessly falls back to local browser storage (`IndexedDB`) plus built-in procedural starter presets.

## Deployment & CI/CD

### GitHub Pages (enabled automatically on `main`)

The `deploy-pages` job in [`.github/workflows/ci-deploy.yml`](.github/workflows/ci-deploy.yml) rebuilds the static export with `NEXT_PUBLIC_BASE_PATH=/penta-symmetry-studio`, includes `out/.nojekyll`, and publishes directly to [maximusmaximus.github.io/penta-symmetry-studio](https://maximusmaximus.github.io/penta-symmetry-studio/) via GitHub Actions on every push to `main`.

> When `NEXT_PUBLIC_FIREBASE_*` secrets are configured, add `maximusmaximus.github.io` to **Firebase Authentication → Authorized domains**. Without them, the live app still works completely in local browser (`IndexedDB`) + preset mode.

### Cloudflare Pages

#### Option A: GitHub Actions (already configured)

Workflow: [`.github/workflows/ci-deploy.yml`](.github/workflows/ci-deploy.yml)

- Runs on every push and PR to `main`: `npm ci` → `typecheck` → `lint` → `test` → `build`.
- Deploys `out/` to Cloudflare Pages on `main` (Production) and on same-repo PRs (Preview).
- Skips deployment cleanly if Cloudflare secrets are not configured yet.

Required GitHub repository secrets (**Settings → Secrets and variables → Actions**):

- `CLOUDFLARE_API_TOKEN` (Cloudflare API token with `Cloudflare Pages: Edit` permission)
- `CLOUDFLARE_ACCOUNT_ID`
- Optional variable: `CLOUDFLARE_PAGES_PROJECT` (defaults to `penta-symmetry-studio`)
- Optional secrets for cloud Auth/Gallery builds: `NEXT_PUBLIC_FIREBASE_*` (all 6 keys)

#### Option B: Direct Cloudflare Pages Git Connection

Connect this repository in the Cloudflare Dashboard with:

- **Framework preset**: Next.js (Static HTML Export)
- **Production branch**: `main`
- **Build command**: `npm run build`
- **Build output directory**: `out`
- **Environment variables**: Add the 6 `NEXT_PUBLIC_FIREBASE_*` keys if using Firebase

## Keyboard Shortcuts

- `1` / `2` / `3` / `4` — Select Purple / Gold / Red / Teal layer (flashes Upload icon)
- `U` — Upload image to active section
- `G` — Toggle symmetry guides (or tile borders in Tiled View)
- `R` — Reset active section transform
- `Enter` — Finish composing and switch to Tiled View (`✓`)
- `Ctrl/Cmd+Z` / `Ctrl/Cmd+Shift+Z` (`Ctrl+Y`) — Undo / Redo
- `Esc` — Close open popover or return from Tiled View to Edit

## Roadmap

- [x] Exact `Path2D` definitions for all 4 fundamental domain polygons
- [x] Complete $D_5$ symmetry transform engine (72°/144° rotations + mirror reflections)
- [x] Full-viewport interactive responsive canvas with DPR & pointer controls
- [x] Client-side export pipeline (PDF @ 350 DPI, layered PSD, Illustrator SVG, 350 DPI PNG)
- [x] Firebase Google Auth, Firestore/Storage gallery, and local IndexedDB fallback
- [x] Minimal icon-first UI with `i` progressive-disclosure popovers
- [x] GitHub Actions CI/CD + Cloudflare Pages configuration (`wrangler.jsonc`, `public/_headers`)
- [x] Unit tests for geometry, $D_5$ hit-testing, PNG DPI chunk injection, and SVG generation

## Attribution & License

- Polygon dissection coordinates: [`dtq1997/polygon-dissection`](https://github.com/dtq1997/polygon-dissection) (`Apache-2.0`).
- Bundled UI icons (`public/xero-emoji/`, pinned `v1.0.2`): **Xero Emoji** by Max Infeld, [`CC BY 4.0`](https://github.com/maximusmaximus/xeroemoji).
- Application code: **MIT**.
