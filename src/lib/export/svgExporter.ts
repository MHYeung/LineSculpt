import type { DimensionSettings, PolylineSet } from "@/types/studio";

export function exportPolylinesToSvg(
  polylineSet: PolylineSet,
  dimensions: DimensionSettings,
  strokeColor = "#111111"
): string {
  const { widthMm, heightMm, strokeWidthMm, includeFrame, frameWidthMm } =
    dimensions;
  const pad = includeFrame ? frameWidthMm : 0;
  const totalW = widthMm + pad * 2;
  const totalH = heightMm + pad * 2;

  const pathElements = polylineSet.paths
    .filter((p) => p.points.length >= 2)
    .map((path) => {
      const pts = path.points
        .map((pt) => {
          const x = (pt.x * widthMm + pad).toFixed(3);
          const y = (pt.y * heightMm + pad).toFixed(3);
          return `${x},${y}`;
        })
        .join(" ");
      const tag = path.closed ? "polygon" : "polyline";
      return `  <${tag} points="${pts}" fill="none" stroke="${strokeColor}" stroke-width="${strokeWidthMm.toFixed(2)}" stroke-linecap="round" stroke-linejoin="round" />`;
    })
    .join("\n");

  const frameEl = includeFrame
    ? `  <rect x="${(frameWidthMm / 2).toFixed(3)}" y="${(frameWidthMm / 2).toFixed(3)}" width="${(widthMm + frameWidthMm).toFixed(3)}" height="${(heightMm + frameWidthMm).toFixed(3)}" rx="2" fill="none" stroke="${strokeColor}" stroke-width="${frameWidthMm.toFixed(2)}" />\n`
    : "";

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${totalW.toFixed(2)}mm" height="${totalH.toFixed(2)}mm" viewBox="0 0 ${totalW.toFixed(2)} ${totalH.toFixed(2)}">
${frameEl}${pathElements}
</svg>
`;
}
