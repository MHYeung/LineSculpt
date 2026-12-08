import type { HumanMaskData } from "@/types/studio";

let segmenterPromise: Promise<
  import("@mediapipe/tasks-vision").ImageSegmenter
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

async function getSegmenter() {
  if (!segmenterPromise) {
    segmenterPromise = withFilteredTfliteInfo(async () => {
      const { FilesetResolver, ImageSegmenter } = await import(
        "@mediapipe/tasks-vision"
      );
      const vision = await FilesetResolver.forVisionTasks("/mediapipe/wasm");
      return ImageSegmenter.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath: "/mediapipe/selfie_segmenter.tflite",
          delegate: "CPU",
        },
        runningMode: "IMAGE",
        outputConfidenceMasks: true,
        outputCategoryMask: false,
      });
    }).catch((err) => {
      segmenterPromise = null;
      throw err;
    });
  }
  return segmenterPromise;
}

/**
 * Run local MediaPipe SelfieSegmenter on an HTMLCanvasElement.
 * Returns null gracefully if WASM/segmentation is unavailable.
 */
export async function segmentHumanBody(
  canvas: HTMLCanvasElement
): Promise<HumanMaskData | null> {
  if (typeof window === "undefined") return null;

  try {
    const segmenter = await getSegmenter();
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
      // Require meaningful foreground area (2%..95%) and high peak confidence
      const personDetected =
        coverage >= 0.02 && coverage <= 0.95 && maxConf >= 0.68;

      return {
        width,
        height,
        mask,
        personDetected,
        coverage,
      };
    } finally {
      result.close();
    }
  } catch {
    return null;
  }
}
