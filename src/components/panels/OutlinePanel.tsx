"use client";

import React, { useRef } from "react";
import { ImagePlus, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Separator } from "@/components/ui/separator";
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
        <Label className="text-zinc-300">{label}</Label>
        <span className="font-mono text-zinc-400">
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
    <div className="space-y-5">
      {/* Upload Section */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <Label className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
            Source Image
          </Label>
          <span className="max-w-44 truncate text-[11px] text-zinc-400">
            {imageName}
          </span>
        </div>

        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
          className="group flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-zinc-700 bg-zinc-900/50 px-3 py-4 text-center transition-colors hover:border-primary/60 hover:bg-zinc-900"
        >
          <ImagePlus className="size-5 text-zinc-400 transition-colors group-hover:text-primary" />
          <p className="text-xs font-medium text-zinc-200">
            Drop an image or click to upload
          </p>
          <p className="text-[11px] text-zinc-500">
            PNG, JPG, WebP, or SVG • Processed locally
          </p>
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

        {/* Sample Gallery */}
        <div className="space-y-1.5">
          <div className="flex items-center gap-1.5 text-[11px] text-zinc-400">
            <Sparkles className="size-3" />
            <span>Quick Samples</span>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {SAMPLE_ARTWORKS.map((sample) => (
              <Button
                key={sample.id}
                variant={activeSampleId === sample.id ? "secondary" : "outline"}
                size="sm"
                className="h-auto justify-start px-2.5 py-1.5 text-left"
                onClick={() => onSelectSample(sample.id)}
              >
                <div className="min-w-0">
                  <div className="truncate text-xs font-medium">
                    {sample.name}
                  </div>
                </div>
              </Button>
            ))}
          </div>
        </div>
      </div>

      <Separator />

      {/* Extraction Mode */}
      <div className="space-y-2.5">
        <Label className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
          Outline Mode
        </Label>
        <div className="grid grid-cols-3 gap-1 rounded-lg bg-zinc-900 p-1">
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
              className={`rounded-md px-2 py-1.5 text-xs font-medium transition-colors ${
                settings.mode === mode
                  ? "bg-primary text-primary-foreground shadow-sm"
                  : "text-zinc-400 hover:text-zinc-200"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex items-center justify-between pt-1">
          <Label className="text-xs text-zinc-300">Invert Light / Dark</Label>
          <Switch
            checked={settings.invert}
            onCheckedChange={(checked) =>
              onChange({ ...settings, invert: checked })
            }
          />
        </div>
      </div>

      <Separator />

      {/* Detection & Simplification Sliders */}
      <div className="space-y-4">
        <Label className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
          Tracing & Simplification
        </Label>

        <ControlSlider
          label="Noise Blur"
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
              label="Edge Sensitivity (Low)"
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
              label="Edge Strong (High)"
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
              <Label className="text-xs text-zinc-300">
                Auto Threshold (Otsu)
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
                label="Silhouette Threshold"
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
          label="Polyline Simplification"
          value={settings.simplification}
          min={0.4}
          max={8}
          step={0.2}
          onValue={(simplification) =>
            onChange({ ...settings, simplification })
          }
        />

        <ControlSlider
          label="Min Path Length"
          value={settings.minPathLength}
          min={3}
          max={40}
          step={1}
          suffix=" px"
          onValue={(minPathLength) => onChange({ ...settings, minPathLength })}
        />

        <ControlSlider
          label="Curve Smoothing"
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
