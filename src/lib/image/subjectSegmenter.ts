import type { FaceFeatureRegion, SubjectMaskData } from "@/types/studio";
import { buildFaceFeatureRegion } from "@/lib/image/faceLandmarks";
import { publicAsset } from "@/lib/publicAsset";
import {
  mergeSubjectMasks,
  type SubjectSegmentationBundle,
} from "@/lib/image/subjectMask";

const ANIMAL_LABELS = new Set([
  "bird",
  "cat",
  "cow",
  "dog",
  "horse",
  "sheep",
]);

let selfieSegmenterPromise: Promise<
  import("@mediapipe/tasks-vision").ImageSegmenter
> | null = null;
let deeplabSegmenterPromise: Promise<
  import("@mediapipe/tasks-vision").ImageSegmenter
> | null = null;
let interactiveSegmenterPromise: Promise<
  import("@mediapipe/tasks-vision").InteractiveSegmenterLegacy
> | null = null;
let faceLandmarkerPromise: Promise<
  import("@mediapipe/tasks-vision").FaceLandmarker
> | null = null;

/**
 * MediaPipe's TFLite Emscripten runtime logs C++ INFO diagnostics to stderr,
 * which Emscripten forwards to `console.error` (triggering Next.js DevTools
 * error badges). Downgrade only known TFLite INFO lines during initialization.
 */
async function withFilteredTfliteInfo<T>(fn: () => Promise<T>): Promise<T> {
  const origError = console.error;
  console.error = (...args: unknown[]) => {
    const first = typeof args[0] === "string" ? args[0] : "";
    if (first.startsWith("INFO: Created TensorFlow Lite")) {
      return;
    }
    origError(...args);
  };
  try {
    return await fn();
  } finally {
    console.error = origError;
  }
}

async function getSelfieSegmenter() {
  if (!selfieSegmenterPromise) {
    selfieSegmenterPromise = withFilteredTfliteInfo(async () => {
      const { FilesetResolver, ImageSegmenter } = await import(
        "@mediapipe/tasks-vision"
      );
      const vision = await FilesetResolver.forVisionTasks(publicAsset("/mediapipe/wasm"));
      return ImageSegmenter.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath: publicAsset("/mediapipe/selfie_segmenter.tflite"),
          delegate: "CPU",
        },
        runningMode: "IMAGE",
        outputConfidenceMasks: true,
        outputCategoryMask: false,
      });
    }).catch((err) => {
      selfieSegmenterPromise = null;
      throw err;
    });
  }
  return selfieSegmenterPromise;
}

async function getDeeplabSegmenter() {
  if (!deeplabSegmenterPromise) {
    deeplabSegmenterPromise = withFilteredTfliteInfo(async () => {
      const { FilesetResolver, ImageSegmenter } = await import(
        "@mediapipe/tasks-vision"
      );
      const vision = await FilesetResolver.forVisionTasks(publicAsset("/mediapipe/wasm"));
      return ImageSegmenter.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath: publicAsset("/mediapipe/deeplab_v3.tflite"),
          delegate: "CPU",
        },
        runningMode: "IMAGE",
        outputConfidenceMasks: true,
        outputCategoryMask: false,
      });
    }).catch((err) => {
      deeplabSegmenterPromise = null;
      throw err;
    });
  }
  return deeplabSegmenterPromise;
}

async function getInteractiveSegmenter() {
  if (!interactiveSegmenterPromise) {
    interactiveSegmenterPromise = withFilteredTfliteInfo(async () => {
      const { FilesetResolver, InteractiveSegmenterLegacy } = await import(
        "@mediapipe/tasks-vision"
      );
      const vision = await FilesetResolver.forVisionTasks(publicAsset("/mediapipe/wasm"));
      return InteractiveSegmenterLegacy.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath: publicAsset("/mediapipe/magic_touch.tflite"),
          delegate: "CPU",
        },
        outputConfidenceMasks: true,
        outputCategoryMask: false,
      });
    }).catch((err) => {
      interactiveSegmenterPromise = null;
      throw err;
    });
  }
  return interactiveSegmenterPromise;
}

async function getFaceLandmarker() {
  if (!faceLandmarkerPromise) {
    faceLandmarkerPromise = withFilteredTfliteInfo(async () => {
      const { FilesetResolver, FaceLandmarker } = await import(
        "@mediapipe/tasks-vision"
      );
      const vision = await FilesetResolver.forVisionTasks(publicAsset("/mediapipe/wasm"));
      return FaceLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath: publicAsset("/mediapipe/face_landmarker.task"),
          delegate: "CPU",
        },
        runningMode: "IMAGE",
        numFaces: 6,
        minFaceDetectionConfidence: 0.45,
        minFacePresenceConfidence: 0.45,
        outputFaceBlendshapes: false,
        outputFacialTransformationMatrixes: false,
      });
    }).catch((err) => {
      faceLandmarkerPromise = null;
      throw err;
    });
  }
  return faceLandmarkerPromise;
}

async function runSelfieHumanSegmentation(
  canvas: HTMLCanvasElement
): Promise<SubjectMaskData | null> {
  try {
    const segmenter = await getSelfieSegmenter();
    const result = segmenter.segment(canvas);

    try {
      const masks = result.confidenceMasks;
      if (!masks || masks.length === 0) return null;

      const labels = segmenter.getLabels?.() ?? [];
      let personMaskIndex = 0;
      let invertMask = false;

      if (masks.length >= 2) {
        const idx = labels.findIndex((l) =>
          /person|selfie|foreground|human/i.test(l)
        );
        personMaskIndex = idx >= 0 ? idx : 1;
      } else if (
        labels.length === 1 &&
        /background/i.test(labels[0] ?? "")
      ) {
        invertMask = true;
      }

      const mpMask = masks[personMaskIndex];
      const raw = mpMask.getAsFloat32Array();
      const width = mpMask.width || canvas.width;
      const height = mpMask.height || canvas.height;
      const len = width * height;
      const mask = new Float32Array(len);

      let activePixels = 0;
      let maxConf = 0;

      for (let i = 0; i < len; i++) {
        const conf = invertMask ? 1 - raw[i] : raw[i];
        const clamped = conf < 0 ? 0 : conf > 1 ? 1 : conf;
        mask[i] = clamped;
        if (clamped >= 0.5) activePixels++;
        if (clamped > maxConf) maxConf = clamped;
      }

      const coverage = activePixels / Math.max(1, len);
      const detected = coverage >= 0.02 && coverage <= 0.95 && maxConf >= 0.68;

      return {
        width,
        height,
        mask,
        detected,
        coverage,
        labels: detected ? ["person"] : [],
      };
    } finally {
      result.close();
    }
  } catch {
    return null;
  }
}

async function runDeeplabSegmentation(canvas: HTMLCanvasElement): Promise<{
  personMask: SubjectMaskData | null;
  petMask: SubjectMaskData | null;
}> {
  try {
    const segmenter = await getDeeplabSegmenter();
    const result = segmenter.segment(canvas);

    try {
      const masks = result.confidenceMasks;
      if (!masks || masks.length === 0) {
        return { personMask: null, petMask: null };
      }

      const labels = segmenter.getLabels?.() ?? [];
      const petCandidates: SubjectMaskData[] = [];
      let personMask: SubjectMaskData | null = null;

      for (let m = 0; m < masks.length; m++) {
        const rawLabel = (labels[m] ?? "").trim().toLowerCase();
        const isPerson = rawLabel === "person";
        const isPet = ANIMAL_LABELS.has(rawLabel);
        if (!isPerson && !isPet) continue;

        const mpMask = masks[m];
        const raw = mpMask.getAsFloat32Array();
        const width = mpMask.width || canvas.width;
        const height = mpMask.height || canvas.height;
        const len = width * height;

        let activePixels = 0;
        let maxConf = 0;
        for (let i = 0; i < len; i++) {
          const v = raw[i];
          if (v >= 0.5) activePixels++;
          if (v > maxConf) maxConf = v;
        }
        const coverage = activePixels / Math.max(1, len);

        if (coverage >= 0.015 && coverage <= 0.95 && maxConf >= 0.55) {
          const copy = new Float32Array(len);
          for (let i = 0; i < len; i++) {
            const v = raw[i];
            copy[i] = v < 0 ? 0 : v > 1 ? 1 : v;
          }
          const subject: SubjectMaskData = {
            width,
            height,
            mask: copy,
            detected: true,
            coverage,
            labels: [rawLabel],
          };
          if (isPerson) {
            personMask = subject;
          } else {
            petCandidates.push(subject);
          }
        }
      }

      return {
        personMask,
        petMask: mergeSubjectMasks(petCandidates),
      };
    } finally {
      result.close();
    }
  } catch {
    return { personMask: null, petMask: null };
  }
}

/**
 * Run local MediaPipe SelfieSegmenter + DeepLab v3 on an HTMLCanvasElement
 * to automatically detect both humans and pets/animals.
 */
export async function segmentSubjects(
  canvas: HTMLCanvasElement
): Promise<SubjectSegmentationBundle> {
  if (typeof window === "undefined") {
    return { humanMask: null, petMask: null, detectedLabels: [], faces: [] };
  }

  const [selfieHuman, deeplab, faces] = await Promise.all([
    runSelfieHumanSegmentation(canvas),
    runDeeplabSegmentation(canvas),
    detectFaceFeatures(canvas),
  ]);

  // Prefer crisp SelfieSegmenter for close/medium humans, falling back to DeepLab person for full-body/distant shots
  const humanMask = selfieHuman?.detected ? selfieHuman : deeplab.personMask;
  const petMask = deeplab.petMask;

  const labelSet = new Set<string>();
  if (humanMask?.detected) {
    for (const l of humanMask.labels) labelSet.add(l);
  }
  if (petMask?.detected) {
    for (const l of petMask.labels) labelSet.add(l);
  }

  return {
    humanMask,
    petMask,
    detectedLabels: Array.from(labelSet),
    faces,
  };
}

/**
 * Run local MediaPipe FaceLandmarker to extract crisp, smooth facial curves
 * (eyebrows, smiling/open eyes, nose, lips, jawline) for up to 6 faces.
 */
export async function detectFaceFeatures(
  canvas: HTMLCanvasElement
): Promise<FaceFeatureRegion[]> {
  if (typeof window === "undefined") return [];
  try {
    const landmarker = await getFaceLandmarker();
    const result = landmarker.detect(canvas);
    const regions: FaceFeatureRegion[] = [];
    for (const lm of result.faceLandmarks ?? []) {
      const region = buildFaceFeatureRegion(lm);
      if (region) regions.push(region);
    }
    return regions;
  } catch {
    return [];
  }
}

/**
 * Segment any subject (pet, person, or object) at normalized coordinates [0..1]
 * using MediaPipe MagicTouch InteractiveSegmenterLegacy.
 */
export async function segmentSubjectAtPoint(
  canvas: HTMLCanvasElement,
  normX: number,
  normY: number
): Promise<SubjectMaskData | null> {
  if (typeof window === "undefined") return null;

  const x = Math.max(0.001, Math.min(0.999, normX));
  const y = Math.max(0.001, Math.min(0.999, normY));

  try {
    const segmenter = await getInteractiveSegmenter();
    const result = segmenter.segment(canvas, { keypoint: { x, y } });

    try {
      const masks = result.confidenceMasks;
      if (!masks || masks.length === 0) return null;

      const idx = masks.length >= 2 ? 1 : 0;
      const mpMask = masks[idx];
      const raw = mpMask.getAsFloat32Array();
      const width = mpMask.width || canvas.width;
      const height = mpMask.height || canvas.height;
      const len = width * height;
      const mask = new Float32Array(len);

      let activePixels = 0;
      let maxConf = 0;

      for (let i = 0; i < len; i++) {
        const v = raw[i];
        const clamped = v < 0 ? 0 : v > 1 ? 1 : v;
        mask[i] = clamped;
        if (clamped >= 0.5) activePixels++;
        if (clamped > maxConf) maxConf = clamped;
      }

      const coverage = activePixels / Math.max(1, len);
      if (coverage < 0.004 || coverage > 0.96 || maxConf < 0.45) {
        return null;
      }

      return {
        width,
        height,
        mask,
        detected: true,
        coverage,
        labels: ["picked"],
      };
    } finally {
      result.close();
    }
  } catch {
    return null;
  }
}
