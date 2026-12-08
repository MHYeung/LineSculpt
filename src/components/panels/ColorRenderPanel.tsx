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

function PartColorPicker({
  label,
  value,
  onSelect,
}: {
  label: string;
  value: string;
  onSelect: (hex: string) => void;
}) {
  return (
    <div className="space-y-2 rounded-lg border border-zinc-800/80 bg-zinc-900/40 p-2.5">
      <div className="flex items-center justify-between">
        <Label className="text-xs font-medium text-zinc-200">{label}</Label>
        <div className="flex items-center gap-2">
          <span className="font-mono text-[11px] uppercase text-zinc-400">
            {value}
          </span>
          <input
            type="color"
            value={value}
            onChange={(e) => onSelect(e.target.value)}
            aria-label={`${label} color`}
            className="h-6 w-7 cursor-pointer rounded border border-zinc-700 bg-transparent p-0"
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
              className={`size-5 rounded-full border transition-transform ${
                active
                  ? "scale-110 border-white ring-2 ring-primary/60"
                  : "border-white/20 hover:scale-105"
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
    <div className="space-y-5">
      {/* Filament Finish */}
      <div className="space-y-2.5">
        <Label className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
          Filament Material Finish
        </Label>
        <div className="grid grid-cols-2 gap-1.5">
          {(Object.keys(FINISH_PRESETS) as FilamentFinish[]).map((key) => {
            const preset = FINISH_PRESETS[key];
            const active = colors.finish === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => onChange({ ...colors, finish: key })}
                className={`rounded-lg border px-2.5 py-2 text-left transition-colors ${
                  active
                    ? "border-primary bg-primary/15 text-white"
                    : "border-zinc-800 bg-zinc-900/50 text-zinc-300 hover:border-zinc-700"
                }`}
              >
                <div className="text-xs font-medium">{preset.label}</div>
                <div className="text-[10px] text-zinc-400">
                  {preset.description}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      <Separator />

      {/* Multi-Part Filament Colors */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <Label className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
            Part Filament Colors (3MF)
          </Label>
        </div>

        <PartColorPicker
          label="Polyline Art"
          value={colors.artworkColor}
          onSelect={(artworkColor) => onChange({ ...colors, artworkColor })}
        />

        <PartColorPicker
          label={
            base.baseType === "flat-plate"
              ? "Backing Plate"
              : "Standing Pedestal"
          }
          value={colors.baseColor}
          onSelect={(baseColor) => onChange({ ...colors, baseColor })}
        />

        {dimensions.includeFrame && (
          <PartColorPicker
            label="Outer Border Frame"
            value={colors.frameColor}
            onSelect={(frameColor) => onChange({ ...colors, frameColor })}
          />
        )}

        {base.baseType === "standing-base" && base.includeBackConnector && (
          <PartColorPicker
            label="Back Structural Connector"
            value={colors.connectorColor}
            onSelect={(connectorColor) =>
              onChange({ ...colors, connectorColor })
            }
          />
        )}
      </div>

      <Separator />

      {/* Studio Backdrop & Grid */}
      <div className="space-y-3">
        <Label className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
          Studio Lighting & Bed
        </Label>

        <div className="grid grid-cols-3 gap-1 rounded-lg bg-zinc-900 p-1">
          {(Object.keys(BACKDROP_PRESETS) as StudioBackdrop[]).map((key) => {
            const b = BACKDROP_PRESETS[key];
            return (
              <button
                key={key}
                type="button"
                onClick={() => onChange({ ...colors, backdrop: key })}
                className={`rounded-md px-2 py-1.5 text-[11px] font-medium transition-colors ${
                  colors.backdrop === key
                    ? "bg-primary text-primary-foreground"
                    : "text-zinc-400 hover:text-zinc-200"
                }`}
              >
                {b.label.split(" ")[0]}
              </button>
            );
          })}
        </div>

        <div className="flex items-center justify-between">
          <Label className="text-xs text-zinc-300">
            Show 220×220 mm Build Plate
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
