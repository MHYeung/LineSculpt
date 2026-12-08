import * as THREE from "three";
import type { BuiltModel } from "@/lib/geometry/meshBuilder";
import type { ModelStats, PartKey, PartStats } from "@/types/studio";

/** Standard PLA density: 1.24 g/cm^3, adjusted for typical ~35% effective infill + walls */
const EFFECTIVE_PRINT_DENSITY_G_PER_CM3 = 0.65;

/**
 * Signed volume of a closed triangle mesh in mm^3 using divergence theorem.
 */
export function computeGeometryVolumeMm3(geom: THREE.BufferGeometry): number {
  const pos = geom.getAttribute("position");
  if (!pos || pos.count < 3) return 0;

  const index = geom.getIndex();
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const cross = new THREE.Vector3();
  let volume6 = 0;

  if (index) {
    const arr = index.array;
    for (let i = 0; i < arr.length; i += 3) {
      a.fromBufferAttribute(pos, arr[i]);
      b.fromBufferAttribute(pos, arr[i + 1]);
      c.fromBufferAttribute(pos, arr[i + 2]);
      cross.crossVectors(b, c);
      volume6 += a.dot(cross);
    }
  } else {
    for (let i = 0; i < pos.count; i += 3) {
      a.fromBufferAttribute(pos, i);
      b.fromBufferAttribute(pos, i + 1);
      c.fromBufferAttribute(pos, i + 2);
      cross.crossVectors(b, c);
      volume6 += a.dot(cross);
    }
  }

  return Math.abs(volume6) / 6;
}

export function computeTriangleCount(geom: THREE.BufferGeometry): number {
  const index = geom.getIndex();
  if (index) return Math.floor(index.count / 3);
  const pos = geom.getAttribute("position");
  return pos ? Math.floor(pos.count / 3) : 0;
}

export function computeModelStats(model: BuiltModel): ModelStats {
  const overallBox = new THREE.Box3();
  const parts: Partial<Record<PartKey, PartStats>> = {};
  let totalTriangles = 0;
  let totalVolumeCm3 = 0;

  for (const part of model.parts) {
    part.geometry.computeBoundingBox();
    if (part.geometry.boundingBox) {
      overallBox.union(part.geometry.boundingBox);
    }
    const triCount = computeTriangleCount(part.geometry);
    const volCm3 = computeGeometryVolumeMm3(part.geometry) / 1000;
    const weightG = volCm3 * EFFECTIVE_PRINT_DENSITY_G_PER_CM3;

    totalTriangles += triCount;
    totalVolumeCm3 += volCm3;

    parts[part.key] = {
      key: part.key,
      label: part.label,
      triangleCount: triCount,
      volumeCm3: volCm3,
      weightG,
    };
  }

  const size = new THREE.Vector3();
  if (!overallBox.isEmpty()) {
    overallBox.getSize(size);
  }

  return {
    // Convert Three.js Y-up size to physical print dimensions (X width, Z depth, Y height)
    boundingBoxMm: {
      x: size.x,
      y: size.z,
      z: size.y,
    },
    totalTriangles,
    totalVolumeCm3,
    estimatedWeightG: totalVolumeCm3 * EFFECTIVE_PRINT_DENSITY_G_PER_CM3,
    islandCount: model.islandCount,
    parts,
    warnings: model.warnings,
  };
}
