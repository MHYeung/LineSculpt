"use client";

import React from "react";
import { Lock, Unlock } from "lucide-react";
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
import type {
  BaseSettings,
  BaseType,
  DimensionSettings,
  PlateShape,
  StandingAttachment,
} from "@/types/studio";

interface GeometryBasePanelProps {
  dimensions: DimensionSettings;
  base: BaseSettings;
  aspectRatio: number;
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
  aspectRatio,
  onDimensionsChange,
  onBaseChange,
}: GeometryBasePanelProps) {
  const safeRatio = aspectRatio > 0.05 ? aspectRatio : 1;

  const setWidth = (raw: number) => {
    const w = Math.max(20, Math.min(280, raw));
    if (dimensions.lockAspectRatio) {
      const h = Math.max(20, Math.min(280, Math.round((w / safeRatio) * 10) / 10));
      onDimensionsChange({ ...dimensions, widthMm: w, heightMm: h });
    } else {
      onDimensionsChange({ ...dimensions, widthMm: w });
    }
  };

  const setHeight = (raw: number) => {
    const h = Math.max(20, Math.min(280, raw));
    if (dimensions.lockAspectRatio) {
      const w = Math.max(20, Math.min(280, Math.round(h * safeRatio * 10) / 10));
      onDimensionsChange({ ...dimensions, widthMm: w, heightMm: h });
    } else {
      onDimensionsChange({ ...dimensions, heightMm: h });
    }
  };

  return (
    <div className="space-y-6">
      {/* Dimensions */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-medium uppercase tracking-[0.08em] text-[#6f6870]">
            Dimensions (mm)
          </span>
          <button
            type="button"
            onClick={() =>
              onDimensionsChange({
                ...dimensions,
                lockAspectRatio: !dimensions.lockAspectRatio,
              })
            }
            className="flex cursor-pointer items-center gap-1 text-[11px] text-[#6f6870] transition-colors hover:text-[#392d37]"
          >
            {dimensions.lockAspectRatio ? (
              <>
                <Lock className="size-3 text-[#392d37]" />
                <span>Locked</span>
              </>
            ) : (
              <>
                <Unlock className="size-3" />
                <span>Unlocked</span>
              </>
            )}
          </button>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1">
            <Label className="text-[11px] font-normal text-[#6f6870]">
              Width
            </Label>
            <Input
              type="number"
              min={20}
              max={280}
              step={1}
              value={dimensions.widthMm}
              onChange={(e) => {
                const n = Number(e.target.value);
                if (Number.isFinite(n)) setWidth(n);
              }}
              className="h-8 rounded-md border-[#c5cabb] bg-[#e8ecdd] font-mono text-xs text-[#392d37]"
            />
          </div>
          <div className="space-y-1">
            <Label className="text-[11px] font-normal text-[#6f6870]">
              Height
            </Label>
            <Input
              type="number"
              min={20}
              max={280}
              step={1}
              value={dimensions.heightMm}
              onChange={(e) => {
                const n = Number(e.target.value);
                if (Number.isFinite(n)) setHeight(n);
              }}
              className="h-8 rounded-md border-[#c5cabb] bg-[#e8ecdd] font-mono text-xs text-[#392d37]"
            />
          </div>
        </div>

        <div className="flex items-center gap-3 text-[11px] text-[#6f6870]">
          <span>Presets</span>
          {[
            { label: "90 mm", w: 90 },
            { label: "130 mm", w: 130 },
            { label: "180 mm", w: 180 },
          ].map((preset) => (
            <button
              key={preset.label}
              type="button"
              onClick={() => setWidth(preset.w)}
              className="cursor-pointer border-b border-transparent font-mono transition-colors hover:border-[#392d37] hover:text-[#392d37]"
            >
              {preset.label}
            </button>
          ))}
        </div>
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
            onDimensionsChange({ ...dimensions, extrusionDepthMm })
          }
        />

        <div className="flex items-center justify-between pt-0.5">
          <Label className="text-xs font-normal text-[#392d37]">
            Outer border frame
          </Label>
          <Switch
            checked={dimensions.includeFrame}
            onCheckedChange={(checked) =>
              onDimensionsChange({ ...dimensions, includeFrame: checked })
            }
          />
        </div>

        {dimensions.includeFrame && (
          <div className="space-y-3.5 border-l border-[#c5cabb] pl-3.5">
            <ParamSlider
              label="Frame width"
              value={dimensions.frameWidthMm}
              min={1.2}
              max={10}
              step={0.2}
              onValue={(frameWidthMm) =>
                onDimensionsChange({ ...dimensions, frameWidthMm })
              }
            />
            <ParamSlider
              label="Frame thickness"
              value={dimensions.frameDepthMm}
              min={1.0}
              max={20}
              step={0.2}
              onValue={(frameDepthMm) =>
                onDimensionsChange({ ...dimensions, frameDepthMm })
              }
            />
          </div>
        )}
      </div>

      <Separator className="bg-[#c5cabb]/75" />

      {/* Base / Stand */}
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

            <ParamSlider
              label="Margin padding"
              value={base.plateMarginMm}
              min={2}
              max={24}
              step={0.5}
              onValue={(plateMarginMm) =>
                onBaseChange({ ...base, plateMarginMm })
              }
            />

            {base.plateShape === "rounded-rect" && (
              <ParamSlider
                label="Corner radius"
                value={base.cornerRadiusMm}
                min={0}
                max={28}
                step={0.5}
                onValue={(cornerRadiusMm) =>
                  onBaseChange({ ...base, cornerRadiusMm })
                }
              />
            )}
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

            <div className="flex items-center justify-between">
              <Label className="text-xs font-normal text-[#392d37]">
                Structural back connector
              </Label>
              <Switch
                checked={base.includeBackConnector}
                onCheckedChange={(checked) =>
                  onBaseChange({ ...base, includeBackConnector: checked })
                }
              />
            </div>

            {base.includeBackConnector && (
              <div className="border-l border-[#c5cabb] pl-3.5">
                <ParamSlider
                  label="Connector thickness"
                  value={base.connectorThicknessMm}
                  min={0.6}
                  max={3.0}
                  step={0.2}
                  onValue={(connectorThicknessMm) =>
                    onBaseChange({ ...base, connectorThicknessMm })
                  }
                />
              </div>
            )}

            <ParamSlider
              label="Stand width"
              value={base.standWidthMm}
              min={40}
              max={280}
              step={2}
              onValue={(standWidthMm) =>
                onBaseChange({ ...base, standWidthMm })
              }
            />

            <ParamSlider
              label="Stand depth"
              value={base.standDepthMm}
              min={18}
              max={80}
              step={1}
              onValue={(standDepthMm) =>
                onBaseChange({ ...base, standDepthMm })
              }
            />

            <ParamSlider
              label="Stand height"
              value={base.standHeightMm}
              min={6}
              max={26}
              step={0.5}
              onValue={(standHeightMm) =>
                onBaseChange({ ...base, standHeightMm })
              }
            />

            {base.standingAttachment === "slotted-separate" && (
              <div className="space-y-3.5 border-l border-[#c5cabb] pl-3.5">
                <ParamSlider
                  label="Slot depth"
                  value={base.slotDepthMm}
                  min={3}
                  max={14}
                  step={0.5}
                  onValue={(slotDepthMm) =>
                    onBaseChange({ ...base, slotDepthMm })
                  }
                />
                <ParamSlider
                  label="Slot fit clearance"
                  value={base.slotClearanceMm}
                  min={0.05}
                  max={0.6}
                  step={0.05}
                  onValue={(slotClearanceMm) =>
                    onBaseChange({ ...base, slotClearanceMm })
                  }
                />
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
