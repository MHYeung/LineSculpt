export type OutlinePreset = "minimal" | "balanced" | "detailed";

export type SubjectMode = "subjects" | "human" | "full";

export interface OutlineSettings {
  preset: OutlinePreset;
  /** 0..100: controls how many interior lines and fine features are traced */
  detail: number;
  /** 0..100: controls noise blur, RDP simplification, and Chaikin corner smoothing */
  smoothness: number;
  /** Subject outlining mode: auto People & Pets, Human only, or Full image */
  subjectMode: SubjectMode;
  /** Stitch gaps and bridge floating islands into one continuous printable mesh */
  connectIslands: boolean;
  invert: boolean;
  maxProcessSize: number;
}

export interface SubjectMaskData {
  width: number;
  height: number;
  /** Normalized confidence [0..1] per pixel */
  mask: Float32Array;
  detected: boolean;
  coverage: number;
  labels: string[];
}

export interface FaceFeatureRegion {
  /** Normalized [0..1] polygon for inner face oval (suppresses noisy raw edges inside face) */
  oval: Point2D[];
  center: Point2D;
  width: number;
  height: number;
  /** Smooth anatomical facial curves in normalized [0..1] coords */
  curves: PolylinePath[];
}

export interface DimensionSettings {
  /** Uniform scale percentage [25..230], where 100% = 120 mm longest edge */
  scalePercent: number;
  widthMm: number;
  heightMm: number;
  strokeWidthMm: number;
  extrusionDepthMm: number;
  includeFrame: boolean;
  frameWidthMm: number;
  frameDepthMm: number;
}

export type BaseType = "flat-plate" | "standing-base";
export type PlateShape =
  | "rectangle"
  | "rounded-rect"
  | "circle"
  | "contour-fitted";
export type StandingAttachment = "slotted-separate" | "fused-pedestal";
export type SnapFitMode = "snap" | "snug" | "easy";

export const SNAP_FIT_MODES: Record<
  SnapFitMode,
  { label: string; clearanceMm: number }
> = {
  snap: { label: "Snap", clearanceMm: 0.1 },
  snug: { label: "Snug", clearanceMm: 0.15 },
  easy: { label: "Easy", clearanceMm: 0.25 },
};

export interface BaseSettings {
  baseType: BaseType;
  plateShape: PlateShape;
  plateThicknessMm: number;
  plateMarginMm: number;
  /** When set, the backing plate uses this width instead of artwork + border. */
  plateWidthMm: number | null;
  /** When set, the backing plate uses this depth instead of artwork + border. */
  plateDepthMm: number | null;
  /** Keep plateMarginMm when Scale % changes (contour border). */
  plateMarginCustom: boolean;
  cornerRadiusMm: number;
  standingAttachment: StandingAttachment;
  /** Keep pedestal width, depth, and height when Scale % changes. */
  standSizeCustom: boolean;
  standWidthMm: number;
  standDepthMm: number;
  standHeightMm: number;
  slotClearanceMm: number;
  slotDepthMm: number;
  snapFitMode: SnapFitMode;
  evaPadsEnabled: boolean;
  evaPadDiameterMm: number;
  evaPadDepthMm: number;
  nameTagText: string;
}

export type FilamentFinish =
  | "matte-pla"
  | "standard-pla"
  | "silk-metallic"
  | "translucent-petg";

export type StudioBackdrop =
  | "overtec-paper"
  | "overtec-ink"
  | "light-gallery";

export type PartKey = "artwork" | "frame" | "base" | "nametag";

export interface ColorSettings {
  artworkColor: string;
  frameColor: string;
  baseColor: string;
  nametagColor: string;
  finish: FilamentFinish;
  backdrop: StudioBackdrop;
  showBuildPlate: boolean;
}

export interface Point2D {
  x: number;
  y: number;
}

export type PolylineRole = "body-contour" | "detail" | "face-detail" | "bridge";

export interface PolylinePath {
  points: Point2D[];
  closed: boolean;
  role?: PolylineRole;
}

export interface PolylineSet {
  /** Normalized coordinates [0..1] across width and height */
  paths: PolylinePath[];
  sourceWidth: number;
  sourceHeight: number;
  aspectRatio: number;
  totalVertices: number;
  pathCount: number;
  subjectDetected: boolean;
  subjectLabels: string[];
  subjectCoverage: number;
  bridgeCount: number;
}

/** polygon-clipping MultiPolygon: Array<Polygon>, Polygon = Array<Ring>, Ring = Array<[x, y]> */
export type MultiPolygonCoords = [number, number][][][];

export interface PartStats {
  key: PartKey;
  label: string;
  triangleCount: number;
  volumeCm3: number;
  weightG: number;
}

export interface PrintabilityWarning {
  level: "info" | "warning";
  code: string;
  message: string;
}

export interface ModelStats {
  boundingBoxMm: { x: number; y: number; z: number };
  totalTriangles: number;
  totalVolumeCm3: number;
  estimatedWeightG: number;
  islandCount: number;
  parts: Partial<Record<PartKey, PartStats>>;
  warnings: PrintabilityWarning[];
}

export const MIN_SCALE_PERCENT = 25;
export const MAX_SCALE_PERCENT = 230;
export const BASE_LONGEST_EDGE_MM = 120;
export const MIN_PLATE_MM = 40;
export const MAX_PLATE_MM = 360;

export function clampPlateMm(value: number): number {
  if (!Number.isFinite(value)) return MIN_PLATE_MM;
  const clamped = Math.max(MIN_PLATE_MM, Math.min(MAX_PLATE_MM, value));
  return Math.round(clamped * 10) / 10;
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

export function clampScalePercent(scalePercent: number): number {
  if (!Number.isFinite(scalePercent)) return 100;
  return Math.max(
    MIN_SCALE_PERCENT,
    Math.min(MAX_SCALE_PERCENT, Math.round(scalePercent))
  );
}

/**
 * Compute aspect-locked polyline dimensions (mm) and proportional base
 * parameters from a single Scale % and the imported image's aspectRatio.
 */
export function computeScaledDimensions(
  scalePercent: number,
  aspectRatio: number
): {
  scalePercent: number;
  widthMm: number;
  heightMm: number;
  frameWidthMm: number;
  plateMarginMm: number;
  cornerRadiusMm: number;
  standWidthMm: number;
  standDepthMm: number;
  standHeightMm: number;
  slotDepthMm: number;
} {
  const clamped = clampScalePercent(scalePercent);
  const k = clamped / 100;
  const safeRatio =
    Number.isFinite(aspectRatio) && aspectRatio > 0.05 ? aspectRatio : 1;
  const targetLongest = BASE_LONGEST_EDGE_MM * k;

  const widthMm =
    safeRatio >= 1 ? round1(targetLongest) : round1(targetLongest * safeRatio);
  const heightMm =
    safeRatio >= 1 ? round1(targetLongest / safeRatio) : round1(targetLongest);

  return {
    scalePercent: clamped,
    widthMm: Math.max(10, widthMm),
    heightMm: Math.max(10, heightMm),
    frameWidthMm: round1(Math.max(1.6, Math.min(7, 3.0 * k))),
    plateMarginMm: round1(Math.max(4, Math.min(20, 8 * k))),
    cornerRadiusMm: round1(Math.max(2, Math.min(18, 8 * k))),
    standWidthMm: round1(Math.max(40, widthMm + 14 * k)),
    standDepthMm: round1(Math.max(26, Math.min(72, 44 * k))),
    standHeightMm: round1(Math.max(11, Math.min(26, 16 * k))),
    slotDepthMm: round1(Math.max(5.5, Math.min(14, 9 * k))),
  };
}

/** Automatic flat-plate footprint before a user override. Width is X, depth is Z. */
export function autoPlateFootprint(params: {
  artWidthMm: number;
  artHeightMm: number;
  plateMarginMm: number;
  plateShape: PlateShape;
  hasNameTag: boolean;
}): { widthMm: number; depthMm: number; tagBandMm: number } {
  const tagBandMm = params.hasNameTag
    ? Math.max(12, Math.min(18, params.artHeightMm * 0.13))
    : 0;
  if (params.plateShape === "circle") {
    const diameter =
      Math.hypot(params.artWidthMm / 2, params.artHeightMm / 2) * 2 +
      params.plateMarginMm * 1.3 +
      (params.hasNameTag ? 10 : 0);
    return { widthMm: diameter, depthMm: diameter, tagBandMm };
  }
  return {
    widthMm: params.artWidthMm + params.plateMarginMm * 2,
    depthMm: params.artHeightMm + params.plateMarginMm * 2 + tagBandMm,
    tagBandMm,
  };
}

export const OUTLINE_PRESETS: Record<
  OutlinePreset,
  { label: string; detail: number; smoothness: number }
> = {
  minimal: { label: "Minimal", detail: 24, smoothness: 72 },
  balanced: { label: "Balanced", detail: 55, smoothness: 48 },
  detailed: { label: "Detailed", detail: 84, smoothness: 26 },
};

export const DEFAULT_OUTLINE_SETTINGS: OutlineSettings = {
  preset: "balanced",
  detail: OUTLINE_PRESETS.balanced.detail,
  smoothness: OUTLINE_PRESETS.balanced.smoothness,
  subjectMode: "subjects",
  connectIslands: true,
  invert: false,
  maxProcessSize: 768,
};

export const DEFAULT_DIMENSION_SETTINGS: DimensionSettings = {
  scalePercent: 100,
  widthMm: 120,
  heightMm: 120,
  strokeWidthMm: 1.8,
  extrusionDepthMm: 5.0,
  includeFrame: false,
  frameWidthMm: 3.0,
  frameDepthMm: 5.0,
};

export const DEFAULT_BASE_SETTINGS: BaseSettings = {
  baseType: "standing-base",
  plateShape: "rounded-rect",
  plateThicknessMm: 3.0,
  plateMarginMm: 8,
  plateWidthMm: null,
  plateDepthMm: null,
  plateMarginCustom: false,
  cornerRadiusMm: 8,
  standingAttachment: "slotted-separate",
  standSizeCustom: false,
  standWidthMm: 134,
  standDepthMm: 44,
  standHeightMm: 16,
  slotClearanceMm: SNAP_FIT_MODES.snap.clearanceMm,
  slotDepthMm: 9,
  snapFitMode: "snap",
  evaPadsEnabled: true,
  evaPadDiameterMm: 10,
  evaPadDepthMm: 1.0,
  nameTagText: "",
};

export const DEFAULT_COLOR_SETTINGS: ColorSettings = {
  artworkColor: "#111111",
  frameColor: "#2c2c2c",
  baseColor: "#efece2",
  nametagColor: "#f7b987",
  finish: "matte-pla",
  backdrop: "overtec-paper",
  showBuildPlate: true,
};
