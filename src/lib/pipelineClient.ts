import { extractPolylinesFromImage } from "@/lib/image/polylineExtractor";
import { connectPolylines } from "@/lib/geometry/connectPolylines";
import {
  buildContourPlatePolygons,
  buildUnionedStrokePolygons,
} from "@/lib/geometry/strokePolygons";
import type { WorkerRequest, WorkerResponse } from "@/workers/pipeline.worker";
import type { MultiPolygon } from "polygon-clipping";
import type {
  FaceFeatureRegion,
  OutlineSettings,
  PolylineSet,
  SubjectMaskData,
} from "@/types/studio";

export class PipelineClient {
  private worker: Worker | null = null;
  private nextId = 1;
  private pending = new Map<
    number,
    {
      resolve: (value: WorkerResponse) => void;
      reject: (err: Error) => void;
    }
  >();

  private ensureWorker(): Worker | null {
    if (typeof window === "undefined" || typeof Worker === "undefined") {
      return null;
    }
    if (!this.worker) {
      this.worker = new Worker(
        new URL("../workers/pipeline.worker.ts", import.meta.url),
        { type: "module" }
      );
      this.worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
        const res = event.data;
        const entry = this.pending.get(res.requestId);
        if (!entry) return;
        this.pending.delete(res.requestId);
        if (res.type === "error") {
          entry.reject(new Error(res.message));
        } else {
          entry.resolve(res);
        }
      };
      this.worker.onerror = (err) => {
        for (const [, entry] of this.pending) {
          entry.reject(new Error(err.message || "Worker error"));
        }
        this.pending.clear();
        this.worker?.terminate();
        this.worker = null;
      };
    }
    return this.worker;
  }

  async extractPolylines(params: {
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
  }): Promise<PolylineSet> {
    const worker = this.ensureWorker();
    if (!worker) {
      const extracted = extractPolylinesFromImage(
        { width: params.width, height: params.height, data: params.data },
        params.settings,
        params.subjectMask,
        params.faces
      );
      return params.applyBridges
        ? connectPolylines(
            extracted,
            params.widthMm,
            params.heightMm,
            params.strokeWidthMm,
            params.faces.map((f) => f.oval)
          )
        : extracted;
    }

    const requestId = this.nextId++;
    const copy = new Uint8ClampedArray(params.data);

    const res = await new Promise<WorkerResponse>((resolve, reject) => {
      this.pending.set(requestId, { resolve, reject });
      const req: WorkerRequest = {
        type: "extract-polylines",
        requestId,
        width: params.width,
        height: params.height,
        data: copy,
        settings: params.settings,
        subjectMask: params.subjectMask,
        faces: params.faces,
        applyBridges: params.applyBridges,
        widthMm: params.widthMm,
        heightMm: params.heightMm,
        strokeWidthMm: params.strokeWidthMm,
      };
      worker.postMessage(req, [copy.buffer]);
    });

    if (res.type !== "polylines-result") {
      throw new Error("Unexpected worker response");
    }
    return res.polylineSet;
  }

  async buildStrokePolygons(params: {
    polylineSet: PolylineSet;
    widthMm: number;
    heightMm: number;
    strokeWidthMm: number;
    computeContourPlate: boolean;
    plateMarginMm: number;
  }): Promise<{
    artPolygons: MultiPolygon;
    contourPlatePolygons: MultiPolygon | null;
  }> {
    const worker = this.ensureWorker();
    if (!worker) {
      const artPolygons = buildUnionedStrokePolygons(
        params.polylineSet,
        params.widthMm,
        params.heightMm,
        params.strokeWidthMm
      );
      const contourPlatePolygons = params.computeContourPlate
        ? buildContourPlatePolygons(
            params.polylineSet,
            params.widthMm,
            params.heightMm,
            params.strokeWidthMm,
            params.plateMarginMm
          )
        : null;
      return { artPolygons, contourPlatePolygons };
    }

    const requestId = this.nextId++;
    const res = await new Promise<WorkerResponse>((resolve, reject) => {
      this.pending.set(requestId, { resolve, reject });
      const req: WorkerRequest = {
        type: "build-polygons",
        requestId,
        ...params,
      };
      worker.postMessage(req);
    });

    if (res.type !== "polygons-result") {
      throw new Error("Unexpected worker response");
    }
    return {
      artPolygons: res.artPolygons,
      contourPlatePolygons: res.contourPlatePolygons,
    };
  }

  dispose(): void {
    this.pending.clear();
    this.worker?.terminate();
    this.worker = null;
  }
}
