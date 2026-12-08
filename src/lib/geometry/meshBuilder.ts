import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Font as OpenTypeFont } from "opentype.js";
import type { MultiPolygon, Ring } from "polygon-clipping";
import {
  autoPlateFootprint,
  type BaseSettings,
  type DimensionSettings,
  type PartKey,
  type PrintabilityWarning,
} from "@/types/studio";
import { getMultiPolygonBounds } from "@/lib/geometry/strokePolygons";
import { buildEmbossedTextGeometry } from "@/lib/geometry/textGeometry";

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
  radius: number,
  centerX = 0,
  centerY = 0
): THREE.Shape {
  const hw = width / 2;
  const hh = height / 2;
  const r = Math.max(0, Math.min(radius, hw - 0.01, hh - 0.01));
  const shape = new THREE.Shape();

  if (r <= 0.05) {
    shape.moveTo(centerX - hw, centerY - hh);
    shape.lineTo(centerX + hw, centerY - hh);
    shape.lineTo(centerX + hw, centerY + hh);
    shape.lineTo(centerX - hw, centerY + hh);
    shape.closePath();
    return shape;
  }

  shape.moveTo(centerX - hw + r, centerY - hh);
  shape.lineTo(centerX + hw - r, centerY - hh);
  shape.quadraticCurveTo(
    centerX + hw,
    centerY - hh,
    centerX + hw,
    centerY - hh + r
  );
  shape.lineTo(centerX + hw, centerY + hh - r);
  shape.quadraticCurveTo(
    centerX + hw,
    centerY + hh,
    centerX + hw - r,
    centerY + hh
  );
  shape.lineTo(centerX - hw + r, centerY + hh);
  shape.quadraticCurveTo(
    centerX - hw,
    centerY + hh,
    centerX - hw,
    centerY + hh - r
  );
  shape.lineTo(centerX - hw, centerY - hh + r);
  shape.quadraticCurveTo(
    centerX - hw,
    centerY - hh,
    centerX - hw + r,
    centerY - hh
  );
  shape.closePath();
  return shape;
}

/**
 * Sample a rounded rectangle into a fixed number of CCW 2D points so two concentric
 * loops (outer base and inset chamfer top) have exact 1-to-1 vertex correspondence.
 */
function sampleRoundedRectLoop(
  width: number,
  height: number,
  radius: number,
  centerX = 0,
  centerY = 0,
  cornerSegments = 8
): Array<[number, number]> {
  const hw = width / 2;
  const hh = height / 2;
  const r = Math.max(0, Math.min(radius, hw - 0.01, hh - 0.01));

  if (r <= 0.05) {
    // Emit same vertex count per corner (collapsed or tiny bevel) to keep correspondence if needed
    const pts: Array<[number, number]> = [];
    const corners: Array<[number, number]> = [
      [centerX + hw, centerY - hh],
      [centerX + hw, centerY + hh],
      [centerX - hw, centerY + hh],
      [centerX - hw, centerY - hh],
    ];
    for (const c of corners) {
      for (let s = 0; s <= cornerSegments; s++) {
        pts.push([c[0], c[1]]);
      }
    }
    return pts;
  }

  const pts: Array<[number, number]> = [];
  const arcCenters: Array<{ cx: number; cy: number; start: number }> = [
    { cx: centerX + hw - r, cy: centerY - hh + r, start: -Math.PI / 2 },
    { cx: centerX + hw - r, cy: centerY + hh - r, start: 0 },
    { cx: centerX - hw + r, cy: centerY + hh - r, start: Math.PI / 2 },
    { cx: centerX - hw + r, cy: centerY - hh + r, start: Math.PI },
  ];

  for (const arc of arcCenters) {
    for (let s = 0; s <= cornerSegments; s++) {
      const ang = arc.start + (s / cornerSegments) * (Math.PI / 2);
      pts.push([arc.cx + Math.cos(ang) * r, arc.cy + Math.sin(ang) * r]);
    }
  }
  return pts;
}

function sampleCircleLoop(
  radius: number,
  segments = 48
): Array<[number, number]> {
  const pts: Array<[number, number]> = [];
  for (let i = 0; i < segments; i++) {
    const ang = (i / segments) * Math.PI * 2;
    pts.push([Math.cos(ang) * radius, Math.sin(ang) * radius]);
  }
  return pts;
}

/**
 * Build a watertight single-skin 45° chamfer frustum cap (in Y-up world space)
 * from `outerLoop` at `y = bottomY` to `insetLoop` at `y = topY`.
 * Both loops must be CCW in the XZ-mapped 2D plane (x, z_2d -> x, 0, -z_2d).
 */
function buildChamferCapFromLoops(
  outerLoop: Array<[number, number]>,
  insetLoop: Array<[number, number]>,
  bottomY: number,
  topY: number,
  topHoles2D: Array<Array<[number, number]>> = []
): THREE.BufferGeometry {
  const n = Math.min(outerLoop.length, insetLoop.length);
  const positions: number[] = [];

  const pushTri = (
    ax: number,
    ay: number,
    az: number,
    bx: number,
    by: number,
    bz: number,
    cx: number,
    cy: number,
    cz: number
  ) => {
    positions.push(ax, ay, az, bx, by, bz, cx, cy, cz);
  };

  // Chamfer side quads (rotateX(-PI/2) mapping: 2D (x, y) -> 3D (x, Y, -y))
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const [ox0, oy0] = outerLoop[i];
    const [ox1, oy1] = outerLoop[j];
    const [ix0, iy0] = insetLoop[i];
    const [ix1, iy1] = insetLoop[j];

    // Skip degenerate zero-length corner duplicates
    if (
      Math.hypot(ox1 - ox0, oy1 - oy0) < 1e-4 &&
      Math.hypot(ix1 - ix0, iy1 - iy0) < 1e-4
    ) {
      continue;
    }

    const ax = ox0;
    const az = -oy0;
    const bx = ox1;
    const bz = -oy1;
    const cx = ix1;
    const cz = -iy1;
    const dx = ix0;
    const dz = -iy0;

    pushTri(ax, bottomY, az, bx, bottomY, bz, cx, topY, cz);
    pushTri(ax, bottomY, az, cx, topY, cz, dx, topY, dz);
  }

  // Planar top face at Y = topY (and optional bottom closure at Y = bottomY)
  const contourVecs = insetLoop.map(([x, y]) => new THREE.Vector2(x, y));
  const holeVecs = topHoles2D.map((hole) =>
    hole.map(([x, y]) => new THREE.Vector2(x, y))
  );
  const faces = THREE.ShapeUtils.triangulateShape(contourVecs, holeVecs);
  const allPts: THREE.Vector2[] = [...contourVecs];
  for (const h of holeVecs) allPts.push(...h);

  for (const [ia, ib, ic] of faces) {
    const pa = allPts[ia];
    const pb = allPts[ib];
    const pc = allPts[ic];
    // CCW in (x, y) mapped to (x, topY, -y) faces +Y upward
    pushTri(pa.x, topY, -pa.y, pb.x, topY, -pb.y, pc.x, topY, -pc.y);
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(positions, 3)
  );
  geom.computeVertexNormals();
  return geom;
}

function createCircleHolePath(cx: number, cy: number, radius: number): THREE.Path {
  const path = new THREE.Path();
  // Clockwise for hole
  path.absarc(cx, cy, radius, 0, Math.PI * 2, true);
  return path;
}

function createRoundedRectHolePath(
  width: number,
  height: number,
  radius: number,
  centerX = 0,
  centerY = 0
): THREE.Path {
  const hw = width / 2;
  const hh = height / 2;
  const r = Math.max(0, Math.min(radius, hw - 0.01, hh - 0.01));
  const path = new THREE.Path();

  // Clockwise for hole
  if (r <= 0.05) {
    path.moveTo(centerX - hw, centerY - hh);
    path.lineTo(centerX - hw, centerY + hh);
    path.lineTo(centerX + hw, centerY + hh);
    path.lineTo(centerX + hw, centerY - hh);
    path.closePath();
    return path;
  }

  path.moveTo(centerX - hw + r, centerY - hh);
  path.quadraticCurveTo(
    centerX - hw,
    centerY - hh,
    centerX - hw,
    centerY - hh + r
  );
  path.lineTo(centerX - hw, centerY + hh - r);
  path.quadraticCurveTo(
    centerX - hw,
    centerY + hh,
    centerX - hw + r,
    centerY + hh
  );
  path.lineTo(centerX + hw - r, centerY + hh);
  path.quadraticCurveTo(
    centerX + hw,
    centerY + hh,
    centerX + hw,
    centerY + hh - r
  );
  path.lineTo(centerX + hw, centerY - hh + r);
  path.quadraticCurveTo(
    centerX + hw,
    centerY - hh,
    centerX + hw - r,
    centerY - hh
  );
  path.closePath();
  return path;
}

/**
 * Create a clockwise slot hole with left/right X-axis snap-fit detent notches
 * so the artwork insertion rail locks mechanically in place.
 */
function createSnapDetentSlotHole(
  slotW: number,
  slotD: number,
  centerX: number,
  centerY: number,
  detentProtrusion = 0.5,
  detentSpanD = 0.55
): THREE.Path {
  const hw = slotW / 2;
  const hd = slotD / 2;
  const notchD = Math.max(0.6, Math.min(hd * 0.6, (slotD * detentSpanD) / 2));
  const notchX = detentProtrusion;
  const path = new THREE.Path();

  // Clockwise traversal
  path.moveTo(centerX - hw, centerY - hd);
  path.lineTo(centerX - hw, centerY - notchD);
  path.lineTo(centerX - hw - notchX, centerY - notchD * 0.55);
  path.lineTo(centerX - hw - notchX, centerY + notchD * 0.55);
  path.lineTo(centerX - hw, centerY + notchD);
  path.lineTo(centerX - hw, centerY + hd);
  path.lineTo(centerX + hw, centerY + hd);
  path.lineTo(centerX + hw, centerY + notchD);
  path.lineTo(centerX + hw + notchX, centerY + notchD * 0.55);
  path.lineTo(centerX + hw + notchX, centerY - notchD * 0.55);
  path.lineTo(centerX + hw, centerY - notchD);
  path.lineTo(centerX + hw, centerY - hd);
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
 * Compute exact corner-safe circular EVA pad pocket centers inside a rounded rectangle.
 */
function computeRectEvaPocketCenters(
  width: number,
  depth: number,
  cornerRadius: number,
  centerX: number,
  centerY: number,
  evaDiameterMm: number
): Array<[number, number]> {
  const evaR = evaDiameterMm / 2;
  const wall = 2.6;
  const hw = width / 2;
  const hd = depth / 2;
  const r = Math.max(0, Math.min(cornerRadius, hw - 0.1, hd - 0.1));

  const dFromEdge =
    r >= evaR + wall
      ? r - (r - (evaR + wall)) / Math.SQRT2
      : evaR + wall;

  const ox = hw - dFromEdge;
  const oy = hd - dFromEdge;

  if (ox < evaR + 1.5 || oy < evaR + 1.5) {
    return [];
  }
  return [
    [centerX - ox, centerY - oy],
    [centerX + ox, centerY - oy],
    [centerX + ox, centerY + oy],
    [centerX - ox, centerY + oy],
  ];
}

function computeCircleEvaPocketCenters(
  circleRadius: number,
  evaDiameterMm: number
): Array<[number, number]> {
  const evaR = evaDiameterMm / 2;
  const rPos = circleRadius - evaR - 3.2;
  if (rPos < evaR + 2.5) return [];
  const d = rPos / Math.SQRT2;
  return [
    [-d, -d],
    [d, -d],
    [d, d],
    [-d, d],
  ];
}

/**
 * Build a rectangular/rounded-rect/circular solid base with optional 4 EVA pad pockets
 * carved into Y = 0..evaDepth and a crisp 45° top-perimeter chamfer.
 */
function buildHardwareRectOrCircleBase(params: {
  shapeKind: "rounded-rect" | "rectangle" | "circle";
  width: number;
  depth: number;
  cornerRadius: number;
  centerX?: number;
  centerY?: number;
  totalHeight: number;
  chamferMm: number;
  evaPadsEnabled: boolean;
  evaPadDiameterMm: number;
  evaPadDepthMm: number;
}): { geometry: THREE.BufferGeometry; evaApplied: boolean } {
  const {
    shapeKind,
    width,
    depth,
    cornerRadius,
    centerX = 0,
    centerY = 0,
    totalHeight,
    chamferMm,
    evaPadsEnabled,
    evaPadDiameterMm,
    evaPadDepthMm,
  } = params;

  const effectiveChamfer = Math.max(
    0,
    Math.min(chamferMm, totalHeight * 0.25, Math.min(width, depth) * 0.15)
  );
  const bodyTopY = totalHeight - effectiveChamfer;

  const makeOuterShape = () => {
    if (shapeKind === "circle") {
      const r = width / 2;
      const c = new THREE.Shape();
      c.absarc(0, 0, r, 0, Math.PI * 2, false);
      return c;
    }
    const r = shapeKind === "rectangle" ? 0 : cornerRadius;
    return createRoundedRectShape(width, depth, r, centerX, centerY);
  };

  const pocketCenters = evaPadsEnabled
    ? shapeKind === "circle"
      ? computeCircleEvaPocketCenters(width / 2, evaPadDiameterMm)
      : computeRectEvaPocketCenters(
          width,
          depth,
          shapeKind === "rectangle" ? 0 : cornerRadius,
          centerX,
          centerY,
          evaPadDiameterMm
        )
    : [];

  const canCarveEva =
    evaPadsEnabled &&
    pocketCenters.length === 4 &&
    bodyTopY >= evaPadDepthMm + 0.8;

  const partsToMerge: THREE.BufferGeometry[] = [];

  if (canCarveEva) {
    // Bottom recessed layer: Y = 0 .. evaPadDepthMm (with 4 circular pocket holes)
    const bottomShape = makeOuterShape();
    const evaR = evaPadDiameterMm / 2;
    for (const [px, py] of pocketCenters) {
      bottomShape.holes.push(createCircleHolePath(px, py, evaR));
    }
    const bottomGeom = extrudeShapes([bottomShape], evaPadDepthMm, 16);
    bottomGeom.rotateX(-Math.PI / 2);
    partsToMerge.push(bottomGeom);

    // Solid upper core: Y = evaPadDepthMm .. bodyTopY (flush boundary for exact volume)
    const coreStart = evaPadDepthMm;
    const coreH = bodyTopY - coreStart;
    if (coreH > 0.1) {
      const coreGeom = extrudeShapes([makeOuterShape()], coreH, 16);
      coreGeom.rotateX(-Math.PI / 2);
      coreGeom.translate(0, coreStart, 0);
      partsToMerge.push(coreGeom);
    }
  } else {
    const fullBody = extrudeShapes([makeOuterShape()], bodyTopY, 16);
    fullBody.rotateX(-Math.PI / 2);
    partsToMerge.push(fullBody);
  }

  // Crisp 45° top-perimeter chamfer cap: Y = bodyTopY .. totalHeight
  if (effectiveChamfer >= 0.15) {
    if (shapeKind === "circle") {
      const rOuter = width / 2;
      const rInset = Math.max(0.5, rOuter - effectiveChamfer);
      const outerLoop = sampleCircleLoop(rOuter, 48);
      const insetLoop = sampleCircleLoop(rInset, 48);
      partsToMerge.push(
        buildChamferCapFromLoops(outerLoop, insetLoop, bodyTopY, totalHeight)
      );
    } else {
      const r = shapeKind === "rectangle" ? 0 : cornerRadius;
      const outerLoop = sampleRoundedRectLoop(
        width,
        depth,
        r,
        centerX,
        centerY,
        8
      );
      const insetLoop = sampleRoundedRectLoop(
        Math.max(1, width - effectiveChamfer * 2),
        Math.max(1, depth - effectiveChamfer * 2),
        Math.max(0, r - effectiveChamfer),
        centerX,
        centerY,
        8
      );
      partsToMerge.push(
        buildChamferCapFromLoops(outerLoop, insetLoop, bodyTopY, totalHeight)
      );
    }
  }

  return {
    geometry: safeMergeGeometries(partsToMerge),
    evaApplied: canCarveEva,
  };
}

/**
 * Build Three.js Y-up BufferGeometries (1 unit = 1 mm, Y=0 is build plate / floor).
 */
export function buildModelParts(params: {
  artPolygons: MultiPolygon;
  contourPlatePolygons: MultiPolygon | null;
  dimensions: DimensionSettings;
  base: BaseSettings;
  nameTagFont?: OpenTypeFont | null;
}): BuiltModel {
  const { artPolygons, contourPlatePolygons, dimensions, base, nameTagFont } =
    params;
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

  const trimmedTag = base.nameTagText.trim();
  const hasNameTag = trimmedTag.length > 0;

  if (base.baseType === "flat-plate") {
    // --- FLAT BACKING PLATE MODE ---
    const plateH = Math.max(
      base.evaPadsEnabled ? base.evaPadDepthMm + 1.2 : 1.2,
      base.plateThicknessMm
    );

    if (base.evaPadsEnabled && base.plateThicknessMm < base.evaPadDepthMm + 1.2) {
      warnings.push({
        level: "info",
        code: "eva-plate-min-thickness",
        message: `Plate thickness floored at ${plateH.toFixed(1)} mm to leave solid backing above the ${base.evaPadDepthMm.toFixed(1)} mm EVA pad pockets.`,
      });
    }

    const fitted = autoPlateFootprint({
      artWidthMm: effectiveWidthMm,
      artHeightMm: effectiveHeightMm,
      plateMarginMm: base.plateMarginMm,
      plateShape: base.plateShape,
      hasNameTag,
    });
    const tagBandMm = fitted.tagBandMm;
    const widthCustom = base.plateWidthMm != null;
    const depthCustom =
      base.plateShape !== "circle" && base.plateDepthMm != null;
    const pw = base.plateWidthMm ?? fitted.widthMm;
    const ph =
      base.plateShape === "circle" ? pw : (base.plateDepthMm ?? fitted.depthMm);
    const frontBandMm = depthCustom ? 0 : tagBandMm;
    const tagLedgeCenterZ = depthCustom
      ? ph / 2 - Math.min(ph * 0.18, Math.max(7, tagBandMm * 0.55 || 8))
      : effectiveHeightMm / 2 + base.plateMarginMm * 0.45 + tagBandMm * 0.5;

    if (
      base.plateShape !== "contour-fitted" &&
      (widthCustom || depthCustom) &&
      (pw + 0.5 < effectiveWidthMm || ph + 0.5 < effectiveHeightMm)
    ) {
      warnings.push({
        level: "info",
        code: "plate-smaller-than-art",
        message: `Plate ${pw.toFixed(1)} × ${ph.toFixed(1)} mm is smaller than the artwork ${effectiveWidthMm.toFixed(1)} × ${effectiveHeightMm.toFixed(1)} mm, so the polyline extends past the plate.`,
      });
    }

    let evaApplied = false;
    let plateGeom: THREE.BufferGeometry;
    let plateMaxWidthForTag = effectiveWidthMm;

    if (
      base.plateShape === "contour-fitted" &&
      contourPlatePolygons &&
      contourPlatePolygons.length > 0
    ) {
      const plateShapes = multiPolygonToShapes(contourPlatePolygons);
      // If name tag is active on contour-fitted plate, merge a rounded nameplate pill beneath it
      if (hasNameTag) {
        const pillW = Math.min(effectiveWidthMm, Math.max(46, trimmedTag.length * 6.5 + 14));
        const pillH = tagBandMm + 4;
        plateShapes.push(
          createRoundedRectShape(
            pillW,
            pillH,
            Math.min(4, base.cornerRadiusMm),
            0,
            -tagLedgeCenterZ
          )
        );
        plateMaxWidthForTag = pillW - 8;
      }
      plateGeom = extrudeShapes(plateShapes, plateH, 16);
      plateGeom.rotateX(-Math.PI / 2);
    } else if (base.plateShape === "circle") {
      const radius = pw / 2;
      const res = buildHardwareRectOrCircleBase({
        shapeKind: "circle",
        width: radius * 2,
        depth: radius * 2,
        cornerRadius: 0,
        totalHeight: plateH,
        chamferMm: 0.7,
        evaPadsEnabled: base.evaPadsEnabled,
        evaPadDiameterMm: base.evaPadDiameterMm,
        evaPadDepthMm: base.evaPadDepthMm,
      });
      plateGeom = res.geometry;
      evaApplied = res.evaApplied;
      plateMaxWidthForTag = radius * 1.1;
    } else {
      // Shift center downward in 2D (-Y -> +Z front) by the auto front band so only that ledge grows
      const cy = -frontBandMm / 2;
      const res = buildHardwareRectOrCircleBase({
        shapeKind:
          base.plateShape === "rectangle" ? "rectangle" : "rounded-rect",
        width: pw,
        depth: ph,
        cornerRadius: base.cornerRadiusMm,
        centerX: 0,
        centerY: cy,
        totalHeight: plateH,
        chamferMm: 0.7,
        evaPadsEnabled: base.evaPadsEnabled,
        evaPadDiameterMm: base.evaPadDiameterMm,
        evaPadDepthMm: base.evaPadDepthMm,
      });
      plateGeom = res.geometry;
      evaApplied = res.evaApplied;
      plateMaxWidthForTag = Math.max(20, pw - 16);
    }

    if (base.evaPadsEnabled && !evaApplied && base.plateShape !== "contour-fitted") {
      warnings.push({
        level: "info",
        code: "eva-too-small",
        message: `Base dimensions are too compact for 4 × Ø${base.evaPadDiameterMm.toFixed(0)} mm EVA pad pockets at this scale.`,
      });
    }

    parts.push({ key: "base", label: "Backing Plate", geometry: plateGeom });

    // 2. Extruded Polyline Art (lies Y = plateH .. plateH + extrusionDepthMm)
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

    // 4. Optional Raised 3D Name Tag on front plate ledge
    if (hasNameTag && nameTagFont) {
      const tagHeightMm = Math.min(8.5, Math.max(4.5, tagBandMm * 0.62));
      const tagGeom = buildEmbossedTextGeometry(
        nameTagFont,
        trimmedTag,
        Math.max(20, plateMaxWidthForTag),
        tagHeightMm,
        1.0
      );
      if (tagGeom) {
        tagGeom.rotateX(-Math.PI / 2);
        tagGeom.translate(0, plateH, tagLedgeCenterZ);
        parts.push({ key: "nametag", label: "Name Tag", geometry: tagGeom });
      }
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

  // --- UPRIGHT STANDING BASE MODE (HOLLOW OPEN-AIR + SNAP-FIT RAIL) ---
  const isSlotted = base.standingAttachment === "slotted-separate";
  const standH = Math.max(
    isSlotted ? base.slotDepthMm + 4 : 8,
    base.standHeightMm
  );
  const slotDepth = isSlotted
    ? Math.min(base.slotDepthMm, Math.max(4, standH - 4))
    : 0;
  const artBottomY = isSlotted ? standH - slotDepth : standH;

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
      slotContactSpanW = Math.max(12, bMaxX - bMinX);
      slotCenterX = (bMinX + bMaxX) / 2 + artOffsetX;
    } else {
      slotContactSpanW = Math.max(12, bounds.maxX - bounds.minX);
    }
  }

  const slotW = slotContactSpanW + base.slotClearanceMm * 2;
  const slotD = totalArtDepth + base.slotClearanceMm * 2;
  const sideMargin = Math.max(8, base.plateMarginMm * 1.4);
  const standW = Math.max(
    base.standWidthMm,
    effectiveWidthMm + sideMargin,
    Math.abs(slotCenterX) * 2 + slotW + sideMargin
  );
  const minStandD = hasNameTag ? totalArtDepth + 24 : totalArtDepth + 12;
  const standD = Math.max(base.standDepthMm, minStandD);
  const standRadius = Math.max(
    0,
    Math.min(base.cornerRadiusMm, standD * 0.45, standW * 0.25)
  );

  // Shift slot toward rear when Name Tag is active so front ledge is clear and centered
  const slotCenterZ = hasNameTag ? -standD * 0.16 : 0;
  const slotCenter2DY = -slotCenterZ;
  const artZStart = slotCenterZ - totalArtDepth / 2;

  if (!dimensions.includeFrame && islandCount > 1) {
    warnings.push({
      level: "warning",
      code: "floating-islands",
      message: `${islandCount} disconnected polyline regions detected in hollow upright mode. Enable "Connect islands" (or add a Border Frame) so all lines stay attached.`,
    });
  }

  // 1. Hollow Upright Polyline Art (+ reinforced Snap-Fit Insertion Rail in slotted mode)
  const artGeomsToMerge: THREE.BufferGeometry[] = [];
  if (artShapes.length > 0) {
    const artGeom = extrudeShapes(artShapes, dimensions.extrusionDepthMm, 6);
    artGeom.translate(artOffsetX, artOffsetY, artZStart);
    artGeomsToMerge.push(artGeom);
  }

  if (isSlotted && (artShapes.length > 0 || dimensions.includeFrame)) {
    const railH = Math.min(slotDepth * 0.52, 4.2);
    const railShape = createRoundedRectShape(
      slotContactSpanW,
      railH,
      0.6,
      slotCenterX,
      artBottomY + railH / 2
    );
    const railGeom = extrudeShapes([railShape], totalArtDepth, 4);
    railGeom.translate(0, 0, artZStart);
    artGeomsToMerge.push(railGeom);

    // X-axis snap-fit retention nubs at left & right rail ends (support-free when printed flat)
    const nubSpanY = Math.min(railH * 0.65, 2.2);
    const nubProtrudeX = 0.42;
    const nubDepth = Math.max(1.6, totalArtDepth * 0.58);
    const nubCenterY = artBottomY + slotDepth * 0.42;
    const nubZStart = slotCenterZ - nubDepth / 2;

    for (const dir of [-1, 1]) {
      const nubShape = new THREE.Shape();
      const baseEdgeX = slotCenterX + dir * (slotContactSpanW / 2 - 0.15);
      const tipX = slotCenterX + dir * (slotContactSpanW / 2 + nubProtrudeX);
      nubShape.moveTo(baseEdgeX, nubCenterY - nubSpanY / 2);
      nubShape.lineTo(tipX, nubCenterY);
      nubShape.lineTo(baseEdgeX, nubCenterY + nubSpanY / 2);
      nubShape.closePath();
      const nubGeom = extrudeShapes([nubShape], nubDepth, 2);
      nubGeom.translate(0, 0, nubZStart);
      artGeomsToMerge.push(nubGeom);
    }
  }

  if (artGeomsToMerge.length > 0) {
    parts.push({
      key: "artwork",
      label: "Polyline Art",
      geometry: safeMergeGeometries(artGeomsToMerge),
    });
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

  // 3. Standing Pedestal Base (with 4 EVA Pad Pockets + Rounded Chamfered Corners + Snap-Fit Slot)
  if (isSlotted) {
    const lowerH = Math.max(
      base.evaPadsEnabled ? base.evaPadDepthMm + 1.0 : 2,
      standH - slotDepth
    );
    const lowerRes = buildHardwareRectOrCircleBase({
      shapeKind: standRadius <= 0.05 ? "rectangle" : "rounded-rect",
      width: standW,
      depth: standD,
      cornerRadius: standRadius,
      totalHeight: lowerH,
      chamferMm: 0, // collar sits seamlessly on top
      evaPadsEnabled: base.evaPadsEnabled,
      evaPadDiameterMm: base.evaPadDiameterMm,
      evaPadDepthMm: base.evaPadDepthMm,
    });

    if (base.evaPadsEnabled && !lowerRes.evaApplied) {
      warnings.push({
        level: "info",
        code: "eva-too-small",
        message: `Pedestal depth (${standD.toFixed(0)} mm) is too compact for 4 × Ø${base.evaPadDiameterMm.toFixed(0)} mm EVA pad pockets at this scale.`,
      });
    }

    const chamferMm = Math.min(0.95, slotDepth * 0.22);
    const collarStraightH = Math.max(1.0, slotDepth - chamferMm);

    const collarShape = createRoundedRectShape(standW, standD, standRadius);
    collarShape.holes.push(
      createSnapDetentSlotHole(slotW, slotD, slotCenterX, slotCenter2DY, 0.48)
    );

    const collarGeom = extrudeShapes([collarShape], collarStraightH, 12);
    collarGeom.rotateX(-Math.PI / 2);
    collarGeom.translate(0, lowerH, 0);

    // Top chamfer cap with matching slot opening (+ 0.7 mm lead-in bevel at top mouth)
    const leadIn = 0.65;
    const outerLoop = sampleRoundedRectLoop(standW, standD, standRadius, 0, 0, 8);
    const insetLoop = sampleRoundedRectLoop(
      Math.max(4, standW - chamferMm * 2),
      Math.max(4, standD - chamferMm * 2),
      Math.max(0, standRadius - chamferMm),
      0,
      0,
      8
    );

    const topSlotLoop = sampleRoundedRectLoop(
      slotW + leadIn * 2,
      slotD + leadIn * 2,
      0.4,
      slotCenterX,
      slotCenter2DY,
      2
    );
    const topChamferCap = buildChamferCapFromLoops(
      outerLoop,
      insetLoop,
      lowerH + collarStraightH,
      standH,
      [topSlotLoop]
    );

    // Inner slot lead-in wall bridging (slotW x slotD) at collarStraightH to (slotW+2*leadIn x slotD+2*leadIn) at standH
    const innerSlotLoop = sampleRoundedRectLoop(
      slotW,
      slotD,
      0.4,
      slotCenterX,
      slotCenter2DY,
      2
    );
    const slotLeadInWall = buildSlotLeadInFunnel(
      innerSlotLoop,
      topSlotLoop,
      lowerH + collarStraightH,
      standH
    );

    const standGeom = safeMergeGeometries([
      lowerRes.geometry,
      collarGeom,
      topChamferCap,
      slotLeadInWall,
    ]);
    parts.push({
      key: "base",
      label: "Slotted Pedestal",
      geometry: standGeom,
    });

    warnings.push({
      level: "info",
      code: "slotted-fit",
      message: `${
        base.snapFitMode.charAt(0).toUpperCase() + base.snapFitMode.slice(1)
      }-fit slot with +${base.slotClearanceMm.toFixed(2)} mm clearance (${slotD.toFixed(
        2
      )} × ${slotW.toFixed(1)} mm) & X-axis detent notches.`,
    });
  } else {
    const fusedRes = buildHardwareRectOrCircleBase({
      shapeKind: standRadius <= 0.05 ? "rectangle" : "rounded-rect",
      width: standW,
      depth: standD,
      cornerRadius: standRadius,
      totalHeight: standH,
      chamferMm: 0.95,
      evaPadsEnabled: base.evaPadsEnabled,
      evaPadDiameterMm: base.evaPadDiameterMm,
      evaPadDepthMm: base.evaPadDepthMm,
    });
    if (base.evaPadsEnabled && !fusedRes.evaApplied) {
      warnings.push({
        level: "info",
        code: "eva-too-small",
        message: `Pedestal depth (${standD.toFixed(0)} mm) is too compact for 4 × Ø${base.evaPadDiameterMm.toFixed(0)} mm EVA pad pockets at this scale.`,
      });
    }
    parts.push({
      key: "base",
      label: "Fused Pedestal",
      geometry: fusedRes.geometry,
    });
  }

  // 4. Raised 3D Name Tag on top-front pedestal ledge
  if (hasNameTag && nameTagFont) {
    const slotFrontEdgeZ = slotCenterZ + slotD / 2;
    const pedestalFrontEdgeZ = standD / 2 - 1.2;
    const frontLedgeDepth = Math.max(4, pedestalFrontEdgeZ - slotFrontEdgeZ);
    const tagLedgeCenterZ = (slotFrontEdgeZ + pedestalFrontEdgeZ) * 0.5;
    const tagMaxWidth = Math.max(24, standW - standRadius * 1.4 - 10);
    const tagTargetHeight = Math.min(8.5, Math.max(4.0, frontLedgeDepth * 0.56));

    const tagGeom = buildEmbossedTextGeometry(
      nameTagFont,
      trimmedTag,
      tagMaxWidth,
      tagTargetHeight,
      1.0
    );
    if (tagGeom) {
      tagGeom.rotateX(-Math.PI / 2);
      tagGeom.translate(0, standH, tagLedgeCenterZ);
      parts.push({ key: "nametag", label: "Name Tag", geometry: tagGeom });
    }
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

/**
 * Connect inner slot wall at `bottomY` to widened lead-in slot opening at `topY`
 * with inward-facing normals so the funnel mouth is watertight.
 */
function buildSlotLeadInFunnel(
  bottomInnerLoop: Array<[number, number]>,
  topOuterLoop: Array<[number, number]>,
  bottomY: number,
  topY: number
): THREE.BufferGeometry {
  const n = Math.min(bottomInnerLoop.length, topOuterLoop.length);
  const positions: number[] = [];

  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const [bx0, by0] = bottomInnerLoop[i];
    const [bx1, by1] = bottomInnerLoop[j];
    const [tx0, ty0] = topOuterLoop[i];
    const [tx1, ty1] = topOuterLoop[j];

    if (
      Math.hypot(bx1 - bx0, by1 - by0) < 1e-4 &&
      Math.hypot(tx1 - tx0, ty1 - ty0) < 1e-4
    ) {
      continue;
    }

    // Reversed winding compared to outer walls so normals point INWARD into the slot cavity
    const ax = bx0;
    const az = -by0;
    const bx = bx1;
    const bz = -by1;
    const cx = tx1;
    const cz = -ty1;
    const dx = tx0;
    const dz = -ty0;

    positions.push(ax, bottomY, az, cx, topY, cz, bx, bottomY, bz);
    positions.push(ax, bottomY, az, dx, topY, dz, cx, topY, cz);
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(positions, 3)
  );
  geom.computeVertexNormals();
  return geom;
}
