"use client";

import React, { useRef } from "react";
import { ImagePlus } from "lucide-react";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { SAMPLE_ARTWORKS } from "@/lib/samples";
import type { OutlineMode, OutlineSettings } from "@/types/studio";

interface OutlinePanelProps {
  settings: OutlineSettings;
  onChange: (next: OutlineSettings) => void;
  onUploadFile: (file: File) => void;
  onSelectSample: (sampleId: string) => void;
  activeSampleId: string | null;
  imageName: string;
}

function ControlSlider({
  label,
  value,
  min,
  max,
  step,
  suffix = "",
  onValue,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  suffix?: string;
  onValue: (n: number) => void;
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs">
        <Label className="font-normal text-[#392d37]">{label}</Label>
        <span className="font-mono text-[11px] text-[#6f6870]">
          {Number.isInteger(step) ? value.toFixed(0) : value.toFixed(1)}
          {suffix}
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

export function OutlinePanel({
  settings,
  onChange,
  onUploadFile,
  onSelectSample,
  activeSampleId,
  imageName,
}: OutlinePanelProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (file) onUploadFile(file);
  };

  return (
    <div className="space-y-6">
      {/* Source Image */}
      <div className="space-y-3">
        <div className="flex items-baseline justify-between">
          <span className="text-[11px] font-medium uppercase tracking-[0.08em] text-[#6f6870]">
            Source Image
          </span>
          <span className="max-w-44 truncate text-[11px] text-[#6f6870]">
            {imageName}
          </span>
        </div>

        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
          className="group flex cursor-pointer items-center justify-center gap-2.5 rounded-md border border-dashed border-[#c5cabb] px-3 py-3.5 text-left transition-colors hover:border-[#392d37]"
        >
          <ImagePlus className="size-4 shrink-0 text-[#6f6870] transition-colors group-hover:text-[#392d37]" />
          <div className="min-w-0">
            <p className="text-xs font-medium text-[#392d37]">
              Drop image or browse
            </p>
            <p className="text-[11px] text-[#6f6870]">
              PNG, JPG, WebP, SVG · local processing
            </p>
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onUploadFile(file);
              e.target.value = "";
            }}
          />
        </div>

        {/* Sample Gallery — minimal inline list */}
        <div className="space-y-1.5">
          <span className="block text-[11px] text-[#6f6870]">Samples</span>
          <div className="grid grid-cols-2 gap-x-3 gap-y-1">
            {SAMPLE_ARTWORKS.map((sample) => {
              const active = activeSampleId === sample.id;
              return (
                <button
                  key={sample.id}
                  type="button"
                  onClick={() => onSelectSample(sample.id)}
                  className={`cursor-pointer border-b py-1 text-left text-xs transition-colors ${
                    active
                      ? "border-[#392d37] font-medium text-[#392d37]"
                      : "border-transparent text-[#6f6870] hover:border-[#c5cabb] hover:text-[#392d37]"
                  }`}
                >
                  {sample.name}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <Separator className="bg-[#c5cabb]/75" />

      {/* Extraction Mode */}
      <div className="space-y-3">
        <span className="block text-[11px] font-medium uppercase tracking-[0.08em] text-[#6f6870]">
          Outline Mode
        </span>
        <div className="grid grid-cols-3 border-b border-[#c5cabb]">
          {(
            [
              ["edge", "Edge"],
              ["silhouette", "Silhouette"],
              ["hybrid", "Hybrid"],
            ] as Array<[OutlineMode, string]>
          ).map(([mode, label]) => (
            <button
              key={mode}
              type="button"
              onClick={() => onChange({ ...settings, mode })}
              className={`-mb-px cursor-pointer border-b-2 px-2 py-1.5 text-xs transition-colors ${
                settings.mode === mode
                  ? "border-[#392d37] font-medium text-[#392d37]"
                  : "border-transparent text-[#6f6870] hover:text-[#392d37]"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex items-center justify-between pt-1">
          <Label className="text-xs font-normal text-[#392d37]">
            Invert light / dark
          </Label>
          <Switch
            checked={settings.invert}
            onCheckedChange={(checked) =>
              onChange({ ...settings, invert: checked })
            }
          />
        </div>
      </div>

      <Separator className="bg-[#c5cabb]/75" />

      {/* Tracing & Simplification */}
      <div className="space-y-4">
        <span className="block text-[11px] font-medium uppercase tracking-[0.08em] text-[#6f6870]">
          Tracing &amp; Simplification
        </span>

        <ControlSlider
          label="Noise blur"
          value={settings.blurRadius}
          min={0}
          max={4}
          step={0.2}
          suffix=" px"
          onValue={(blurRadius) => onChange({ ...settings, blurRadius })}
        />

        {(settings.mode === "edge" || settings.mode === "hybrid") && (
          <>
            <ControlSlider
              label="Edge sensitivity (low)"
              value={settings.lowThreshold}
              min={8}
              max={120}
              step={2}
              onValue={(lowThreshold) =>
                onChange({
                  ...settings,
                  lowThreshold: Math.min(lowThreshold, settings.highThreshold - 4),
                })
              }
            />
            <ControlSlider
              label="Edge strength (high)"
              value={settings.highThreshold}
              min={20}
              max={200}
              step={2}
              onValue={(highThreshold) =>
                onChange({
                  ...settings,
                  highThreshold: Math.max(highThreshold, settings.lowThreshold + 4),
                })
              }
            />
          </>
        )}

        {(settings.mode === "silhouette" || settings.mode === "hybrid") && (
          <>
            <div className="flex items-center justify-between">
              <Label className="text-xs font-normal text-[#392d37]">
                Auto threshold (Otsu)
              </Label>
              <Switch
                checked={settings.autoThreshold}
                onCheckedChange={(checked) =>
                  onChange({ ...settings, autoThreshold: checked })
                }
              />
            </div>
            {!settings.autoThreshold && (
              <ControlSlider
                label="Silhouette threshold"
                value={settings.silhouetteThreshold}
                min={20}
                max={235}
                step={2}
                onValue={(silhouetteThreshold) =>
                  onChange({ ...settings, silhouetteThreshold })
                }
              />
            )}
          </>
        )}

        <ControlSlider
          label="Polyline simplification"
          value={settings.simplification}
          min={0.4}
          max={8}
          step={0.2}
          onValue={(simplification) =>
            onChange({ ...settings, simplification })
          }
        />

        <ControlSlider
          label="Minimum path length"
          value={settings.minPathLength}
          min={3}
          max={40}
          step={1}
          suffix=" px"
          onValue={(minPathLength) => onChange({ ...settings, minPathLength })}
        />

        <ControlSlider
          label="Curve smoothing"
          value={settings.smoothing}
          min={0}
          max={2}
          step={1}
          suffix="x"
          onValue={(smoothing) => onChange({ ...settings, smoothing })}
        />
      </div>
    </div>
  );
}
