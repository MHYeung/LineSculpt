export type OutlinePreset = "minimal" | "balanced" | "detailed";

export interface OutlineSettings {
  preset: OutlinePreset;
  /** 0..100: controls how many interior lines and fine features are traced */
  detail: number;
  /** 0..100: controls noise blur, RDP simplification, and Chaikin corner smoothing */
  smoothness: number;
  /** Automatically segment, highlight, and isolate the human body when detected */
  focusHumanBody: boolean;
  /** Stitch gaps and bridge floating islands into one continuous printable mesh */
  connectIslands: boolean;
  invert: boolean;
  maxProcessSize: number;
}

export interface HumanMaskData {
  width: number;
  height: number;
  /** Normalized confidence [0..1] per pixel */
  mask: Float32Array;
  personDetected: boolean;
  coverage: number;
}

export interface DimensionSettings {
  widthMm: number;
  heightMm: number;
  lockAspectRatio: boolean;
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

export interface BaseSettings {
  baseType: BaseType;
  plateShape: PlateShape;
  plateThicknessMm: number;
  plateMarginMm: number;
  cornerRadiusMm: number;
  standingAttachment: StandingAttachment;
  standWidthMm: number;
  standDepthMm: number;
  standHeightMm: number;
  slotClearanceMm: number;
  slotDepthMm: number;
  includeBackConnector: boolean;
  connectorThicknessMm: number;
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

export type PartKey = "artwork" | "frame" | "base" | "connector";

export interface ColorSettings {
  artworkColor: string;
  frameColor: string;
  baseColor: string;
  connectorColor: string;
  finish: FilamentFinish;
  backdrop: StudioBackdrop;
  showBuildPlate: boolean;
}

export interface Point2D {
  x: number;
  y: number;
}

export type PolylineRole = "body-contour" | "detail" | "bridge";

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
  personDetected: boolean;
  humanCoverage: number;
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
  focusHumanBody: true,
  connectIslands: true,
  invert: false,
  maxProcessSize: 480,
};

export const DEFAULT_DIMENSION_SETTINGS: DimensionSettings = {
  widthMm: 120,
  heightMm: 120,
  lockAspectRatio: true,
  strokeWidthMm: 1.8,
  extrusionDepthMm: 4.0,
  includeFrame: false,
  frameWidthMm: 3.0,
  frameDepthMm: 4.0,
};

export const DEFAULT_BASE_SETTINGS: BaseSettings = {
  baseType: "flat-plate",
  plateShape: "rounded-rect",
  plateThicknessMm: 2.4,
  plateMarginMm: 8,
  cornerRadiusMm: 8,
  standingAttachment: "slotted-separate",
  standWidthMm: 132,
  standDepthMm: 34,
  standHeightMm: 12,
  slotClearanceMm: 0.2,
  slotDepthMm: 6,
  includeBackConnector: true,
  connectorThicknessMm: 1.2,
};

export const DEFAULT_COLOR_SETTINGS: ColorSettings = {
  artworkColor: "#392d37",
  frameColor: "#51414d",
  baseColor: "#edf1e2",
  connectorColor: "#d8dccb",
  finish: "matte-pla",
  backdrop: "overtec-paper",
  showBuildPlate: true,
};
