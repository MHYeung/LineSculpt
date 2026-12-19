"use client";

import React, { useRef } from "react";
import { ImagePlus } from "lucide-react";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { SAMPLE_ARTWORKS } from "@/lib/samples";
import {
  OUTLINE_PRESETS,
  type BaseType,
  type OutlinePreset,
  type OutlineSettings,
  type PolylineSet,
  type SubjectMode,
} from "@/types/studio";

interface OutlinePanelProps {
  settings: OutlineSettings;
  baseType: BaseType;
  onChange: (next: OutlineSettings) => void;
  onUploadFile: (file: File) => void;
  onSelectSample: (sampleId: string) => void;
  activeSampleId: string | null;
  imageName: string;
  polylineSet: PolylineSet | null;
  isSegmenting: boolean;
  isPickingSubject: boolean;
  pickMode: boolean;
  onTogglePickMode: () => void;
  detectedLabels: string[];
  userPickCount: number;
  onClearPicks: () => void;
}

function ControlSlider({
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
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs">
        <Label className="font-normal text-[#111111]">{label}</Label>
        <span className="font-mono text-[11px] text-[#6e6a62]">
          {value.toFixed(0)}%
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

const SUBJECT_MODES: Array<{ value: SubjectMode; label: string }> = [
  { value: "subjects", label: "People & Pets" },
  { value: "human", label: "Human only" },
  { value: "full", label: "Full image" },
];

export function OutlinePanel({
  settings,
  baseType,
  onChange,
  onUploadFile,
  onSelectSample,
  activeSampleId,
  imageName,
  polylineSet,
  isSegmenting,
  isPickingSubject,
  pickMode,
  onTogglePickMode,
  detectedLabels,
  userPickCount,
  onClearPicks,
}: OutlinePanelProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (file) onUploadFile(file);
  };

  const applyPreset = (preset: OutlinePreset) => {
    const p = OUTLINE_PRESETS[preset];
    onChange({
      ...settings,
      preset,
      detail: p.detail,
      smoothness: p.smoothness,
    });
  };

  const activeLabels =
    polylineSet?.subjectDetected && polylineSet.subjectLabels.length > 0
      ? polylineSet.subjectLabels
      : detectedLabels;

  return (
    <div className="space-y-6">
      {/* Source Image */}
      <div className="space-y-3">
        <div className="flex items-baseline justify-between">
          <span className="text-[11px] font-medium uppercase tracking-[0.08em] text-[#6e6a62]">
            Source Image
          </span>
          <span className="max-w-44 truncate text-[11px] text-[#6e6a62]">
            {imageName}
          </span>
        </div>

        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
          className="group flex cursor-pointer items-center justify-center gap-2.5 rounded-md border border-dashed border-[#d4cfc3] px-3 py-3.5 text-left transition-colors hover:border-[#111111]"
        >
          <ImagePlus className="size-4 shrink-0 text-[#6e6a62] transition-colors group-hover:text-[#111111]" />
          <div className="min-w-0">
            <p className="text-xs font-medium text-[#111111]">
              Drop image or browse
            </p>
            <p className="text-[11px] text-[#6e6a62]">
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

        {/* Sample Gallery */}
        <div className="space-y-1.5">
          <span className="block text-[11px] text-[#6e6a62]">Samples</span>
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
                      ? "border-[#111111] font-medium text-[#111111]"
                      : "border-transparent text-[#6e6a62] hover:border-[#d4cfc3] hover:text-[#111111]"
                  }`}
                >
                  {sample.name}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <Separator className="bg-[#d4cfc3]/75" />

      {/* Simplified Preset + 2 Sliders */}
      <div className="space-y-4">
        <span className="block text-[11px] font-medium uppercase tracking-[0.08em] text-[#6e6a62]">
          Polyline Style
        </span>

        <div className="grid grid-cols-3 border-b border-[#d4cfc3]">
          {(Object.keys(OUTLINE_PRESETS) as OutlinePreset[]).map((key) => {
            const p = OUTLINE_PRESETS[key];
            const active =
              settings.preset === key &&
              settings.detail === p.detail &&
              settings.smoothness === p.smoothness;
            return (
              <button
                key={key}
                type="button"
                onClick={() => applyPreset(key)}
                className={`-mb-px cursor-pointer border-b-2 px-2 py-1.5 text-xs transition-colors ${
                  active
                    ? "border-[#111111] font-medium text-[#111111]"
                    : "border-transparent text-[#6e6a62] hover:text-[#111111]"
                }`}
              >
                {p.label}
              </button>
            );
          })}
        </div>

        <ControlSlider
          label="Detail"
          value={settings.detail}
          min={0}
          max={100}
          step={2}
          onValue={(detail) => onChange({ ...settings, detail })}
        />

        <ControlSlider
          label="Smoothness"
          value={settings.smoothness}
          min={0}
          max={100}
          step={2}
          onValue={(smoothness) => onChange({ ...settings, smoothness })}
        />
      </div>

      <Separator className="bg-[#d4cfc3]/75" />

      {/* Subject Focus & Connectivity */}
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-medium uppercase tracking-[0.08em] text-[#6e6a62]">
            Subject Focus
          </span>
          <div className="flex items-center gap-2.5 text-[11px]">
            <button
              type="button"
              onClick={onTogglePickMode}
              className={`cursor-pointer border-b transition-colors ${
                pickMode
                  ? "border-[#111111] font-medium text-[#111111]"
                  : "border-transparent text-[#6e6a62] hover:border-[#d4cfc3] hover:text-[#111111]"
              }`}
            >
              {pickMode ? "Done picking" : "+ Pick subject"}
            </button>
            {userPickCount > 0 && (
              <button
                type="button"
                onClick={onClearPicks}
                className="cursor-pointer border-b border-[#d4cfc3] text-[#111111] transition-colors hover:border-[#111111]"
              >
                Clear ({userPickCount})
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-3 border-b border-[#d4cfc3]">
          {SUBJECT_MODES.map((m) => {
            const active = settings.subjectMode === m.value;
            return (
              <button
                key={m.value}
                type="button"
                onClick={() => onChange({ ...settings, subjectMode: m.value })}
                className={`-mb-px cursor-pointer border-b-2 px-1.5 py-1.5 text-[11px] transition-colors ${
                  active
                    ? "border-[#111111] font-medium text-[#111111]"
                    : "border-transparent text-[#6e6a62] hover:text-[#111111]"
                }`}
              >
                {m.label}
              </button>
            );
          })}
        </div>

        <p className="text-[11px] leading-relaxed text-[#6e6a62]">
          {isSegmenting
            ? "Scanning for people, faces & pets..."
            : isPickingSubject
              ? "Adding clicked subject..."
              : pickMode
                ? "Pick mode active — click a pet or object on 2D preview (click a dot to remove)."
                : settings.subjectMode === "full" && userPickCount === 0
                  ? "Tracing full image."
                  : activeLabels.length > 0
                    ? `Detected: ${activeLabels.join(", ")}. Use + Pick subject to add pets or objects.`
                    : "No subject isolated — tracing full image."}
        </p>

        <div className="flex items-start justify-between gap-3">
          <div>
            <Label
              htmlFor="switch-connect-islands"
              className="cursor-pointer text-xs font-normal text-[#111111]"
            >
              Connect islands
            </Label>
            <p className="text-[11px] text-[#6e6a62]">
              {baseType === "flat-plate"
                ? "Held by flat backing plate (bridges auto-apply in Upright Stand)"
                : settings.connectIslands
                  ? polylineSet && polylineSet.bridgeCount > 0
                    ? `Bridged ${polylineSet.bridgeCount} floating part${polylineSet.bridgeCount === 1 ? "" : "s"} into 1 mesh`
                    : "Single continuous printable polyline"
                  : "Allow disconnected floating islands"}
            </p>
          </div>
          <Switch
            id="switch-connect-islands"
            checked={settings.connectIslands}
            onCheckedChange={(checked) =>
              onChange({ ...settings, connectIslands: checked })
            }
          />
        </div>

        <div className="flex items-center justify-between">
          <Label
            htmlFor="switch-invert"
            className="cursor-pointer text-xs font-normal text-[#111111]"
          >
            Invert light / dark
          </Label>
          <Switch
            id="switch-invert"
            checked={settings.invert}
            onCheckedChange={(checked) =>
              onChange({ ...settings, invert: checked })
            }
          />
        </div>
      </div>
    </div>
  );
}
