import * as THREE from "three";
import { zipSync } from "fflate";
import type { BuiltPart } from "@/lib/geometry/meshBuilder";
import type { BaseSettings } from "@/types/studio";
import {
  disposeSlicerParts,
  preparePartsForSlicer,
  type SlicerPart,
} from "@/lib/export/printTransform";

function writeGeometryListToBinaryStl(geometries: THREE.BufferGeometry[]): Uint8Array {
  let totalTriangles = 0;
  for (const geom of geometries) {
    const index = geom.getIndex();
    const pos = geom.getAttribute("position");
    if (!pos) continue;
    totalTriangles += index ? Math.floor(index.count / 3) : Math.floor(pos.count / 3);
  }

  const bufferLength = 84 + totalTriangles * 50;
  const buffer = new ArrayBuffer(bufferLength);
  const view = new DataView(buffer);
  const bytes = new Uint8Array(buffer);

  // 80-byte ASCII header
  const header = "Polyline 3D Print Studio - Binary STL (units: mm)";
  for (let i = 0; i < Math.min(80, header.length); i++) {
    bytes[i] = header.charCodeAt(i);
  }

  // Triangle count (uint32 LE)
  view.setUint32(80, totalTriangles, true);

  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const cb = new THREE.Vector3();
  const ab = new THREE.Vector3();
  let offset = 84;

  const writeTri = (
    p0: THREE.Vector3,
    p1: THREE.Vector3,
    p2: THREE.Vector3
  ) => {
    cb.subVectors(p2, p1);
    ab.subVectors(p0, p1);
    cb.cross(ab).normalize();

    view.setFloat32(offset, cb.x, true);
    view.setFloat32(offset + 4, cb.y, true);
    view.setFloat32(offset + 8, cb.z, true);

    view.setFloat32(offset + 12, p0.x, true);
    view.setFloat32(offset + 16, p0.y, true);
    view.setFloat32(offset + 20, p0.z, true);

    view.setFloat32(offset + 24, p1.x, true);
    view.setFloat32(offset + 28, p1.y, true);
    view.setFloat32(offset + 32, p1.z, true);

    view.setFloat32(offset + 36, p2.x, true);
    view.setFloat32(offset + 40, p2.y, true);
    view.setFloat32(offset + 44, p2.z, true);

    view.setUint16(offset + 48, 0, true);
    offset += 50;
  };

  for (const geom of geometries) {
    const pos = geom.getAttribute("position");
    if (!pos) continue;
    const index = geom.getIndex();

    if (index) {
      const arr = index.array;
      for (let i = 0; i + 2 < arr.length; i += 3) {
        a.fromBufferAttribute(pos, arr[i]);
        b.fromBufferAttribute(pos, arr[i + 1]);
        c.fromBufferAttribute(pos, arr[i + 2]);
        writeTri(a, b, c);
      }
    } else {
      for (let i = 0; i + 2 < pos.count; i += 3) {
        a.fromBufferAttribute(pos, i);
        b.fromBufferAttribute(pos, i + 1);
        c.fromBufferAttribute(pos, i + 2);
        writeTri(a, b, c);
      }
    }
  }

  return bytes;
}

export function exportCombinedStl(
  parts: BuiltPart[],
  baseSettings: BaseSettings,
  layFlatForPrinting = true
): Uint8Array {
  const slicerParts: SlicerPart[] = preparePartsForSlicer(
    parts,
    baseSettings,
    layFlatForPrinting
  );
  try {
    return writeGeometryListToBinaryStl(slicerParts.map((p) => p.geometry));
  } finally {
    disposeSlicerParts(slicerParts);
  }
}

export function exportSplitStlZip(
  parts: BuiltPart[],
  baseSettings: BaseSettings,
  layFlatForPrinting = true
): Uint8Array {
  const slicerParts: SlicerPart[] = preparePartsForSlicer(
    parts,
    baseSettings,
    layFlatForPrinting
  );
  try {
    const files: Record<string, Uint8Array> = {};
    slicerParts.forEach((part, idx) => {
      const slug = part.label.toLowerCase().replace(/[^a-z0-9]+/g, "-");
      const filename = `${String(idx + 1).padStart(2, "0")}-${slug}.stl`;
      files[filename] = writeGeometryListToBinaryStl([part.geometry]);
    });
    return zipSync(files, { level: 6 });
  } finally {
    disposeSlicerParts(slicerParts);
  }
}
