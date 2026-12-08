"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Redo2, RotateCcw, Undo2, ZoomIn, ZoomOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import type {
  DimensionSettings,
  Point2D,
  PolylineSet,
  SubjectMaskData,
} from "@/types/studio";

interface Canvas2DPreviewProps {
  sourceCanvas: HTMLCanvasElement | null;
  subjectMask: SubjectMaskData | null;
  pickPoints: Point2D[];
  pickMode: boolean;
  isPickingSubject: boolean;
  onTogglePickMode: () => void;
  onPickSubjectPoint?: (normPt: Point2D) => void;
  onRemovePickIndex?: (index: number) => void;
  canUndoPicks: boolean;
  canRedoPicks: boolean;
  onUndoPicks: () => void;
  onRedoPicks: () => void;
  polylineSet: PolylineSet | null;
  dimensions: DimensionSettings;
  artworkColor: string;
  isProcessing: boolean;
}

export function Canvas2DPreview({
  sourceCanvas,
  subjectMask,
  pickPoints,
  pickMode,
  isPickingSubject,
  onTogglePickMode,
  onPickSubjectPoint,
  onRemovePickIndex,
  canUndoPicks,
  canRedoPicks,
  onUndoPicks,
  onRedoPicks,
  polylineSet,
  dimensions,
  artworkColor,
  isProcessing,
}: Canvas2DPreviewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sheetBoxRef = useRef<{
    left: number;
    top: number;
    drawW: number;
    drawH: number;
  } | null>(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [imageOpacity, setImageOpacity] = useState(0.28);
  const draggingRef = useRef<{
    active: boolean;
    moved: boolean;
    button: number;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  }>({
    active: false,
    moved: false,
    button: 0,
    startX: 0,
    startY: 0,
    origX: 0,
    origY: 0,
  });

  // Build tinted overlay canvas for detected human/pet/picked subject silhouette
  const maskOverlayCanvas = useMemo(() => {
    if (
      typeof document === "undefined" ||
      !subjectMask ||
      !subjectMask.detected
    ) {
      return null;
    }
    const c = document.createElement("canvas");
    c.width = subjectMask.width;
    c.height = subjectMask.height;
    const ctx = c.getContext("2d");
    if (!ctx) return null;

    const img = ctx.createImageData(subjectMask.width, subjectMask.height);
    const len = subjectMask.width * subjectMask.height;
    for (let i = 0; i < len; i++) {
      const conf = subjectMask.mask[i];
      if (conf >= 0.55) {
        const idx = i * 4;
        // OVERTEC plum-charcoal tint (#392d37)
        img.data[idx] = 57;
        img.data[idx + 1] = 45;
        img.data[idx + 2] = 55;
        img.data[idx + 3] = Math.round(Math.min(1, conf) * 28);
      }
    }
    ctx.putImageData(img, 0, 0);
    return c;
  }, [subjectMask]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const render = () => {
      const rect = container.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      const w = Math.max(100, Math.floor(rect.width));
      const h = Math.max(100, Math.floor(rect.height));

      if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
        canvas.width = w * dpr;
        canvas.height = h * dpr;
      }

      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      ctx.save();
      ctx.scale(dpr, dpr);

      // OVERTEC sage-stone backdrop
      ctx.fillStyle = "#e0e4d5";
      ctx.fillRect(0, 0, w, h);

      // Hairline drafting grid
      ctx.strokeStyle = "rgba(57, 45, 55, 0.055)";
      ctx.lineWidth = 1;
      const gridStep = 28;
      for (let gx = (w / 2 + pan.x) % gridStep; gx < w; gx += gridStep) {
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, h);
        ctx.stroke();
      }
      for (let gy = (h / 2 + pan.y) % gridStep; gy < h; gy += gridStep) {
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(w, gy);
        ctx.stroke();
      }

      const pad = 60;
      const availW = Math.max(40, w - pad * 2);
      const availH = Math.max(40, h - pad * 2);
      const artW = Math.max(10, dimensions.widthMm);
      const artH = Math.max(10, dimensions.heightMm);
      const baseScale = Math.min(availW / artW, availH / artH);
      const pxPerMm = baseScale * zoom;

      const drawW = artW * pxPerMm;
      const drawH = artH * pxPerMm;
      const left = w / 2 - drawW / 2 + pan.x;
      const top = h / 2 - drawH / 2 + pan.y;

      sheetBoxRef.current = { left, top, drawW, drawH };

      // OVERTEC paper drafting sheet
      ctx.fillStyle = "#edf1e2";
      ctx.strokeStyle = "#c5cabb";
      ctx.lineWidth = 1;
      ctx.fillRect(left, top, drawW, drawH);
      ctx.strokeRect(left, top, drawW, drawH);

      // Source image underlay
      if (sourceCanvas && imageOpacity > 0.01) {
        ctx.save();
        ctx.globalAlpha = imageOpacity;
        ctx.drawImage(sourceCanvas, left, top, drawW, drawH);
        ctx.restore();
      }

      // Soft highlight over detected human / pet / picked subjects
      if (maskOverlayCanvas) {
        ctx.save();
        ctx.drawImage(maskOverlayCanvas, left, top, drawW, drawH);
        ctx.restore();
      }

      // Optional frame guide
      if (dimensions.includeFrame) {
        const fw = dimensions.frameWidthMm * pxPerMm;
        ctx.save();
        ctx.strokeStyle = "rgba(81, 65, 77, 0.55)";
        ctx.lineWidth = fw;
        ctx.strokeRect(left - fw / 2, top - fw / 2, drawW + fw, drawH + fw);
        ctx.restore();
      }

      // Polyline overlay
      if (polylineSet && polylineSet.paths.length > 0) {
        const baseStrokeHex =
          artworkColor.toLowerCase() === "#edf1e2" ||
          artworkColor.toLowerCase() === "#f7f7f2"
            ? "#392d37"
            : artworkColor;

        const basePx = Math.max(1, dimensions.strokeWidthMm * pxPerMm);

        for (const path of polylineSet.paths) {
          if (path.points.length < 2) continue;
          ctx.save();
          ctx.strokeStyle = baseStrokeHex;
          ctx.lineCap = "round";
          ctx.lineJoin = "round";

          if (path.role === "body-contour") {
            ctx.lineWidth = basePx * 1.15;
          } else if (path.role === "face-detail") {
            ctx.lineWidth = Math.max(0.85, basePx * 0.68);
          } else if (path.role === "bridge") {
            ctx.lineWidth = Math.max(0.8, basePx * 0.8);
            ctx.globalAlpha = 0.85;
          } else {
            ctx.lineWidth = Math.max(0.9, basePx * 0.88);
          }

          ctx.beginPath();
          ctx.moveTo(
            left + path.points[0].x * drawW,
            top + path.points[0].y * drawH
          );
          for (let i = 1; i < path.points.length; i++) {
            ctx.lineTo(
              left + path.points[i].x * drawW,
              top + path.points[i].y * drawH
            );
          }
          if (path.closed) ctx.closePath();
          ctx.stroke();
          ctx.restore();
        }
      }

      // Subtle markers for user-clicked subject picks
      for (const pt of pickPoints) {
        const px = left + pt.x * drawW;
        const py = top + pt.y * drawH;
        ctx.save();
        ctx.fillStyle = "#edf1e2";
        ctx.strokeStyle = "#392d37";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(px, py, 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = "#392d37";
        ctx.beginPath();
        ctx.arc(px, py, 1.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Millimeter dimension callouts
      ctx.fillStyle = "#6f6870";
      ctx.font = "11px monospace";
      ctx.textAlign = "center";
      ctx.fillText(`${artW.toFixed(1)} mm`, left + drawW / 2, top - 12);

      ctx.save();
      ctx.translate(left - 14, top + drawH / 2);
      ctx.rotate(-Math.PI / 2);
      ctx.fillText(`${artH.toFixed(1)} mm`, 0, 0);
      ctx.restore();

      ctx.restore();
    };

    render();
    const observer = new ResizeObserver(render);
    observer.observe(container);
    return () => observer.disconnect();
  }, [
    sourceCanvas,
    maskOverlayCanvas,
    pickPoints,
    polylineSet,
    dimensions,
    artworkColor,
    zoom,
    pan,
    imageOpacity,
  ]);

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.12 : 0.89;
    setZoom((z) => Math.max(0.3, Math.min(6, z * factor)));
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    draggingRef.current = {
      active: true,
      moved: false,
      button: e.button,
      startX: e.clientX,
      startY: e.clientY,
      origX: pan.x,
      origY: pan.y,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current.active) return;
    const dx = e.clientX - draggingRef.current.startX;
    const dy = e.clientY - draggingRef.current.startY;
    if (Math.hypot(dx, dy) >= 5) {
      draggingRef.current.moved = true;
    }
    setPan({
      x: draggingRef.current.origX + dx,
      y: draggingRef.current.origY + dy,
    });
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const wasClick =
      draggingRef.current.active &&
      !draggingRef.current.moved &&
      draggingRef.current.button === 0;
    draggingRef.current.active = false;

    if (
      wasClick &&
      pickMode &&
      onPickSubjectPoint &&
      containerRef.current &&
      sheetBoxRef.current
    ) {
      const rect = containerRef.current.getBoundingClientRect();
      const cx = e.clientX - rect.left;
      const cy = e.clientY - rect.top;
      const { left, top, drawW, drawH } = sheetBoxRef.current;

      // Click an existing dot to remove that pick
      if (onRemovePickIndex && pickPoints.length > 0) {
        for (let i = 0; i < pickPoints.length; i++) {
          const px = left + pickPoints[i].x * drawW;
          const py = top + pickPoints[i].y * drawH;
          if (Math.hypot(cx - px, cy - py) <= 10) {
            onRemovePickIndex(i);
            return;
          }
        }
      }

      if (
        cx >= left &&
        cx <= left + drawW &&
        cy >= top &&
        cy <= top + drawH &&
        drawW > 0 &&
        drawH > 0
      ) {
        const normX = (cx - left) / drawW;
        const normY = (cy - top) / drawH;
        onPickSubjectPoint({ x: normX, y: normY });
      }
    }
  };

  const subjectSummary =
    polylineSet?.subjectDetected && polylineSet.subjectLabels.length > 0
      ? polylineSet.subjectLabels.join(", ")
      : null;

  return (
    <div
      ref={containerRef}
      onWheel={handleWheel}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      className={`relative h-full w-full overflow-hidden select-none ${
        pickMode
          ? "cursor-crosshair"
          : "cursor-grab active:cursor-grabbing"
      }`}
    >
      <canvas ref={canvasRef} className="block h-full w-full" />

      {/* Minimal borderless top-left metadata */}
      <div className="pointer-events-none absolute top-3 left-4 flex flex-wrap items-center gap-2 text-[11px] text-[#6f6870]">
        <span className="font-medium tracking-tight text-[#392d37]">
          2D Vector
        </span>
        {polylineSet && (
          <span className="font-mono">
            {polylineSet.pathCount} paths · {polylineSet.totalVertices} pts
            {polylineSet.bridgeCount > 0
              ? ` · ${polylineSet.bridgeCount} ${
                  polylineSet.bridgeCount === 1 ? "bridge" : "bridges"
                }`
              : ""}
          </span>
        )}
        {subjectSummary && (
          <span className="text-[#392d37]">· {subjectSummary} outlined</span>
        )}
        {isPickingSubject && (
          <span className="text-[#392d37]">· Adding subject</span>
        )}
        {isProcessing && <span className="text-[#392d37]">· Tracing</span>}
      </div>

      {/* Pick history and pick-mode toggle at top-right */}
      <div
        onPointerDown={(e) => e.stopPropagation()}
        className="absolute top-2.5 right-4 flex items-center gap-1.5 text-[11px]"
      >
        <button
          type="button"
          aria-label="Undo pick"
          title="Undo pick"
          disabled={!canUndoPicks}
          onClick={onUndoPicks}
          className={`rounded-sm p-1 transition-colors ${
            canUndoPicks
              ? "cursor-pointer text-[#392d37] hover:bg-[#e0e4d5]"
              : "cursor-not-allowed text-[#c5cabb]"
          }`}
        >
          <Undo2 className="size-3.5" />
        </button>
        <button
          type="button"
          aria-label="Redo pick"
          title="Redo pick"
          disabled={!canRedoPicks}
          onClick={onRedoPicks}
          className={`rounded-sm p-1 transition-colors ${
            canRedoPicks
              ? "cursor-pointer text-[#392d37] hover:bg-[#e0e4d5]"
              : "cursor-not-allowed text-[#c5cabb]"
          }`}
        >
          <Redo2 className="size-3.5" />
        </button>
        <span className="mx-0.5 h-3 w-px bg-[#c5cabb]" />
        <button
          type="button"
          onClick={onTogglePickMode}
          className={`cursor-pointer border-b py-0.5 transition-colors whitespace-nowrap ${
            pickMode
              ? "border-[#392d37] font-medium text-[#392d37]"
              : "border-transparent text-[#6f6870] hover:border-[#c5cabb] hover:text-[#392d37]"
          }`}
        >
          {pickMode ? "Done picking" : "+ Pick subject"}
        </button>
      </div>

      {/* Minimal bottom controls */}
      <div
        onPointerDown={(e) => e.stopPropagation()}
        className="pointer-events-none absolute right-4 bottom-3 left-4 flex flex-wrap items-center justify-between gap-3"
      >
        <div className="pointer-events-auto flex items-center gap-2.5 text-[11px] text-[#6f6870]">
          <span className="whitespace-nowrap">Overlay</span>
          <Slider
            className="w-20"
            min={0}
            max={100}
            step={2}
            value={[Math.round(imageOpacity * 100)]}
            onValueChange={(val) => {
              const v = Array.isArray(val) ? val[0] : val;
              setImageOpacity((v ?? 28) / 100);
            }}
          />
          <span className="w-7 text-right font-mono">
            {Math.round(imageOpacity * 100)}%
          </span>
        </div>

        <div className="pointer-events-auto flex items-center gap-0.5 text-[#392d37]">
          <Button
            variant="ghost"
            size="icon-xs"
            onClick={() => setZoom((z) => Math.max(0.3, z * 0.85))}
            title="Zoom Out"
          >
            <ZoomOut className="size-3.5" />
          </Button>
          <span className="min-w-10 text-center font-mono text-[11px] text-[#6f6870]">
            {Math.round(zoom * 100)}%
          </span>
          <Button
            variant="ghost"
            size="icon-xs"
            onClick={() => setZoom((z) => Math.min(6, z * 1.18))}
            title="Zoom In"
          >
            <ZoomIn className="size-3.5" />
          </Button>
          <Button
            variant="ghost"
            size="icon-xs"
            onClick={() => {
              setZoom(1);
              setPan({ x: 0, y: 0 });
            }}
            title="Reset View"
          >
            <RotateCcw className="size-3.5" />
          </Button>
        </div>
      </div>
    </div>
  );
}
