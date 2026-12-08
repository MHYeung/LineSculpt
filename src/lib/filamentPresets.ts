import type { FilamentFinish, StudioBackdrop } from "@/types/studio";

export interface FilamentSwatch {
  name: string;
  hex: string;
}

export const FILAMENT_SWATCHES: FilamentSwatch[] = [
  { name: "OVERTEC Ink", hex: "#392d37" },
  { name: "OVERTEC Paper", hex: "#edf1e2" },
  { name: "Plum Slate", hex: "#51414d" },
  { name: "Matte Black", hex: "#1f1c1e" },
  { name: "Warm Stone", hex: "#d8dccb" },
  { name: "Forest Moss", hex: "#26734d" },
  { name: "Ochre Brass", hex: "#945b17" },
  { name: "Oxblood", hex: "#a33c46" },
  { name: "Steel Blue", hex: "#315f8c" },
  { name: "Pure Chalk", hex: "#f7f7f2" },
];

export interface FinishMaterialConfig {
  label: string;
  description: string;
  roughness: number;
  metalness: number;
  clearcoat: number;
  clearcoatRoughness: number;
  transparent: boolean;
  opacity: number;
}

export const FINISH_PRESETS: Record<FilamentFinish, FinishMaterialConfig> = {
  "matte-pla": {
    label: "Matte PLA",
    description: "Low-glare tactile finish",
    roughness: 0.86,
    metalness: 0.02,
    clearcoat: 0.0,
    clearcoatRoughness: 0.8,
    transparent: false,
    opacity: 1,
  },
  "standard-pla": {
    label: "Standard PLA",
    description: "Balanced satin sheen",
    roughness: 0.44,
    metalness: 0.04,
    clearcoat: 0.22,
    clearcoatRoughness: 0.36,
    transparent: false,
    opacity: 1,
  },
  "silk-metallic": {
    label: "Silk Metallic",
    description: "Reflective lustre filament",
    roughness: 0.22,
    metalness: 0.56,
    clearcoat: 0.55,
    clearcoatRoughness: 0.2,
    transparent: false,
    opacity: 1,
  },
  "translucent-petg": {
    label: "Translucent PETG",
    description: "Soft diffused light pass",
    roughness: 0.24,
    metalness: 0.02,
    clearcoat: 0.68,
    clearcoatRoughness: 0.16,
    transparent: true,
    opacity: 0.78,
  },
};

export interface BackdropConfig {
  label: string;
  isDark: boolean;
  backgroundHex: string;
  floorHex: string;
  gridPrimaryHex: string;
  gridSecondaryHex: string;
}

export const BACKDROP_PRESETS: Record<StudioBackdrop, BackdropConfig> = {
  "overtec-paper": {
    label: "Paper",
    isDark: false,
    backgroundHex: "#e0e4d5",
    floorHex: "#d8dccb",
    gridPrimaryHex: "#9aa090",
    gridSecondaryHex: "#c5cabb",
  },
  "overtec-ink": {
    label: "Ink",
    isDark: true,
    backgroundHex: "#2a2228",
    floorHex: "#241d22",
    gridPrimaryHex: "#6f6870",
    gridSecondaryHex: "#3e333c",
  },
  "light-gallery": {
    label: "Chalk",
    isDark: false,
    backgroundHex: "#f2f4ec",
    floorHex: "#e8ecdd",
    gridPrimaryHex: "#a7ada0",
    gridSecondaryHex: "#d5dacd",
  },
};
