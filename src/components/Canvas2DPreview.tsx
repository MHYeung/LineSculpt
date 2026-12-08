"use client";

import React, { useEffect, useRef, useState } from "react";
import { RotateCcw, ZoomIn, ZoomOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import type { DimensionSettings, PolylineSet } from "@/types/studio";

interface Canvas2DPreviewProps {
  sourceCanvas: HTMLCanvasElement | null;
  polylineSet: PolylineSet | null;
  dimensions: DimensionSettings;
  artworkColor: string;
  isProcessing: boolean;
}

export function Canvas2DPreview({
  sourceCanvas,
  polylineSet,
  dimensions,
  artworkColor,
  isProcessing,
}: Canvas2DPreviewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [imageOpacity, setImageOpacity] = useState(0.32);
  const draggingRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  }>({ active: false, startX: 0, startY: 0, origX: 0, origY: 0 });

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

      // Subtle drafting grid background
      ctx.fillStyle = "#0e1117";
      ctx.fillRect(0, 0, w, h);

      ctx.strokeStyle = "rgba(255,255,255,0.04)";
      ctx.lineWidth = 1;
      const gridStep = 24;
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

      const pad = 56;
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

      // Artboard paper
      ctx.fillStyle = "#171c26";
      ctx.strokeStyle = "rgba(148,163,184,0.28)";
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

      // Optional frame preview
      if (dimensions.includeFrame) {
        const fw = dimensions.frameWidthMm * pxPerMm;
        ctx.save();
        ctx.strokeStyle = "rgba(245, 158, 11, 0.7)";
        ctx.lineWidth = fw;
        ctx.strokeRect(left - fw / 2, top - fw / 2, drawW + fw, drawH + fw);
        ctx.restore();
      }

      // Polyline overlay
      if (polylineSet && polylineSet.paths.length > 0) {
        ctx.save();
        ctx.strokeStyle = artworkColor;
        ctx.lineWidth = Math.max(1, dimensions.strokeWidthMm * pxPerMm);
        ctx.lineCap = "round";
        ctx.lineJoin = "round";

        for (const path of polylineSet.paths) {
          if (path.points.length < 2) continue;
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
        }
        ctx.restore();
      }

      // Millimeter dimension callouts
      ctx.fillStyle = "#94a3b8";
      ctx.font = "11px monospace";
      ctx.textAlign = "center";
      ctx.fillText(`${artW.toFixed(0)} mm`, left + drawW / 2, top - 12);

      ctx.save();
      ctx.translate(left - 14, top + drawH / 2);
      ctx.rotate(-Math.PI / 2);
      ctx.fillText(`${artH.toFixed(0)} mm`, 0, 0);
      ctx.restore();

      ctx.restore();
    };

    render();
    const observer = new ResizeObserver(render);
    observer.observe(container);
    return () => observer.disconnect();
  }, [sourceCanvas, polylineSet, dimensions, artworkColor, zoom, pan, imageOpacity]);

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.12 : 0.89;
    setZoom((z) => Math.max(0.3, Math.min(6, z * factor)));
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    draggingRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      origX: pan.x,
      origY: pan.y,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current.active) return;
    setPan({
      x: draggingRef.current.origX + (e.clientX - draggingRef.current.startX),
      y: draggingRef.current.origY + (e.clientY - draggingRef.current.startY),
    });
  };

  const handlePointerUp = () => {
    draggingRef.current.active = false;
  };

  return (
    <div
      ref={containerRef}
      onWheel={handleWheel}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      className="relative h-full w-full cursor-grab overflow-hidden active:cursor-grabbing select-none"
    >
      <canvas ref={canvasRef} className="block h-full w-full" />

      {/* Top-left overlay stats */}
      <div className="pointer-events-none absolute top-3 left-3 flex flex-wrap items-center gap-2">
        <div className="rounded-md border border-white/10 bg-black/60 px-2.5 py-1 text-xs text-zinc-200 backdrop-blur">
          2D Polyline Vector{" "}
          {polylineSet
            ? `• ${polylineSet.pathCount} paths • ${polylineSet.totalVertices} pts`
            : ""}
        </div>
        {isProcessing && (
          <div className="rounded-md border border-amber-500/30 bg-amber-500/15 px-2 py-1 text-xs text-amber-200 backdrop-blur">
            Tracing...
          </div>
        )}
      </div>

      {/* Bottom controls */}
      <div
        onPointerDown={(e) => e.stopPropagation()}
        className="absolute right-3 bottom-3 left-3 flex flex-wrap items-center justify-between gap-3 pointer-events-none"
      >
        <div className="pointer-events-auto flex items-center gap-3 rounded-lg border border-white/10 bg-black/65 px-3 py-1.5 backdrop-blur">
          <span className="text-xs text-zinc-300 whitespace-nowrap">
            Source Overlay
          </span>
          <Slider
            className="w-24"
            min={0}
            max={100}
            step={2}
            value={[Math.round(imageOpacity * 100)]}
            onValueChange={(val) => {
              const v = Array.isArray(val) ? val[0] : val;
              setImageOpacity((v ?? 30) / 100);
            }}
          />
          <span className="w-8 text-right font-mono text-xs text-zinc-400">
            {Math.round(imageOpacity * 100)}%
          </span>
        </div>

        <div className="pointer-events-auto flex items-center gap-1 rounded-lg border border-white/10 bg-black/65 p-1 backdrop-blur">
          <Button
            variant="ghost"
            size="icon-xs"
            onClick={() => setZoom((z) => Math.max(0.3, z * 0.85))}
            title="Zoom Out"
          >
            <ZoomOut className="size-3.5" />
          </Button>
          <span className="min-w-11 text-center font-mono text-xs text-zinc-300">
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
