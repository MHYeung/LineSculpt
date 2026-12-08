import * as THREE from "three";
import { strToU8, zipSync } from "fflate";
import type { BuiltPart } from "@/lib/geometry/meshBuilder";
import type { BaseSettings, ColorSettings, PartKey } from "@/types/studio";
import {
  disposeSlicerParts,
  preparePartsForSlicer,
} from "@/lib/export/printTransform";

function escapeXml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

function normalizeHexColorRgba(hex: string): string {
  const cleaned = hex.trim().replace(/^#/, "");
  if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    return `#${cleaned.toUpperCase()}FF`;
  }
  if (/^[0-9a-fA-F]{8}$/.test(cleaned)) {
    return `#${cleaned.toUpperCase()}`;
  }
  return "#E5E5E5FF";
}

function getColorForPart(key: PartKey, colors: ColorSettings): string {
  switch (key) {
    case "artwork":
      return colors.artworkColor;
    case "frame":
      return colors.frameColor;
    case "base":
      return colors.baseColor;
    case "connector":
      return colors.connectorColor;
  }
}

function geometryToIndexedMesh(geom: THREE.BufferGeometry): {
  vertices: Array<[number, number, number]>;
  triangles: Array<[number, number, number]>;
} {
  const pos = geom.getAttribute("position");
  if (!pos || pos.count < 3) {
    return { vertices: [], triangles: [] };
  }

  const index = geom.getIndex();
  const vertexMap = new Map<string, number>();
  const vertices: Array<[number, number, number]> = [];
  const triangles: Array<[number, number, number]> = [];

  const getVertexIndex = (rawIdx: number): number => {
    const x = Math.round(pos.getX(rawIdx) * 10000) / 10000;
    const y = Math.round(pos.getY(rawIdx) * 10000) / 10000;
    const z = Math.round(pos.getZ(rawIdx) * 10000) / 10000;
    const key = `${x},${y},${z}`;
    const existing = vertexMap.get(key);
    if (existing !== undefined) return existing;
    const idx = vertices.length;
    vertices.push([x, y, z]);
    vertexMap.set(key, idx);
    return idx;
  };

  if (index) {
    const arr = index.array;
    for (let i = 0; i + 2 < arr.length; i += 3) {
      const v1 = getVertexIndex(arr[i]);
      const v2 = getVertexIndex(arr[i + 1]);
      const v3 = getVertexIndex(arr[i + 2]);
      if (v1 !== v2 && v2 !== v3 && v1 !== v3) {
        triangles.push([v1, v2, v3]);
      }
    }
  } else {
    for (let i = 0; i + 2 < pos.count; i += 3) {
      const v1 = getVertexIndex(i);
      const v2 = getVertexIndex(i + 1);
      const v3 = getVertexIndex(i + 2);
      if (v1 !== v2 && v2 !== v3 && v1 !== v3) {
        triangles.push([v1, v2, v3]);
      }
    }
  }

  return { vertices, triangles };
}

/**
 * Generate a multi-part colored .3mf OPC ZIP archive (millimeter units, Z-up).
 * Compatible with Bambu Studio, OrcaSlicer, PrusaSlicer, and Cura.
 */
export function exportThreeMf(params: {
  parts: BuiltPart[];
  baseSettings: BaseSettings;
  colors: ColorSettings;
  layFlatForPrinting?: boolean;
  title?: string;
}): Uint8Array {
  const {
    parts,
    baseSettings,
    colors,
    layFlatForPrinting = true,
    title = "Polyline 3D Art",
  } = params;

  const slicerParts = preparePartsForSlicer(
    parts,
    baseSettings,
    layFlatForPrinting
  );

  try {
    const baseMaterialsXml: string[] = [];
    const objectXmls: string[] = [];
    const buildItemsXml: string[] = [];

    let nextObjectId = 2;
    let validPartIndex = 0;

    for (const part of slicerParts) {
      const { vertices, triangles } = geometryToIndexedMesh(part.geometry);
      if (vertices.length === 0 || triangles.length === 0) continue;

      const matIdx = validPartIndex++;
      const hexRgba = normalizeHexColorRgba(getColorForPart(part.key, colors));
      baseMaterialsXml.push(
        `      <base name="${escapeXml(part.label)}" displaycolor="${hexRgba}" />`
      );

      const objId = nextObjectId++;
      const vertexLines = vertices
        .map(([x, y, z]) => `          <vertex x="${x}" y="${y}" z="${z}" />`)
        .join("\n");
      const triLines = triangles
        .map(
          ([v1, v2, v3]) =>
            `          <triangle v1="${v1}" v2="${v2}" v3="${v3}" pid="1" p1="${matIdx}" />`
        )
        .join("\n");

      objectXmls.push(`    <object id="${objId}" name="${escapeXml(part.label)}" type="model" pid="1" pindex="${matIdx}">
      <mesh>
        <vertices>
${vertexLines}
        </vertices>
        <triangles>
${triLines}
        </triangles>
      </mesh>
    </object>`);

      buildItemsXml.push(`    <item objectid="${objId}" />`);
    }

    const modelXml = `<?xml version="1.0" encoding="UTF-8"?>
<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">
  <metadata name="Title">${escapeXml(title)}</metadata>
  <metadata name="Application">Polyline 3D Print Studio</metadata>
  <resources>
    <basematerials id="1">
${baseMaterialsXml.join("\n")}
    </basematerials>
${objectXmls.join("\n")}
  </resources>
  <build>
${buildItemsXml.join("\n")}
  </build>
</model>
`;

    const contentTypesXml = `<?xml version="1.0" encoding="UTF-8"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml" />
  <Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml" />
</Types>
`;

    const relsXml = `<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2015/02/3dmodel" />
</Relationships>
`;

    return zipSync(
      {
        "[Content_Types].xml": strToU8(contentTypesXml),
        "_rels/.rels": strToU8(relsXml),
        "3D/3dmodel.model": strToU8(modelXml),
      },
      { level: 6 }
    );
  } finally {
    disposeSlicerParts(slicerParts);
  }
}
