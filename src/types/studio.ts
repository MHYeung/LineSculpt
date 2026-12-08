export type OutlineMode = "edge" | "silhouette" | "hybrid";

export interface OutlineSettings {
  mode: OutlineMode;
  blurRadius: number;
  lowThreshold: number;
  highThreshold: number;
  silhouetteThreshold: number;
  autoThreshold: boolean;
  invert: boolean;
  simplification: number;
  minPathLength: number;
  smoothing: number;
  maxProcessSize: number;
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

export interface PolylinePath {
  points: Point2D[];
  closed: boolean;
}

export interface PolylineSet {
  /** Normalized coordinates [0..1] across width and height */
  paths: PolylinePath[];
  sourceWidth: number;
  sourceHeight: number;
  aspectRatio: number;
  totalVertices: number;
  pathCount: number;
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

export interface StudioDefaults {
  outline: OutlineSettings;
  dimensions: DimensionSettings;
  base: BaseSettings;
  colors: ColorSettings;
}

export const DEFAULT_OUTLINE_SETTINGS: OutlineSettings = {
  mode: "edge",
  blurRadius: 1.2,
  lowThreshold: 32,
  highThreshold: 90,
  silhouetteThreshold: 128,
  autoThreshold: true,
  invert: false,
  simplification: 1.8,
  minPathLength: 6,
  smoothing: 1,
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
