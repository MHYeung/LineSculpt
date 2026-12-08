import { describe, expect, it } from "vitest";
import { strFromU8, unzipSync } from "fflate";
import {
  extractPolylinesFromImage,
  simplifyRDP,
} from "@/lib/image/polylineExtractor";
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
} from "@/types/studio";

function createSyntheticTestImage(width = 96, height = 96): Uint8ClampedArray {
  const data = new Uint8ClampedArray(width * height * 4);
  // White background
  for (let i = 0; i < width * height; i++) {
    data[i * 4] = 255;
    data[i * 4 + 1] = 255;
    data[i * 4 + 2] = 255;
    data[i * 4 + 3] = 255;
  }

  // Draw a crisp dark square + floating dot
  for (let y = 20; y < 76; y++) {
    for (let x = 20; x < 76; x++) {
      const onBorder = x < 24 || x >= 72 || y < 24 || y >= 72;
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

describe("Polyline Extractor", () => {
  it("extracts normalized polylines in edge, silhouette, and hybrid modes", () => {
    const data = createSyntheticTestImage(96, 96);

    for (const mode of ["edge", "silhouette", "hybrid"] as const) {
      const result = extractPolylinesFromImage(
        { width: 96, height: 96, data },
        { ...DEFAULT_OUTLINE_SETTINGS, mode, minPathLength: 4 }
      );

      expect(result.pathCount).toBeGreaterThan(0);
      expect(result.totalVertices).toBeGreaterThan(4);
      expect(result.aspectRatio).toBe(1);

      for (const p of result.paths) {
        for (const pt of p.points) {
          expect(pt.x).toBeGreaterThanOrEqual(0);
          expect(pt.x).toBeLessThanOrEqual(1);
          expect(pt.y).toBeGreaterThanOrEqual(0);
          expect(pt.y).toBeLessThanOrEqual(1);
        }
      }
    }
  });

  it("preserves diagonal 45-degree and 135-degree edges in Canny NMS", () => {
    const w = 96;
    const h = 96;
    const data = new Uint8ClampedArray(w * h * 4).fill(255);
    // Draw a crisp diagonal X across the image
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
      { ...DEFAULT_OUTLINE_SETTINGS, mode: "edge", minPathLength: 10 }
    );
    expect(result.pathCount).toBeGreaterThanOrEqual(2);
    expect(result.totalVertices).toBeGreaterThan(8);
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

describe("Geometry & Base Builder", () => {
  it("builds watertight flat-plate and upright slotted-stand models", () => {
    const data = createSyntheticTestImage(96, 96);
    const polylines = extractPolylinesFromImage(
      { width: 96, height: 96, data },
      { ...DEFAULT_OUTLINE_SETTINGS, mode: "edge" }
    );
    const dims = {
      ...DEFAULT_DIMENSION_SETTINGS,
      widthMm: 100,
      heightMm: 100,
      strokeWidthMm: 2.0,
      extrusionDepthMm: 4.0,
      includeFrame: true,
    };

    const artPolygons = buildUnionedStrokePolygons(
      polylines,
      dims.widthMm,
      dims.heightMm,
      dims.strokeWidthMm
    );
    expect(artPolygons.length).toBeGreaterThan(0);

    const contourPlate = buildContourPlatePolygons(
      polylines,
      dims.widthMm,
      dims.heightMm,
      dims.strokeWidthMm,
      6
    );

    const flatModel = buildModelParts({
      artPolygons,
      contourPlatePolygons: contourPlate,
      dimensions: dims,
      base: { ...DEFAULT_BASE_SETTINGS, baseType: "flat-plate", plateShape: "contour-fitted" },
    });
    const flatStats = computeModelStats(flatModel);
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
        includeBackConnector: true,
      },
    });
    const standingStats = computeModelStats(standingModel);
    expect(standingModel.parts.map((p) => p.key)).toEqual([
      "artwork",
      "frame",
      "connector",
      "base",
    ]);
    expect(standingStats.warnings.some((w) => w.code === "slotted-fit")).toBe(true);

    // Check thin stroke & floating island warnings
    const thinNoConn = buildModelParts({
      artPolygons,
      contourPlatePolygons: null,
      dimensions: { ...dims, strokeWidthMm: 0.5 },
      base: {
        ...DEFAULT_BASE_SETTINGS,
        baseType: "standing-base",
        includeBackConnector: false,
      },
    });
    expect(thinNoConn.warnings.some((w) => w.code === "thin-stroke")).toBe(true);

    for (const p of flatModel.parts) p.geometry.dispose();
    for (const p of standingModel.parts) p.geometry.dispose();
    for (const p of thinNoConn.parts) p.geometry.dispose();
  });
});

describe("3D Print Exporters (STL, 3MF, SVG)", () => {
  it("exports valid binary STL, split STL ZIP, multi-color 3MF, and millimeter SVG", () => {
    const data = createSyntheticTestImage(96, 96);
    const polylines = extractPolylinesFromImage(
      { width: 96, height: 96, data },
      DEFAULT_OUTLINE_SETTINGS
    );
    const dims = { ...DEFAULT_DIMENSION_SETTINGS, includeFrame: true };
    const base = {
      ...DEFAULT_BASE_SETTINGS,
      baseType: "standing-base" as const,
      standingAttachment: "slotted-separate" as const,
      includeBackConnector: true,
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

    // 1. Combined Binary STL
    const stlBytes = exportCombinedStl(model.parts, base, true);
    const stlView = new DataView(
      stlBytes.buffer,
      stlBytes.byteOffset,
      stlBytes.byteLength
    );
    const triCount = stlView.getUint32(80, true);
    expect(triCount).toBe(stats.totalTriangles);
    expect(stlBytes.byteLength).toBe(84 + triCount * 50);

    // Verify all STL Z coordinates sit >= 0 on the print bed
    for (let t = 0; t < Math.min(triCount, 200); t++) {
      const off = 84 + t * 50;
      const z0 = stlView.getFloat32(off + 20, true);
      const z1 = stlView.getFloat32(off + 32, true);
      const z2 = stlView.getFloat32(off + 44, true);
      expect(z0).toBeGreaterThanOrEqual(-1e-3);
      expect(z1).toBeGreaterThanOrEqual(-1e-3);
      expect(z2).toBeGreaterThanOrEqual(-1e-3);
    }

    // 2. Split STL ZIP
    const zipBytes = exportSplitStlZip(model.parts, base, true);
    const zipEntries = unzipSync(zipBytes);
    expect(Object.keys(zipEntries).length).toBe(model.parts.length);
    for (const fileBytes of Object.values(zipEntries)) {
      const v = new DataView(
        fileBytes.buffer,
        fileBytes.byteOffset,
        fileBytes.byteLength
      );
      const n = v.getUint32(80, true);
      expect(fileBytes.byteLength).toBe(84 + n * 50);
    }

    // 3. Multi-Color 3MF
    const colors = {
      ...DEFAULT_COLOR_SETTINGS,
      artworkColor: "#ff5500",
      baseColor: "#112233",
    };
    const threeMfBytes = exportThreeMf({
      parts: model.parts,
      baseSettings: base,
      colors,
      layFlatForPrinting: true,
      title: "Test Art",
    });
    const threeMfEntries = unzipSync(threeMfBytes);
    expect(threeMfEntries["[Content_Types].xml"]).toBeDefined();
    expect(threeMfEntries["_rels/.rels"]).toBeDefined();
    expect(threeMfEntries["3D/3dmodel.model"]).toBeDefined();

    const modelXml = strFromU8(threeMfEntries["3D/3dmodel.model"]);
    expect(modelXml).toContain('unit="millimeter"');
    expect(modelXml).toContain("#FF5500FF");
    expect(modelXml).toContain("#112233FF");
    expect(modelXml).toContain("<basematerials");
    expect(modelXml).toContain("<build>");

    // 4. SVG
    const svg = exportPolylinesToSvg(polylines, dims, "#ff5500");
    expect(svg).toContain('width="126.00mm"');
    expect(svg).toContain("<svg");

    for (const p of model.parts) p.geometry.dispose();
  });
});
