"use client";

import React from "react";
import {
  AlertTriangle,
  Box,
  Download,
  FileCode2,
  FolderArchive,
  Info,
  Layers,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import type { BaseSettings, ModelStats } from "@/types/studio";

interface ExportPanelProps {
  stats: ModelStats | null;
  base: BaseSettings;
  layFlatForPrinting: boolean;
  onLayFlatChange: (val: boolean) => void;
  onExport3mf: () => void;
  onExportStl: () => void;
  onExportSplitZip: () => void;
  onExportSvg: () => void;
  hasModel: boolean;
}

export function ExportPanel({
  stats,
  base,
  layFlatForPrinting,
  onLayFlatChange,
  onExport3mf,
  onExportStl,
  onExportSplitZip,
  onExportSvg,
  hasModel,
}: ExportPanelProps) {
  const showLayFlatToggle =
    base.baseType === "standing-base" &&
    base.standingAttachment === "slotted-separate";

  return (
    <div className="space-y-5">
      {/* Model Telemetry */}
      <div className="space-y-2.5">
        <Label className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
          Print Telemetry
        </Label>

        {stats ? (
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-lg border border-zinc-800 bg-zinc-900/50 p-2.5">
              <div className="text-[11px] text-zinc-400">Bounding Box</div>
              <div className="mt-0.5 font-mono text-xs font-semibold text-zinc-100">
                {stats.boundingBoxMm.x.toFixed(1)} ×{" "}
                {stats.boundingBoxMm.y.toFixed(1)} ×{" "}
                {stats.boundingBoxMm.z.toFixed(1)} mm
              </div>
            </div>
            <div className="rounded-lg border border-zinc-800 bg-zinc-900/50 p-2.5">
              <div className="text-[11px] text-zinc-400">Mesh Triangles</div>
              <div className="mt-0.5 font-mono text-xs font-semibold text-zinc-100">
                {stats.totalTriangles.toLocaleString()}
              </div>
            </div>
            <div className="rounded-lg border border-zinc-800 bg-zinc-900/50 p-2.5">
              <div className="text-[11px] text-zinc-400">Est. Volume</div>
              <div className="mt-0.5 font-mono text-xs font-semibold text-zinc-100">
                {stats.totalVolumeCm3.toFixed(1)} cm³
              </div>
            </div>
            <div className="rounded-lg border border-zinc-800 bg-zinc-900/50 p-2.5">
              <div className="text-[11px] text-zinc-400">Est. PLA Weight</div>
              <div className="mt-0.5 font-mono text-xs font-semibold text-zinc-100">
                ~{stats.estimatedWeightG.toFixed(1)} g
              </div>
            </div>
          </div>
        ) : (
          <div className="rounded-lg border border-zinc-800 bg-zinc-900/30 p-3 text-xs text-zinc-500">
            Upload or pick a sample to calculate mesh statistics.
          </div>
        )}

        {/* Part breakdown */}
        {stats && Object.values(stats.parts).length > 0 && (
          <div className="space-y-1.5 pt-1">
            <div className="text-[11px] text-zinc-400">Included Mesh Parts</div>
            <div className="space-y-1">
              {Object.values(stats.parts).map(
                (part) =>
                  part && (
                    <div
                      key={part.key}
                      className="flex items-center justify-between rounded-md bg-zinc-900/60 px-2.5 py-1.5 text-xs"
                    >
                      <span className="flex items-center gap-1.5 text-zinc-200">
                        <Layers className="size-3.5 text-zinc-400" />
                        {part.label}
                      </span>
                      <span className="font-mono text-[11px] text-zinc-400">
                        {part.triangleCount.toLocaleString()} tris •{" "}
                        {part.volumeCm3.toFixed(1)} cm³
                      </span>
                    </div>
                  )
              )}
            </div>
          </div>
        )}
      </div>

      {/* Printability Diagnostics */}
      {stats && stats.warnings.length > 0 && (
        <div className="space-y-2">
          {stats.warnings.map((w) => (
            <div
              key={w.code}
              className={`flex items-start gap-2 rounded-lg border px-3 py-2 text-xs ${
                w.level === "warning"
                  ? "border-amber-500/35 bg-amber-500/10 text-amber-200"
                  : "border-sky-500/30 bg-sky-500/10 text-sky-200"
              }`}
            >
              {w.level === "warning" ? (
                <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
              ) : (
                <Info className="mt-0.5 size-3.5 shrink-0" />
              )}
              <span>{w.message}</span>
            </div>
          ))}
        </div>
      )}

      <Separator />

      {/* Export Options & Downloads */}
      <div className="space-y-3">
        <Label className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
          3D Print File Export
        </Label>

        {showLayFlatToggle && (
          <div className="flex items-center justify-between rounded-lg border border-zinc-800 bg-zinc-900/50 px-3 py-2">
            <div>
              <div className="text-xs font-medium text-zinc-200">
                Auto-Lay Flat on Print Bed
              </div>
              <div className="text-[11px] text-zinc-400">
                Lays upright art beside the slotted stand for support-free printing
              </div>
            </div>
            <Switch
              checked={layFlatForPrinting}
              onCheckedChange={onLayFlatChange}
            />
          </div>
        )}

        <Button
          className="w-full justify-between"
          size="lg"
          disabled={!hasModel}
          onClick={onExport3mf}
        >
          <span className="flex items-center gap-2">
            <Box className="size-4" />
            Export Multi-Color 3MF
          </span>
          <span className="text-[11px] opacity-80">.3mf</span>
        </Button>

        <div className="grid grid-cols-1 gap-2">
          <Button
            variant="secondary"
            className="w-full justify-between"
            disabled={!hasModel}
            onClick={onExportStl}
          >
            <span className="flex items-center gap-2">
              <Download className="size-4" />
              Export Combined Binary STL
            </span>
            <span className="text-[11px] text-zinc-400">.stl</span>
          </Button>

          <Button
            variant="outline"
            className="w-full justify-between"
            disabled={!hasModel}
            onClick={onExportSplitZip}
          >
            <span className="flex items-center gap-2">
              <FolderArchive className="size-4" />
              Export Split Part STLs (ZIP)
            </span>
            <span className="text-[11px] text-zinc-400">.zip</span>
          </Button>

          <Button
            variant="outline"
            className="w-full justify-between"
            disabled={!hasModel}
            onClick={onExportSvg}
          >
            <span className="flex items-center gap-2">
              <FileCode2 className="size-4" />
              Export 2D Vector Polylines
            </span>
            <span className="text-[11px] text-zinc-400">.svg</span>
          </Button>
        </div>

        <p className="text-[11px] leading-relaxed text-zinc-500">
          All exports use real millimeter scale (Z-up) ready for Bambu Studio,
          OrcaSlicer, PrusaSlicer, and Cura.
        </p>
      </div>
    </div>
  );
}
