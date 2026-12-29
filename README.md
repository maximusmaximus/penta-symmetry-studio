# Penta Symmetry Studio

Full-viewport design tool for creating pentagonal symmetry patterns. Users upload images into minimal fundamental shapes; the app applies 5-fold rotational symmetry (72°/144°) and reflections, rendering a complete pattern that fills the viewport.

Default export: 11×11 inches at 350 DPI (3850×3850 px).

**Live repo goal:** Clean, researched requirements + production-ready scaffold for a public creative tool.

## Key Features

- Upload images for each fundamental section (minimal shapes provided)
- Automatic masking via Canvas `clip()` / SVG `<clipPath>` per layer
- Full viewport responsive rendering with devicePixelRatio handling
- Generate complete symmetric pattern from base regions
- Download:
  - **PDF** (default 11×11" @ 350 DPI, print-ready)
  - **PSD** (layered where possible via `ag-psd`)
  - **SVG** / high-res PNG (Illustrator-compatible)
- Google Sign-in to save designs
- Public gallery of community contributions
- Minimal on-screen text; explanations behind "i" icons (tooltips/modals)

## Researched Requirements

### Functional
1. **Shape Template**: Central pentagon with irregular polygonal subdivisions matching the reference diagram (5-fold symmetry + left-right reflections). Provide minimal outline shapes only.
2. **Image Upload**: Per-section upload. Each uploaded image is masked to its corresponding polygon(s).
3. **Symmetry Engine**: Apply rotations of 72° (2π/5) and 144° (4π/5), plus reflections over symmetry axes, to tile the fundamental domains into the full pattern.
4. **Viewport**: Full-bleed canvas that adapts to any screen size/orientation. Crisp on high-DPI displays.
5. **Export**:
   - PDF: Exactly 11×11 inches (792 pt square page). Embed raster at 350 DPI (3850 px). Use `pdf-lib`.
   - PSD: Layered document with each masked section as a layer (`ag-psd` in browser; limitations noted).
   - AI/Illustrator: Prefer SVG export (native) or PDF.
6. **Save & Gallery**: Google OAuth (Firebase Auth). Store design metadata + preview in Firestore; images in Firebase Storage. Public read for gallery.
7. **UI**: Almost no text. Icons + "i" buttons that open concise explanations (best practice: short, contextual, dismissible).

### Non-Functional / Technical
- **High-res export**: 3850×3850 canvas is ~15 MP. Use OffscreenCanvas or progressive rendering to avoid memory issues. JPEG quality ~0.92 for PDF.
- **DPI math**: pixels = inches × DPI → 11 × 350 = 3850. PDF points = inches × 72 → 792 pt.
- **Masking**: Canvas `ctx.clip()` after drawing Path2D, or SVG clipPath for vector fidelity. Client-side only for privacy.
- **Responsive**: CSS viewport units + ResizeObserver. Preview at screen resolution; export at fixed physical size.
- **Auth**: Firebase Google provider. No email/password required.
- **CI/CD**: GitHub Actions → lint, type-check, build → deploy to Vercel on `main`.
- **Accessibility**: Keyboard support for controls, ARIA on interactive elements, sufficient contrast.

## Recommended Stack

| Layer | Choice | Rationale |
|-------|--------|-----------|
| Framework | Next.js 15 (App Router) + TypeScript | Modern React, easy Vercel deploy, good DX |
| Styling | Tailwind CSS | Utility-first, minimal UI chrome |
| Rendering | HTML Canvas + Path2D | Precise clipping, high-res export control |
| Vector | SVG (for export) | Scalable, Illustrator-friendly |
| PDF | pdf-lib | Proven client-side, embed high-res images |
| PSD | ag-psd | Browser write support for basic layered PSD |
| Auth/Storage | Firebase (Auth + Firestore + Storage) | Google Sign-in, simple gallery |
| Deploy | Vercel | Zero-config Next.js |
| CI | GitHub Actions | Standard, free for public repos |

## Architecture Overview

```
User uploads image → select section
        ↓
Image loaded into ImageBitmap
        ↓
Draw into canvas with clip(Path2D of section)
        ↓
Apply symmetry transforms (rotate / reflect) to fill canvas
        ↓
Preview (viewport) or Export (high-res OffscreenCanvas)
        ↓
PDF / PSD / SVG download OR save to Firebase
```

## Getting Started (Scaffold)

```bash
npm install
npm run dev
```

## Roadmap

- [ ] Precise Path2D definitions for all fundamental polygons (from reference diagram)
- [ ] Symmetry transform engine (rotate + reflect)
- [ ] Full-viewport interactive canvas
- [ ] Export pipeline (PDF @ 350 DPI, PSD, SVG)
- [ ] Firebase Google Auth + gallery
- [ ] Minimal UI with "i" explanations
- [ ] CI/CD + Vercel deploy

## License

MIT

---

*Requirements researched from production client-side PDF pipelines (pdf-lib + canvas), PSD writing (ag-psd), and modern Next.js + Firebase patterns. Default physical size locked at 11×11" @ 350 DPI for print readiness.*
