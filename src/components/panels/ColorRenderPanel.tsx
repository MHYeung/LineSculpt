"use client";

import React from "react";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import {
  BACKDROP_PRESETS,
  FILAMENT_SWATCHES,
  FINISH_PRESETS,
} from "@/lib/filamentPresets";
import type {
  BaseSettings,
  ColorSettings,
  DimensionSettings,
  FilamentFinish,
  StudioBackdrop,
} from "@/types/studio";

interface ColorRenderPanelProps {
  colors: ColorSettings;
  dimensions: DimensionSettings;
  base: BaseSettings;
  onChange: (next: ColorSettings) => void;
}

function PartColorRow({
  label,
  value,
  onSelect,
}: {
  label: string;
  value: string;
  onSelect: (hex: string) => void;
}) {
  return (
    <div className="space-y-2 py-3 first:pt-0 last:pb-0">
      <div className="flex items-center justify-between">
        <Label className="text-xs font-medium text-[#111111]">{label}</Label>
        <div className="flex items-center gap-2">
          <span className="font-mono text-[11px] uppercase text-[#6e6a62]">
            {value}
          </span>
          <input
            type="color"
            value={value}
            onChange={(e) => onSelect(e.target.value)}
            aria-label={`${label} color`}
            className="h-5 w-5 cursor-pointer rounded-full border border-[#d4cfc3] bg-transparent p-0"
          />
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {FILAMENT_SWATCHES.map((swatch) => {
          const active = value.toLowerCase() === swatch.hex.toLowerCase();
          return (
            <button
              key={swatch.name}
              type="button"
              title={swatch.name}
              onClick={() => onSelect(swatch.hex)}
              className={`size-4.5 cursor-pointer rounded-full border transition-transform ${
                active
                  ? "scale-110 border-[#111111] ring-2 ring-[#111111]/30"
                  : "border-[#111111]/20 hover:scale-105"
              }`}
              style={{ backgroundColor: swatch.hex }}
            />
          );
        })}
      </div>
    </div>
  );
}

export function ColorRenderPanel({
  colors,
  dimensions,
  base,
  onChange,
}: ColorRenderPanelProps) {
  return (
    <div className="space-y-6">
      {/* Filament Finish */}
      <div className="space-y-2.5">
        <span className="block text-[11px] font-medium uppercase tracking-[0.08em] text-[#6e6a62]">
          Filament Finish
        </span>
        <div className="grid grid-cols-2 gap-x-3 gap-y-2">
          {(Object.keys(FINISH_PRESETS) as FilamentFinish[]).map((key) => {
            const preset = FINISH_PRESETS[key];
            const active = colors.finish === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => onChange({ ...colors, finish: key })}
                className={`cursor-pointer border-b py-1.5 text-left transition-colors ${
                  active
                    ? "border-[#111111] text-[#111111]"
                    : "border-[#d4cfc3]/60 text-[#6e6a62] hover:border-[#111111]/50 hover:text-[#111111]"
                }`}
              >
                <div className={`text-xs ${active ? "font-medium" : ""}`}>
                  {preset.label}
                </div>
                <div className="text-[10px] text-[#6e6a62]">
                  {preset.description}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      <Separator className="bg-[#d4cfc3]/75" />

      {/* Multi-Part 3MF Filament Colors */}
      <div className="space-y-1">
        <span className="block pb-1 text-[11px] font-medium uppercase tracking-[0.08em] text-[#6e6a62]">
          Part Colors (3MF)
        </span>

        <div className="divide-y divide-[#d4cfc3]/60">
          <PartColorRow
            label="Polyline Art"
            value={colors.artworkColor}
            onSelect={(artworkColor) => onChange({ ...colors, artworkColor })}
          />

          <PartColorRow
            label={
              base.baseType === "flat-plate"
                ? "Backing Plate"
                : "Standing Pedestal"
            }
            value={colors.baseColor}
            onSelect={(baseColor) => onChange({ ...colors, baseColor })}
          />

          {dimensions.includeFrame && (
            <PartColorRow
              label="Outer Border Frame"
              value={colors.frameColor}
              onSelect={(frameColor) => onChange({ ...colors, frameColor })}
            />
          )}

          {base.nameTagText.trim().length > 0 && (
            <PartColorRow
              label="Name Tag"
              value={colors.nametagColor}
              onSelect={(nametagColor) => onChange({ ...colors, nametagColor })}
            />
          )}
        </div>
      </div>

      <Separator className="bg-[#d4cfc3]/75" />

      {/* Viewport Backdrop */}
      <div className="space-y-3">
        <span className="block text-[11px] font-medium uppercase tracking-[0.08em] text-[#6e6a62]">
          Viewport Backdrop
        </span>

        <div className="grid grid-cols-3 border-b border-[#d4cfc3]">
          {(Object.keys(BACKDROP_PRESETS) as StudioBackdrop[]).map((key) => {
            const b = BACKDROP_PRESETS[key];
            return (
              <button
                key={key}
                type="button"
                onClick={() => onChange({ ...colors, backdrop: key })}
                className={`-mb-px cursor-pointer border-b-2 px-2 py-1.5 text-xs transition-colors ${
                  colors.backdrop === key
                    ? "border-[#111111] font-medium text-[#111111]"
                    : "border-transparent text-[#6e6a62] hover:text-[#111111]"
                }`}
              >
                {b.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center justify-between pt-1">
          <Label className="text-xs font-normal text-[#111111]">
            Show 220 × 220 mm bed grid
          </Label>
          <Switch
            checked={colors.showBuildPlate}
            onCheckedChange={(checked) =>
              onChange({ ...colors, showBuildPlate: checked })
            }
          />
        </div>
      </div>
    </div>
  );
}
