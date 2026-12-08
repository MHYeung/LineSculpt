import { extractPolylinesFromImage } from "@/lib/image/polylineExtractor";
import { connectPolylines } from "@/lib/geometry/connectPolylines";
import {
  buildContourPlatePolygons,
  buildUnionedStrokePolygons,
} from "@/lib/geometry/strokePolygons";
import type { MultiPolygon } from "polygon-clipping";
import type {
  FaceFeatureRegion,
  OutlineSettings,
  PolylineSet,
  SubjectMaskData,
} from "@/types/studio";

export type WorkerRequest =
  | {
      type: "extract-polylines";
      requestId: number;
      width: number;
      height: number;
      data: Uint8ClampedArray;
      settings: OutlineSettings;
      subjectMask: SubjectMaskData | null;
      faces: FaceFeatureRegion[];
      applyBridges: boolean;
      widthMm: number;
      heightMm: number;
      strokeWidthMm: number;
    }
  | {
      type: "build-polygons";
      requestId: number;
      polylineSet: PolylineSet;
      widthMm: number;
      heightMm: number;
      strokeWidthMm: number;
      computeContourPlate: boolean;
      plateMarginMm: number;
    };

export type WorkerResponse =
  | {
      type: "polylines-result";
      requestId: number;
      polylineSet: PolylineSet;
    }
  | {
      type: "polygons-result";
      requestId: number;
      artPolygons: MultiPolygon;
      contourPlatePolygons: MultiPolygon | null;
    }
  | {
      type: "error";
      requestId: number;
      message: string;
    };

self.onmessage = (event: MessageEvent<WorkerRequest>) => {
  const msg = event.data;
  try {
    if (msg.type === "extract-polylines") {
      const extracted = extractPolylinesFromImage(
        { width: msg.width, height: msg.height, data: msg.data },
        msg.settings,
        msg.subjectMask,
        msg.faces
      );
      const polylineSet = msg.applyBridges
        ? connectPolylines(
            extracted,
            msg.widthMm,
            msg.heightMm,
            msg.strokeWidthMm,
            msg.faces.map((f) => f.oval)
          )
        : extracted;

      const response: WorkerResponse = {
        type: "polylines-result",
        requestId: msg.requestId,
        polylineSet,
      };
      self.postMessage(response);
      return;
    }

    if (msg.type === "build-polygons") {
      const artPolygons = buildUnionedStrokePolygons(
        msg.polylineSet,
        msg.widthMm,
        msg.heightMm,
        msg.strokeWidthMm
      );
      const contourPlatePolygons = msg.computeContourPlate
        ? buildContourPlatePolygons(
            msg.polylineSet,
            msg.widthMm,
            msg.heightMm,
            msg.strokeWidthMm,
            msg.plateMarginMm
          )
        : null;

      const response: WorkerResponse = {
        type: "polygons-result",
        requestId: msg.requestId,
        artPolygons,
        contourPlatePolygons,
      };
      self.postMessage(response);
    }
  } catch (err) {
    const response: WorkerResponse = {
      type: "error",
      requestId: msg.requestId,
      message: err instanceof Error ? err.message : "Worker processing failed",
    };
    self.postMessage(response);
  }
};
