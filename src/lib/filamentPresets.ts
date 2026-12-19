import type { FilamentFinish, StudioBackdrop } from "@/types/studio";

export interface FilamentSwatch {
  name: string;
  hex: string;
}

export const FILAMENT_SWATCHES: FilamentSwatch[] = [
  { name: "Obsidian Black", hex: "#111111" },
  { name: "Alabaster Sand", hex: "#efece2" },
  { name: "Desert Apricot", hex: "#f7b987" },
  { name: "Graphite", hex: "#2c2c2c" },
  { name: "Warm Stone", hex: "#ddd8cc" },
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
    backgroundHex: "#e4e0d4",
    floorHex: "#ddd8cc",
    gridPrimaryHex: "#b0aa9e",
    gridSecondaryHex: "#d4cfc3",
  },
  "overtec-ink": {
    label: "Obsidian",
    isDark: true,
    backgroundHex: "#111111",
    floorHex: "#0c0c0c",
    gridPrimaryHex: "#6e6a62",
    gridSecondaryHex: "#2a2a2a",
  },
  "light-gallery": {
    label: "Chalk",
    isDark: false,
    backgroundHex: "#f6f3eb",
    floorHex: "#e6e2d6",
    gridPrimaryHex: "#b7b1a5",
    gridSecondaryHex: "#ddd8cc",
  },
};
