"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Box,
  Columns2,
  Download,
  ImagePlus,
  Layers3,
  Palette,
  PenTool,
  Ruler,
  SlidersHorizontal,
} from "lucide-react";
import type { MultiPolygon } from "polygon-clipping";
import { Canvas2DPreview } from "@/components/Canvas2DPreview";
import { Viewport3D } from "@/components/Viewport3D";
import { ColorRenderPanel } from "@/components/panels/ColorRenderPanel";
import { ExportPanel } from "@/components/panels/ExportPanel";
import { GeometryBasePanel } from "@/components/panels/GeometryBasePanel";
import { OutlinePanel } from "@/components/panels/OutlinePanel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { exportSplitStlZip, exportCombinedStl } from "@/lib/export/stlExporter";
import { exportPolylinesToSvg } from "@/lib/export/svgExporter";
import { exportThreeMf } from "@/lib/export/threeMfExporter";
import { buildModelParts, type BuiltModel } from "@/lib/geometry/meshBuilder";
import { computeModelStats } from "@/lib/geometry/modelStats";
import { PipelineClient } from "@/lib/pipelineClient";
import { SAMPLE_ARTWORKS, sampleToDataUrl } from "@/lib/samples";
import {
  DEFAULT_BASE_SETTINGS,
  DEFAULT_COLOR_SETTINGS,
  DEFAULT_DIMENSION_SETTINGS,
  DEFAULT_OUTLINE_SETTINGS,
  type BaseSettings,
  type ColorSettings,
  type DimensionSettings,
  type ModelStats,
  type OutlineSettings,
  type PolylineSet,
} from "@/types/studio";

type ViewStageMode = "split" | "2d" | "3d";

interface SourceBuffer {
  width: number;
  height: number;
  data: Uint8ClampedArray;
  aspectRatio: number;
}

function downloadBlob(data: BlobPart, filename: string, mimeType: string) {
  const blob = new Blob([data], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function rasterizeImageToCanvas(
  img: HTMLImageElement,
  maxSize: number
): { canvas: HTMLCanvasElement; buffer: SourceBuffer } {
  const natW = img.naturalWidth || img.width || 400;
  const natH = img.naturalHeight || img.height || 400;
  const scale = Math.min(1, maxSize / Math.max(natW, natH));
  const w = Math.max(32, Math.round(natW * scale));
  const h = Math.max(32, Math.round(natH * scale));

  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) {
    throw new Error("Could not initialize 2D canvas context");
  }
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(img, 0, 0, w, h);
  const imgData = ctx.getImageData(0, 0, w, h);

  return {
    canvas,
    buffer: {
      width: w,
      height: h,
      data: imgData.data,
      aspectRatio: natW / Math.max(1, natH),
    },
  };
}

export function StudioApp() {
  const [outline, setOutline] = useState<OutlineSettings>(
    DEFAULT_OUTLINE_SETTINGS
  );
  const [dimensions, setDimensions] = useState<DimensionSettings>(
    DEFAULT_DIMENSION_SETTINGS
  );
  const [base, setBase] = useState<BaseSettings>(DEFAULT_BASE_SETTINGS);
  const [colors, setColors] = useState<ColorSettings>(DEFAULT_COLOR_SETTINGS);

  const [viewMode, setViewMode] = useState<ViewStageMode>("split");
  const [activeTab, setActiveTab] = useState<string>("outline");
  const [layFlatForPrinting, setLayFlatForPrinting] = useState<boolean>(true);

  const [activeSampleId, setActiveSampleId] = useState<string | null>(
    SAMPLE_ARTWORKS[0].id
  );
  const [imageName, setImageName] = useState<string>(SAMPLE_ARTWORKS[0].name);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [sourceCanvas, setSourceCanvas] = useState<HTMLCanvasElement | null>(
    null
  );
  const [sourceBuffer, setSourceBuffer] = useState<SourceBuffer | null>(null);
  const [polylineSet, setPolylineSet] = useState<PolylineSet | null>(null);
  const [polygonData, setPolygonData] = useState<{
    artPolygons: MultiPolygon;
    contourPlatePolygons: MultiPolygon | null;
  } | null>(null);

  const [isExtracting, setIsExtracting] = useState<boolean>(false);
  const [isBuildingMesh, setIsBuildingMesh] = useState<boolean>(false);

  const { builtModel, modelStats } = useMemo(() => {
    if (!polygonData) {
      return { builtModel: null as BuiltModel | null, modelStats: null as ModelStats | null };
    }
    const model = buildModelParts({
      artPolygons: polygonData.artPolygons,
      contourPlatePolygons: polygonData.contourPlatePolygons,
      dimensions,
      base,
    });
    const stats = computeModelStats(model);
    return { builtModel: model, modelStats: stats };
  }, [polygonData, dimensions, base]);

  useEffect(() => {
    if (!builtModel) return;
    return () => {
      for (const part of builtModel.parts) {
        part.geometry.dispose();
      }
    };
  }, [builtModel]);

  const pipelineRef = useRef<PipelineClient | null>(null);
  const extractSeqRef = useRef(0);
  const polySeqRef = useRef(0);
  const headerFileInputRef = useRef<HTMLInputElement>(null);

  const getPipeline = useCallback(() => {
    if (!pipelineRef.current) {
      pipelineRef.current = new PipelineClient();
    }
    return pipelineRef.current;
  }, []);

  useEffect(() => {
    return () => {
      pipelineRef.current?.dispose();
      pipelineRef.current = null;
    };
  }, []);

  const loadFromUrl = useCallback(
    (url: string, label: string, sampleId: string | null, revokeAfter: boolean) => {
      const img = new Image();
      img.onload = () => {
        try {
          const { canvas, buffer } = rasterizeImageToCanvas(
            img,
            outline.maxProcessSize
          );
          setLoadError(null);
          setSourceCanvas(canvas);
          setSourceBuffer(buffer);
          setActiveSampleId(sampleId);
          setImageName(label);
          setDimensions((prev) =>
            prev.lockAspectRatio
              ? {
                  ...prev,
                  heightMm: Math.max(
                    20,
                    Math.min(
                      280,
                      Math.round((prev.widthMm / buffer.aspectRatio) * 10) / 10
                    )
                  ),
                }
              : prev
          );
        } catch (err) {
          setLoadError(
            err instanceof Error ? err.message : "Failed to process image"
          );
        } finally {
          if (revokeAfter) URL.revokeObjectURL(url);
        }
      };
      img.onerror = () => {
        setLoadError("Unable to decode the selected image file.");
        if (revokeAfter) URL.revokeObjectURL(url);
      };
      img.src = url;
    },
    [outline.maxProcessSize]
  );

  // Load initial sample on mount
  useEffect(() => {
    const first = SAMPLE_ARTWORKS[0];
    loadFromUrl(sampleToDataUrl(first.svg), first.name, first.id, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSelectSample = useCallback(
    (sampleId: string) => {
      const sample = SAMPLE_ARTWORKS.find((s) => s.id === sampleId);
      if (!sample) return;
      loadFromUrl(sampleToDataUrl(sample.svg), sample.name, sample.id, false);
    },
    [loadFromUrl]
  );

  const handleUploadFile = useCallback(
    (file: File) => {
      const url = URL.createObjectURL(file);
      loadFromUrl(url, file.name, null, true);
    },
    [loadFromUrl]
  );

  // Stage 1: Image -> Polylines (Web Worker)
  useEffect(() => {
    if (!sourceBuffer) return;
    const seq = ++extractSeqRef.current;

    const timer = setTimeout(() => {
      setIsExtracting(true);
      getPipeline()
        .extractPolylines(
          sourceBuffer.width,
          sourceBuffer.height,
          sourceBuffer.data,
          outline
        )
        .then((result) => {
          if (extractSeqRef.current !== seq) return;
          setPolylineSet(result);
        })
        .catch(() => {
          // Ignore transient errors from superseded runs
        })
        .finally(() => {
          if (extractSeqRef.current === seq) {
            setIsExtracting(false);
          }
        });
    }, 35);

    return () => clearTimeout(timer);
  }, [sourceBuffer, outline, getPipeline]);

  // Stage 2: Polylines -> Unioned 2D Stroke Polygons (Web Worker)
  const needsContourPlate =
    base.baseType === "flat-plate" && base.plateShape === "contour-fitted";

  useEffect(() => {
    if (!polylineSet) return;
    const seq = ++polySeqRef.current;

    const timer = setTimeout(() => {
      setIsBuildingMesh(true);
      getPipeline()
        .buildStrokePolygons({
          polylineSet,
          widthMm: dimensions.widthMm,
          heightMm: dimensions.heightMm,
          strokeWidthMm: dimensions.strokeWidthMm,
          computeContourPlate: needsContourPlate,
          plateMarginMm: base.plateMarginMm,
        })
        .then((res) => {
          if (polySeqRef.current !== seq) return;
          setPolygonData(res);
        })
        .catch(() => {
          // Keep last valid polygon set if superseded
        })
        .finally(() => {
          if (polySeqRef.current === seq) {
            setIsBuildingMesh(false);
          }
        });
    }, 45);

    return () => clearTimeout(timer);
  }, [
    polylineSet,
    dimensions.widthMm,
    dimensions.heightMm,
    dimensions.strokeWidthMm,
    needsContourPlate,
    base.plateMarginMm,
    getPipeline,
  ]);

  const fileSlug =
    imageName
      .replace(/\.[^/.]+$/, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "") || "polyline-art";

  const handleExport3mf = () => {
    if (!builtModel) return;
    const bytes = exportThreeMf({
      parts: builtModel.parts,
      baseSettings: base,
      colors,
      layFlatForPrinting,
      title: imageName,
    });
    downloadBlob(
      new Uint8Array(bytes),
      `${fileSlug}.3mf`,
      "model/3mf"
    );
  };

  const handleExportStl = () => {
    if (!builtModel) return;
    const bytes = exportCombinedStl(
      builtModel.parts,
      base,
      layFlatForPrinting
    );
    downloadBlob(
      new Uint8Array(bytes),
      `${fileSlug}.stl`,
      "application/octet-stream"
    );
  };

  const handleExportSplitZip = () => {
    if (!builtModel) return;
    const bytes = exportSplitStlZip(
      builtModel.parts,
      base,
      layFlatForPrinting
    );
    downloadBlob(
      new Uint8Array(bytes),
      `${fileSlug}-parts-stl.zip`,
      "application/zip"
    );
  };

  const handleExportSvg = () => {
    if (!polylineSet) return;
    const svg = exportPolylinesToSvg(polylineSet, dimensions, colors.artworkColor);
    downloadBlob(svg, `${fileSlug}.svg`, "image/svg+xml;charset=utf-8");
  };

  return (
    <div className="flex min-h-screen flex-col bg-zinc-950 text-zinc-100 lg:h-screen lg:overflow-hidden">
      {/* Top Studio Header */}
      <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-zinc-800/80 bg-zinc-950/90 px-4">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary ring-1 ring-primary/30">
            <Layers3 className="size-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="truncate text-sm font-semibold tracking-tight">
                Polyline 3D Print Studio
              </h1>
              <Badge variant="secondary" className="hidden sm:inline-flex text-[10px]">
                STL • 3MF • SVG
              </Badge>
            </div>
          </div>
        </div>

        {/* Stage View Switcher */}
        <div className="flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-900 p-1">
          {(
            [
              ["2d", "2D Outline", PenTool],
              ["split", "Split", Columns2],
              ["3d", "3D Render", Box],
            ] as Array<[ViewStageMode, string, React.ComponentType<{ className?: string }>]>
          ).map(([mode, label, Icon]) => (
            <button
              key={mode}
              type="button"
              onClick={() => setViewMode(mode)}
              className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                viewMode === mode
                  ? "bg-zinc-800 text-white shadow-sm"
                  : "text-zinc-400 hover:text-zinc-200"
              }`}
            >
              <Icon className="size-3.5" />
              <span className="hidden md:inline">{label}</span>
            </button>
          ))}
        </div>

        {/* Quick Actions */}
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => headerFileInputRef.current?.click()}
          >
            <ImagePlus className="size-3.5" />
            <span className="hidden sm:inline">Upload</span>
          </Button>
          <input
            ref={headerFileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) handleUploadFile(file);
              e.target.value = "";
            }}
          />
          <Button
            size="sm"
            disabled={!builtModel}
            onClick={handleExport3mf}
          >
            <Download className="size-3.5" />
            <span className="hidden sm:inline">Export 3MF</span>
          </Button>
        </div>
      </header>

      {/* Main Workspace */}
      <div className="flex flex-1 flex-col overflow-hidden lg:flex-row">
        {/* Left Inspector Sidebar */}
        <aside className="flex w-full shrink-0 flex-col border-b border-zinc-800/80 bg-zinc-950 lg:h-full lg:w-[390px] lg:border-r lg:border-b-0">
          <Tabs
            value={activeTab}
            onValueChange={setActiveTab}
            className="flex h-full flex-col gap-0"
          >
            <div className="border-b border-zinc-800/80 px-3 py-2">
              <TabsList className="grid w-full grid-cols-4">
                <TabsTrigger value="outline" className="text-xs">
                  <SlidersHorizontal className="size-3.5" />
                  Outline
                </TabsTrigger>
                <TabsTrigger value="geometry" className="text-xs">
                  <Ruler className="size-3.5" />
                  Base
                </TabsTrigger>
                <TabsTrigger value="color" className="text-xs">
                  <Palette className="size-3.5" />
                  Color
                </TabsTrigger>
                <TabsTrigger value="export" className="text-xs">
                  <Download className="size-3.5" />
                  Export
                </TabsTrigger>
              </TabsList>
            </div>

            <div className="flex-1 overflow-y-auto p-4">
              {loadError && (
                <div className="mb-4 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-200">
                  {loadError}
                </div>
              )}

              <TabsContent value="outline" className="mt-0">
                <OutlinePanel
                  settings={outline}
                  onChange={setOutline}
                  onUploadFile={handleUploadFile}
                  onSelectSample={handleSelectSample}
                  activeSampleId={activeSampleId}
                  imageName={imageName}
                />
              </TabsContent>

              <TabsContent value="geometry" className="mt-0">
                <GeometryBasePanel
                  dimensions={dimensions}
                  base={base}
                  aspectRatio={sourceBuffer?.aspectRatio ?? 1}
                  onDimensionsChange={setDimensions}
                  onBaseChange={setBase}
                />
              </TabsContent>

              <TabsContent value="color" className="mt-0">
                <ColorRenderPanel
                  colors={colors}
                  dimensions={dimensions}
                  base={base}
                  onChange={setColors}
                />
              </TabsContent>

              <TabsContent value="export" className="mt-0">
                <ExportPanel
                  stats={modelStats}
                  base={base}
                  layFlatForPrinting={layFlatForPrinting}
                  onLayFlatChange={setLayFlatForPrinting}
                  onExport3mf={handleExport3mf}
                  onExportStl={handleExportStl}
                  onExportSplitZip={handleExportSplitZip}
                  onExportSvg={handleExportSvg}
                  hasModel={Boolean(builtModel && builtModel.parts.length > 0)}
                />
              </TabsContent>
            </div>
          </Tabs>
        </aside>

        {/* Main 2D / 3D Viewport Stage */}
        <main className="relative flex flex-1 flex-col overflow-hidden bg-zinc-900/40">
          {polylineSet && polylineSet.pathCount === 0 && !isExtracting && (
            <div className="pointer-events-none absolute top-14 left-1/2 z-20 -translate-x-1/2 rounded-lg border border-amber-500/40 bg-zinc-950/90 px-3.5 py-2 text-xs text-amber-200 shadow-lg backdrop-blur">
              No polylines detected with current thresholds. Lower Edge Sensitivity
              or switch to Silhouette / Invert.
            </div>
          )}

          <div className="grid h-full min-h-[460px] flex-1 grid-cols-1 lg:min-h-0 lg:grid-cols-2">
            {(viewMode === "2d" || viewMode === "split") && (
              <section
                className={`relative min-h-[320px] border-b border-zinc-800/80 lg:min-h-0 lg:border-b-0 ${
                  viewMode === "2d"
                    ? "lg:col-span-2"
                    : "lg:border-r lg:border-zinc-800/80"
                }`}
              >
                <Canvas2DPreview
                  sourceCanvas={sourceCanvas}
                  polylineSet={polylineSet}
                  dimensions={dimensions}
                  artworkColor={colors.artworkColor}
                  isProcessing={isExtracting}
                />
              </section>
            )}

            {(viewMode === "3d" || viewMode === "split") && (
              <section
                className={`relative min-h-[360px] lg:min-h-0 ${
                  viewMode === "3d" ? "lg:col-span-2" : ""
                }`}
              >
                <Viewport3D
                  model={builtModel}
                  colors={colors}
                  isBuilding={isBuildingMesh}
                />
              </section>
            )}
          </div>

          {/* Bottom live status strip */}
          <footer className="flex h-9 shrink-0 items-center justify-between border-t border-zinc-800/80 bg-zinc-950/90 px-4 text-[11px] text-zinc-400">
            <div className="flex items-center gap-3 truncate">
              <span>
                Mode:{" "}
                <strong className="font-medium text-zinc-200">
                  {base.baseType === "flat-plate"
                    ? `Flat Plate (${base.plateShape})`
                    : `Standing (${base.standingAttachment})`}
                </strong>
              </span>
              <span className="hidden sm:inline">•</span>
              <span className="hidden sm:inline font-mono">
                {dimensions.widthMm.toFixed(0)} × {dimensions.heightMm.toFixed(0)} mm • Stroke{" "}
                {dimensions.strokeWidthMm.toFixed(1)} mm • Extrude{" "}
                {dimensions.extrusionDepthMm.toFixed(1)} mm
              </span>
            </div>

            {modelStats && (
              <div className="flex items-center gap-3 font-mono shrink-0">
                <span>{modelStats.totalTriangles.toLocaleString()} tris</span>
                <span>~{modelStats.estimatedWeightG.toFixed(1)}g PLA</span>
              </div>
            )}
          </footer>
        </main>
      </div>
    </div>
  );
}
