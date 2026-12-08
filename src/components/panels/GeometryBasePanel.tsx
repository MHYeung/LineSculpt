"use client";

import React, { useState } from "react";
import { Lock } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import {
  MAX_SCALE_PERCENT,
  MIN_SCALE_PERCENT,
  clampScalePercent,
  type BaseSettings,
  type BaseType,
  type DimensionSettings,
  type PlateShape,
  type StandingAttachment,
} from "@/types/studio";

interface GeometryBasePanelProps {
  dimensions: DimensionSettings;
  base: BaseSettings;
  aspectRatio: number;
  onScaleChange: (nextScalePercent: number) => void;
  onDimensionsChange: (next: DimensionSettings) => void;
  onBaseChange: (next: BaseSettings) => void;
}

function ParamSlider({
  label,
  value,
  min,
  max,
  step,
  unit = "mm",
  onValue,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit?: string;
  onValue: (n: number) => void;
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs">
        <Label className="font-normal text-[#392d37]">{label}</Label>
        <span className="font-mono text-[11px] text-[#6f6870]">
          {step < 0.1 ? value.toFixed(2) : value.toFixed(1)} {unit}
        </span>
      </div>
      <Slider
        min={min}
        max={max}
        step={step}
        value={[value]}
        onValueChange={(v) => {
          const next = Array.isArray(v) ? v[0] : v;
          if (typeof next === "number") onValue(next);
        }}
      />
    </div>
  );
}

const PLATE_SHAPE_LABELS: Record<PlateShape, string> = {
  "rounded-rect": "Rounded rectangle",
  rectangle: "Sharp rectangle",
  circle: "Circular medallion",
  "contour-fitted": "Contour-fitted silhouette",
};

const ATTACHMENT_LABELS: Record<StandingAttachment, string> = {
  "slotted-separate": "Slotted separate stand",
  "fused-pedestal": "Fused one-piece pedestal",
};

export function GeometryBasePanel({
  dimensions,
  base,
  onScaleChange,
  onDimensionsChange,
  onBaseChange,
}: GeometryBasePanelProps) {
  // Draft buffer prevents mid-typing snap-back when clearing or entering multi-digit numbers
  const [scaleDraft, setScaleDraft] = useState<string | null>(null);

  const commitScaleDraft = () => {
    if (scaleDraft === null) return;
    const trimmed = scaleDraft.trim();
    if (trimmed !== "") {
      const parsed = Number(trimmed);
      if (Number.isFinite(parsed)) {
        onScaleChange(clampScalePercent(parsed));
      }
    }
    setScaleDraft(null);
  };

  return (
    <div className="space-y-6">
      {/* Unified Aspect-Locked Scale */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-medium uppercase tracking-[0.08em] text-[#6f6870]">
            Scale
          </span>
          <span className="flex items-center gap-1 font-mono text-[11px] text-[#392d37]">
            <Lock className="size-3 text-[#6f6870]" />
            {dimensions.widthMm.toFixed(1)} × {dimensions.heightMm.toFixed(1)}{" "}
            mm
          </span>
        </div>

        <div className="flex items-center gap-3">
          <Slider
            className="flex-1"
            min={MIN_SCALE_PERCENT}
            max={MAX_SCALE_PERCENT}
            step={1}
            value={[dimensions.scalePercent]}
            onValueChange={(v) => {
              const next = Array.isArray(v) ? v[0] : v;
              if (typeof next === "number") {
                setScaleDraft(null);
                onScaleChange(next);
              }
            }}
          />
          <div className="relative w-20 shrink-0">
            <Input
              aria-label="Scale percentage"
              type="text"
              inputMode="numeric"
              value={scaleDraft ?? String(dimensions.scalePercent)}
              onFocus={(e) => {
                setScaleDraft(String(dimensions.scalePercent));
                e.currentTarget.select();
              }}
              onChange={(e) => {
                const raw = e.target.value;
                setScaleDraft(raw);
                const parsed = Number(raw.trim());
                if (
                  raw.trim() !== "" &&
                  Number.isFinite(parsed) &&
                  parsed >= MIN_SCALE_PERCENT &&
                  parsed <= MAX_SCALE_PERCENT
                ) {
                  onScaleChange(Math.round(parsed));
                }
              }}
              onBlur={commitScaleDraft}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  commitScaleDraft();
                  e.currentTarget.blur();
                } else if (e.key === "Escape") {
                  setScaleDraft(null);
                  e.currentTarget.blur();
                }
              }}
              className="h-8 rounded-md border-[#c5cabb] bg-[#e8ecdd] pr-6 text-right font-mono text-xs text-[#392d37]"
            />
            <span className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 font-mono text-[11px] text-[#6f6870]">
              %
            </span>
          </div>
        </div>

        <div className="flex items-center gap-3 text-[11px] text-[#6f6870]">
          <span>Presets</span>
          {[75, 100, 150, 200].map((pct) => (
            <button
              key={pct}
              type="button"
              onClick={() => {
                setScaleDraft(null);
                onScaleChange(pct);
              }}
              className={`cursor-pointer border-b font-mono transition-colors ${
                dimensions.scalePercent === pct
                  ? "border-[#392d37] text-[#392d37]"
                  : "border-transparent hover:border-[#392d37] hover:text-[#392d37]"
              }`}
            >
              {pct}%
            </button>
          ))}
        </div>

        <p className="text-[11px] text-[#6f6870]">
          Aspect ratio locked to source image; scales polyline and base
          together.
        </p>
      </div>

      <Separator className="bg-[#c5cabb]/75" />

      {/* Extrusion */}
      <div className="space-y-4">
        <span className="block text-[11px] font-medium uppercase tracking-[0.08em] text-[#6f6870]">
          Polyline Extrusion
        </span>

        <ParamSlider
          label="Stroke width"
          value={dimensions.strokeWidthMm}
          min={0.4}
          max={6.0}
          step={0.1}
          onValue={(strokeWidthMm) =>
            onDimensionsChange({ ...dimensions, strokeWidthMm })
          }
        />

        <ParamSlider
          label="Extrusion thickness"
          value={dimensions.extrusionDepthMm}
          min={1.0}
          max={20.0}
          step={0.2}
          onValue={(extrusionDepthMm) =>
            onDimensionsChange({
              ...dimensions,
              extrusionDepthMm,
              frameDepthMm: extrusionDepthMm,
            })
          }
        />

        <div className="flex items-center justify-between pt-0.5">
          <Label
            htmlFor="switch-outer-frame"
            className="cursor-pointer text-xs font-normal text-[#392d37]"
          >
            Outer border frame
          </Label>
          <Switch
            id="switch-outer-frame"
            checked={dimensions.includeFrame}
            onCheckedChange={(checked) =>
              onDimensionsChange({ ...dimensions, includeFrame: checked })
            }
          />
        </div>
      </div>

      <Separator className="bg-[#c5cabb]/75" />

      {/* Minimal Base / Stand */}
      <div className="space-y-4">
        <span className="block text-[11px] font-medium uppercase tracking-[0.08em] text-[#6f6870]">
          Base &amp; Stand
        </span>

        <div className="grid grid-cols-2 border-b border-[#c5cabb]">
          {(
            [
              ["flat-plate", "Flat Plate"],
              ["standing-base", "Upright Stand"],
            ] as Array<[BaseType, string]>
          ).map(([type, label]) => (
            <button
              key={type}
              type="button"
              onClick={() => onBaseChange({ ...base, baseType: type })}
              className={`-mb-px cursor-pointer border-b-2 px-2 py-1.5 text-xs transition-colors ${
                base.baseType === type
                  ? "border-[#392d37] font-medium text-[#392d37]"
                  : "border-transparent text-[#6f6870] hover:text-[#392d37]"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {base.baseType === "flat-plate" ? (
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label className="text-xs font-normal text-[#6f6870]">
                Plate shape
              </Label>
              <Select
                value={base.plateShape}
                onValueChange={(v) => {
                  if (v) onBaseChange({ ...base, plateShape: v as PlateShape });
                }}
              >
                <SelectTrigger className="w-full rounded-md border-[#c5cabb] bg-[#e8ecdd] text-xs text-[#392d37]">
                  <SelectValue>{PLATE_SHAPE_LABELS[base.plateShape]}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="rounded-rect">Rounded rectangle</SelectItem>
                  <SelectItem value="rectangle">Sharp rectangle</SelectItem>
                  <SelectItem value="circle">Circular medallion</SelectItem>
                  <SelectItem value="contour-fitted">
                    Contour-fitted silhouette
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>

            <ParamSlider
              label="Plate thickness"
              value={base.plateThicknessMm}
              min={1.2}
              max={10}
              step={0.2}
              onValue={(plateThicknessMm) =>
                onBaseChange({ ...base, plateThicknessMm })
              }
            />

            <p className="text-[11px] leading-relaxed text-[#6f6870]">
              Plate margin ({base.plateMarginMm.toFixed(1)} mm) scales
              proportionally with artwork.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label className="text-xs font-normal text-[#6f6870]">
                Attachment
              </Label>
              <Select
                value={base.standingAttachment}
                onValueChange={(v) => {
                  if (v)
                    onBaseChange({
                      ...base,
                      standingAttachment: v as StandingAttachment,
                    });
                }}
              >
                <SelectTrigger className="w-full rounded-md border-[#c5cabb] bg-[#e8ecdd] text-xs text-[#392d37]">
                  <SelectValue>
                    {ATTACHMENT_LABELS[base.standingAttachment]}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="slotted-separate">
                    Slotted separate stand
                  </SelectItem>
                  <SelectItem value="fused-pedestal">
                    Fused one-piece pedestal
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>

            <p className="text-[11px] leading-relaxed text-[#6f6870]">
              Hollow open-air upright print — pedestal ({base.standWidthMm.toFixed(0)}{" "}
              × {base.standDepthMm.toFixed(0)} × {base.standHeightMm.toFixed(0)}{" "}
              mm) scales proportionally with artwork.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
