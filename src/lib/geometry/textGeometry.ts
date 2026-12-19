import * as THREE from "three";
import {
  parse as parseOpentypeFont,
  type Font as OpenTypeFont,
  type PathCommand,
} from "opentype.js";
import polygonClipping, {
  type MultiPolygon,
  type Pair,
  type Ring,
} from "polygon-clipping";
import { publicAsset } from "@/lib/publicAsset";

let fontPromise: Promise<OpenTypeFont | null> | null = null;

export function parseNameTagFontBuffer(buffer: ArrayBuffer): OpenTypeFont {
  return parseOpentypeFont(buffer);
}

/**
 * Lazy-load and cache self-hosted Inter-Bold.ttf from /fonts/Inter-Bold.ttf.
 */
export async function loadNameTagFont(): Promise<OpenTypeFont | null> {
  if (typeof window === "undefined") return null;
  if (!fontPromise) {
    fontPromise = fetch(publicAsset("/fonts/Inter-Bold.ttf"))
      .then((res) => {
        if (!res.ok) throw new Error("Failed to load font");
        return res.arrayBuffer();
      })
      .then((buf) => parseOpentypeFont(buf))
      .catch(() => {
        fontPromise = null;
        return null;
      });
  }
  return fontPromise;
}

const QUANT = 10000;
function q(v: number): number {
  return Math.round(v * QUANT) / QUANT;
}

function ringSignedArea(ring: Ring): number {
  let area = 0;
  for (let i = 0; i < ring.length - 1; i++) {
    const [x0, y0] = ring[i];
    const [x1, y1] = ring[i + 1];
    area += x0 * y1 - x1 * y0;
  }
  return area * 0.5;
}

function sampleQuad(
  x0: number,
  y0: number,
  cx: number,
  cy: number,
  x1: number,
  y1: number,
  steps = 6
): Pair[] {
  const pts: Pair[] = [];
  for (let s = 1; s <= steps; s++) {
    const t = s / steps;
    const mt = 1 - t;
    const x = mt * mt * x0 + 2 * mt * t * cx + t * t * x1;
    const y = mt * mt * y0 + 2 * mt * t * cy + t * t * y1;
    pts.push([q(x), q(y)]);
  }
  return pts;
}

function sampleCubic(
  x0: number,
  y0: number,
  c1x: number,
  c1y: number,
  c2x: number,
  c2y: number,
  x1: number,
  y1: number,
  steps = 8
): Pair[] {
  const pts: Pair[] = [];
  for (let s = 1; s <= steps; s++) {
    const t = s / steps;
    const mt = 1 - t;
    const x =
      mt * mt * mt * x0 +
      3 * mt * mt * t * c1x +
      3 * mt * t * t * c2x +
      t * t * t * x1;
    const y =
      mt * mt * mt * y0 +
      3 * mt * mt * t * c1y +
      3 * mt * t * t * c2y +
      t * t * t * y1;
    pts.push([q(x), q(y)]);
  }
  return pts;
}

function pathCommandsToRings(commands: PathCommand[]): Ring[] {
  const rings: Ring[] = [];
  let current: Pair[] = [];
  let cx = 0;
  let cy = 0;

  const finishRing = () => {
    if (current.length < 3) {
      current = [];
      return;
    }
    const deduped: Pair[] = [current[0]];
    for (let i = 1; i < current.length; i++) {
      const prev = deduped[deduped.length - 1];
      if (Math.hypot(current[i][0] - prev[0], current[i][1] - prev[1]) > 1e-3) {
        deduped.push(current[i]);
      }
    }
    if (deduped.length >= 3) {
      const first = deduped[0];
      const last = deduped[deduped.length - 1];
      if (Math.hypot(first[0] - last[0], first[1] - last[1]) > 1e-3) {
        deduped.push([first[0], first[1]]);
      } else {
        deduped[deduped.length - 1] = [first[0], first[1]];
      }
      if (Math.abs(ringSignedArea(deduped)) > 0.05) {
        rings.push(deduped);
      }
    }
    current = [];
  };

  for (const cmd of commands) {
    if (cmd.type === "M") {
      finishRing();
      cx = cmd.x;
      cy = -cmd.y; // flip Y-down font coords -> Y-up 2D plane
      current.push([q(cx), q(cy)]);
    } else if (cmd.type === "L") {
      cx = cmd.x;
      cy = -cmd.y;
      current.push([q(cx), q(cy)]);
    } else if (cmd.type === "Q") {
      const nx = cmd.x;
      const ny = -cmd.y;
      const pts = sampleQuad(cx, cy, cmd.x1, -cmd.y1, nx, ny, 6);
      current.push(...pts);
      cx = nx;
      cy = ny;
    } else if (cmd.type === "C") {
      const nx = cmd.x;
      const ny = -cmd.y;
      const pts = sampleCubic(
        cx,
        cy,
        cmd.x1,
        -cmd.y1,
        cmd.x2,
        -cmd.y2,
        nx,
        ny,
        8
      );
      current.push(...pts);
      cx = nx;
      cy = ny;
    } else if (cmd.type === "Z") {
      finishRing();
    }
  }
  finishRing();
  return rings;
}

function ringToThreePath(ring: Ring, clockwise: boolean): THREE.Path {
  const cleaned =
    ring.length > 1 &&
    ring[0][0] === ring[ring.length - 1][0] &&
    ring[0][1] === ring[ring.length - 1][1]
      ? ring.slice(0, -1)
      : ring.slice();

  const area = ringSignedArea([...cleaned, cleaned[0]]);
  const isCW = area < 0;
  const ordered = isCW === clockwise ? cleaned : [...cleaned].reverse();

  const path = new THREE.Path();
  if (ordered.length === 0) return path;
  path.moveTo(ordered[0][0], ordered[0][1]);
  for (let i = 1; i < ordered.length; i++) {
    path.lineTo(ordered[i][0], ordered[i][1]);
  }
  path.closePath();
  return path;
}

/**
 * Build watertight, centered 3D embossed text geometry (in XY plane, Z = 0..depthMm)
 * from an OpenType font and single-line text string.
 */
export function buildEmbossedTextGeometry(
  font: OpenTypeFont,
  text: string,
  maxWidthMm: number,
  targetHeightMm: number,
  depthMm = 1.0
): THREE.BufferGeometry | null {
  const trimmed = text.trim();
  if (!trimmed || maxWidthMm <= 2 || targetHeightMm <= 1) return null;

  const fontSize = 72;
  const glyphs = Array.from(trimmed).map((ch) => font.charToGlyph(ch));
  let cursorX = 0;
  const allGlyphPolys: MultiPolygon[] = [];

  for (let gi = 0; gi < glyphs.length; gi++) {
    const glyph = glyphs[gi];
    const glyphPath = glyph.getPath(cursorX, 0, fontSize);
    const rings = pathCommandsToRings(glyphPath.commands);

    if (rings.length > 0) {
      let glyphMp: MultiPolygon = [[rings[0]]];
      for (let r = 1; r < rings.length; r++) {
        try {
          glyphMp = polygonClipping.xor(glyphMp, [[rings[r]]]);
        } catch {
          glyphMp = [...glyphMp, [rings[r]]];
        }
      }
      if (glyphMp.length > 0) {
        allGlyphPolys.push(glyphMp);
      }
    }

    const advance = ((glyph.advanceWidth ?? font.unitsPerEm * 0.5) / font.unitsPerEm) * fontSize;
    const kerning =
      gi + 1 < glyphs.length
        ? (font.getKerningValue(glyph, glyphs[gi + 1]) / font.unitsPerEm) * fontSize
        : 0;
    // Slight letter-spacing boost (+3%) keeps adjacent 3D printed characters crisp
    cursorX += advance + kerning + fontSize * 0.03;
  }

  if (allGlyphPolys.length === 0) return null;

  let merged: MultiPolygon = allGlyphPolys[0];
  for (let i = 1; i < allGlyphPolys.length; i++) {
    try {
      merged = polygonClipping.union(merged, allGlyphPolys[i]);
    } catch {
      merged = [...merged, ...allGlyphPolys[i]];
    }
  }

  if (merged.length === 0) return null;

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const poly of merged) {
    for (const ring of poly) {
      for (const [x, y] of ring) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  const rawW = Math.max(1e-3, maxX - minX);
  const rawH = Math.max(1e-3, maxY - minY);
  const cx = (minX + maxX) * 0.5;
  const cy = (minY + maxY) * 0.5;

  const scale = Math.min(targetHeightMm / rawH, maxWidthMm / rawW);

  const shapes: THREE.Shape[] = [];
  for (const poly of merged) {
    if (poly.length === 0 || poly[0].length < 3) continue;
    const transformRing = (ring: Ring): Ring =>
      ring.map(([x, y]) => [(x - cx) * scale, (y - cy) * scale]);
    const outer = ringToThreePath(transformRing(poly[0]), false);
    const shape = new THREE.Shape(outer.getPoints());
    for (let h = 1; h < poly.length; h++) {
      if (poly[h].length >= 3) {
        shape.holes.push(ringToThreePath(transformRing(poly[h]), true));
      }
    }
    shapes.push(shape);
  }

  if (shapes.length === 0) return null;

  const geom = new THREE.ExtrudeGeometry(shapes, {
    depth: Math.max(0.3, depthMm),
    bevelEnabled: false,
    curveSegments: 4,
    steps: 1,
  });
  const nonIndexed = geom.index ? geom.toNonIndexed() : geom;
  if (nonIndexed !== geom) geom.dispose();
  nonIndexed.computeVertexNormals();
  return nonIndexed;
}
