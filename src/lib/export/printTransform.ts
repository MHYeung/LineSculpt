import * as THREE from "three";
import type { BuiltPart } from "@/lib/geometry/meshBuilder";
import type { BaseSettings } from "@/types/studio";

export interface SlicerPart {
  key: BuiltPart["key"];
  label: string;
  geometry: THREE.BufferGeometry;
}

/**
 * Transform Three.js Y-up geometry (x, y, z) to 3D slicer Z-up (x, -z, y)
 * (det = +1, preserves outward winding), shifting Z so minZ = 0.
 * Optionally lays upright slotted-separate assemblies flat beside their stand.
 */
export function preparePartsForSlicer(
  parts: BuiltPart[],
  baseSettings: BaseSettings,
  layFlatForPrinting: boolean
): SlicerPart[] {
  const shouldLayFlat =
    layFlatForPrinting &&
    baseSettings.baseType === "standing-base" &&
    baseSettings.standingAttachment === "slotted-separate";

  if (!shouldLayFlat) {
    // Rigid rotation: (x, y, z) -> (x, -z, y)
    const cloned = parts.map((p) => {
      const g = p.geometry.clone();
      const pos = g.getAttribute("position");
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const y = pos.getY(i);
        const z = pos.getZ(i);
        pos.setXYZ(i, x, -z, y);
      }
      pos.needsUpdate = true;
      g.computeVertexNormals();
      g.computeBoundingBox();
      return { key: p.key, label: p.label, geometry: g };
    });

    // Align assembly bottom to Z = 0
    let globalMinZ = Infinity;
    for (const p of cloned) {
      if (p.geometry.boundingBox) {
        globalMinZ = Math.min(globalMinZ, p.geometry.boundingBox.min.z);
      }
    }
    if (Number.isFinite(globalMinZ) && Math.abs(globalMinZ) > 1e-4) {
      for (const p of cloned) {
        p.geometry.translate(0, 0, -globalMinZ);
        p.geometry.computeBoundingBox();
      }
    }
    return cloned;
  }

  // Lay-flat mode for slotted-separate standing assembly:
  // - Base stand (+ embossed nametag atop pedestal) uses (x, -z, y) and sits at front/bottom of bed
  // - Upright art/frame keeps (x, y, z) -> already lying flat with Z = thickness!
  const upperBox = new THREE.Box3();
  const upperParts: SlicerPart[] = [];
  const baseParts: SlicerPart[] = [];

  for (const p of parts) {
    const g = p.geometry.clone();
    if (p.key === "base" || p.key === "nametag") {
      const pos = g.getAttribute("position");
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const y = pos.getY(i);
        const z = pos.getZ(i);
        pos.setXYZ(i, x, -z, y);
      }
      pos.needsUpdate = true;
      g.computeVertexNormals();
      g.computeBoundingBox();
      baseParts.push({ key: p.key, label: p.label, geometry: g });
    } else {
      g.computeBoundingBox();
      if (g.boundingBox) {
        upperBox.union(g.boundingBox);
      }
      upperParts.push({ key: p.key, label: p.label, geometry: g });
    }
  }

  // Align base+nametag assembly bottom (minZ of pedestal) to Z = 0 together
  let baseMinZ = Infinity;
  for (const b of baseParts) {
    if (b.geometry.boundingBox) {
      baseMinZ = Math.min(baseMinZ, b.geometry.boundingBox.min.z);
    }
  }
  if (Number.isFinite(baseMinZ) && Math.abs(baseMinZ) > 1e-4) {
    for (const b of baseParts) {
      b.geometry.translate(0, 0, -baseMinZ);
      b.geometry.computeBoundingBox();
    }
  }

  // Shift upper assembly so minZ = 0 and centered around Y = +10mm gap above stand
  let baseMaxY = 0;
  let baseMinY = 0;
  for (const b of baseParts) {
    if (b.geometry.boundingBox) {
      baseMaxY = Math.max(baseMaxY, b.geometry.boundingBox.max.y);
      baseMinY = Math.min(baseMinY, b.geometry.boundingBox.min.y);
    }
  }

  if (!upperBox.isEmpty()) {
    const artMinZ = upperBox.min.z;
    const artMinY = upperBox.min.y;
    const artHeight = upperBox.max.y - upperBox.min.y;
    const gap = 14;
    const targetMinY = baseMaxY + gap;

    // Re-center the combined layout around Y = 0 on the print bed
    const totalSpanY = (targetMinY + artHeight) - baseMinY;
    const yCenterShift = -(baseMinY + totalSpanY / 2);

    for (const b of baseParts) {
      b.geometry.translate(0, yCenterShift, 0);
      b.geometry.computeBoundingBox();
    }
    for (const u of upperParts) {
      u.geometry.translate(0, targetMinY - artMinY + yCenterShift, -artMinZ);
      u.geometry.computeBoundingBox();
    }
  }

  return [...upperParts, ...baseParts];
}

export function disposeSlicerParts(parts: SlicerPart[]): void {
  for (const p of parts) {
    p.geometry.dispose();
  }
}
