import { pointInPolygon } from "@/lib/image/faceLandmarks";
import type { Point2D, PolylinePath, PolylineSet } from "@/types/studio";

interface MillimeterPath {
  points: Point2D[];
  closed: boolean;
  role: PolylinePath["role"];
}

function roleRadiusMm(
  role: PolylinePath["role"],
  strokeWidthMm: number
): number {
  const baseRadius = Math.max(0.15, strokeWidthMm / 2);
  if (role === "body-contour") return baseRadius * 1.15;
  if (role === "face-detail") return Math.max(0.35, baseRadius * 0.68);
  if (role === "bridge") return Math.max(0.35, baseRadius * 0.8);
  return Math.max(0.35, baseRadius * 0.88);
}
function distSq(a: Point2D, b: Point2D): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return dx * dx + dy * dy;
}

function closestPointOnSegment(
  p: Point2D,
  a: Point2D,
  b: Point2D
): { point: Point2D; distSq: number } {
  const abx = b.x - a.x;
  const aby = b.y - a.y;
  const lenSq = abx * abx + aby * aby;
  if (lenSq < 1e-8) {
    return { point: { x: a.x, y: a.y }, distSq: distSq(p, a) };
  }
  const t = Math.max(
    0,
    Math.min(1, ((p.x - a.x) * abx + (p.y - a.y) * aby) / lenSq)
  );
  const cx = a.x + abx * t;
  const cy = a.y + aby * t;
  const dx = p.x - cx;
  const dy = p.y - cy;
  return { point: { x: cx, y: cy }, distSq: dx * dx + dy * dy };
}

function closestPairBetweenPaths(
  pathA: MillimeterPath,
  pathB: MillimeterPath
): { pA: Point2D; pB: Point2D; distSq: number } {
  let bestDistSq = Infinity;
  let bestA = pathA.points[0];
  let bestB = pathB.points[0];

  const checkPointsAgainstSegments = (
    ptsPath: MillimeterPath,
    segPath: MillimeterPath,
    flip: boolean
  ) => {
    const segCount = segPath.closed
      ? segPath.points.length
      : segPath.points.length - 1;
    // Sample points along longer paths smoothly; checking every vertex is fast for simplified polylines
    for (const p of ptsPath.points) {
      for (let i = 0; i < segCount; i++) {
        const a = segPath.points[i];
        const b = segPath.points[(i + 1) % segPath.points.length];
        const res = closestPointOnSegment(p, a, b);
        if (res.distSq < bestDistSq) {
          bestDistSq = res.distSq;
          if (flip) {
            bestA = res.point;
            bestB = p;
          } else {
            bestA = p;
            bestB = res.point;
          }
        }
      }
    }
  };

  checkPointsAgainstSegments(pathA, pathB, false);
  checkPointsAgainstSegments(pathB, pathA, true);

  return { pA: bestA, pB: bestB, distSq: bestDistSq };
}

function pathBoundingBox(path: MillimeterPath) {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of path.points) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }
  return { minX, maxX, minY, maxY };
}

function bboxMinDistSq(
  a: ReturnType<typeof pathBoundingBox>,
  b: ReturnType<typeof pathBoundingBox>
): number {
  const dx = Math.max(0, Math.max(a.minX - b.maxX, b.minX - a.maxX));
  const dy = Math.max(0, Math.max(a.minY - b.maxY, b.minY - a.maxY));
  return dx * dx + dy * dy;
}

/**
 * Stitch nearby open polyline endpoints (closing micro-gaps from edge thinning).
 */
function stitchNearbyEndpoints(
  paths: MillimeterPath[],
  maxGapMm: number
): MillimeterPath[] {
  const maxGapSq = maxGapMm * maxGapMm;
  const working: MillimeterPath[] = paths.map((p) => ({
    points: p.points.slice(),
    closed: p.closed,
    role: p.role,
  }));

  let merged = true;
  while (merged) {
    merged = false;
    let bestI = -1;
    let bestJ = -1;
    let bestEndI: "start" | "end" = "end";
    let bestEndJ: "start" | "end" = "start";
    let bestD2 = maxGapSq;

    for (let i = 0; i < working.length; i++) {
      const pi = working[i];
      if (pi.closed || pi.points.length < 2) continue;

      for (let j = i + 1; j < working.length; j++) {
        const pj = working[j];
        if (pj.closed || pj.points.length < 2) continue;
        // Do not merge body contours or delicate facial features together
        if (
          pi.role === "body-contour" ||
          pj.role === "body-contour" ||
          pi.role === "face-detail" ||
          pj.role === "face-detail"
        ) {
          continue;
        }

        const iStart = pi.points[0];
        const iEnd = pi.points[pi.points.length - 1];
        const jStart = pj.points[0];
        const jEnd = pj.points[pj.points.length - 1];

        const pairs: Array<["start" | "end", "start" | "end", number]> = [
          ["end", "start", distSq(iEnd, jStart)],
          ["end", "end", distSq(iEnd, jEnd)],
          ["start", "start", distSq(iStart, jStart)],
          ["start", "end", distSq(iStart, jEnd)],
        ];

        for (const [ei, ej, d2] of pairs) {
          if (d2 < bestD2) {
            bestD2 = d2;
            bestI = i;
            bestJ = j;
            bestEndI = ei;
            bestEndJ = ej;
          }
        }
      }
    }

    if (bestI !== -1 && bestJ !== -1) {
      const aPts = working[bestI].points.slice();
      const bPts = working[bestJ].points.slice();
      if (bestEndI === "start") aPts.reverse();
      if (bestEndJ === "end") bPts.reverse();

      const combined = [...aPts, ...bPts];
      working[bestI] = {
        points: combined,
        closed: false,
        role: working[bestI].role,
      };
      working.splice(bestJ, 1);
      merged = true;
    }
  }

  // Close open curves whose own endpoints nearly meet (preserve open facial arcs)
  for (const p of working) {
    if (!p.closed && p.role !== "face-detail" && p.points.length >= 4) {
      const d2 = distSq(p.points[0], p.points[p.points.length - 1]);
      if (d2 <= maxGapSq) {
        p.closed = true;
      }
    }
  }

  return working;
}

/**
 * Connect all disconnected polyline islands into one continuous printable network
 * using micro-gap stitching followed by Prim's Minimum Spanning Tree (MST)
 * over closest point-to-segment pairs (with optional face-oval avoidance penalty).
 */
export function connectPolylines(
  polylineSet: PolylineSet,
  widthMm: number,
  heightMm: number,
  strokeWidthMm: number,
  avoidFaceOvals?: Point2D[][]
): PolylineSet {
  if (polylineSet.paths.length <= 1) {
    return polylineSet;
  }

  const mmPathsRaw: MillimeterPath[] = polylineSet.paths
    .filter((p) => p.points.length >= 2)
    .map((p) => ({
      points: p.points.map((pt) => ({
        x: (pt.x - 0.5) * widthMm,
        y: (0.5 - pt.y) * heightMm,
      })),
      closed: p.closed,
      role: p.role ?? "detail",
    }));

  if (mmPathsRaw.length <= 1) {
    return polylineSet;
  }

  // 1. Micro-gap endpoint stitching
  const stitchToleranceMm = Math.max(strokeWidthMm * 1.35, 2.2);
  const stitched = stitchNearbyEndpoints(mmPathsRaw, stitchToleranceMm);

  // 2. Cluster strokes that already physically overlap using exact per-role stroke radii
  const radii = stitched.map((p) => roleRadiusMm(p.role, strokeWidthMm));
  const boxes = stitched.map(pathBoundingBox);
  const n = stitched.length;
  const parent = Array.from({ length: n }, (_, i) => i);

  const find = (x: number): number => {
    while (parent[x] !== x) {
      parent[x] = parent[parent[x]];
      x = parent[x];
    }
    return x;
  };
  const unite = (a: number, b: number) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent[rb] = ra;
  };

  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      if (find(i) === find(j)) continue;
      const touchDist = Math.max(0.2, (radii[i] + radii[j]) * 0.82);
      const touchDistSq = touchDist * touchDist;
      if (bboxMinDistSq(boxes[i], boxes[j]) > touchDistSq) continue;
      const pair = closestPairBetweenPaths(stitched[i], stitched[j]);
      if (pair.distSq <= touchDistSq) {
        unite(i, j);
      }
    }
  }

  // Group into connected components
  const compMap = new Map<number, number[]>();
  for (let i = 0; i < n; i++) {
    const r = find(i);
    const list = compMap.get(r) ?? [];
    list.push(i);
    compMap.set(r, list);
  }
  const components = Array.from(compMap.values());

  const toNorm = (pt: Point2D): Point2D => ({
    x: pt.x / Math.max(1e-6, widthMm) + 0.5,
    y: 0.5 - pt.y / Math.max(1e-6, heightMm),
  });

  const baseNormPaths: PolylinePath[] = stitched.map((p) => ({
    points: p.points.map(toNorm),
    closed: p.closed,
    role: p.role,
  }));

  if (components.length <= 1) {
    const totalVertices = baseNormPaths.reduce(
      (acc, p) => acc + p.points.length,
      0
    );
    return {
      ...polylineSet,
      paths: baseNormPaths,
      pathCount: baseNormPaths.length,
      totalVertices,
      bridgeCount: 0,
    };
  }

  // 3. Prim's MST: start from component containing body-contour or largest vertex count
  let rootCompIdx = 0;
  let bestScore = -1;
  for (let c = 0; c < components.length; c++) {
    let score = 0;
    for (const idx of components[c]) {
      score += stitched[idx].points.length;
      if (stitched[idx].role === "body-contour") score += 10000;
    }
    if (score > bestScore) {
      bestScore = score;
      rootCompIdx = c;
    }
  }

  const inTree = new Set<number>(components[rootCompIdx]);
  const remainingComps = components.filter((_, idx) => idx !== rootCompIdx);
  const bridges: PolylinePath[] = [];

  const mmFaceOvals: Point2D[][] = (avoidFaceOvals ?? []).map((oval) =>
    oval.map((pt) => ({
      x: (pt.x - 0.5) * widthMm,
      y: (0.5 - pt.y) * heightMm,
    }))
  );

  // Penalize candidate bridges that cut across the center of a detected face
  const bridgeScoreSq = (
    pA: Point2D,
    pB: Point2D,
    rawDistSq: number,
    roleA: PolylinePath["role"],
    roleB: PolylinePath["role"]
  ): number => {
    if (mmFaceOvals.length === 0) return rawDistSq;
    const mid: Point2D = { x: (pA.x + pB.x) * 0.5, y: (pA.y + pB.y) * 0.5 };
    let insideFace = false;
    for (const oval of mmFaceOvals) {
      if (oval.length >= 3 && pointInPolygon(mid, oval)) {
        insideFace = true;
        break;
      }
    }
    if (!insideFace) return rawDistSq;
    // Discourage eye-to-eye / nose-crossing chains; prefer anchoring outward toward hairline or jaw
    if (roleA === "face-detail" && roleB === "face-detail") {
      return rawDistSq * 2.8;
    }
    if (roleA !== "face-detail" && roleB !== "face-detail") {
      return rawDistSq * 6.0;
    }
    return rawDistSq * 1.15;
  };

  // Cache best known bridge from each remaining component to the growing tree
  const bestToTree = remainingComps.map((comp) => {
    let best = {
      pTree: { x: 0, y: 0 },
      pIsland: { x: 0, y: 0 },
      costSq: Infinity,
    };
    for (const u of comp) {
      for (const v of inTree) {
        if (bboxMinDistSq(boxes[u], boxes[v]) >= best.costSq) continue;
        const pair = closestPairBetweenPaths(stitched[v], stitched[u]);
        const costSq = bridgeScoreSq(
          pair.pA,
          pair.pB,
          pair.distSq,
          stitched[v].role,
          stitched[u].role
        );
        if (costSq < best.costSq) {
          best = { pTree: pair.pA, pIsland: pair.pB, costSq };
        }
      }
    }
    return { comp, ...best };
  });

  while (bestToTree.length > 0) {
    // Pick lowest-cost remaining island component
    let pickIdx = 0;
    for (let i = 1; i < bestToTree.length; i++) {
      if (bestToTree[i].costSq < bestToTree[pickIdx].costSq) {
        pickIdx = i;
      }
    }

    const chosen = bestToTree.splice(pickIdx, 1)[0];
    bridges.push({
      points: [toNorm(chosen.pTree), toNorm(chosen.pIsland)],
      closed: false,
      role: "bridge",
    });

    // Update remaining components against newly added paths
    for (const u of chosen.comp) {
      inTree.add(u);
    }
    for (const rem of bestToTree) {
      for (const u of rem.comp) {
        for (const v of chosen.comp) {
          if (bboxMinDistSq(boxes[u], boxes[v]) >= rem.costSq) continue;
          const pair = closestPairBetweenPaths(stitched[v], stitched[u]);
          const costSq = bridgeScoreSq(
            pair.pA,
            pair.pB,
            pair.distSq,
            stitched[v].role,
            stitched[u].role
          );
          if (costSq < rem.costSq) {
            rem.costSq = costSq;
            rem.pTree = pair.pA;
            rem.pIsland = pair.pB;
          }
        }
      }
    }
  }

  const allPaths = [...baseNormPaths, ...bridges];
  const totalVertices = allPaths.reduce((acc, p) => acc + p.points.length, 0);

  return {
    ...polylineSet,
    paths: allPaths,
    pathCount: allPaths.length,
    totalVertices,
    bridgeCount: bridges.length,
  };
}
