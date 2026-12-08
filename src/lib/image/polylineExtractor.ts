import { rasterizeFaceSuppressionMask } from "@/lib/image/faceLandmarks";
import { resampleFloatMask } from "@/lib/image/subjectMask";
import type {
  FaceFeatureRegion,
  OutlineSettings,
  Point2D,
  PolylinePath,
  PolylineSet,
  SubjectMaskData,
} from "@/types/studio";

export interface ImageBufferInput {
  width: number;
  height: number;
  data: Uint8ClampedArray;
}

export interface ResolvedExtractionParams {
  blurRadius: number;
  xdogSigma: number;
  highPercentile: number;
  minStrongResponse: number;
  lowRatio: number;
  simplification: number;
  minPathLength: number;
  splineSubdivisions: number;
  cornerAngleDeg: number;
}

/**
 * Map the 2 simplified user sliders (detail 0..100, smoothness 0..100)
 * into tuned computer-vision and spline parameters scaled for the image size.
 */
export function resolveExtractionParams(
  settings: OutlineSettings,
  maxImageDim = 480
): ResolvedExtractionParams {
  const detail = Math.max(0, Math.min(100, settings.detail)) / 100;
  const smooth = Math.max(0, Math.min(100, settings.smoothness)) / 100;
  const resScale = Math.max(0.75, maxImageDim / 480);

  return {
    blurRadius: (0.6 + smooth * 1.4) * Math.sqrt(resScale),
    xdogSigma: (1.2 + smooth * 1.1) * Math.sqrt(resScale),
    highPercentile: 0.94 - detail * 0.2, // 0.94 (minimal) -> 0.74 (detailed)
    minStrongResponse: 24 - detail * 14, // 24 (minimal: bold creases only) -> 10 (detailed)
    lowRatio: 0.54,
    simplification: (0.85 + smooth * 3.0) * resScale,
    minPathLength: Math.round((20 - detail * 13) * resScale),
    splineSubdivisions: smooth < 0.15 ? 1 : smooth < 0.55 ? 3 : 4,
    cornerAngleDeg: 44 + smooth * 20, // 44° (very sharp) -> 64° (softer)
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
  const halfSize = Math.max(1, Math.min(10, Math.ceil(sigma * 2.5)));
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
 * Resample a SubjectMaskData confidence buffer onto target width x height via bilinear interpolation.
 */
export function resampleMask(
  maskData: SubjectMaskData,
  targetWidth: number,
  targetHeight: number
): Float32Array {
  return resampleFloatMask(
    maskData.mask,
    maskData.width,
    maskData.height,
    targetWidth,
    targetHeight
  );
}

/**
 * Remove tiny disconnected foreground islands (< minRatio of largest island area)
 * so faint background bystanders never produce stray silhouette blobs or interior specks.
 */
function filterSmallMaskRegions(
  field: Float32Array,
  width: number,
  height: number,
  threshold: number,
  minRatio = 0.04
): Float32Array {
  const len = width * height;
  const labels = new Int32Array(len);
  const sizes: number[] = [0]; // 1-indexed component sizes
  const queue = new Int32Array(len);
  let nextLabel = 1;
  let maxArea = 0;

  for (let i = 0; i < len; i++) {
    if (field[i] < threshold || labels[i] !== 0) continue;
    const lbl = nextLabel++;
    let head = 0;
    let tail = 0;
    labels[i] = lbl;
    queue[tail++] = i;

    while (head < tail) {
      const idx = queue[head++];
      const x = idx % width;
      const y = (idx - x) / width;

      if (x > 0 && labels[idx - 1] === 0 && field[idx - 1] >= threshold) {
        labels[idx - 1] = lbl;
        queue[tail++] = idx - 1;
      }
      if (x + 1 < width && labels[idx + 1] === 0 && field[idx + 1] >= threshold) {
        labels[idx + 1] = lbl;
        queue[tail++] = idx + 1;
      }
      if (y > 0 && labels[idx - width] === 0 && field[idx - width] >= threshold) {
        labels[idx - width] = lbl;
        queue[tail++] = idx - width;
      }
      if (y + 1 < height && labels[idx + width] === 0 && field[idx + width] >= threshold) {
        labels[idx + width] = lbl;
        queue[tail++] = idx + width;
      }
    }

    sizes.push(tail);
    if (tail > maxArea) maxArea = tail;
  }

  if (nextLabel <= 2 || maxArea === 0) return field;

  const minKeep = Math.max(40, Math.floor(maxArea * minRatio));
  const out = new Float32Array(field);
  for (let i = 0; i < len; i++) {
    const lbl = labels[i];
    if (lbl > 0 && sizes[lbl] < minKeep) {
      out[i] = 0;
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
      pts.pop();
    }
    paths.push({ points: pts, closed, role: "body-contour" });
  }

  return paths;
}

/**
 * Zhang-Suen morphological thinning (skeletonization):
 * collapses multi-pixel dark strokes into crisp 1-pixel single centerlines.
 */
export function thinBinaryImage(
  src: Uint8Array,
  width: number,
  height: number,
  maxIterations = 14
): Uint8Array {
  const img = new Uint8Array(src);
  const toRemove: number[] = [];

  for (let iter = 0; iter < maxIterations; iter++) {
    let changed = false;

    for (let step = 0; step < 2; step++) {
      toRemove.length = 0;

      for (let y = 1; y < height - 1; y++) {
        const row = y * width;
        for (let x = 1; x < width - 1; x++) {
          const idx = row + x;
          if (img[idx] === 0) continue;

          const p2 = img[idx - width];
          const p3 = img[idx - width + 1];
          const p4 = img[idx + 1];
          const p5 = img[idx + width + 1];
          const p6 = img[idx + width];
          const p7 = img[idx + width - 1];
          const p8 = img[idx - 1];
          const p9 = img[idx - width - 1];

          const neighbors = p2 + p3 + p4 + p5 + p6 + p7 + p8 + p9;
          if (neighbors < 2 || neighbors > 6) continue;

          const transitions =
            (p2 === 0 && p3 === 1 ? 1 : 0) +
            (p3 === 0 && p4 === 1 ? 1 : 0) +
            (p4 === 0 && p5 === 1 ? 1 : 0) +
            (p5 === 0 && p6 === 1 ? 1 : 0) +
            (p6 === 0 && p7 === 1 ? 1 : 0) +
            (p7 === 0 && p8 === 1 ? 1 : 0) +
            (p8 === 0 && p9 === 1 ? 1 : 0) +
            (p9 === 0 && p2 === 1 ? 1 : 0);

          if (transitions !== 1) continue;

          if (step === 0) {
            if (p2 * p4 * p6 === 0 && p4 * p6 * p8 === 0) {
              toRemove.push(idx);
            }
          } else {
            if (p2 * p4 * p8 === 0 && p2 * p6 * p8 === 0) {
              toRemove.push(idx);
            }
          }
        }
      }

      if (toRemove.length > 0) {
        changed = true;
        for (let i = 0; i < toRemove.length; i++) {
          img[toRemove[i]] = 0;
        }
      }
    }

    if (!changed) break;
  }

  return img;
}

/**
 * Extended Difference of Gaussians (XDoG) dark-valley/crease detector
 * followed by hysteresis linking and Zhang-Suen centerline thinning.
 * Produces clean 1-pixel single centerlines instead of double-walled Canny loops.
 */
export function detectXDoGCenterlines(
  gray: Float32Array,
  width: number,
  height: number,
  sigma: number,
  highPercentile: number,
  lowRatio: number,
  regionMask?: Uint8Array,
  minStrongResponse = 14
): Uint8Array {
  const gFine = gaussianBlur(gray, width, height, sigma);
  // Wider coarse surround (2.5x) ensures thick vector strokes collapse cleanly into one single centerline
  const gCoarse = gaussianBlur(gray, width, height, Math.min(9, sigma * 2.5));

  const len = width * height;
  const response = new Float32Array(len);
  const activeVals: number[] = [];

  for (let y = 1; y < height - 1; y++) {
    const row = y * width;
    for (let x = 1; x < width - 1; x++) {
      const idx = row + x;
      if (regionMask && regionMask[idx] === 0) continue;

      // Positive where fine luminance is darker than local surround (dark lines, creases, shadow edges)
      const dog = gCoarse[idx] - 0.99 * gFine[idx];
      if (dog > 2.5) {
        response[idx] = dog;
        activeVals.push(dog);
      }
    }
  }

  if (activeVals.length === 0) return new Uint8Array(len);

  activeVals.sort((a, b) => a - b);
  const pIdx = Math.min(
    activeVals.length - 1,
    Math.max(0, Math.floor(activeVals.length * highPercentile))
  );
  const hi = Math.max(minStrongResponse, Math.min(58, activeVals[pIdx]));
  const lo = Math.max(minStrongResponse * 0.45, hi * lowRatio);

  const state = new Uint8Array(len);
  const queue: number[] = [];

  for (let i = 0; i < len; i++) {
    const v = response[i];
    if (v >= hi) {
      state[i] = 2;
      queue.push(i);
    } else if (v >= lo) {
      state[i] = 1;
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
        if (state[nIdx] === 1) {
          state[nIdx] = 2;
          queue.push(nIdx);
        }
      }
    }
  }

  const binary = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    binary[i] = state[i] === 2 ? 1 : 0;
  }

  return thinBinaryImage(binary, width, height, 22);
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
 * Trace 8-connected pixels from a binary 1-pixel edge map into ordered polylines.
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
 * Light pre-simplification de-staircasing (weighted Laplacian) on raw pixel-traced paths
 * so 1-pixel staircase steps don't bias RDP vertices.
 */
function deStaircasePolyline(path: PolylinePath, passes = 2): PolylinePath {
  let pts = path.points;
  const n = pts.length;
  if (passes <= 0 || n < 5) return path;

  for (let p = 0; p < passes; p++) {
    const next: Point2D[] = new Array(n);
    for (let i = 0; i < n; i++) {
      if (!path.closed && (i === 0 || i === n - 1)) {
        next[i] = pts[i];
        continue;
      }
      const prev = pts[(i - 1 + n) % n];
      const cur = pts[i];
      const fwd = pts[(i + 1) % n];
      next[i] = {
        x: 0.25 * prev.x + 0.5 * cur.x + 0.25 * fwd.x,
        y: 0.25 * prev.y + 0.5 * cur.y + 0.25 * fwd.y,
      };
    }
    pts = next;
  }

  return { ...path, points: pts };
}

function turningAngleDeg(prev: Point2D, cur: Point2D, next: Point2D): number {
  const v1x = cur.x - prev.x;
  const v1y = cur.y - prev.y;
  const v2x = next.x - cur.x;
  const v2y = next.y - cur.y;
  const l1 = Math.hypot(v1x, v1y);
  const l2 = Math.hypot(v2x, v2y);
  if (l1 < 1e-6 || l2 < 1e-6) return 0;
  const cos = Math.max(-1, Math.min(1, (v1x * v2x + v1y * v2y) / (l1 * l2)));
  return (Math.acos(cos) * 180) / Math.PI;
}

function evalCentripetalCatmullRomSegment(
  p0: Point2D,
  p1: Point2D,
  p2: Point2D,
  p3: Point2D,
  t: number
): Point2D {
  const alpha = 0.5;
  const distPow = (a: Point2D, b: Point2D) =>
    Math.max(1e-4, Math.pow(Math.hypot(b.x - a.x, b.y - a.y), alpha));

  const t0 = 0;
  const t1 = t0 + distPow(p0, p1);
  const t2 = t1 + distPow(p1, p2);
  const t3 = t2 + distPow(p2, p3);

  const u = t1 + (t2 - t1) * t;

  const lerpPt = (a: Point2D, b: Point2D, ta: number, tb: number): Point2D => {
    const denom = tb - ta;
    if (Math.abs(denom) < 1e-8) return a;
    const w = (u - ta) / denom;
    return { x: a.x + (b.x - a.x) * w, y: a.y + (b.y - a.y) * w };
  };

  const a1 = lerpPt(p0, p1, t0, t1);
  const a2 = lerpPt(p1, p2, t1, t2);
  const a3 = lerpPt(p2, p3, t2, t3);

  const b1 = lerpPt(a1, a2, t0, t2);
  const b2 = lerpPt(a2, a3, t1, t3);

  return lerpPt(b1, b2, t1, t2);
}

function sampleOpenCatmullRom(
  pts: Point2D[],
  subdivisions: number
): Point2D[] {
  const n = pts.length;
  if (n <= 2 || subdivisions <= 1) return pts;

  const out: Point2D[] = [pts[0]];
  for (let i = 0; i < n - 1; i++) {
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p0 =
      i > 0
        ? pts[i - 1]
        : { x: p1.x + (p1.x - p2.x), y: p1.y + (p1.y - p2.y) };
    const p3 =
      i + 2 < n
        ? pts[i + 2]
        : { x: p2.x + (p2.x - p1.x), y: p2.y + (p2.y - p1.y) };

    for (let s = 1; s <= subdivisions; s++) {
      out.push(evalCentripetalCatmullRomSegment(p0, p1, p2, p3, s / subdivisions));
    }
  }
  return out;
}

/**
 * Corner-preserving centripetal Catmull-Rom spline smoothing:
 * keeps sharp turning points (> cornerAngleDeg) crisp while fitting silky smooth
 * curves across organic segments (hair, shoulders, cheeks, smiles).
 */
export function smoothCornerPreservingSpline(
  path: PolylinePath,
  subdivisions = 3,
  cornerAngleDeg = 52
): PolylinePath {
  const pts = path.points;
  const n = pts.length;
  if (subdivisions <= 1 || n < 3) return path;

  if (!path.closed) {
    const splitIndices: number[] = [0];
    for (let i = 1; i < n - 1; i++) {
      if (turningAngleDeg(pts[i - 1], pts[i], pts[i + 1]) >= cornerAngleDeg) {
        splitIndices.push(i);
      }
    }
    splitIndices.push(n - 1);

    const out: Point2D[] = [];
    for (let k = 0; k < splitIndices.length - 1; k++) {
      const chain = pts.slice(splitIndices[k], splitIndices[k + 1] + 1);
      const sampled = sampleOpenCatmullRom(chain, subdivisions);
      if (k > 0) sampled.shift();
      out.push(...sampled);
    }
    return { ...path, points: out };
  }

  // Closed loop: find sharp corners around the ring
  const cornerIndices: number[] = [];
  for (let i = 0; i < n; i++) {
    const prev = pts[(i - 1 + n) % n];
    const cur = pts[i];
    const next = pts[(i + 1) % n];
    if (turningAngleDeg(prev, cur, next) >= cornerAngleDeg) {
      cornerIndices.push(i);
    }
  }

  if (cornerIndices.length === 0) {
    // Fully smooth closed curve
    const out: Point2D[] = [];
    for (let i = 0; i < n; i++) {
      const p0 = pts[(i - 1 + n) % n];
      const p1 = pts[i];
      const p2 = pts[(i + 1) % n];
      const p3 = pts[(i + 2) % n];
      for (let s = 0; s < subdivisions; s++) {
        out.push(evalCentripetalCatmullRomSegment(p0, p1, p2, p3, s / subdivisions));
      }
    }
    return { ...path, points: out };
  }

  // Split closed ring at sharp corners so corners remain crisp
  const out: Point2D[] = [];
  for (let k = 0; k < cornerIndices.length; k++) {
    const startIdx = cornerIndices[k];
    const endIdx = cornerIndices[(k + 1) % cornerIndices.length];
    const chain: Point2D[] = [];
    let cur = startIdx;
    while (true) {
      chain.push(pts[cur]);
      if (cur === endIdx && chain.length > 1) break;
      cur = (cur + 1) % n;
      if (chain.length > n + 1) break;
    }
    const sampled = sampleOpenCatmullRom(chain, subdivisions);
    // Drop last vertex to avoid duplicating the next corner
    sampled.pop();
    out.push(...sampled);
  }
  return { ...path, points: out };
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

function isFaceInsideSubjectMask(
  face: FaceFeatureRegion,
  mask: Float32Array,
  width: number,
  height: number
): boolean {
  const cx = Math.max(0, Math.min(width - 1, Math.round(face.center.x * (width - 1))));
  const cy = Math.max(0, Math.min(height - 1, Math.round(face.center.y * (height - 1))));
  const r = Math.max(2, Math.round(Math.min(width, height) * 0.015));
  let hits = 0;
  let total = 0;
  for (let dy = -r; dy <= r; dy++) {
    const ny = cy + dy;
    if (ny < 0 || ny >= height) continue;
    for (let dx = -r; dx <= r; dx++) {
      const nx = cx + dx;
      if (nx < 0 || nx >= width) continue;
      total++;
      if (mask[ny * width + nx] >= 0.4) hits++;
    }
  }
  return total > 0 && hits / total >= 0.35;
}

/**
 * Full subject-aware & face-aware polyline extraction from RGBA ImageData
 * into normalized [0..1] coordinates.
 */
export function extractPolylinesFromImage(
  image: ImageBufferInput,
  settings: OutlineSettings,
  subjectMask?: SubjectMaskData | null,
  faces?: FaceFeatureRegion[] | null
): PolylineSet {
  const { width, height, data } = image;
  const maxDim = Math.max(width, height);
  const params = resolveExtractionParams(settings, maxDim);
  const rawGray = rgbaToGrayscale(data, width, height, settings.invert);

  const useSubjectIsolation = Boolean(subjectMask && subjectMask.detected);

  let rawPaths: PolylinePath[] = [];
  let activeFaces: FaceFeatureRegion[] = [];

  if (useSubjectIsolation && subjectMask) {
    // 1. Smooth confidence field, drop tiny background specks, and trace unbroken silhouettes via Marching Squares
    const resampled = resampleMask(subjectMask, width, height);
    const maskBlur = Math.max(1.4, (maxDim / 480) * 1.6);
    const smoothedMask = filterSmallMaskRegions(
      gaussianBlur(resampled, width, height, maskBlur),
      width,
      height,
      0.5,
      0.04
    );
    const bodyContours = traceMarchingSquaresContour(
      smoothedMask,
      width,
      height,
      0.5
    );

    // Filter faces to only those inside the active subject mask (excludes background bystanders)
    if (faces && faces.length > 0) {
      activeFaces = faces.filter((f) =>
        isFaceInsideSubjectMask(f, smoothedMask, width, height)
      );
    }

    // 2. Build interior region mask: eroded subject mask MINUS detected face ovals
    const erodeRadius = Math.max(3, Math.round((maxDim / 480) * 3.5));
    const erodedMask = erodeBinaryMask(
      smoothedMask,
      width,
      height,
      0.5,
      erodeRadius
    );
    const faceSuppression = rasterizeFaceSuppressionMask(
      activeFaces,
      width,
      height
    );
    const interiorMask = new Uint8Array(width * height);
    for (let i = 0; i < interiorMask.length; i++) {
      interiorMask[i] = erodedMask[i] === 1 && faceSuppression[i] === 0 ? 1 : 0;
    }

    // 3. Extract sharp 1-pixel XDoG centerlines inside non-face body regions (hair, collars, straps, clothes)
    const detailEdgeMap =
      settings.detail > 6
        ? detectXDoGCenterlines(
            rawGray,
            width,
            height,
            params.xdogSigma,
            params.highPercentile,
            params.lowRatio,
            interiorMask,
            params.minStrongResponse
          )
        : new Uint8Array(width * height);
    const interiorPaths = traceEdgePolylines(detailEdgeMap, width, height);

    rawPaths = [...bodyContours, ...interiorPaths];
  } else {
    // Full image or auto-fallback for logos, landscapes, and objects
    if (faces && faces.length > 0 && settings.subjectMode !== "full") {
      activeFaces = faces;
    }
    const faceSuppression =
      activeFaces.length > 0
        ? rasterizeFaceSuppressionMask(activeFaces, width, height)
        : null;
    const regionMask = faceSuppression
      ? (() => {
          const m = new Uint8Array(width * height);
          for (let i = 0; i < m.length; i++) {
            m[i] = faceSuppression[i] === 0 ? 1 : 0;
          }
          return m;
        })()
      : undefined;

    const edgeMap = detectXDoGCenterlines(
      rawGray,
      width,
      height,
      params.xdogSigma,
      params.highPercentile,
      params.lowRatio,
      regionMask,
      params.minStrongResponse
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
    const minReq =
      rawPath.role === "body-contour" ? Math.max(8, minLen) : minLen;
    if (pathPixelLength(rawPath) < minReq) continue;

    // De-staircase raw pixel chain before RDP, then apply corner-preserving Catmull-Rom smoothing
    const deStaircased = deStaircasePolyline(
      rawPath,
      rawPath.role === "body-contour" ? 3 : 2
    );
    const simplified = simplifyPath(deStaircased, params.simplification);
    const smoothed = smoothCornerPreservingSpline(
      simplified,
      params.splineSubdivisions,
      params.cornerAngleDeg
    );
    if (smoothed.points.length < 2) continue;

    const normPoints = smoothed.points.map((pt) => ({
      x: Math.max(0, Math.min(1, pt.x / normW)),
      y: Math.max(0, Math.min(1, pt.y / normH)),
    }));
    totalVertices += normPoints.length;
    normalizedPaths.push({
      points: normPoints,
      closed: smoothed.closed,
      role: smoothed.role ?? "detail",
    });
  }

  // 4. Emit silky-smooth anatomical face curves from FaceLandmarker
  if (activeFaces.length > 0 && settings.detail >= 12) {
    for (const face of activeFaces) {
      const curveCount = face.curves.length;
      for (let ci = 0; ci < curveCount; ci++) {
        // In Minimal preset (detail < 32), omit the last lower-jaw curve for ultra-clean portraits
        if (settings.detail < 32 && ci === curveCount - 1) continue;
        const curve = face.curves[ci];
        if (curve.points.length < 2) continue;
        const smoothCurve = smoothCornerPreservingSpline(curve, 3, 62);
        const clampedPts = smoothCurve.points.map((pt) => ({
          x: Math.max(0, Math.min(1, pt.x)),
          y: Math.max(0, Math.min(1, pt.y)),
        }));
        totalVertices += clampedPts.length;
        normalizedPaths.push({
          points: clampedPts,
          closed: smoothCurve.closed,
          role: "face-detail",
        });
      }
    }
  }

  return {
    paths: normalizedPaths,
    sourceWidth: width,
    sourceHeight: height,
    aspectRatio: width / Math.max(1, height),
    totalVertices,
    pathCount: normalizedPaths.length,
    subjectDetected: Boolean(subjectMask?.detected),
    subjectLabels: subjectMask?.detected ? subjectMask.labels : [],
    subjectCoverage: subjectMask?.coverage ?? 0,
    bridgeCount: 0,
  };
}
