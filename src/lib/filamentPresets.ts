import type { FilamentFinish, StudioBackdrop } from "@/types/studio";

export interface FilamentSwatch {
  name: string;
  hex: string;
}

export const FILAMENT_SWATCHES: FilamentSwatch[] = [
  { name: "Ivory White", hex: "#f5f5f4" },
  { name: "Matte Charcoal", hex: "#1f2937" },
  { name: "Obsidian Black", hex: "#111827" },
  { name: "Terracotta", hex: "#c2410c" },
  { name: "Silk Gold", hex: "#d97706" },
  { name: "Cobalt Blue", hex: "#2563eb" },
  { name: "Sage Green", hex: "#4d7c0f" },
  { name: "Crimson PLA", hex: "#dc2626" },
  { name: "Slate Silver", hex: "#94a3b8" },
  { name: "Teal Cyan", hex: "#0d9488" },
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
    description: "Low-glare architectural finish",
    roughness: 0.84,
    metalness: 0.02,
    clearcoat: 0.0,
    clearcoatRoughness: 0.8,
    transparent: false,
    opacity: 1,
  },
  "standard-pla": {
    label: "Standard PLA",
    description: "Classic satin sheen",
    roughness: 0.42,
    metalness: 0.05,
    clearcoat: 0.25,
    clearcoatRoughness: 0.35,
    transparent: false,
    opacity: 1,
  },
  "silk-metallic": {
    label: "Silk Metallic",
    description: "High-lustre specular filament",
    roughness: 0.2,
    metalness: 0.58,
    clearcoat: 0.6,
    clearcoatRoughness: 0.18,
    transparent: false,
    opacity: 1,
  },
  "translucent-petg": {
    label: "Translucent PETG",
    description: "Semi-glossy diffused light pass",
    roughness: 0.24,
    metalness: 0.02,
    clearcoat: 0.7,
    clearcoatRoughness: 0.15,
    transparent: true,
    opacity: 0.78,
  },
};

export interface BackdropConfig {
  label: string;
  backgroundHex: string;
  floorHex: string;
  gridPrimaryHex: string;
  gridSecondaryHex: string;
}

export const BACKDROP_PRESETS: Record<StudioBackdrop, BackdropConfig> = {
  "dark-studio": {
    label: "Dark Studio",
    backgroundHex: "#12151c",
    floorHex: "#161a23",
    gridPrimaryHex: "#3b82f6",
    gridSecondaryHex: "#273042",
  },
  "warm-workbench": {
    label: "Warm Workbench",
    backgroundHex: "#221e1b",
    floorHex: "#282320",
    gridPrimaryHex: "#f59e0b",
    gridSecondaryHex: "#3f3731",
  },
  "light-gallery": {
    label: "Light Gallery",
    backgroundHex: "#e8ecf2",
    floorHex: "#dde3ec",
    gridPrimaryHex: "#475569",
    gridSecondaryHex: "#cbd5e1",
  },
};
