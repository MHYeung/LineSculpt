import type {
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

  // Horizontal pass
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

  // Vertical pass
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
 * Compute Otsu's optimal binary threshold on [0..255] grayscale buffer.
 */
export function computeOtsuThreshold(gray: Float32Array): number {
  const hist = new Uint32Array(256);
  for (let i = 0; i < gray.length; i++) {
    const v = Math.max(0, Math.min(255, Math.round(gray[i])));
    hist[v]++;
  }

  const total = gray.length;
  let sumAll = 0;
  for (let t = 0; t < 256; t++) {
    sumAll += t * hist[t];
  }

  let sumB = 0;
  let wB = 0;
  let maxVar = -1;
  let bestThreshold = 128;

  for (let t = 0; t < 256; t++) {
    wB += hist[t];
    if (wB === 0) continue;
    const wF = total - wB;
    if (wF === 0) break;

    sumB += t * hist[t];
    const mB = sumB / wB;
    const mF = (sumAll - sumB) / wF;
    const betweenVar = wB * wF * (mB - mF) * (mB - mF);
    if (betweenVar > maxVar) {
      maxVar = betweenVar;
      bestThreshold = t;
    }
  }

  return bestThreshold;
}

/**
 * Canny edge detection returning a binary edge map (0 or 1).
 */
export function detectCannyEdges(
  gray: Float32Array,
  width: number,
  height: number,
  lowThreshold: number,
  highThreshold: number
): Uint8Array {
  const len = width * height;
  const mag = new Float32Array(len);
  const dir = new Uint8Array(len); // 0: 0deg, 1: 45deg, 2: 90deg, 3: 135deg

  for (let y = 1; y < height - 1; y++) {
    const row = y * width;
    for (let x = 1; x < width - 1; x++) {
      const idx = row + x;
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
      // Scale down Sobel factor (~4) to map nicely to 0..255 thresholds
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
  for (let y = 1; y < height - 1; y++) {
    const row = y * width;
    for (let x = 1; x < width - 1; x++) {
      const idx = row + x;
      const m = mag[idx];
      if (m <= 0) continue;

      let n1 = 0;
      let n2 = 0;
      switch (dir[idx]) {
        case 0:
          n1 = mag[idx - 1];
          n2 = mag[idx + 1];
          break;
        case 1:
          n1 = mag[idx - width + 1];
          n2 = mag[idx + width - 1];
          break;
        case 2:
          n1 = mag[idx - width];
          n2 = mag[idx + width];
          break;
        case 3:
          n1 = mag[idx - width - 1];
          n2 = mag[idx + width + 1];
          break;
      }

      if (m >= n1 && m >= n2) {
        nms[idx] = m;
      }
    }
  }

  // Double threshold + hysteresis
  const lo = Math.min(lowThreshold, highThreshold);
  const hi = Math.max(lowThreshold, highThreshold);
  const edges = new Uint8Array(len); // 0: none, 1: weak, 2: strong
  const queue: number[] = [];

  for (let i = 0; i < len; i++) {
    if (nms[i] >= hi) {
      edges[i] = 2;
      queue.push(i);
    } else if (nms[i] >= lo) {
      edges[i] = 1;
    }
  }

  // BFS hysteresis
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

/**
 * Extract silhouette boundaries from thresholded binary foreground mask.
 */
export function detectSilhouetteBoundaries(
  gray: Float32Array,
  width: number,
  height: number,
  threshold: number
): Uint8Array {
  const len = width * height;
  const fg = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    fg[i] = gray[i] < threshold ? 1 : 0;
  }

  const boundary = new Uint8Array(len);
  for (let y = 1; y < height - 1; y++) {
    const row = y * width;
    for (let x = 1; x < width - 1; x++) {
      const idx = row + x;
      if (fg[idx] === 0) continue;
      if (
        fg[idx - 1] === 0 ||
        fg[idx + 1] === 0 ||
        fg[idx - width] === 0 ||
        fg[idx + width] === 0
      ) {
        boundary[idx] = 1;
      }
    }
  }
  return boundary;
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

        // Prefer 4-connected cardinal steps slightly and continuing along previous direction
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

    return { points, closed };
  };

  // Pass 1: start from endpoints (degree === 1) for clean open strokes
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      if (edgeMap[idx] === 1 && visited[idx] === 0 && countNeighbors(x, y) === 1) {
        paths.push(traceFrom(x, y));
      }
    }
  }

  // Pass 2: trace remaining loops & junctions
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

function perpendicularDistance(
  p: Point2D,
  a: Point2D,
  b: Point2D
): number {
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
      points: simplifyRDP(path.points, epsilon),
      closed: false,
    };
  }

  // For closed loops, split at the farthest point from index 0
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
    return { points: path.points.slice(0, 3), closed: true };
  }
  return { points: merged, closed: true };
}

/**
 * Chaikin corner-cutting smoothing for clean vector curves while keeping endpoints anchored.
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

  return { points: pts, closed: path.closed };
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
 * Full end-to-end polyline extraction from RGBA ImageData into normalized [0..1] PolylineSet.
 */
export function extractPolylinesFromImage(
  image: ImageBufferInput,
  settings: OutlineSettings
): PolylineSet {
  const { width, height, data } = image;
  const rawGray = rgbaToGrayscale(data, width, height, settings.invert);
  const blurred = gaussianBlur(rawGray, width, height, settings.blurRadius);

  let edgeMap: Uint8Array;
  if (settings.mode === "edge") {
    edgeMap = detectCannyEdges(
      blurred,
      width,
      height,
      settings.lowThreshold,
      settings.highThreshold
    );
  } else if (settings.mode === "silhouette") {
    const threshold = settings.autoThreshold
      ? computeOtsuThreshold(blurred)
      : settings.silhouetteThreshold;
    edgeMap = detectSilhouetteBoundaries(blurred, width, height, threshold);
  } else {
    // hybrid: silhouette boundaries + strong internal detail edges
    const threshold = settings.autoThreshold
      ? computeOtsuThreshold(blurred)
      : settings.silhouetteThreshold;
    const silMap = detectSilhouetteBoundaries(
      blurred,
      width,
      height,
      threshold
    );
    const cannyMap = detectCannyEdges(
      blurred,
      width,
      height,
      settings.lowThreshold * 1.15,
      settings.highThreshold * 1.15
    );
    edgeMap = new Uint8Array(width * height);
    for (let i = 0; i < edgeMap.length; i++) {
      edgeMap[i] = silMap[i] || cannyMap[i] ? 1 : 0;
    }
  }

  const rawPaths = traceEdgePolylines(edgeMap, width, height);
  const minLen = Math.max(2, settings.minPathLength);
  const normW = Math.max(1, width - 1);
  const normH = Math.max(1, height - 1);

  const normalizedPaths: PolylinePath[] = [];
  let totalVertices = 0;

  for (const rawPath of rawPaths) {
    if (rawPath.points.length < 2) continue;
    if (pathPixelLength(rawPath) < minLen) continue;

    let processed = simplifyPath(rawPath, settings.simplification);
    if (settings.smoothing > 0) {
      processed = smoothChaikin(processed, settings.smoothing);
    }
    if (processed.points.length < 2) continue;

    const normPoints = processed.points.map((pt) => ({
      x: pt.x / normW,
      y: pt.y / normH,
    }));
    totalVertices += normPoints.length;
    normalizedPaths.push({
      points: normPoints,
      closed: processed.closed,
    });
  }

  return {
    paths: normalizedPaths,
    sourceWidth: width,
    sourceHeight: height,
    aspectRatio: width / Math.max(1, height),
    totalVertices,
    pathCount: normalizedPaths.length,
  };
}
