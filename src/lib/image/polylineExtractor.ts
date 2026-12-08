import type {
  HumanMaskData,
  OutlineSettings,
  Point2D,
  PolylinePath,
  PolylineSet,
} from "@/types/studio";

export interface ImageBufferInput {
  width: number;
  height: number;
  data: Uint8ClampedArray;
}

export interface ResolvedExtractionParams {
  blurRadius: number;
  highPercentile: number;
  lowRatio: number;
  simplification: number;
  minPathLength: number;
  smoothingPasses: number;
}

/**
 * Map the 2 simplified user sliders (detail 0..100, smoothness 0..100)
 * into tuned computer vision parameters.
 */
export function resolveExtractionParams(
  settings: OutlineSettings
): ResolvedExtractionParams {
  const detail = Math.max(0, Math.min(100, settings.detail)) / 100;
  const smooth = Math.max(0, Math.min(100, settings.smoothness)) / 100;

  return {
    blurRadius: 0.5 + smooth * 1.9,
    highPercentile: 0.94 - detail * 0.2, // 0.94 (minimal) -> 0.74 (detailed)
    lowRatio: 0.42,
    simplification: 0.7 + smooth * 3.5, // 0.7px -> 4.2px
    minPathLength: Math.round(16 - detail * 11), // 16px -> 5px
    smoothingPasses: smooth < 0.2 ? 0 : smooth < 0.65 ? 1 : 2,
  };
}

/**
 * Convert RGBA pixel buffer to grayscale luminance [0..255],
 * compositing transparent pixels over white so transparent PNGs extract cleanly.
 */
export function rgbaToGrayscale(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  invert: boolean
): Float32Array {
  const len = width * height;
  const gray = new Float32Array(len);
  for (let i = 0; i < len; i++) {
    const idx = i * 4;
    const a = data[idx + 3] / 255;
    const r = data[idx] * a + 255 * (1 - a);
    const g = data[idx + 1] * a + 255 * (1 - a);
    const b = data[idx + 2] * a + 255 * (1 - a);
    const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    gray[i] = invert ? 255 - lum : lum;
  }
  return gray;
}

/**
 * Separable 1D Gaussian blur pass on a Float32Array image.
 */
export function gaussianBlur(
  src: Float32Array,
  width: number,
  height: number,
  radius: number
): Float32Array {
  if (radius <= 0.1) {
    return new Float32Array(src);
  }

  const sigma = Math.max(0.4, radius);
  const halfSize = Math.max(1, Math.min(8, Math.ceil(sigma * 2.5)));
  const kernelSize = halfSize * 2 + 1;
  const kernel = new Float32Array(kernelSize);
  let sum = 0;
  const denom = 2 * sigma * sigma;

  for (let k = -halfSize; k <= halfSize; k++) {
    const v = Math.exp(-(k * k) / denom);
    kernel[k + halfSize] = v;
    sum += v;
  }
  for (let k = 0; k < kernelSize; k++) {
    kernel[k] /= sum;
  }

  const temp = new Float32Array(width * height);
  const dst = new Float32Array(width * height);

  for (let y = 0; y < height; y++) {
    const rowOffset = y * width;
    for (let x = 0; x < width; x++) {
      let acc = 0;
      for (let k = -halfSize; k <= halfSize; k++) {
        const sx = Math.max(0, Math.min(width - 1, x + k));
        acc += src[rowOffset + sx] * kernel[k + halfSize];
      }
      temp[rowOffset + x] = acc;
    }
  }

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let acc = 0;
      for (let k = -halfSize; k <= halfSize; k++) {
        const sy = Math.max(0, Math.min(height - 1, y + k));
        acc += temp[sy * width + x] * kernel[k + halfSize];
      }
      dst[y * width + x] = acc;
    }
  }

  return dst;
}

/**
 * Resample a HumanMaskData confidence buffer onto target width x height via bilinear interpolation.
 */
export function resampleMask(
  maskData: HumanMaskData,
  targetWidth: number,
  targetHeight: number
): Float32Array {
  if (maskData.width === targetWidth && maskData.height === targetHeight) {
    return new Float32Array(maskData.mask);
  }
  const out = new Float32Array(targetWidth * targetHeight);
  const sw = maskData.width;
  const sh = maskData.height;
  const src = maskData.mask;

  for (let y = 0; y < targetHeight; y++) {
    const sy = (y / Math.max(1, targetHeight - 1)) * (sh - 1);
    const y0 = Math.floor(sy);
    const y1 = Math.min(sh - 1, y0 + 1);
    const fy = sy - y0;

    for (let x = 0; x < targetWidth; x++) {
      const sx = (x / Math.max(1, targetWidth - 1)) * (sw - 1);
      const x0 = Math.floor(sx);
      const x1 = Math.min(sw - 1, x0 + 1);
      const fx = sx - x0;

      const v00 = src[y0 * sw + x0];
      const v10 = src[y0 * sw + x1];
      const v01 = src[y1 * sw + x0];
      const v11 = src[y1 * sw + x1];

      const top = v00 + (v10 - v00) * fx;
      const bot = v01 + (v11 - v01) * fx;
      out[y * targetWidth + x] = top + (bot - top) * fy;
    }
  }
  return out;
}

/**
 * Erode a binary mask by `radius` pixels so interior edges stay cleanly inside the silhouette.
 */
export function erodeBinaryMask(
  mask: Float32Array,
  width: number,
  height: number,
  threshold: number,
  radius: number
): Uint8Array {
  const bin = new Uint8Array(width * height);
  for (let i = 0; i < bin.length; i++) {
    bin[i] = mask[i] >= threshold ? 1 : 0;
  }
  if (radius <= 0) return bin;

  const out = new Uint8Array(width * height);
  const r2 = radius * radius;
  for (let y = radius; y < height - radius; y++) {
    for (let x = radius; x < width - radius; x++) {
      const idx = y * width + x;
      if (bin[idx] === 0) continue;
      let keep = true;
      for (let dy = -radius; dy <= radius && keep; dy++) {
        for (let dx = -radius; dx <= radius; dx++) {
          if (dx * dx + dy * dy > r2) continue;
          if (bin[(y + dy) * width + (x + dx)] === 0) {
            keep = false;
            break;
          }
        }
      }
      if (keep) out[idx] = 1;
    }
  }
  return out;
}

/**
 * Trace clean closed iso-contours from a scalar confidence field [0..1] using Marching Squares.
 * Zero-pads the boundary by 1 pixel so silhouettes touching image borders always close cleanly.
 */
export function traceMarchingSquaresContour(
  field: Float32Array,
  width: number,
  height: number,
  level = 0.5
): PolylinePath[] {
  const pw = width + 2;
  const ph = height + 2;
  const grid = new Float32Array(pw * ph);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      grid[(y + 1) * pw + (x + 1)] = field[y * width + x];
    }
  }

  const interp = (v1: number, v2: number): number => {
    const diff = v2 - v1;
    if (Math.abs(diff) < 1e-6) return 0.5;
    const t = (level - v1) / diff;
    return Math.max(0.001, Math.min(0.999, t));
  };

  interface Seg {
    a: Point2D;
    b: Point2D;
    ak: string;
    bk: string;
  }

  const segments: Seg[] = [];
  const keyOf = (x: number, y: number) =>
    `${Math.round(x * 1000)},${Math.round(y * 1000)}`;

  for (let y = 0; y < ph - 1; y++) {
    for (let x = 0; x < pw - 1; x++) {
      const tl = grid[y * pw + x];
      const tr = grid[y * pw + x + 1];
      const br = grid[(y + 1) * pw + x + 1];
      const bl = grid[(y + 1) * pw + x];

      const idx =
        (tl >= level ? 8 : 0) |
        (tr >= level ? 4 : 0) |
        (br >= level ? 2 : 0) |
        (bl >= level ? 1 : 0);

      if (idx === 0 || idx === 15) continue;

      // Edge points in original image pixel coords (subtract 1 for padding)
      const ox = x - 1;
      const oy = y - 1;
      const topPt = (): Point2D => ({ x: ox + interp(tl, tr), y: oy });
      const rightPt = (): Point2D => ({ x: ox + 1, y: oy + interp(tr, br) });
      const bottomPt = (): Point2D => ({ x: ox + interp(bl, br), y: oy + 1 });
      const leftPt = (): Point2D => ({ x: ox, y: oy + interp(tl, bl) });

      const addSeg = (p1: Point2D, p2: Point2D) => {
        const c1 = {
          x: Math.max(0, Math.min(width - 1, p1.x)),
          y: Math.max(0, Math.min(height - 1, p1.y)),
        };
        const c2 = {
          x: Math.max(0, Math.min(width - 1, p2.x)),
          y: Math.max(0, Math.min(height - 1, p2.y)),
        };
        const ak = keyOf(c1.x, c1.y);
        const bk = keyOf(c2.x, c2.y);
        if (ak === bk) return;
        segments.push({ a: c1, b: c2, ak, bk });
      };

      const center = (tl + tr + br + bl) * 0.25;
      switch (idx) {
        case 1:
        case 14:
          addSeg(leftPt(), bottomPt());
          break;
        case 2:
        case 13:
          addSeg(bottomPt(), rightPt());
          break;
        case 3:
        case 12:
          addSeg(leftPt(), rightPt());
          break;
        case 4:
        case 11:
          addSeg(topPt(), rightPt());
          break;
        case 5:
          if (center >= level) {
            addSeg(leftPt(), topPt());
            addSeg(bottomPt(), rightPt());
          } else {
            addSeg(leftPt(), bottomPt());
            addSeg(topPt(), rightPt());
          }
          break;
        case 6:
        case 9:
          addSeg(topPt(), bottomPt());
          break;
        case 7:
        case 8:
          addSeg(leftPt(), topPt());
          break;
        case 10:
          if (center >= level) {
            addSeg(topPt(), rightPt());
            addSeg(leftPt(), bottomPt());
          } else {
            addSeg(leftPt(), topPt());
            addSeg(rightPt(), bottomPt());
          }
          break;
      }
    }
  }

  // Chain segments into closed loops / polylines via adjacency map
  const adj = new Map<string, number[]>();
  for (let i = 0; i < segments.length; i++) {
    const s = segments[i];
    const la = adj.get(s.ak) ?? [];
    la.push(i);
    adj.set(s.ak, la);

    const lb = adj.get(s.bk) ?? [];
    lb.push(i);
    adj.set(s.bk, lb);
  }

  const used = new Uint8Array(segments.length);
  const paths: PolylinePath[] = [];

  for (let i = 0; i < segments.length; i++) {
    if (used[i]) continue;
    used[i] = 1;
    const first = segments[i];
    const pts: Point2D[] = [first.a, first.b];
    const startKey = first.ak;
    let curKey = first.bk;

    while (curKey !== startKey) {
      const candidates = adj.get(curKey);
      if (!candidates) break;
      let nextIdx = -1;
      for (const c of candidates) {
        if (!used[c]) {
          nextIdx = c;
          break;
        }
      }
      if (nextIdx === -1) break;
      used[nextIdx] = 1;
      const seg = segments[nextIdx];
      if (seg.ak === curKey) {
        pts.push(seg.b);
        curKey = seg.bk;
      } else {
        pts.push(seg.a);
        curKey = seg.ak;
      }
    }

    const closed = curKey === startKey && pts.length >= 4;
    if (closed && pts.length > 3) {
      pts.pop(); // remove duplicate closing vertex
    }
    paths.push({ points: pts, closed, role: "body-contour" });
  }

  return paths;
}

/**
 * Percentile-adaptive Canny edge detection returning a binary edge map (0 or 1).
 * Optional `regionMask` restricts threshold statistics & edge hysteresis to foreground pixels.
 */
export function detectAdaptiveCannyEdges(
  gray: Float32Array,
  width: number,
  height: number,
  highPercentile: number,
  lowRatio: number,
  regionMask?: Uint8Array
): Uint8Array {
  const len = width * height;
  const mag = new Float32Array(len);
  const dir = new Uint8Array(len);

  for (let y = 1; y < height - 1; y++) {
    const row = y * width;
    for (let x = 1; x < width - 1; x++) {
      const idx = row + x;
      if (regionMask && regionMask[idx] === 0) continue;

      const tl = gray[idx - width - 1];
      const tc = gray[idx - width];
      const tr = gray[idx - width + 1];
      const ml = gray[idx - 1];
      const mr = gray[idx + 1];
      const bl = gray[idx + width - 1];
      const bc = gray[idx + width];
      const br = gray[idx + width + 1];

      const gx = -tl + tr - 2 * ml + 2 * mr - bl + br;
      const gy = -tl - 2 * tc - tr + bl + 2 * bc + br;
      mag[idx] = Math.hypot(gx, gy) * 0.25;

      let angle = (Math.atan2(gy, gx) * 180) / Math.PI;
      if (angle < 0) angle += 180;

      if (angle < 22.5 || angle >= 157.5) dir[idx] = 0;
      else if (angle < 67.5) dir[idx] = 1;
      else if (angle < 112.5) dir[idx] = 2;
      else dir[idx] = 3;
    }
  }

  // Non-maximum suppression
  const nms = new Float32Array(len);
  const nonZeroMags: number[] = [];

  for (let y = 1; y < height - 1; y++) {
    const row = y * width;
    for (let x = 1; x < width - 1; x++) {
      const idx = row + x;
      const m = mag[idx];
      if (m <= 1.5) continue;

      let n1 = 0;
      let n2 = 0;
      switch (dir[idx]) {
        case 0:
          n1 = mag[idx - 1];
          n2 = mag[idx + 1];
          break;
        case 1:
          n1 = mag[idx + width + 1];
          n2 = mag[idx - width - 1];
          break;
        case 2:
          n1 = mag[idx - width];
          n2 = mag[idx + width];
          break;
        case 3:
          n1 = mag[idx + width - 1];
          n2 = mag[idx - width + 1];
          break;
      }

      if (m >= n1 && m >= n2) {
        nms[idx] = m;
        nonZeroMags.push(m);
      }
    }
  }

  if (nonZeroMags.length === 0) return new Uint8Array(len);

  nonZeroMags.sort((a, b) => a - b);
  const pIdx = Math.min(
    nonZeroMags.length - 1,
    Math.max(0, Math.floor(nonZeroMags.length * highPercentile))
  );
  const hi = Math.max(12, Math.min(135, nonZeroMags[pIdx]));
  const lo = Math.max(5, hi * lowRatio);

  const edges = new Uint8Array(len);
  const queue: number[] = [];

  for (let i = 0; i < len; i++) {
    if (nms[i] >= hi) {
      edges[i] = 2;
      queue.push(i);
    } else if (nms[i] >= lo) {
      edges[i] = 1;
    }
  }

  let head = 0;
  while (head < queue.length) {
    const idx = queue[head++];
    const x = idx % width;
    const y = (idx - x) / width;

    for (let dy = -1; dy <= 1; dy++) {
      const ny = y + dy;
      if (ny <= 0 || ny >= height - 1) continue;
      for (let dx = -1; dx <= 1; dx++) {
        if (dx === 0 && dy === 0) continue;
        const nx = x + dx;
        if (nx <= 0 || nx >= width - 1) continue;
        const nIdx = ny * width + nx;
        if (edges[nIdx] === 1) {
          edges[nIdx] = 2;
          queue.push(nIdx);
        }
      }
    }
  }

  const result = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    if (edges[i] === 2) result[i] = 1;
  }
  return result;
}

const NEIGHBOR_OFFSETS: ReadonlyArray<readonly [number, number]> = [
  [1, 0],
  [1, 1],
  [0, 1],
  [-1, 1],
  [-1, 0],
  [-1, -1],
  [0, -1],
  [1, -1],
];

/**
 * Trace 8-connected pixels from a binary edge map into ordered polylines.
 */
export function traceEdgePolylines(
  edgeMap: Uint8Array,
  width: number,
  height: number
): PolylinePath[] {
  const len = width * height;
  const visited = new Uint8Array(len);
  const paths: PolylinePath[] = [];

  const countNeighbors = (x: number, y: number): number => {
    let count = 0;
    for (const [dx, dy] of NEIGHBOR_OFFSETS) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx >= 0 && nx < width && ny >= 0 && ny < height) {
        const nIdx = ny * width + nx;
        if (edgeMap[nIdx] === 1 && visited[nIdx] === 0) {
          count++;
        }
      }
    }
    return count;
  };

  const traceFrom = (startX: number, startY: number): PolylinePath => {
    const points: Point2D[] = [];
    let cx = startX;
    let cy = startY;
    let prevDx = 0;
    let prevDy = 0;

    while (true) {
      const idx = cy * width + cx;
      visited[idx] = 1;
      points.push({ x: cx, y: cy });

      let bestX = -1;
      let bestY = -1;
      let bestScore = -Infinity;

      for (const [dx, dy] of NEIGHBOR_OFFSETS) {
        const nx = cx + dx;
        const ny = cy + dy;
        if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
        const nIdx = ny * width + nx;
        if (edgeMap[nIdx] !== 1 || visited[nIdx] === 1) continue;

        const isCardinal = dx === 0 || dy === 0 ? 0.5 : 0;
        const dirAlignment =
          prevDx === 0 && prevDy === 0 ? 0 : dx * prevDx + dy * prevDy;
        const score = dirAlignment * 2 + isCardinal;
        if (score > bestScore) {
          bestScore = score;
          bestX = nx;
          bestY = ny;
        }
      }

      if (bestX === -1) break;
      prevDx = bestX - cx;
      prevDy = bestY - cy;
      cx = bestX;
      cy = bestY;
    }

    let closed = false;
    if (points.length >= 4) {
      const first = points[0];
      const last = points[points.length - 1];
      if (
        Math.abs(first.x - last.x) <= 1 &&
        Math.abs(first.y - last.y) <= 1
      ) {
        closed = true;
      }
    }

    return { points, closed, role: "detail" };
  };

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      if (
        edgeMap[idx] === 1 &&
        visited[idx] === 0 &&
        countNeighbors(x, y) === 1
      ) {
        paths.push(traceFrom(x, y));
      }
    }
  }

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      if (edgeMap[idx] === 1 && visited[idx] === 0) {
        paths.push(traceFrom(x, y));
      }
    }
  }

  return paths;
}

function perpendicularDistance(p: Point2D, a: Point2D, b: Point2D): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) {
    return Math.hypot(p.x - a.x, p.y - a.y);
  }
  const num = Math.abs(dy * p.x - dx * p.y + b.x * a.y - b.y * a.x);
  return num / Math.sqrt(lenSq);
}

/**
 * Ramer-Douglas-Peucker polyline simplification.
 */
export function simplifyRDP(points: Point2D[], epsilon: number): Point2D[] {
  if (points.length <= 2 || epsilon <= 0) return points;

  let maxDist = 0;
  let maxIdx = 0;
  const first = points[0];
  const last = points[points.length - 1];

  for (let i = 1; i < points.length - 1; i++) {
    const d = perpendicularDistance(points[i], first, last);
    if (d > maxDist) {
      maxDist = d;
      maxIdx = i;
    }
  }

  if (maxDist > epsilon) {
    const left = simplifyRDP(points.slice(0, maxIdx + 1), epsilon);
    const right = simplifyRDP(points.slice(maxIdx), epsilon);
    return [...left.slice(0, -1), ...right];
  }

  return [first, last];
}

function simplifyPath(path: PolylinePath, epsilon: number): PolylinePath {
  if (path.points.length <= 3 || epsilon <= 0) return path;

  if (!path.closed) {
    return {
      ...path,
      points: simplifyRDP(path.points, epsilon),
    };
  }

  const anchor = path.points[0];
  let splitIdx = Math.floor(path.points.length / 2);
  let maxDistSq = -1;
  for (let i = 1; i < path.points.length; i++) {
    const dx = path.points[i].x - anchor.x;
    const dy = path.points[i].y - anchor.y;
    const dSq = dx * dx + dy * dy;
    if (dSq > maxDistSq) {
      maxDistSq = dSq;
      splitIdx = i;
    }
  }

  const firstHalf = simplifyRDP(path.points.slice(0, splitIdx + 1), epsilon);
  const secondHalf = simplifyRDP(
    [...path.points.slice(splitIdx), anchor],
    epsilon
  );
  const merged = [...firstHalf.slice(0, -1), ...secondHalf.slice(0, -1)];
  if (merged.length < 3) {
    return { ...path, points: path.points.slice(0, 3) };
  }
  return { ...path, points: merged };
}

/**
 * Chaikin corner-cutting smoothing while keeping open endpoints anchored.
 */
export function smoothChaikin(
  path: PolylinePath,
  passes: number
): PolylinePath {
  let pts = path.points;
  if (passes <= 0 || pts.length < 3) return path;

  for (let pass = 0; pass < passes; pass++) {
    if (pts.length > 4000) break;
    const next: Point2D[] = [];
    if (path.closed) {
      for (let i = 0; i < pts.length; i++) {
        const p0 = pts[i];
        const p1 = pts[(i + 1) % pts.length];
        next.push(
          { x: 0.75 * p0.x + 0.25 * p1.x, y: 0.75 * p0.y + 0.25 * p1.y },
          { x: 0.25 * p0.x + 0.75 * p1.x, y: 0.25 * p0.y + 0.75 * p1.y }
        );
      }
    } else {
      next.push(pts[0]);
      for (let i = 0; i < pts.length - 1; i++) {
        const p0 = pts[i];
        const p1 = pts[i + 1];
        next.push(
          { x: 0.75 * p0.x + 0.25 * p1.x, y: 0.75 * p0.y + 0.25 * p1.y },
          { x: 0.25 * p0.x + 0.75 * p1.x, y: 0.25 * p0.y + 0.75 * p1.y }
        );
      }
      next.push(pts[pts.length - 1]);
    }
    pts = next;
  }

  return { ...path, points: pts };
}

function pathPixelLength(path: PolylinePath): number {
  let length = 0;
  for (let i = 1; i < path.points.length; i++) {
    length += Math.hypot(
      path.points[i].x - path.points[i - 1].x,
      path.points[i].y - path.points[i - 1].y
    );
  }
  if (path.closed && path.points.length > 2) {
    const first = path.points[0];
    const last = path.points[path.points.length - 1];
    length += Math.hypot(first.x - last.x, first.y - last.y);
  }
  return length;
}

/**
 * Full human-aware, adaptive polyline extraction from RGBA ImageData
 * into normalized [0..1] coordinates.
 */
export function extractPolylinesFromImage(
  image: ImageBufferInput,
  settings: OutlineSettings,
  humanMask?: HumanMaskData | null
): PolylineSet {
  const { width, height, data } = image;
  const params = resolveExtractionParams(settings);
  const rawGray = rgbaToGrayscale(data, width, height, settings.invert);
  const blurred = gaussianBlur(rawGray, width, height, params.blurRadius);

  const useHumanIsolation =
    Boolean(settings.focusHumanBody && humanMask && humanMask.personDetected);

  let rawPaths: PolylinePath[] = [];

  if (useHumanIsolation && humanMask) {
    // 1. Smooth confidence field and trace unbroken human silhouette via Marching Squares
    const resampled = resampleMask(humanMask, width, height);
    const smoothedMask = gaussianBlur(resampled, width, height, 1.5);
    const bodyContours = traceMarchingSquaresContour(
      smoothedMask,
      width,
      height,
      0.5
    );

    // 2. Trace interior features strictly inside the eroded body mask (avoid double-tracing border)
    const erodedMask = erodeBinaryMask(smoothedMask, width, height, 0.5, 3);
    const detailEdgeMap =
      settings.detail > 6
        ? detectAdaptiveCannyEdges(
            blurred,
            width,
            height,
            params.highPercentile,
            params.lowRatio,
            erodedMask
          )
        : new Uint8Array(width * height);
    const interiorPaths = traceEdgePolylines(detailEdgeMap, width, height);

    rawPaths = [...bodyContours, ...interiorPaths];
  } else {
    // Auto-fallback for landscapes, logos, objects, or when human isolation is turned off
    const edgeMap = detectAdaptiveCannyEdges(
      blurred,
      width,
      height,
      params.highPercentile,
      params.lowRatio
    );
    rawPaths = traceEdgePolylines(edgeMap, width, height);
  }

  const minLen = Math.max(2, params.minPathLength);
  const normW = Math.max(1, width - 1);
  const normH = Math.max(1, height - 1);

  const normalizedPaths: PolylinePath[] = [];
  let totalVertices = 0;

  for (const rawPath of rawPaths) {
    if (rawPath.points.length < 2) continue;
    // Keep body contours unless tiny speck
    const minReq = rawPath.role === "body-contour" ? Math.max(8, minLen) : minLen;
    if (pathPixelLength(rawPath) < minReq) continue;

    let processed = simplifyPath(rawPath, params.simplification);
    if (params.smoothingPasses > 0) {
      processed = smoothChaikin(processed, params.smoothingPasses);
    }
    if (processed.points.length < 2) continue;

    const normPoints = processed.points.map((pt) => ({
      x: Math.max(0, Math.min(1, pt.x / normW)),
      y: Math.max(0, Math.min(1, pt.y / normH)),
    }));
    totalVertices += normPoints.length;
    normalizedPaths.push({
      points: normPoints,
      closed: processed.closed,
      role: processed.role ?? "detail",
    });
  }

  return {
    paths: normalizedPaths,
    sourceWidth: width,
    sourceHeight: height,
    aspectRatio: width / Math.max(1, height),
    totalVertices,
    pathCount: normalizedPaths.length,
    personDetected: Boolean(humanMask?.personDetected),
    humanCoverage: humanMask?.coverage ?? 0,
    bridgeCount: 0,
  };
}
