import type {
  FaceFeatureRegion,
  SubjectMaskData,
  SubjectMode,
} from "@/types/studio";

export interface SubjectSegmentationBundle {
  humanMask: SubjectMaskData | null;
  petMask: SubjectMaskData | null;
  detectedLabels: string[];
  faces?: FaceFeatureRegion[];
}

export function resampleFloatMask(
  src: Float32Array,
  sw: number,
  sh: number,
  targetWidth: number,
  targetHeight: number
): Float32Array {
  if (sw === targetWidth && sh === targetHeight) {
    return new Float32Array(src);
  }
  const out = new Float32Array(targetWidth * targetHeight);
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

export function mergeSubjectMasks(
  masks: SubjectMaskData[]
): SubjectMaskData | null {
  const valid = masks.filter((m) => m.detected && m.mask.length > 0);
  if (valid.length === 0) return null;

  if (valid.length === 1) {
    return valid[0];
  }

  let targetW = valid[0].width;
  let targetH = valid[0].height;
  for (const m of valid) {
    if (m.width * m.height > targetW * targetH) {
      targetW = m.width;
      targetH = m.height;
    }
  }

  const len = targetW * targetH;
  const merged = new Float32Array(len);
  const labelSet = new Set<string>();

  for (const m of valid) {
    const resampled = resampleFloatMask(
      m.mask,
      m.width,
      m.height,
      targetW,
      targetH
    );
    for (let i = 0; i < len; i++) {
      if (resampled[i] > merged[i]) merged[i] = resampled[i];
    }
    for (const l of m.labels) labelSet.add(l);
  }

  let active = 0;
  for (let i = 0; i < len; i++) {
    if (merged[i] >= 0.5) active++;
  }
  const coverage = active / Math.max(1, len);

  return {
    width: targetW,
    height: targetH,
    mask: merged,
    detected: coverage >= 0.01 && coverage <= 0.96,
    coverage,
    labels: Array.from(labelSet),
  };
}

/**
 * Compose the active subject mask from automatic human/pet detections
 * and any user click-picked masks according to the active SubjectMode.
 */
export function composeActiveSubjectMask(
  bundle: SubjectSegmentationBundle | null,
  mode: SubjectMode,
  userPicks: SubjectMaskData[] = []
): SubjectMaskData | null {
  const active: SubjectMaskData[] = [];

  if (mode === "subjects") {
    if (bundle?.humanMask?.detected) active.push(bundle.humanMask);
    if (bundle?.petMask?.detected) active.push(bundle.petMask);
  } else if (mode === "human") {
    if (bundle?.humanMask?.detected) active.push(bundle.humanMask);
  }

  for (const pick of userPicks) {
    if (pick.detected) active.push(pick);
  }

  return mergeSubjectMasks(active);
}
