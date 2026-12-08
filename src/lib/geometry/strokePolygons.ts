import polygonClipping, {
  type MultiPolygon,
  type Pair,
  type Polygon,
  type Ring,
} from "polygon-clipping";
import type { Point2D, PolylinePath, PolylineSet } from "@/types/studio";

const QUANT = 10000;

function q(n: number): number {
  return Math.round(n * QUANT) / QUANT;
}

function pair(x: number, y: number): Pair {
  return [q(x), q(y)];
}

/**
 * Create a closed capsule polygon (CCW) between two 2D points in mm.
 */
export function createCapsulePolygon(
  a: Point2D,
  b: Point2D,
  radius: number,
  capSegments = 6
): Polygon {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy);
  const ring: Ring = [];

  if (len < 1e-4) {
    const steps = capSegments * 2;
    for (let i = 0; i < steps; i++) {
      const ang = (i / steps) * Math.PI * 2;
      ring.push(pair(a.x + Math.cos(ang) * radius, a.y + Math.sin(ang) * radius));
    }
    ring.push(ring[0]);
    return [ring];
  }

  const baseAngle = Math.atan2(dy, dx);
  for (let i = 0; i <= capSegments; i++) {
    const ang = baseAngle - Math.PI / 2 + (i / capSegments) * Math.PI;
    ring.push(pair(b.x + Math.cos(ang) * radius, b.y + Math.sin(ang) * radius));
  }
  for (let i = 0; i <= capSegments; i++) {
    const ang = baseAngle + Math.PI / 2 + (i / capSegments) * Math.PI;
    ring.push(pair(a.x + Math.cos(ang) * radius, a.y + Math.sin(ang) * radius));
  }
  ring.push(ring[0]);
  return [ring];
}

/**
 * Convert normalized PolylineSet [0..1] into millimeter coordinates centered at (0,0) (Y-up).
 */
export function polylinesToMillimeters(
  polylineSet: PolylineSet,
  widthMm: number,
  heightMm: number
): PolylinePath[] {
  return polylineSet.paths.map((path) => {
    const pts: Point2D[] = [];
    for (const p of path.points) {
      const mmPt = {
        x: (p.x - 0.5) * widthMm,
        y: (0.5 - p.y) * heightMm,
      };
      if (
        pts.length === 0 ||
        Math.hypot(mmPt.x - pts[pts.length - 1].x, mmPt.y - pts[pts.length - 1].y) >= 0.05
      ) {
        pts.push(mmPt);
      }
    }
    return { points: pts, closed: path.closed, role: path.role };
  });
}

function unionChunked(polygons: Polygon[]): MultiPolygon {
  if (polygons.length === 0) return [];
  if (polygons.length === 1) return [polygons[0]];

  let current: MultiPolygon[] = polygons.map((p) => [p]);
  const batchSize = 16;

  while (current.length > 1) {
    const next: MultiPolygon[] = [];
    for (let i = 0; i < current.length; i += batchSize) {
      const slice = current.slice(i, i + batchSize);
      if (slice.length === 1) {
        next.push(slice[0]);
      } else {
        try {
          const merged = polygonClipping.union(slice[0], ...slice.slice(1));
          if (merged.length > 0) next.push(merged);
        } catch {
          let acc = slice[0];
          for (let j = 1; j < slice.length; j++) {
            try {
              acc = polygonClipping.union(acc, slice[j]);
            } catch {
              acc = [...acc, ...slice[j]];
            }
          }
          next.push(acc);
        }
      }
    }
    current = next;
  }

  return current[0] ?? [];
}

/**
 * Expand normalized polylines into unioned millimeter 2D MultiPolygon (outer rings + holes).
 * Emphasizes detected human body contours slightly and keeps bridges printable.
 */
export function buildUnionedStrokePolygons(
  polylineSet: PolylineSet,
  widthMm: number,
  heightMm: number,
  strokeWidthMm: number,
  capSegments = 5
): MultiPolygon {
  const baseRadius = Math.max(0.15, strokeWidthMm / 2);
  const mmPaths = polylinesToMillimeters(polylineSet, widthMm, heightMm);
  const capsules: Polygon[] = [];

  for (const path of mmPaths) {
    if (path.points.length < 2) continue;
    const radius =
      path.role === "body-contour"
        ? baseRadius * 1.15
        : path.role === "face-detail"
          ? Math.max(0.35, baseRadius * 0.68)
          : path.role === "bridge"
            ? Math.max(0.35, baseRadius * 0.8)
            : Math.max(0.35, baseRadius * 0.88);

    for (let i = 1; i < path.points.length; i++) {
      capsules.push(
        createCapsulePolygon(path.points[i - 1], path.points[i], radius, capSegments)
      );
    }
    if (path.closed && path.points.length > 2) {
      capsules.push(
        createCapsulePolygon(
          path.points[path.points.length - 1],
          path.points[0],
          radius,
          capSegments
        )
      );
    }
  }

  if (capsules.length === 0) return [];
  return unionChunked(capsules);
}

/**
 * Build an organic contour-fitted backing plate MultiPolygon around the polylines.
 */
export function buildContourPlatePolygons(
  polylineSet: PolylineSet,
  widthMm: number,
  heightMm: number,
  strokeWidthMm: number,
  marginMm: number
): MultiPolygon {
  const expanded = buildUnionedStrokePolygons(
    polylineSet,
    widthMm,
    heightMm,
    strokeWidthMm + marginMm * 2,
    6
  );
  return expanded.map((poly) => [poly[0]]);
}

export function getMultiPolygonBounds(mp: MultiPolygon): {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
} {
  if (mp.length === 0) {
    return { minX: 0, maxX: 0, minY: 0, maxY: 0 };
  }
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  for (const poly of mp) {
    for (const ring of poly) {
      for (const [x, y] of ring) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  return { minX, maxX, minY, maxY };
}
