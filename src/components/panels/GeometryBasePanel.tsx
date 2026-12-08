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
  MAX_PLATE_MM,
  MAX_SCALE_PERCENT,
  MIN_PLATE_MM,
  MIN_SCALE_PERCENT,
  SNAP_FIT_MODES,
  autoPlateFootprint,
  clampScalePercent,
  type BaseSettings,
  type BaseType,
  type DimensionSettings,
  type PlateShape,
  type SnapFitMode,
  type StandingAttachment,
} from "@/types/studio";

interface GeometryBasePanelProps {
  dimensions: DimensionSettings;
  base: BaseSettings;
  aspectRatio: number;
  onScaleChange: (nextScalePercent: number) => void;
  onDimensionsChange: (next: DimensionSettings) => void;
  onBaseChange: (next: BaseSettings) => void;
  onResetPlateSize: () => void;
  onResetStandSize: () => void;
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

function MmAdjust({
  label,
  value,
  min,
  max,
  step,
  onValue,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onValue: (n: number) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const shown = value.toFixed(1);

  const commit = () => {
    if (draft === null) return;
    const trimmed = draft.trim();
    if (trimmed !== "") {
      const parsed = Number(trimmed);
      if (Number.isFinite(parsed)) {
        const clamped = Math.max(min, Math.min(max, parsed));
        onValue(Math.round(clamped * 10) / 10);
      }
    }
    setDraft(null);
  };

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2 text-xs">
        <Label className="font-normal text-[#392d37]">{label}</Label>
        <div className="relative w-[4.75rem] shrink-0">
          <Input
            aria-label={label}
            type="text"
            inputMode="decimal"
            value={draft ?? shown}
            onFocus={(e) => {
              setDraft(shown);
              e.currentTarget.select();
            }}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={commit}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                commit();
                e.currentTarget.blur();
              } else if (e.key === "Escape") {
                setDraft(null);
                e.currentTarget.blur();
              }
            }}
            className="h-7 rounded-md border-[#c5cabb] bg-[#e8ecdd] pr-6 text-right font-mono text-[11px] text-[#392d37]"
          />
          <span className="pointer-events-none absolute top-1/2 right-1.5 -translate-y-1/2 font-mono text-[10px] text-[#6f6870]">
            mm
          </span>
        </div>
      </div>
      <Slider
        min={min}
        max={max}
        step={step}
        value={[Math.max(min, Math.min(max, value))]}
        onValueChange={(v) => {
          const next = Array.isArray(v) ? v[0] : v;
          if (typeof next === "number") {
            setDraft(null);
            onValue(next);
          }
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
  onResetPlateSize,
  onResetStandSize,
}: GeometryBasePanelProps) {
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

  const showCornerRadius =
    base.baseType === "standing-base" || base.plateShape === "rounded-rect";
  const artWidthMm =
    dimensions.widthMm +
    (dimensions.includeFrame ? dimensions.frameWidthMm * 2 : 0);
  const artHeightMm =
    dimensions.heightMm +
    (dimensions.includeFrame ? dimensions.frameWidthMm * 2 : 0);
  const fittedPlate = autoPlateFootprint({
    artWidthMm,
    artHeightMm,
    plateMarginMm: base.plateMarginMm,
    plateShape: base.plateShape,
    hasNameTag: base.nameTagText.trim().length > 0,
  });
  const plateWidthMm = base.plateWidthMm ?? fittedPlate.widthMm;
  const plateDepthMm =
    base.plateShape === "circle"
      ? plateWidthMm
      : (base.plateDepthMm ?? fittedPlate.depthMm);
  const plateSizeCustom =
    base.plateWidthMm != null ||
    (base.plateShape !== "circle" && base.plateDepthMm != null) ||
    (base.plateShape === "contour-fitted" && base.plateMarginCustom);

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
          Artwork aspect stays locked to the image. Plate width and depth are
          set on their own and stay put when scale changes.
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
          min={2.0}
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

      {/* Base & Stand Hardware */}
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

            {base.plateShape === "contour-fitted" ? (
              <MmAdjust
                label="Border"
                value={base.plateMarginMm}
                min={2}
                max={30}
                step={0.5}
                onValue={(plateMarginMm) =>
                  onBaseChange({
                    ...base,
                    plateMarginMm,
                    plateMarginCustom: true,
                  })
                }
              />
            ) : base.plateShape === "circle" ? (
              <MmAdjust
                label="Diameter"
                value={plateWidthMm}
                min={MIN_PLATE_MM}
                max={MAX_PLATE_MM}
                step={1}
                onValue={(diameterMm) =>
                  onBaseChange({
                    ...base,
                    plateWidthMm: diameterMm,
                    plateDepthMm: diameterMm,
                  })
                }
              />
            ) : (
              <div className="grid grid-cols-2 gap-3">
                <MmAdjust
                  label="Width"
                  value={plateWidthMm}
                  min={MIN_PLATE_MM}
                  max={MAX_PLATE_MM}
                  step={1}
                  onValue={(nextWidth) =>
                    onBaseChange({ ...base, plateWidthMm: nextWidth })
                  }
                />
                <MmAdjust
                  label="Depth"
                  value={plateDepthMm}
                  min={MIN_PLATE_MM}
                  max={MAX_PLATE_MM}
                  step={1}
                  onValue={(nextDepth) =>
                    onBaseChange({ ...base, plateDepthMm: nextDepth })
                  }
                />
              </div>
            )}

            {plateSizeCustom && (
              <button
                type="button"
                onClick={onResetPlateSize}
                className="cursor-pointer border-b border-transparent text-[11px] text-[#6f6870] hover:border-[#392d37] hover:text-[#392d37]"
              >
                Match artwork
              </button>
            )}
            {base.plateShape !== "contour-fitted" &&
              (base.plateShape === "circle"
                ? plateWidthMm + 0.5 <
                  Math.hypot(artWidthMm, artHeightMm)
                : plateWidthMm + 0.5 < artWidthMm ||
                  plateDepthMm + 0.5 < artHeightMm) && (
                <p className="text-[11px] text-[#392d37]">
                  This plate is smaller than the artwork, so the polyline
                  extends past the edge.
                </p>
              )}

            <ParamSlider
              label="Plate thickness"
              value={base.plateThicknessMm}
              min={base.evaPadsEnabled ? 2.2 : 1.2}
              max={10}
              step={0.2}
              onValue={(plateThicknessMm) =>
                onBaseChange({ ...base, plateThicknessMm })
              }
            />
          </div>
        ) : (
          <div className="space-y-4">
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

            <div className="space-y-3">
              <MmAdjust
                label="Width"
                value={base.standWidthMm}
                min={50}
                max={MAX_PLATE_MM}
                step={1}
                onValue={(standWidthMm) =>
                  onBaseChange({ ...base, standWidthMm, standSizeCustom: true })
                }
              />
              <MmAdjust
                label="Depth"
                value={base.standDepthMm}
                min={24}
                max={140}
                step={1}
                onValue={(standDepthMm) =>
                  onBaseChange({ ...base, standDepthMm, standSizeCustom: true })
                }
              />
              <MmAdjust
                label="Height"
                value={base.standHeightMm}
                min={10}
                max={40}
                step={0.5}
                onValue={(standHeightMm) =>
                  onBaseChange({
                    ...base,
                    standHeightMm,
                    standSizeCustom: true,
                  })
                }
              />
            </div>
            <p className="text-[11px] text-[#6f6870]">
              Pedestal footprint. A size smaller than the polyline is raised
              just enough for the artwork to seat.
            </p>
            {base.standSizeCustom && (
              <button
                type="button"
                onClick={onResetStandSize}
                className="cursor-pointer border-b border-transparent text-[11px] text-[#6f6870] hover:border-[#392d37] hover:text-[#392d37]"
              >
                Match artwork
              </button>
            )}

            {base.standingAttachment === "slotted-separate" && (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#392d37]">Snap-fit clearance</span>
                  <span className="font-mono text-[11px] text-[#6f6870]">
                    +{base.slotClearanceMm.toFixed(2)} mm
                  </span>
                </div>
                <div className="grid grid-cols-3 border-b border-[#c5cabb]">
                  {(Object.keys(SNAP_FIT_MODES) as SnapFitMode[]).map((mode) => {
                    const cfg = SNAP_FIT_MODES[mode];
                    const active = base.snapFitMode === mode;
                    return (
                      <button
                        key={mode}
                        type="button"
                        onClick={() =>
                          onBaseChange({
                            ...base,
                            snapFitMode: mode,
                            slotClearanceMm: cfg.clearanceMm,
                          })
                        }
                        className={`-mb-px cursor-pointer border-b-2 px-1.5 py-1.5 text-[11px] transition-colors ${
                          active
                            ? "border-[#392d37] font-medium text-[#392d37]"
                            : "border-transparent text-[#6f6870] hover:text-[#392d37]"
                        }`}
                      >
                        {cfg.label}
                      </button>
                    );
                  })}
                </div>
                <p className="text-[11px] text-[#6f6870]">
                  Hollow print with {base.slotDepthMm.toFixed(0)} mm rail &amp;
                  X-axis detent snap lock.
                </p>
              </div>
            )}
          </div>
        )}

        {showCornerRadius && (
          <ParamSlider
            label="Corner radius"
            value={base.cornerRadiusMm}
            min={0}
            max={18}
            step={0.5}
            onValue={(cornerRadiusMm) =>
              onBaseChange({ ...base, cornerRadiusMm })
            }
          />
        )}

        {/* EVA Anti-Slip Pad Pockets */}
        <div className="space-y-2.5 pt-1">
          <div className="flex items-start justify-between gap-3">
            <div>
              <Label
                htmlFor="switch-eva-pads"
                className="cursor-pointer text-xs font-normal text-[#392d37]"
              >
                EVA anti-slip pads
              </Label>
              <p className="text-[11px] text-[#6f6870]">
                4 × Ø{base.evaPadDiameterMm.toFixed(0)} mm ×{" "}
                {base.evaPadDepthMm.toFixed(1)} mm underside pockets
              </p>
            </div>
            <Switch
              id="switch-eva-pads"
              checked={base.evaPadsEnabled}
              onCheckedChange={(checked) =>
                onBaseChange({
                  ...base,
                  evaPadsEnabled: checked,
                  plateThicknessMm:
                    checked && base.plateThicknessMm < 2.2
                      ? 3.0
                      : base.plateThicknessMm,
                })
              }
            />
          </div>

          {base.evaPadsEnabled && (
            <div className="flex items-center gap-3 text-[11px] text-[#6f6870]">
              <span>Pad size</span>
              {[8, 10, 12].map((dia) => (
                <button
                  key={dia}
                  type="button"
                  onClick={() =>
                    onBaseChange({ ...base, evaPadDiameterMm: dia })
                  }
                  className={`cursor-pointer border-b font-mono transition-colors ${
                    base.evaPadDiameterMm === dia
                      ? "border-[#392d37] text-[#392d37]"
                      : "border-transparent hover:border-[#392d37] hover:text-[#392d37]"
                  }`}
                >
                  Ø{dia} mm
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Raised 3D Name Tag */}
        <div className="space-y-1.5 pt-1">
          <div className="flex items-center justify-between">
            <Label
              htmlFor="input-name-tag"
              className="text-xs font-normal text-[#392d37]"
            >
              Name tag
            </Label>
            {base.nameTagText.trim().length > 0 && (
              <button
                type="button"
                onClick={() => onBaseChange({ ...base, nameTagText: "" })}
                className="cursor-pointer border-b border-transparent text-[11px] text-[#6f6870] hover:border-[#392d37] hover:text-[#392d37]"
              >
                Clear
              </button>
            )}
          </div>
          <Input
            id="input-name-tag"
            type="text"
            maxLength={36}
            placeholder="Optional, e.g. Hong Kong · 2026"
            value={base.nameTagText}
            onChange={(e) =>
              onBaseChange({ ...base, nameTagText: e.target.value })
            }
            className="h-8 rounded-md border-[#c5cabb] bg-[#e8ecdd] text-xs text-[#392d37] placeholder:text-[#6f6870]/65"
          />
          <p className="text-[11px] text-[#6f6870]">
            Raised 1.0 mm embossed 3D text on front base ledge.
          </p>
        </div>
      </div>
    </div>
  );
}
