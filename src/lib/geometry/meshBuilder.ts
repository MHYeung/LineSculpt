import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { MultiPolygon, Ring } from "polygon-clipping";
import type {
  BaseSettings,
  DimensionSettings,
  PartKey,
  PrintabilityWarning,
} from "@/types/studio";
import { getMultiPolygonBounds } from "@/lib/geometry/strokePolygons";

export interface BuiltPart {
  key: PartKey;
  label: string;
  geometry: THREE.BufferGeometry;
}

export interface BuiltModel {
  parts: BuiltPart[];
  islandCount: number;
  warnings: PrintabilityWarning[];
  effectiveWidthMm: number;
  effectiveHeightMm: number;
  effectiveArtThicknessMm: number;
}

function ringSignedArea(ring: Ring): number {
  let area = 0;
  for (let i = 0; i < ring.length - 1; i++) {
    const [x0, y0] = ring[i];
    const [x1, y1] = ring[i + 1];
    area += x0 * y1 - x1 * y0;
  }
  return area * 0.5;
}

function ringToThreePath(ring: Ring, clockwise: boolean): THREE.Path {
  const cleaned =
    ring.length > 1 &&
    ring[0][0] === ring[ring.length - 1][0] &&
    ring[0][1] === ring[ring.length - 1][1]
      ? ring.slice(0, -1)
      : ring.slice();

  const area = ringSignedArea([...cleaned, cleaned[0]]);
  const isCW = area < 0;
  const ordered = isCW === clockwise ? cleaned : [...cleaned].reverse();

  const path = new THREE.Path();
  if (ordered.length === 0) return path;
  path.moveTo(ordered[0][0], ordered[0][1]);
  for (let i = 1; i < ordered.length; i++) {
    path.lineTo(ordered[i][0], ordered[i][1]);
  }
  path.closePath();
  return path;
}

function multiPolygonToShapes(mp: MultiPolygon): THREE.Shape[] {
  const shapes: THREE.Shape[] = [];
  for (const poly of mp) {
    if (poly.length === 0 || poly[0].length < 3) continue;
    const outer = ringToThreePath(poly[0], false);
    const shape = new THREE.Shape(outer.getPoints());
    for (let h = 1; h < poly.length; h++) {
      if (poly[h].length >= 3) {
        shape.holes.push(ringToThreePath(poly[h], true));
      }
    }
    shapes.push(shape);
  }
  return shapes;
}

function createRoundedRectShape(
  width: number,
  height: number,
  radius: number
): THREE.Shape {
  const hw = width / 2;
  const hh = height / 2;
  const r = Math.max(0, Math.min(radius, hw - 0.01, hh - 0.01));
  const shape = new THREE.Shape();

  if (r <= 0.05) {
    shape.moveTo(-hw, -hh);
    shape.lineTo(hw, -hh);
    shape.lineTo(hw, hh);
    shape.lineTo(-hw, hh);
    shape.closePath();
    return shape;
  }

  shape.moveTo(-hw + r, -hh);
  shape.lineTo(hw - r, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh + r);
  shape.lineTo(hw, hh - r);
  shape.quadraticCurveTo(hw, hh, hw - r, hh);
  shape.lineTo(-hw + r, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - r);
  shape.lineTo(-hw, -hh + r);
  shape.quadraticCurveTo(-hw, -hh, -hw + r, -hh);
  shape.closePath();
  return shape;
}

function createRoundedRectHolePath(
  width: number,
  height: number,
  radius: number,
  centerX = 0
): THREE.Path {
  const hw = width / 2;
  const hh = height / 2;
  const r = Math.max(0, Math.min(radius, hw - 0.01, hh - 0.01));
  const path = new THREE.Path();

  // Clockwise for hole
  if (r <= 0.05) {
    path.moveTo(centerX - hw, -hh);
    path.lineTo(centerX - hw, hh);
    path.lineTo(centerX + hw, hh);
    path.lineTo(centerX + hw, -hh);
    path.closePath();
    return path;
  }

  path.moveTo(centerX - hw + r, -hh);
  path.quadraticCurveTo(centerX - hw, -hh, centerX - hw, -hh + r);
  path.lineTo(centerX - hw, hh - r);
  path.quadraticCurveTo(centerX - hw, hh, centerX - hw + r, hh);
  path.lineTo(centerX + hw - r, hh);
  path.quadraticCurveTo(centerX + hw, hh, centerX + hw, hh - r);
  path.lineTo(centerX + hw, -hh + r);
  path.quadraticCurveTo(centerX + hw, -hh, centerX + hw - r, -hh);
  path.closePath();
  return path;
}

function extrudeShapes(
  shapes: THREE.Shape[],
  depth: number,
  curveSegments = 8
): THREE.BufferGeometry {
  if (shapes.length === 0) {
    return new THREE.BufferGeometry();
  }
  const geom = new THREE.ExtrudeGeometry(shapes, {
    depth: Math.max(0.2, depth),
    bevelEnabled: false,
    curveSegments,
    steps: 1,
  });
  const nonIndexed = geom.index ? geom.toNonIndexed() : geom;
  if (nonIndexed !== geom) geom.dispose();
  nonIndexed.computeVertexNormals();
  return nonIndexed;
}

function safeMergeGeometries(
  geoms: THREE.BufferGeometry[]
): THREE.BufferGeometry {
  const valid = geoms.filter((g) => {
    const pos = g.getAttribute("position");
    return pos && pos.count > 0;
  });
  if (valid.length === 0) return new THREE.BufferGeometry();
  if (valid.length === 1) return valid[0];

  const normalized = valid.map((g) => {
    const cloned = g.index ? g.toNonIndexed() : g.clone();
    cloned.deleteAttribute("uv");
    cloned.computeVertexNormals();
    return cloned;
  });
  const merged = mergeGeometries(normalized, false);
  for (const g of normalized) g.dispose();
  for (const g of valid) g.dispose();
  if (!merged) return new THREE.BufferGeometry();
  merged.computeVertexNormals();
  return merged;
}

function buildFrameGeometry(
  innerW: number,
  innerH: number,
  frameWidth: number,
  frameDepth: number,
  cornerRadius: number
): THREE.BufferGeometry {
  const outerW = innerW + frameWidth * 2;
  const outerH = innerH + frameWidth * 2;
  const outerShape = createRoundedRectShape(outerW, outerH, cornerRadius);
  const innerHole = createRoundedRectHolePath(
    innerW,
    innerH,
    Math.max(0, cornerRadius - frameWidth * 0.5)
  );
  outerShape.holes.push(innerHole);
  return extrudeShapes([outerShape], frameDepth, 12);
}

/**
 * Build Three.js Y-up BufferGeometries (1 unit = 1 mm, Y=0 is build plate / floor).
 */
export function buildModelParts(params: {
  artPolygons: MultiPolygon;
  contourPlatePolygons: MultiPolygon | null;
  dimensions: DimensionSettings;
  base: BaseSettings;
}): BuiltModel {
  const { artPolygons, contourPlatePolygons, dimensions, base } = params;
  const warnings: PrintabilityWarning[] = [];
  const parts: BuiltPart[] = [];

  if (dimensions.strokeWidthMm < 0.8) {
    warnings.push({
      level: "warning",
      code: "thin-stroke",
      message: `Stroke width (${dimensions.strokeWidthMm.toFixed(1)} mm) is thin for a standard 0.4 mm nozzle. Consider >= 0.8 mm for reliable walls.`,
    });
  }

  const artShapes = multiPolygonToShapes(artPolygons);
  const islandCount = artPolygons.length;

  const bounds = getMultiPolygonBounds(artPolygons);
  const artBoundsW = Math.max(dimensions.widthMm, bounds.maxX - bounds.minX);
  const artBoundsH = Math.max(dimensions.heightMm, bounds.maxY - bounds.minY);

  const effectiveWidthMm = dimensions.includeFrame
    ? dimensions.widthMm + dimensions.frameWidthMm * 2
    : Math.max(dimensions.widthMm, artBoundsW);
  const effectiveHeightMm = dimensions.includeFrame
    ? dimensions.heightMm + dimensions.frameWidthMm * 2
    : Math.max(dimensions.heightMm, artBoundsH);

  if (base.baseType === "flat-plate") {
    // --- FLAT BACKING PLATE MODE ---
    const plateH = base.plateThicknessMm;

    // 1. Base Plate (lies Y = 0 .. plateThicknessMm)
    let plateShapes: THREE.Shape[] = [];
    if (
      base.plateShape === "contour-fitted" &&
      contourPlatePolygons &&
      contourPlatePolygons.length > 0
    ) {
      plateShapes = multiPolygonToShapes(contourPlatePolygons);
    } else if (base.plateShape === "circle") {
      const radius =
        Math.hypot(effectiveWidthMm / 2, effectiveHeightMm / 2) +
        base.plateMarginMm * 0.65;
      const circle = new THREE.Shape();
      circle.absarc(0, 0, radius, 0, Math.PI * 2, false);
      plateShapes = [circle];
    } else {
      const pw = effectiveWidthMm + base.plateMarginMm * 2;
      const ph = effectiveHeightMm + base.plateMarginMm * 2;
      const r = base.plateShape === "rectangle" ? 0 : base.cornerRadiusMm;
      plateShapes = [createRoundedRectShape(pw, ph, r)];
    }

    const plateGeom = extrudeShapes(plateShapes, plateH, 16);
    plateGeom.rotateX(-Math.PI / 2);
    parts.push({ key: "base", label: "Backing Plate", geometry: plateGeom });

    // 2. Extruded Polyline Art (lies Y = plateThicknessMm .. plateThicknessMm + extrusionDepthMm)
    if (artShapes.length > 0) {
      const artGeom = extrudeShapes(artShapes, dimensions.extrusionDepthMm, 6);
      artGeom.rotateX(-Math.PI / 2);
      artGeom.translate(0, plateH, 0);
      parts.push({ key: "artwork", label: "Polyline Art", geometry: artGeom });
    }

    // 3. Optional Frame
    if (dimensions.includeFrame) {
      const frameGeom = buildFrameGeometry(
        dimensions.widthMm,
        dimensions.heightMm,
        dimensions.frameWidthMm,
        dimensions.frameDepthMm,
        Math.max(2, base.cornerRadiusMm * 0.6)
      );
      frameGeom.rotateX(-Math.PI / 2);
      frameGeom.translate(0, plateH, 0);
      parts.push({ key: "frame", label: "Border Frame", geometry: frameGeom });
    }

    return {
      parts,
      islandCount,
      warnings,
      effectiveWidthMm,
      effectiveHeightMm,
      effectiveArtThicknessMm: dimensions.extrusionDepthMm,
    };
  }

  // --- UPRIGHT STANDING BASE MODE (HOLLOW OPEN-AIR) ---
  const isSlotted = base.standingAttachment === "slotted-separate";
  const slotDepth = isSlotted
    ? Math.min(base.slotDepthMm, Math.max(2, base.standHeightMm - 2))
    : 0;
  const artBottomY = isSlotted
    ? base.standHeightMm - slotDepth
    : base.standHeightMm;

  const hasArtBounds = artPolygons.length > 0 && Number.isFinite(bounds.minY);
  const artOffsetX =
    dimensions.includeFrame || !hasArtBounds
      ? 0
      : -(bounds.minX + bounds.maxX) / 2;
  const artOffsetY = dimensions.includeFrame
    ? artBottomY + effectiveHeightMm / 2
    : hasArtBounds
      ? artBottomY - bounds.minY
      : artBottomY + effectiveHeightMm / 2;

  const totalArtDepth = dimensions.extrusionDepthMm;
  const artZStart = -totalArtDepth / 2;

  if (!dimensions.includeFrame && islandCount > 1) {
    warnings.push({
      level: "warning",
      code: "floating-islands",
      message: `${islandCount} disconnected polyline regions detected in hollow upright mode. Enable "Connect islands" (or add a Border Frame) so all lines stay attached.`,
    });
  }

  // 1. Hollow Upright Polyline Art
  if (artShapes.length > 0) {
    const artGeom = extrudeShapes(artShapes, dimensions.extrusionDepthMm, 6);
    artGeom.translate(artOffsetX, artOffsetY, artZStart);
    parts.push({ key: "artwork", label: "Polyline Art", geometry: artGeom });
  }

  // 2. Optional Upright Frame
  if (dimensions.includeFrame) {
    const frameGeom = buildFrameGeometry(
      dimensions.widthMm,
      dimensions.heightMm,
      dimensions.frameWidthMm,
      dimensions.frameDepthMm,
      Math.max(2, base.cornerRadiusMm * 0.5)
    );
    frameGeom.translate(0, artOffsetY, artZStart);
    parts.push({ key: "frame", label: "Border Frame", geometry: frameGeom });
  }

  // Compute the bottom contact span that inserts into the pedestal slot
  let slotContactSpanW = effectiveWidthMm;
  let slotCenterX = 0;
  if (!dimensions.includeFrame && hasArtBounds) {
    const bandTopY = bounds.minY + Math.max(slotDepth + 2, 6);
    let bMinX = Infinity;
    let bMaxX = -Infinity;
    for (const poly of artPolygons) {
      for (const ring of poly) {
        for (const [x, y] of ring) {
          if (y <= bandTopY) {
            if (x < bMinX) bMinX = x;
            if (x > bMaxX) bMaxX = x;
          }
        }
      }
    }
    if (Number.isFinite(bMinX) && Number.isFinite(bMaxX)) {
      slotContactSpanW = Math.max(8, bMaxX - bMinX);
      slotCenterX = (bMinX + bMaxX) / 2 + artOffsetX;
    } else {
      slotContactSpanW = Math.max(8, bounds.maxX - bounds.minX);
    }
  }

  // 3. Standing Pedestal Base
  const slotW = slotContactSpanW + base.slotClearanceMm * 2;
  const slotD = totalArtDepth + base.slotClearanceMm * 2;
  const sideMargin = Math.max(6, base.plateMarginMm * 1.4);
  const standW = Math.max(
    base.standWidthMm,
    effectiveWidthMm + sideMargin,
    Math.abs(slotCenterX) * 2 + slotW + sideMargin
  );
  const standD = Math.max(base.standDepthMm, totalArtDepth + 8);
  const standH = base.standHeightMm;
  const standRadius = Math.min(6, standD * 0.25);

  if (isSlotted) {
    const lowerH = Math.max(2, standH - slotDepth);
    const lowerShape = createRoundedRectShape(standW, standD, standRadius);
    const lowerGeom = extrudeShapes([lowerShape], lowerH, 12);
    lowerGeom.rotateX(-Math.PI / 2);

    const collarShape = createRoundedRectShape(standW, standD, standRadius);
    collarShape.holes.push(
      createRoundedRectHolePath(slotW, slotD, 0.4, slotCenterX)
    );

    const collarGeom = extrudeShapes([collarShape], slotDepth, 12);
    collarGeom.rotateX(-Math.PI / 2);
    collarGeom.translate(0, lowerH, 0);

    const standGeom = safeMergeGeometries([lowerGeom, collarGeom]);
    parts.push({
      key: "base",
      label: "Slotted Pedestal",
      geometry: standGeom,
    });

    warnings.push({
      level: "info",
      code: "slotted-fit",
      message: `Slot machined with +${base.slotClearanceMm.toFixed(2)} mm per-side clearance (${(
        totalArtDepth +
        base.slotClearanceMm * 2
      ).toFixed(2)} mm × ${slotW.toFixed(1)} mm slot).`,
    });
  } else {
    const standShape = createRoundedRectShape(standW, standD, standRadius);
    const standGeom = extrudeShapes([standShape], standH, 12);
    standGeom.rotateX(-Math.PI / 2);
    parts.push({
      key: "base",
      label: "Fused Pedestal",
      geometry: standGeom,
    });
  }

  return {
    parts,
    islandCount,
    warnings,
    effectiveWidthMm,
    effectiveHeightMm,
    effectiveArtThicknessMm: totalArtDepth,
  };
}
