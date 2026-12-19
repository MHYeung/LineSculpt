"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Download, ImagePlus } from "lucide-react";
import type { MultiPolygon } from "polygon-clipping";
import { Canvas2DPreview } from "@/components/Canvas2DPreview";
import { OvertecMark } from "@/components/OvertecMark";
import { Viewport3D } from "@/components/Viewport3D";
import { ColorRenderPanel } from "@/components/panels/ColorRenderPanel";
import { ExportPanel } from "@/components/panels/ExportPanel";
import { GeometryBasePanel } from "@/components/panels/GeometryBasePanel";
import { OutlinePanel } from "@/components/panels/OutlinePanel";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { exportSplitStlZip, exportCombinedStl } from "@/lib/export/stlExporter";
import { exportPolylinesToSvg } from "@/lib/export/svgExporter";
import { exportThreeMf } from "@/lib/export/threeMfExporter";
import type { Font as OpenTypeFont } from "opentype.js";
import { buildModelParts, type BuiltModel } from "@/lib/geometry/meshBuilder";
import { computeModelStats } from "@/lib/geometry/modelStats";
import { loadNameTagFont } from "@/lib/geometry/textGeometry";
import {
  composeActiveSubjectMask,
  type SubjectSegmentationBundle,
} from "@/lib/image/subjectMask";
import {
  segmentSubjectAtPoint,
  segmentSubjects,
} from "@/lib/image/subjectSegmenter";
import {
  appendPick,
  clearPicks,
  emptyPickHistory,
  redoPicks,
  removePickAt,
  undoPicks,
  type PickHistory,
} from "@/lib/pickHistory";
import { PipelineClient } from "@/lib/pipelineClient";
import { SAMPLE_ARTWORKS, sampleToDataUrl } from "@/lib/samples";
import {
  DEFAULT_BASE_SETTINGS,
  DEFAULT_COLOR_SETTINGS,
  DEFAULT_DIMENSION_SETTINGS,
  DEFAULT_OUTLINE_SETTINGS,
  computeScaledDimensions,
  type BaseSettings,
  type ColorSettings,
  type DimensionSettings,
  type ModelStats,
  type OutlineSettings,
  type Point2D,
  type PolylineSet,
  type SubjectMaskData,
} from "@/types/studio";

type ViewStageMode = "split" | "2d" | "3d";

interface SourceBuffer {
  width: number;
  height: number;
  data: Uint8ClampedArray;
  aspectRatio: number;
}

interface UserSubjectPick {
  point: Point2D;
  mask: SubjectMaskData;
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
  const [subjectBundle, setSubjectBundle] =
    useState<SubjectSegmentationBundle | null>(null);
  const [pickHistory, setPickHistory] = useState<PickHistory<UserSubjectPick>>(
    () => emptyPickHistory()
  );
  const userPicks = pickHistory.present;
  const [pickMode, setPickMode] = useState<boolean>(false);
  const [isSegmenting, setIsSegmenting] = useState<boolean>(false);
  const [isPickingSubject, setIsPickingSubject] = useState<boolean>(false);

  const [polylineSet, setPolylineSet] = useState<PolylineSet | null>(null);
  const [polygonData, setPolygonData] = useState<{
    artPolygons: MultiPolygon;
    contourPlatePolygons: MultiPolygon | null;
  } | null>(null);

  const [isExtracting, setIsExtracting] = useState<boolean>(false);
  const [isBuildingMesh, setIsBuildingMesh] = useState<boolean>(false);
  const [nameTagFont, setNameTagFont] = useState<OpenTypeFont | null>(null);

  useEffect(() => {
    if (base.nameTagText.trim().length === 0 || nameTagFont) return;
    let active = true;
    loadNameTagFont().then((font) => {
      if (active && font) setNameTagFont(font);
    });
    return () => {
      active = false;
    };
  }, [base.nameTagText, nameTagFont]);

  const activeSubjectMask = useMemo(
    () =>
      composeActiveSubjectMask(
        subjectBundle,
        outline.subjectMode,
        userPicks.map((p) => p.mask)
      ),
    [subjectBundle, outline.subjectMode, userPicks]
  );

  const pickPoints = useMemo(
    () => userPicks.map((p) => p.point),
    [userPicks]
  );

  const { builtModel, modelStats } = useMemo(() => {
    if (!polygonData) {
      return {
        builtModel: null as BuiltModel | null,
        modelStats: null as ModelStats | null,
      };
    }
    const model = buildModelParts({
      artPolygons: polygonData.artPolygons,
      contourPlatePolygons: polygonData.contourPlatePolygons,
      dimensions,
      base,
      nameTagFont,
    });
    const stats = computeModelStats(model);
    return { builtModel: model, modelStats: stats };
  }, [polygonData, dimensions, base, nameTagFont]);

  useEffect(() => {
    if (!builtModel) return;
    return () => {
      for (const part of builtModel.parts) {
        part.geometry.dispose();
      }
    };
  }, [builtModel]);

  const pipelineRef = useRef<PipelineClient | null>(null);
  const segSeqRef = useRef(0);
  const pickSeqRef = useRef(0);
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

  const applyScaleAndAspectRatio = useCallback(
    (scalePercent: number, aspectRatio: number) => {
      const scaled = computeScaledDimensions(scalePercent, aspectRatio);
      setDimensions((prev) => ({
        ...prev,
        scalePercent: scaled.scalePercent,
        widthMm: scaled.widthMm,
        heightMm: scaled.heightMm,
        frameWidthMm: scaled.frameWidthMm,
        frameDepthMm: prev.extrusionDepthMm,
      }));
      setBase((prev) => ({
        ...prev,
        plateMarginMm: prev.plateMarginCustom
          ? prev.plateMarginMm
          : scaled.plateMarginMm,
        cornerRadiusMm: scaled.cornerRadiusMm,
        standWidthMm: prev.standSizeCustom
          ? prev.standWidthMm
          : scaled.standWidthMm,
        standDepthMm: prev.standSizeCustom
          ? prev.standDepthMm
          : scaled.standDepthMm,
        standHeightMm: prev.standSizeCustom
          ? prev.standHeightMm
          : scaled.standHeightMm,
        slotDepthMm: scaled.slotDepthMm,
      }));
    },
    []
  );

  const scalePercentRef = useRef(dimensions.scalePercent);
  useEffect(() => {
    scalePercentRef.current = dimensions.scalePercent;
  }, [dimensions.scalePercent]);

  const handleScaleChange = useCallback(
    (nextScalePercent: number) => {
      const ratio = sourceBuffer?.aspectRatio ?? 1;
      applyScaleAndAspectRatio(nextScalePercent, ratio);
    },
    [sourceBuffer, applyScaleAndAspectRatio]
  );

  const handleResetPlateSize = useCallback(() => {
    const ratio = sourceBuffer?.aspectRatio ?? 1;
    const scaled = computeScaledDimensions(dimensions.scalePercent, ratio);
    setBase((prev) => ({
      ...prev,
      plateWidthMm: null,
      plateDepthMm: null,
      plateMarginCustom: false,
      plateMarginMm: scaled.plateMarginMm,
    }));
  }, [sourceBuffer, dimensions.scalePercent]);

  const handleResetStandSize = useCallback(() => {
    const ratio = sourceBuffer?.aspectRatio ?? 1;
    const scaled = computeScaledDimensions(dimensions.scalePercent, ratio);
    setBase((prev) => ({
      ...prev,
      standSizeCustom: false,
      standWidthMm: scaled.standWidthMm,
      standDepthMm: scaled.standDepthMm,
      standHeightMm: scaled.standHeightMm,
    }));
  }, [sourceBuffer, dimensions.scalePercent]);

  const loadFromUrl = useCallback(
    (
      url: string,
      label: string,
      sampleId: string | null,
      revokeAfter: boolean
    ) => {
      const img = new Image();
      img.onload = () => {
        try {
          const { canvas, buffer } = rasterizeImageToCanvas(
            img,
            outline.maxProcessSize
          );
          setLoadError(null);
          setSubjectBundle(null);
          setPickHistory(emptyPickHistory());
          setPickMode(false);
          setSourceCanvas(canvas);
          setSourceBuffer(buffer);
          setActiveSampleId(sampleId);
          setImageName(label);
          setBase((prev) => ({
            ...prev,
            plateWidthMm: null,
            plateDepthMm: null,
            plateMarginCustom: false,
            standSizeCustom: false,
          }));
          applyScaleAndAspectRatio(scalePercentRef.current, buffer.aspectRatio);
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
    [outline.maxProcessSize, applyScaleAndAspectRatio]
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

  const handleUndoPicks = useCallback(() => {
    setPickHistory((history) => undoPicks(history));
  }, []);

  const handleRedoPicks = useCallback(() => {
    setPickHistory((history) => redoPicks(history));
  }, []);

  const handleClearPicks = useCallback(() => {
    setPickHistory((history) => clearPicks(history));
  }, []);

  const handlePickSubjectPoint = useCallback(
    (normPt: Point2D) => {
      if (!sourceCanvas) return;
      const seq = ++pickSeqRef.current;
      const targetCanvas = sourceCanvas;
      setIsPickingSubject(true);
      segmentSubjectAtPoint(targetCanvas, normPt.x, normPt.y)
        .then((mask) => {
          if (pickSeqRef.current !== seq) return;
          if (mask && mask.detected) {
            setPickHistory((history) =>
              appendPick(history, { point: normPt, mask })
            );
          }
        })
        .catch(() => {
          // Non-blocking fallback
        })
        .finally(() => {
          if (pickSeqRef.current === seq) {
            setIsPickingSubject(false);
          }
        });
    },
    [sourceCanvas]
  );

  const handleRemovePickIndex = useCallback((index: number) => {
    setPickHistory((history) => removePickAt(history, index));
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const tag = target?.tagName;
      if (
        tag === "INPUT" ||
        tag === "TEXTAREA" ||
        target?.isContentEditable
      ) {
        return;
      }
      const meta = event.metaKey || event.ctrlKey;
      if (!meta || event.altKey) return;
      const key = event.key.toLowerCase();
      if (key === "z" && !event.shiftKey) {
        event.preventDefault();
        handleUndoPicks();
      } else if (key === "y" || (key === "z" && event.shiftKey)) {
        event.preventDefault();
        handleRedoPicks();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleUndoPicks, handleRedoPicks]);

  // Stage 0: Cached local multi-subject segmentation (human + pets + faces) per loaded image
  useEffect(() => {
    if (!sourceCanvas) return;
    const seq = ++segSeqRef.current;

    const timer = setTimeout(() => {
      setIsSegmenting(true);
      segmentSubjects(sourceCanvas)
        .then((bundle) => {
          if (segSeqRef.current !== seq) return;
          setSubjectBundle(bundle);
        })
        .catch(() => {
          if (segSeqRef.current !== seq) return;
          setSubjectBundle(null);
        })
        .finally(() => {
          if (segSeqRef.current === seq) {
            setIsSegmenting(false);
          }
        });
    }, 10);

    return () => clearTimeout(timer);
  }, [sourceCanvas]);

  // Stage 1: Image + Composed Subject Mask + Face Landmarks -> Connected Polylines (Web Worker)
  const applyBridges =
    outline.connectIslands && base.baseType === "standing-base";

  useEffect(() => {
    if (!sourceBuffer) return;
    const seq = ++extractSeqRef.current;

    const timer = setTimeout(() => {
      setIsExtracting(true);
      getPipeline()
        .extractPolylines({
          width: sourceBuffer.width,
          height: sourceBuffer.height,
          data: sourceBuffer.data,
          settings: outline,
          subjectMask: activeSubjectMask,
          faces: subjectBundle?.faces ?? [],
          applyBridges,
          widthMm: dimensions.widthMm,
          heightMm: dimensions.heightMm,
          strokeWidthMm: dimensions.strokeWidthMm,
        })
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
  }, [
    sourceBuffer,
    outline,
    activeSubjectMask,
    subjectBundle,
    applyBridges,
    dimensions.widthMm,
    dimensions.heightMm,
    dimensions.strokeWidthMm,
    getPipeline,
  ]);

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
    downloadBlob(new Uint8Array(bytes), `${fileSlug}.3mf`, "model/3mf");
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
    const svg = exportPolylinesToSvg(
      polylineSet,
      dimensions,
      colors.artworkColor
    );
    downloadBlob(svg, `${fileSlug}.svg`, "image/svg+xml;charset=utf-8");
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#e4e0d4] text-[#111111] lg:h-screen lg:overflow-hidden">
      {/* Minimal OVERTEC Header */}
      <header className="flex h-14 shrink-0 items-center justify-between gap-4 border-b border-[#f7b987] bg-[#111111] px-5 text-[#efece2]">
        <div className="flex items-center gap-3 min-w-0">
          <OvertecMark className="h-9 w-9 shrink-0" />
          <div className="flex items-baseline gap-2 min-w-0">
            <span className="text-xs font-semibold tracking-[0.28em] text-[#efece2]">
              OVERTEC
            </span>
            <span className="text-[#f7b987]">/</span>
            <h1 className="truncate text-sm font-medium tracking-tight text-[#efece2]/80">
              Polyline Studio
            </h1>
          </div>
        </div>

        {/* Minimal underline view switcher */}
        <nav className="flex items-center gap-5" aria-label="Viewport layout">
          {(
            [
              ["2d", "2D"],
              ["split", "Split"],
              ["3d", "3D"],
            ] as Array<[ViewStageMode, string]>
          ).map(([mode, label]) => (
            <button
              key={mode}
              type="button"
              onClick={() => setViewMode(mode)}
              className={`cursor-pointer border-b-2 py-1 text-xs transition-colors ${
                viewMode === mode
                  ? "border-[#f7b987] font-medium text-[#efece2]"
                  : "border-transparent text-[#efece2]/55 hover:text-[#efece2]"
              }`}
            >
              {label}
            </button>
          ))}
        </nav>

        {/* Minimal actions */}
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="sm"
            className="text-[#efece2] hover:bg-[#efece2]/10 hover:text-[#efece2]"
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
            className="bg-[#f7b987] text-[#111111] hover:bg-[#f3c9a4]"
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
        {/* Left Minimal Paper Inspector */}
        <aside className="flex w-full shrink-0 flex-col border-b border-[#d4cfc3] bg-[#efece2] lg:h-full lg:w-[360px] lg:border-r lg:border-b-0">
          <Tabs
            value={activeTab}
            onValueChange={setActiveTab}
            className="flex h-full flex-col gap-0"
          >
            <div className="border-b border-[#d4cfc3] px-4 pt-1">
              <TabsList
                variant="line"
                className="grid h-10 w-full grid-cols-4 gap-0 p-0"
              >
                <TabsTrigger value="outline" className="text-xs">
                  Outline
                </TabsTrigger>
                <TabsTrigger value="geometry" className="text-xs">
                  Base
                </TabsTrigger>
                <TabsTrigger value="color" className="text-xs">
                  Color
                </TabsTrigger>
                <TabsTrigger value="export" className="text-xs">
                  Export
                </TabsTrigger>
              </TabsList>
            </div>

            <div className="flex-1 overflow-y-auto px-5 pt-5 pb-10">
              {loadError && (
                <p className="mb-4 border-l-2 border-[#a33c46] pl-3 text-xs text-[#a33c46]">
                  {loadError}
                </p>
              )}

              <TabsContent value="outline" className="mt-0">
                <OutlinePanel
                  settings={outline}
                  baseType={base.baseType}
                  onChange={setOutline}
                  onUploadFile={handleUploadFile}
                  onSelectSample={handleSelectSample}
                  activeSampleId={activeSampleId}
                  imageName={imageName}
                  polylineSet={polylineSet}
                  isSegmenting={isSegmenting}
                  isPickingSubject={isPickingSubject}
                  pickMode={pickMode}
                  onTogglePickMode={() => setPickMode((v) => !v)}
                  detectedLabels={subjectBundle?.detectedLabels ?? []}
                  userPickCount={userPicks.length}
                  onClearPicks={handleClearPicks}
                />
              </TabsContent>

              <TabsContent value="geometry" className="mt-0">
                <GeometryBasePanel
                  dimensions={dimensions}
                  base={base}
                  aspectRatio={sourceBuffer?.aspectRatio ?? 1}
                  onScaleChange={handleScaleChange}
                  onDimensionsChange={setDimensions}
                  onBaseChange={setBase}
                  onResetPlateSize={handleResetPlateSize}
                  onResetStandSize={handleResetStandSize}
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
                  colors={colors}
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

        {/* Main 2D / 3D Canvas Stage */}
        <main className="relative flex flex-1 flex-col overflow-hidden bg-[#e4e0d4]">
          {polylineSet && polylineSet.pathCount === 0 && !isExtracting && (
            <div className="pointer-events-none absolute top-11 left-1/2 z-20 -translate-x-1/2 border-b border-[#945b17] bg-[#efece2]/90 px-3 py-1 text-xs text-[#945b17] backdrop-blur-sm">
              No polylines detected — increase Detail or toggle Invert.
            </div>
          )}

          <div className="grid h-full min-h-[460px] flex-1 grid-cols-1 lg:min-h-0 lg:grid-cols-2">
            {(viewMode === "2d" || viewMode === "split") && (
              <section
                className={`relative min-h-[320px] border-b border-[#d4cfc3] lg:min-h-0 lg:border-b-0 ${
                  viewMode === "2d"
                    ? "lg:col-span-2"
                    : "lg:border-r lg:border-[#d4cfc3]"
                }`}
              >
                <Canvas2DPreview
                  sourceCanvas={sourceCanvas}
                  subjectMask={activeSubjectMask}
                  pickPoints={pickPoints}
                  pickMode={pickMode}
                  isPickingSubject={isPickingSubject}
                  onTogglePickMode={() => setPickMode((v) => !v)}
                  onPickSubjectPoint={handlePickSubjectPoint}
                  onRemovePickIndex={handleRemovePickIndex}
                  canUndoPicks={pickHistory.past.length > 0}
                  canRedoPicks={pickHistory.future.length > 0}
                  onUndoPicks={handleUndoPicks}
                  onRedoPicks={handleRedoPicks}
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
                  frameTriggerKey={`${base.baseType}:${viewMode}:${dimensions.scalePercent}`}
                />
              </section>
            )}
          </div>

          {/* Minimal status footer */}
          <footer className="flex h-8 shrink-0 items-center justify-between border-t border-[#d4cfc3] bg-[#efece2] px-5 text-[11px] text-[#6e6a62]">
            <div className="flex items-center gap-2.5 truncate">
              <span className="font-medium text-[#111111]">
                {base.baseType === "flat-plate"
                  ? `Flat plate · ${base.plateShape.replace("-", " ")}`
                  : base.standingAttachment === "slotted-separate"
                    ? "Standing · slotted stand"
                    : "Standing · fused pedestal"}
              </span>
              <span className="hidden sm:inline text-[#d4cfc3]">|</span>
              <span className="hidden sm:inline font-mono">
                {dimensions.scalePercent}% · {dimensions.widthMm.toFixed(1)} ×{" "}
                {dimensions.heightMm.toFixed(1)} mm · stroke{" "}
                {dimensions.strokeWidthMm.toFixed(1)} mm · extrude{" "}
                {dimensions.extrusionDepthMm.toFixed(1)} mm
              </span>
            </div>

            {modelStats && (
              <div className="flex shrink-0 items-center gap-3 font-mono">
                <span>
                  {modelStats.islandCount}{" "}
                  {modelStats.islandCount === 1 ? "piece" : "pieces"}
                </span>
                <span>{modelStats.totalTriangles.toLocaleString()} tris</span>
                <span>~{modelStats.estimatedWeightG.toFixed(1)} g</span>
              </div>
            )}
          </footer>
        </main>
      </div>
    </div>
  );
}
