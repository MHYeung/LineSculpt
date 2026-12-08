"use client";

import React from "react";
import { Lock, Unlock } from "lucide-react";
import { Button } from "@/components/ui/button";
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
        <Label className="text-zinc-300">{label}</Label>
        <span className="font-mono text-zinc-400">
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
    <div className="space-y-5">
      {/* Dimensions */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <Label className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
            Artwork Dimensions (mm)
          </Label>
          <Button
            variant="ghost"
            size="xs"
            onClick={() =>
              onDimensionsChange({
                ...dimensions,
                lockAspectRatio: !dimensions.lockAspectRatio,
              })
            }
            title="Toggle aspect ratio lock"
          >
            {dimensions.lockAspectRatio ? (
              <>
                <Lock className="size-3 text-primary" />
                <span className="text-[11px]">Locked</span>
              </>
            ) : (
              <>
                <Unlock className="size-3 text-zinc-400" />
                <span className="text-[11px]">Free</span>
              </>
            )}
          </Button>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div className="space-y-1">
            <Label className="text-[11px] text-zinc-400">Width (mm)</Label>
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
              className="h-8 font-mono text-xs"
            />
          </div>
          <div className="space-y-1">
            <Label className="text-[11px] text-zinc-400">Height (mm)</Label>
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
              className="h-8 font-mono text-xs"
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {[
            { label: "Coaster 90mm", w: 90 },
            { label: "Desk 130mm", w: 130 },
            { label: "Wall 180mm", w: 180 },
          ].map((preset) => (
            <Button
              key={preset.label}
              variant="outline"
              size="xs"
              onClick={() => setWidth(preset.w)}
            >
              {preset.label}
            </Button>
          ))}
        </div>
      </div>

      <Separator />

      {/* Polyline Extrusion */}
      <div className="space-y-3.5">
        <Label className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
          Polyline Extrusion
        </Label>

        <ParamSlider
          label="Polyline Stroke Width"
          value={dimensions.strokeWidthMm}
          min={0.4}
          max={6.0}
          step={0.1}
          onValue={(strokeWidthMm) =>
            onDimensionsChange({ ...dimensions, strokeWidthMm })
          }
        />

        <ParamSlider
          label="Extrusion Thickness"
          value={dimensions.extrusionDepthMm}
          min={1.0}
          max={20.0}
          step={0.2}
          onValue={(extrusionDepthMm) =>
            onDimensionsChange({ ...dimensions, extrusionDepthMm })
          }
        />

        <div className="flex items-center justify-between pt-1">
          <Label className="text-xs text-zinc-300">Add Outer Border Frame</Label>
          <Switch
            checked={dimensions.includeFrame}
            onCheckedChange={(checked) =>
              onDimensionsChange({ ...dimensions, includeFrame: checked })
            }
          />
        </div>

        {dimensions.includeFrame && (
          <div className="space-y-3 rounded-lg border border-zinc-800 bg-zinc-900/50 p-3">
            <ParamSlider
              label="Frame Border Width"
              value={dimensions.frameWidthMm}
              min={1.2}
              max={10}
              step={0.2}
              onValue={(frameWidthMm) =>
                onDimensionsChange({ ...dimensions, frameWidthMm })
              }
            />
            <ParamSlider
              label="Frame Thickness"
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

      <Separator />

      {/* Base Builder */}
      <div className="space-y-3.5">
        <Label className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
          3D Print Base / Stand
        </Label>

        <div className="grid grid-cols-2 gap-1 rounded-lg bg-zinc-900 p-1">
          {(
            [
              ["flat-plate", "Flat Backing Plate"],
              ["standing-base", "Upright Stand"],
            ] as Array<[BaseType, string]>
          ).map(([type, label]) => (
            <button
              key={type}
              type="button"
              onClick={() => onBaseChange({ ...base, baseType: type })}
              className={`rounded-md px-2 py-1.5 text-xs font-medium transition-colors ${
                base.baseType === type
                  ? "bg-primary text-primary-foreground shadow-sm"
                  : "text-zinc-400 hover:text-zinc-200"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {base.baseType === "flat-plate" ? (
          <div className="space-y-3.5">
            <div className="space-y-1.5">
              <Label className="text-xs text-zinc-300">Plate Shape</Label>
              <Select
                value={base.plateShape}
                onValueChange={(v) => {
                  if (v) onBaseChange({ ...base, plateShape: v as PlateShape });
                }}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="rounded-rect">Rounded Rectangle</SelectItem>
                  <SelectItem value="rectangle">Sharp Rectangle</SelectItem>
                  <SelectItem value="circle">Circular Medallion</SelectItem>
                  <SelectItem value="contour-fitted">Contour-Fitted Silhouette</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <ParamSlider
              label="Plate Thickness"
              value={base.plateThicknessMm}
              min={1.2}
              max={10}
              step={0.2}
              onValue={(plateThicknessMm) =>
                onBaseChange({ ...base, plateThicknessMm })
              }
            />

            <ParamSlider
              label="Plate Margin Padding"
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
                label="Corner Radius"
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
          <div className="space-y-3.5">
            <div className="space-y-1.5">
              <Label className="text-xs text-zinc-300">Stand Attachment</Label>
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
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="slotted-separate">
                    Slotted Separate Stand (Print Flat)
                  </SelectItem>
                  <SelectItem value="fused-pedestal">
                    Fused One-Piece Pedestal
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="flex items-center justify-between">
              <Label className="text-xs text-zinc-300">
                Structural Back Connector
              </Label>
              <Switch
                checked={base.includeBackConnector}
                onCheckedChange={(checked) =>
                  onBaseChange({ ...base, includeBackConnector: checked })
                }
              />
            </div>

            {base.includeBackConnector && (
              <ParamSlider
                label="Back Connector Thickness"
                value={base.connectorThicknessMm}
                min={0.6}
                max={3.0}
                step={0.2}
                onValue={(connectorThicknessMm) =>
                  onBaseChange({ ...base, connectorThicknessMm })
                }
              />
            )}

            <ParamSlider
              label="Stand Width"
              value={base.standWidthMm}
              min={40}
              max={280}
              step={2}
              onValue={(standWidthMm) =>
                onBaseChange({ ...base, standWidthMm })
              }
            />

            <ParamSlider
              label="Stand Depth (Stability)"
              value={base.standDepthMm}
              min={18}
              max={80}
              step={1}
              onValue={(standDepthMm) =>
                onBaseChange({ ...base, standDepthMm })
              }
            />

            <ParamSlider
              label="Stand Height"
              value={base.standHeightMm}
              min={6}
              max={26}
              step={0.5}
              onValue={(standHeightMm) =>
                onBaseChange({ ...base, standHeightMm })
              }
            />

            {base.standingAttachment === "slotted-separate" && (
              <div className="space-y-3 rounded-lg border border-zinc-800 bg-zinc-900/50 p-3">
                <ParamSlider
                  label="Slot Depth"
                  value={base.slotDepthMm}
                  min={3}
                  max={14}
                  step={0.5}
                  onValue={(slotDepthMm) =>
                    onBaseChange({ ...base, slotDepthMm })
                  }
                />
                <ParamSlider
                  label="Slot Fit Clearance"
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
