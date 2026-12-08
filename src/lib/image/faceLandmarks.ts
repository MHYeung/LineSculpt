import type { FaceFeatureRegion, Point2D, PolylinePath } from "@/types/studio";

export interface RawLandmark {
  x: number;
  y: number;
}

const FACE_OVAL_INDICES = [
  10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378,
  400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21,
  54, 103, 67, 109,
];

const RIGHT_BROW_UPPER = [70, 63, 105, 66, 107];
const RIGHT_BROW_LOWER = [46, 53, 52, 65, 55];

const LEFT_BROW_UPPER = [336, 296, 334, 293, 300];
const LEFT_BROW_LOWER = [285, 295, 282, 283, 276];

const RIGHT_EYE_UPPER = [33, 246, 161, 160, 159, 158, 157, 173, 133];
const RIGHT_EYE_LOWER = [33, 7, 163, 144, 145, 153, 154, 155, 133];
const RIGHT_EYE_SQUINT = [33, 161, 160, 159, 158, 157, 133];

const LEFT_EYE_UPPER = [362, 398, 384, 385, 386, 387, 388, 466, 263];
const LEFT_EYE_LOWER = [362, 382, 381, 380, 374, 373, 390, 249, 263];
const LEFT_EYE_SQUINT = [362, 384, 385, 386, 387, 388, 263];

const NOSE_TIP_CURVE = [129, 98, 97, 2, 326, 327, 358];

const UPPER_LIP_OUTER = [61, 185, 40, 39, 37, 0, 267, 269, 270, 409, 291];
const LOWER_LIP_OUTER = [61, 146, 91, 181, 84, 17, 314, 405, 321, 375, 291];
const MOUTH_CLOSED_LINE = [61, 191, 80, 81, 13, 311, 310, 415, 291];
const LOWER_LIP_SHADOW = [181, 84, 17, 314, 405];

const LOWER_JAW_CURVE = [172, 136, 150, 149, 176, 148, 152, 377, 400, 378, 379, 365, 397];

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function pt(landmarks: RawLandmark[], idx: number): Point2D {
  const l = landmarks[idx];
  return { x: clamp01(l.x), y: clamp01(l.y) };
}

function dist(a: Point2D, b: Point2D): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function sampleIndices(landmarks: RawLandmark[], indices: number[]): Point2D[] {
  return indices.map((i) => pt(landmarks, i));
}

function avgIndices(
  landmarks: RawLandmark[],
  a: number[],
  b: number[]
): Point2D[] {
  const len = Math.min(a.length, b.length);
  const out: Point2D[] = [];
  for (let i = 0; i < len; i++) {
    const pa = pt(landmarks, a[i]);
    const pb = pt(landmarks, b[i]);
    out.push({ x: (pa.x + pb.x) * 0.5, y: (pa.y + pb.y) * 0.5 });
  }
  return out;
}

/**
 * Build clean, anatomically smooth vector curves and an inner face-oval suppression
 * polygon from 468+ MediaPipe FaceLandmarker normalized landmarks.
 */
export function buildFaceFeatureRegion(
  landmarks: RawLandmark[]
): FaceFeatureRegion | null {
  if (landmarks.length < 468) return null;

  const rawOval = sampleIndices(landmarks, FACE_OVAL_INDICES);
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of rawOval) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }

  const width = maxX - minX;
  const height = maxY - minY;
  // Ignore tiny background faces
  if (width < 0.045 || height < 0.045) return null;

  const center: Point2D = {
    x: (minX + maxX) * 0.5,
    y: (minY + maxY) * 0.5,
  };

  // Shrink forehead edge slightly inward so hairline bangs stay traced by XDoG
  const oval: Point2D[] = rawOval.map((p) => {
    const isForehead = p.y < center.y - height * 0.14;
    const shrink = isForehead ? 0.78 : 0.92;
    return {
      x: center.x + (p.x - center.x) * shrink,
      y: center.y + (p.y - center.y) * shrink,
    };
  });

  const curves: PolylinePath[] = [];

  // 1. Clean single-stroke eyebrows
  curves.push({
    points: avgIndices(landmarks, RIGHT_BROW_UPPER, RIGHT_BROW_LOWER),
    closed: false,
    role: "face-detail",
  });
  curves.push({
    points: avgIndices(landmarks, LEFT_BROW_UPPER, LEFT_BROW_LOWER),
    closed: false,
    role: "face-detail",
  });

  // 2. Eyes (distinguish squinting/closed happy eyes from open eyes via EAR)
  const rightEyeW = Math.max(1e-4, dist(pt(landmarks, 33), pt(landmarks, 133)));
  const rightEyeH = dist(pt(landmarks, 159), pt(landmarks, 145));
  const rightEAR = rightEyeH / rightEyeW;

  if (rightEAR < 0.22) {
    curves.push({
      points: sampleIndices(landmarks, RIGHT_EYE_SQUINT),
      closed: false,
      role: "face-detail",
    });
  } else {
    curves.push({
      points: sampleIndices(landmarks, RIGHT_EYE_UPPER),
      closed: false,
      role: "face-detail",
    });
    curves.push({
      points: sampleIndices(landmarks, RIGHT_EYE_LOWER),
      closed: false,
      role: "face-detail",
    });
  }

  const leftEyeW = Math.max(1e-4, dist(pt(landmarks, 362), pt(landmarks, 263)));
  const leftEyeH = dist(pt(landmarks, 386), pt(landmarks, 374));
  const leftEAR = leftEyeH / leftEyeW;

  if (leftEAR < 0.22) {
    curves.push({
      points: sampleIndices(landmarks, LEFT_EYE_SQUINT),
      closed: false,
      role: "face-detail",
    });
  } else {
    curves.push({
      points: sampleIndices(landmarks, LEFT_EYE_UPPER),
      closed: false,
      role: "face-detail",
    });
    curves.push({
      points: sampleIndices(landmarks, LEFT_EYE_LOWER),
      closed: false,
      role: "face-detail",
    });
  }

  // 3. Minimalist nose tip & nostril wings
  curves.push({
    points: sampleIndices(landmarks, NOSE_TIP_CURVE),
    closed: false,
    role: "face-detail",
  });

  // 4. Mouth / smile (open joyful smile vs closed calm mouth)
  const mouthW = Math.max(1e-4, dist(pt(landmarks, 61), pt(landmarks, 291)));
  const mouthOpenH = dist(pt(landmarks, 13), pt(landmarks, 14));
  const mouthRatio = mouthOpenH / mouthW;

  if (mouthRatio >= 0.11) {
    curves.push({
      points: sampleIndices(landmarks, UPPER_LIP_OUTER),
      closed: false,
      role: "face-detail",
    });
    curves.push({
      points: sampleIndices(landmarks, LOWER_LIP_OUTER),
      closed: false,
      role: "face-detail",
    });
  } else {
    curves.push({
      points: sampleIndices(landmarks, MOUTH_CLOSED_LINE),
      closed: false,
      role: "face-detail",
    });
    curves.push({
      points: sampleIndices(landmarks, LOWER_LIP_SHADOW),
      closed: false,
      role: "face-detail",
    });
  }

  // 5. Clean lower chin & jawline separation from neck
  curves.push({
    points: sampleIndices(landmarks, LOWER_JAW_CURVE),
    closed: false,
    role: "face-detail",
  });

  return {
    oval,
    center,
    width,
    height,
    curves,
  };
}

export function pointInPolygon(pt: Point2D, poly: Point2D[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x;
    const yi = poly[i].y;
    const xj = poly[j].x;
    const yj = poly[j].y;

    const intersect =
      yi > pt.y !== yj > pt.y &&
      pt.x < ((xj - xi) * (pt.y - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

/**
 * Rasterize normalized face ovals into a suppression mask (1 = inside face oval).
 */
export function rasterizeFaceSuppressionMask(
  faces: FaceFeatureRegion[],
  width: number,
  height: number
): Uint8Array {
  const mask = new Uint8Array(width * height);
  if (faces.length === 0) return mask;

  const invW = 1 / Math.max(1, width - 1);
  const invH = 1 / Math.max(1, height - 1);

  for (const face of faces) {
    if (face.oval.length < 3) continue;
    let minX = 1;
    let maxX = 0;
    let minY = 1;
    let maxY = 0;
    for (const p of face.oval) {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
    }

    const x0 = Math.max(0, Math.floor(minX * (width - 1)));
    const x1 = Math.min(width - 1, Math.ceil(maxX * (width - 1)));
    const y0 = Math.max(0, Math.floor(minY * (height - 1)));
    const y1 = Math.min(height - 1, Math.ceil(maxY * (height - 1)));

    for (let y = y0; y <= y1; y++) {
      const ny = y * invH;
      const row = y * width;
      for (let x = x0; x <= x1; x++) {
        if (mask[row + x]) continue;
        if (pointInPolygon({ x: x * invW, y: ny }, face.oval)) {
          mask[row + x] = 1;
        }
      }
    }
  }

  return mask;
}
