"use client";

import React from "react";
import { Box, Download, FileCode2, FolderArchive } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import type {
  BaseSettings,
  ColorSettings,
  ModelStats,
  PartKey,
} from "@/types/studio";

interface ExportPanelProps {
  stats: ModelStats | null;
  base: BaseSettings;
  colors: ColorSettings;
  layFlatForPrinting: boolean;
  onLayFlatChange: (val: boolean) => void;
  onExport3mf: () => void;
  onExportStl: () => void;
  onExportSplitZip: () => void;
  onExportSvg: () => void;
  hasModel: boolean;
}

function getSwatch(key: PartKey, colors: ColorSettings): string {
  switch (key) {
    case "artwork":
      return colors.artworkColor;
    case "frame":
      return colors.frameColor;
    case "base":
      return colors.baseColor;
    case "nametag":
      return colors.nametagColor;
  }
}

export function ExportPanel({
  stats,
  base,
  colors,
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
    <div className="space-y-6">
      {/* Minimalist Spec Sheet */}
      <div className="space-y-2.5">
        <span className="block text-[11px] font-medium uppercase tracking-[0.08em] text-[#6e6a62]">
          Specification
        </span>

        {stats ? (
          <dl className="divide-y divide-[#d4cfc3]/65 text-xs">
            <div className="flex items-center justify-between py-2">
              <dt className="text-[#6e6a62]">Bounding box</dt>
              <dd className="font-mono text-[#111111]">
                {stats.boundingBoxMm.x.toFixed(1)} ×{" "}
                {stats.boundingBoxMm.y.toFixed(1)} ×{" "}
                {stats.boundingBoxMm.z.toFixed(1)} mm
              </dd>
            </div>
            <div className="flex items-center justify-between py-2">
              <dt className="text-[#6e6a62]">Triangles</dt>
              <dd className="font-mono text-[#111111]">
                {stats.totalTriangles.toLocaleString()}
              </dd>
            </div>
            <div className="flex items-center justify-between py-2">
              <dt className="text-[#6e6a62]">Volume</dt>
              <dd className="font-mono text-[#111111]">
                {stats.totalVolumeCm3.toFixed(1)} cm³
              </dd>
            </div>
            <div className="flex items-center justify-between py-2">
              <dt className="text-[#6e6a62]">Estimated PLA</dt>
              <dd className="font-mono text-[#111111]">
                ~{stats.estimatedWeightG.toFixed(1)} g
              </dd>
            </div>
          </dl>
        ) : (
          <p className="text-xs text-[#6e6a62]">
            Upload an image or pick a sample to inspect geometry.
          </p>
        )}

        {/* Parts list — clean flat rows */}
        {stats && Object.values(stats.parts).length > 0 && (
          <div className="space-y-1.5 pt-2">
            <span className="block text-[11px] text-[#6e6a62]">Parts</span>
            <ul className="divide-y divide-[#d4cfc3]/50 text-xs">
              {Object.values(stats.parts).map(
                (part) =>
                  part && (
                    <li
                      key={part.key}
                      className="flex items-center justify-between py-1.5"
                    >
                      <span className="flex items-center gap-2 text-[#111111]">
                        <span
                          className="size-2.5 rounded-full border border-[#111111]/25"
                          style={{
                            backgroundColor: getSwatch(part.key, colors),
                          }}
                        />
                        {part.label}
                      </span>
                      <span className="font-mono text-[11px] text-[#6e6a62]">
                        {part.triangleCount.toLocaleString()} tris ·{" "}
                        {part.volumeCm3.toFixed(1)} cm³
                      </span>
                    </li>
                  )
              )}
            </ul>
          </div>
        )}
      </div>

      {/* Minimalist Print Notes (no colored alert boxes) */}
      {stats && stats.warnings.length > 0 && (
        <div className="space-y-1.5 border-l-2 border-[#d4cfc3] pl-3">
          {stats.warnings.map((w) => (
            <p
              key={w.code}
              className={`text-xs leading-relaxed ${
                w.level === "warning" ? "text-[#945b17]" : "text-[#6e6a62]"
              }`}
            >
              {w.message}
            </p>
          ))}
        </div>
      )}

      <Separator className="bg-[#d4cfc3]/75" />

      {/* Export Controls */}
      <div className="space-y-3">
        <span className="block text-[11px] font-medium uppercase tracking-[0.08em] text-[#6e6a62]">
          Export Files
        </span>

        {showLayFlatToggle && (
          <div className="flex items-center justify-between gap-3 py-1">
            <div>
              <div className="text-xs font-medium text-[#111111]">
                Lay flat on print bed
              </div>
              <div className="text-[11px] text-[#6e6a62]">
                Places upright art beside the slotted stand for support-free
                printing
              </div>
            </div>
            <Switch
              checked={layFlatForPrinting}
              onCheckedChange={onLayFlatChange}
            />
          </div>
        )}

        <Button
          className="w-full justify-between bg-[#111111] text-[#efece2] hover:bg-[#2c2c2c]"
          size="lg"
          disabled={!hasModel}
          onClick={onExport3mf}
        >
          <span className="flex items-center gap-2">
            <Box className="size-4" />
            Export Multi-Color 3MF
          </span>
          <span className="font-mono text-[11px] opacity-80">.3mf</span>
        </Button>

        <div className="space-y-2">
          <Button
            variant="outline"
            className="w-full justify-between border-[#d4cfc3] bg-[#e6e2d6] text-[#111111] hover:bg-[#e4e0d4]"
            disabled={!hasModel}
            onClick={onExportStl}
          >
            <span className="flex items-center gap-2">
              <Download className="size-4" />
              Combined Binary STL
            </span>
            <span className="font-mono text-[11px] text-[#6e6a62]">.stl</span>
          </Button>

          <Button
            variant="outline"
            className="w-full justify-between border-[#d4cfc3] bg-transparent text-[#111111] hover:bg-[#e6e2d6]"
            disabled={!hasModel}
            onClick={onExportSplitZip}
          >
            <span className="flex items-center gap-2">
              <FolderArchive className="size-4" />
              Split Part STLs
            </span>
            <span className="font-mono text-[11px] text-[#6e6a62]">.zip</span>
          </Button>

          <Button
            variant="outline"
            className="w-full justify-between border-[#d4cfc3] bg-transparent text-[#111111] hover:bg-[#e6e2d6]"
            disabled={!hasModel}
            onClick={onExportSvg}
          >
            <span className="flex items-center gap-2">
              <FileCode2 className="size-4" />
              2D Vector Polylines
            </span>
            <span className="font-mono text-[11px] text-[#6e6a62]">.svg</span>
          </Button>
        </div>

        <p className="text-[11px] leading-relaxed text-[#6e6a62]">
          Millimeter scale (Z-up) compatible with Bambu Studio, OrcaSlicer,
          PrusaSlicer, and Cura.
        </p>
      </div>
    </div>
  );
}
