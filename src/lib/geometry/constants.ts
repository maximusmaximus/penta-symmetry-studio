export const EXPORT_INCHES = 11;
export const EXPORT_DPI = 350;
export const EXPORT_PX = EXPORT_INCHES * EXPORT_DPI; // 3850
export const EXPORT_PDF_PT = EXPORT_INCHES * 72; // 792

export const SYMMETRY_FOLD = 5;
export const ROTATION_STEP_DEG = 360 / SYMMETRY_FOLD; // 72
export const ROTATION_STEP_RAD = (2 * Math.PI) / SYMMETRY_FOLD; // 2π/5
export const HALF_WEDGE_DEG = ROTATION_STEP_DEG / 2; // 36
export const HALF_WEDGE_RAD = Math.PI / SYMMETRY_FOLD; // π/5

export const SECTION_IDS = ['purple', 'gold', 'red', 'teal'] as const;
export type SectionId = (typeof SECTION_IDS)[number];

// Drawn outer-to-inner so inner crisp polygons cleanly overlay outer bleed margins.
export const RENDER_ORDER: readonly SectionId[] = ['teal', 'red', 'gold', 'purple'];
