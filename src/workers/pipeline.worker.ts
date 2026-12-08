import { extractPolylinesFromImage } from "@/lib/image/polylineExtractor";
import {
  buildContourPlatePolygons,
  buildUnionedStrokePolygons,
} from "@/lib/geometry/strokePolygons";
import type { MultiPolygon } from "polygon-clipping";
import type { OutlineSettings, PolylineSet } from "@/types/studio";

export type WorkerRequest =
  | {
      type: "extract-polylines";
      requestId: number;
      width: number;
      height: number;
      data: Uint8ClampedArray;
      settings: OutlineSettings;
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
      const polylineSet = extractPolylinesFromImage(
        { width: msg.width, height: msg.height, data: msg.data },
        msg.settings
      );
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
