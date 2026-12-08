import { describe, expect, it } from "vitest";
import { strFromU8, unzipSync } from "fflate";
import {
  extractPolylinesFromImage,
  resolveExtractionParams,
  simplifyRDP,
  traceMarchingSquaresContour,
} from "@/lib/image/polylineExtractor";
import { composeActiveSubjectMask } from "@/lib/image/subjectMask";
import { connectPolylines } from "@/lib/geometry/connectPolylines";
import {
  buildContourPlatePolygons,
  buildUnionedStrokePolygons,
} from "@/lib/geometry/strokePolygons";
import { buildModelParts } from "@/lib/geometry/meshBuilder";
import { computeModelStats } from "@/lib/geometry/modelStats";
import { exportCombinedStl, exportSplitStlZip } from "@/lib/export/stlExporter";
import { exportThreeMf } from "@/lib/export/threeMfExporter";
import { exportPolylinesToSvg } from "@/lib/export/svgExporter";
import {
  DEFAULT_BASE_SETTINGS,
  DEFAULT_COLOR_SETTINGS,
  DEFAULT_DIMENSION_SETTINGS,
  DEFAULT_OUTLINE_SETTINGS,
  OUTLINE_PRESETS,
  computeScaledDimensions,
  type PolylineSet,
  type SubjectMaskData,
} from "@/types/studio";

function createSyntheticTestImage(width = 96, height = 96): Uint8ClampedArray {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    data[i * 4] = 255;
    data[i * 4 + 1] = 255;
    data[i * 4 + 2] = 255;
    data[i * 4 + 3] = 255;
  }

  // Outer dark square + separate inner floating dot (two disconnected islands)
  for (let y = 18; y < 78; y++) {
    for (let x = 18; x < 78; x++) {
      const onBorder = x < 22 || x >= 74 || y < 22 || y >= 74;
      const onDot = x >= 44 && x <= 52 && y >= 44 && y <= 52;
      if (onBorder || onDot) {
        const idx = (y * width + x) * 4;
        data[idx] = 15;
        data[idx + 1] = 15;
        data[idx + 2] = 15;
      }
    }
  }
  return data;
}

describe("Adaptive Polyline Extractor & Presets", () => {
  it("maps detail & smoothness sliders cleanly across presets", () => {
    const minParams = resolveExtractionParams({
      ...DEFAULT_OUTLINE_SETTINGS,
      ...OUTLINE_PRESETS.minimal,
    });
    const detParams = resolveExtractionParams({
      ...DEFAULT_OUTLINE_SETTINGS,
      ...OUTLINE_PRESETS.detailed,
    });

    expect(detParams.highPercentile).toBeLessThan(minParams.highPercentile);
    expect(detParams.minPathLength).toBeLessThan(minParams.minPathLength);
    expect(minParams.simplification).toBeGreaterThan(detParams.simplification);
  });

  it("preserves diagonal 45-degree and 135-degree edges", () => {
    const w = 96;
    const h = 96;
    const data = new Uint8ClampedArray(w * h * 4).fill(255);
    for (let i = 16; i < 80; i++) {
      for (let d = -2; d <= 2; d++) {
        const idx1 = ((i + d) * w + i) * 4;
        const idx2 = ((i + d) * w + (w - 1 - i)) * 4;
        data[idx1] = data[idx1 + 1] = data[idx1 + 2] = 10;
        data[idx2] = data[idx2 + 1] = data[idx2 + 2] = 10;
      }
    }

    const result = extractPolylinesFromImage(
      { width: w, height: h, data },
      { ...DEFAULT_OUTLINE_SETTINGS, detail: 70, smoothness: 30 }
    );
    expect(result.pathCount).toBeGreaterThanOrEqual(2);
    expect(result.totalVertices).toBeGreaterThan(8);
  });

  it("traces closed human body contours via Marching Squares and isolates from noisy background", () => {
    const w = 96;
    const h = 96;
    const data = new Uint8ClampedArray(w * h * 4).fill(255);

    // Draw noisy background stripes outside the center + human torso/head inside center
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = (y * w + x) * 4;
        if (x < 20 && y % 8 < 4) {
          data[idx] = data[idx + 1] = data[idx + 2] = 20;
        }
      }
    }

    const mask = new Float32Array(w * h);
    for (let y = 24; y < 88; y++) {
      for (let x = 32; x < 64; x++) {
        mask[y * w + x] = 0.95;
      }
    }

    const humanMask: SubjectMaskData = {
      width: w,
      height: h,
      mask,
      detected: true,
      coverage: 0.22,
      labels: ["person"],
    };

    const contours = traceMarchingSquaresContour(mask, w, h, 0.5);
    expect(contours.length).toBe(1);
    expect(contours[0].closed).toBe(true);
    expect(contours[0].role).toBe("body-contour");

    const extracted = extractPolylinesFromImage(
      { width: w, height: h, data },
      { ...DEFAULT_OUTLINE_SETTINGS, subjectMode: "subjects" },
      humanMask
    );

    expect(extracted.subjectDetected).toBe(true);
    expect(extracted.subjectLabels).toEqual(["person"]);
    expect(extracted.paths.some((p) => p.role === "body-contour")).toBe(true);
    // Background noise at x < 20 (normalized x < 0.21) must be excluded
    for (const path of extracted.paths) {
      for (const pt of path.points) {
        expect(pt.x).toBeGreaterThan(0.25);
      }
    }
  });

  it("composes human, pet, and user-picked subject masks flexibly across modes", () => {
    const w = 64;
    const h = 48;
    const humanArr = new Float32Array(w * h);
    const petArr = new Float32Array(w * h);
    const pickArr = new Float32Array(w * h);

    for (let y = 10; y < 40; y++) {
      for (let x = 8; x < 24; x++) humanArr[y * w + x] = 0.95;
      for (let x = 36; x < 52; x++) petArr[y * w + x] = 0.9;
    }
    for (let y = 20; y < 34; y++) {
      for (let x = 25; x < 34; x++) pickArr[y * w + x] = 0.92;
    }

    const bundle = {
      humanMask: {
        width: w,
        height: h,
        mask: humanArr,
        detected: true,
        coverage: 0.16,
        labels: ["person"],
      },
      petMask: {
        width: w,
        height: h,
        mask: petArr,
        detected: true,
        coverage: 0.16,
        labels: ["dog"],
      },
      detectedLabels: ["person", "dog"],
    };

    const pickMask: SubjectMaskData = {
      width: w,
      height: h,
      mask: pickArr,
      detected: true,
      coverage: 0.04,
      labels: ["picked"],
    };

    const both = composeActiveSubjectMask(bundle, "subjects", []);
    expect(both?.detected).toBe(true);
    expect(both?.labels).toEqual(["person", "dog"]);
    // Both person region and dog region trace separate contours
    const contours = traceMarchingSquaresContour(both!.mask, w, h, 0.5);
    expect(contours.length).toBe(2);

    const humanOnly = composeActiveSubjectMask(bundle, "human", []);
    expect(humanOnly?.labels).toEqual(["person"]);

    const humanPlusPick = composeActiveSubjectMask(bundle, "human", [pickMask]);
    expect(humanPlusPick?.labels).toEqual(["person", "picked"]);

    const fullImage = composeActiveSubjectMask(bundle, "full", []);
    expect(fullImage).toBeNull();
  });

  it("locks aspect ratio and scales artwork and base proportionally", () => {
    const s100 = computeScaledDimensions(100, 4 / 3);
    expect(s100.widthMm).toBe(120);
    expect(s100.heightMm).toBe(90);

    const s150 = computeScaledDimensions(150, 4 / 3);
    expect(s150.widthMm).toBe(180);
    expect(s150.heightMm).toBe(135);
    expect(s150.plateMarginMm).toBeGreaterThan(s100.plateMarginMm);
    expect(s150.standWidthMm).toBeGreaterThan(s100.standWidthMm);
    expect(s150.standHeightMm).toBeGreaterThan(s100.standHeightMm);
    expect(s150.slotClearanceMm).toBe(0.2);

    const sClamped = computeScaledDimensions(999, 1);
    expect(sClamped.scalePercent).toBe(230);
  });

  it("simplifies collinear points using RDP", () => {
    const dense = Array.from({ length: 25 }, (_, i) => ({
      x: i * 2,
      y: i * 2 + (i % 2 === 0 ? 0.05 : -0.05),
    }));
    const simplified = simplifyRDP(dense, 0.5);
    expect(simplified.length).toBe(2);
    expect(simplified[0]).toEqual(dense[0]);
    expect(simplified[1]).toEqual(dense[dense.length - 1]);
  });
});

describe("MST Island Bridging & Geometry Builder", () => {
  it("bridges disconnected polyline islands into 1 continuous unioned solid", () => {
    const threeIslands: PolylineSet = {
      sourceWidth: 100,
      sourceHeight: 100,
      aspectRatio: 1,
      pathCount: 3,
      totalVertices: 8,
      subjectDetected: false,
      subjectLabels: [],
      subjectCoverage: 0,
      bridgeCount: 0,
      paths: [
        {
          points: [
            { x: 0.15, y: 0.2 },
            { x: 0.35, y: 0.2 },
            { x: 0.35, y: 0.4 },
          ],
          closed: false,
          role: "detail",
        },
        {
          points: [
            { x: 0.65, y: 0.2 },
            { x: 0.85, y: 0.2 },
            { x: 0.85, y: 0.4 },
          ],
          closed: false,
          role: "detail",
        },
        {
          points: [
            { x: 0.45, y: 0.72 },
            { x: 0.55, y: 0.82 },
          ],
          closed: false,
          role: "detail",
        },
      ],
    };

    const disconnectedPolys = buildUnionedStrokePolygons(threeIslands, 100, 100, 2.0);
    expect(disconnectedPolys.length).toBe(3);

    const connected = connectPolylines(threeIslands, 100, 100, 2.0);
    expect(connected.bridgeCount).toBe(2);
    expect(connected.paths.filter((p) => p.role === "bridge").length).toBe(2);

    const unifiedPolys = buildUnionedStrokePolygons(connected, 100, 100, 2.0);
    expect(unifiedPolys.length).toBe(1);
  });

  it("builds watertight flat-plate and upright slotted-stand models", () => {
    const data = createSyntheticTestImage(96, 96);
    const extracted = extractPolylinesFromImage(
      { width: 96, height: 96, data },
      DEFAULT_OUTLINE_SETTINGS
    );
    const dims = {
      ...DEFAULT_DIMENSION_SETTINGS,
      widthMm: 100,
      heightMm: 100,
      strokeWidthMm: 2.0,
      extrusionDepthMm: 4.0,
      includeFrame: true,
    };
    const connected = connectPolylines(
      extracted,
      dims.widthMm,
      dims.heightMm,
      dims.strokeWidthMm
    );

    const artPolygons = buildUnionedStrokePolygons(
      connected,
      dims.widthMm,
      dims.heightMm,
      dims.strokeWidthMm
    );
    expect(artPolygons.length).toBe(1);

    const contourPlate = buildContourPlatePolygons(
      connected,
      dims.widthMm,
      dims.heightMm,
      dims.strokeWidthMm,
      6
    );

    const flatModel = buildModelParts({
      artPolygons,
      contourPlatePolygons: contourPlate,
      dimensions: dims,
      base: {
        ...DEFAULT_BASE_SETTINGS,
        baseType: "flat-plate",
        plateShape: "contour-fitted",
      },
    });
    const flatStats = computeModelStats(flatModel);
    expect(flatStats.islandCount).toBe(1);
    expect(flatModel.parts.map((p) => p.key)).toEqual(["base", "artwork", "frame"]);
    expect(flatStats.totalTriangles).toBeGreaterThan(100);
    expect(flatStats.totalVolumeCm3).toBeGreaterThan(1);

    const standingModel = buildModelParts({
      artPolygons,
      contourPlatePolygons: null,
      dimensions: dims,
      base: {
        ...DEFAULT_BASE_SETTINGS,
        baseType: "standing-base",
        standingAttachment: "slotted-separate",
      },
    });
    const standingStats = computeModelStats(standingModel);
    expect(standingModel.parts.map((p) => p.key)).toEqual([
      "artwork",
      "frame",
      "base",
    ]);
    expect(standingStats.warnings.some((w) => w.code === "slotted-fit")).toBe(
      true
    );

    // Also test frameless hollow upright stand: artwork's lowest edge seats directly into slot
    const hollowStanding = buildModelParts({
      artPolygons,
      contourPlatePolygons: null,
      dimensions: { ...dims, includeFrame: false },
      base: {
        ...DEFAULT_BASE_SETTINGS,
        baseType: "standing-base",
        standingAttachment: "slotted-separate",
        standHeightMm: 12,
        slotDepthMm: 6,
      },
    });
    expect(hollowStanding.parts.map((p) => p.key)).toEqual(["artwork", "base"]);
    const artPart = hollowStanding.parts.find((p) => p.key === "artwork")!;
    artPart.geometry.computeBoundingBox();
    // Bottom of hollow artwork sits inside slot at Y = standHeightMm - slotDepthMm = 6mm
    expect(artPart.geometry.boundingBox!.min.y).toBeCloseTo(6, 2);

    for (const p of flatModel.parts) p.geometry.dispose();
    for (const p of standingModel.parts) p.geometry.dispose();
    for (const p of hollowStanding.parts) p.geometry.dispose();
  });
});

describe("3D Print Exporters (STL, 3MF, SVG)", () => {
  it("exports valid binary STL, split STL ZIP, multi-color 3MF, and millimeter SVG", () => {
    const data = createSyntheticTestImage(96, 96);
    const extracted = extractPolylinesFromImage(
      { width: 96, height: 96, data },
      DEFAULT_OUTLINE_SETTINGS
    );
    const dims = { ...DEFAULT_DIMENSION_SETTINGS, includeFrame: true };
    const polylines = connectPolylines(
      extracted,
      dims.widthMm,
      dims.heightMm,
      dims.strokeWidthMm
    );
    const base = {
      ...DEFAULT_BASE_SETTINGS,
      baseType: "standing-base" as const,
      standingAttachment: "slotted-separate" as const,
    };
    const artPolygons = buildUnionedStrokePolygons(
      polylines,
      dims.widthMm,
      dims.heightMm,
      dims.strokeWidthMm
    );
    const model = buildModelParts({
      artPolygons,
      contourPlatePolygons: null,
      dimensions: dims,
      base,
    });
    const stats = computeModelStats(model);

    const stlBytes = exportCombinedStl(model.parts, base, true);
    const stlView = new DataView(
      stlBytes.buffer,
      stlBytes.byteOffset,
      stlBytes.byteLength
    );
    const triCount = stlView.getUint32(80, true);
    expect(triCount).toBe(stats.totalTriangles);
    expect(stlBytes.byteLength).toBe(84 + triCount * 50);

    const zipBytes = exportSplitStlZip(model.parts, base, true);
    const zipEntries = unzipSync(zipBytes);
    expect(Object.keys(zipEntries).length).toBe(model.parts.length);

    const colors = {
      ...DEFAULT_COLOR_SETTINGS,
      artworkColor: "#392d37",
      baseColor: "#edf1e2",
    };
    const threeMfBytes = exportThreeMf({
      parts: model.parts,
      baseSettings: base,
      colors,
      layFlatForPrinting: true,
      title: "Test Art",
    });
    const threeMfEntries = unzipSync(threeMfBytes);
    const modelXml = strFromU8(threeMfEntries["3D/3dmodel.model"]);
    expect(modelXml).toContain('unit="millimeter"');
    expect(modelXml).toContain("#392D37FF");
    expect(modelXml).toContain("#EDF1E2FF");

    const svg = exportPolylinesToSvg(polylines, dims, "#392d37");
    expect(svg).toContain('width="126.00mm"');
    expect(svg).toContain("<svg");

    for (const p of model.parts) p.geometry.dispose();
  });
});
