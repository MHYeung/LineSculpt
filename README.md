# Polyline 3D Print Studio

Convert uploaded images into simplified polyline vector art, extrude them into watertight 3D-printable geometry with a flat backing plate or an upright slotted/fused stand, preview multi-color filament finishes in real time, and export print-ready `.3mf`, `.stl`, and `.svg` files.

## Features

- **Local Image-to-Polyline Extraction**: Runs client-side inside a Web Worker with Gaussian blur, Edge (Canny + hysteresis), Silhouette (Otsu / manual threshold), and Hybrid modes, plus 8-connected edge chaining, Ramer-Douglas-Peucker simplification, and Chaikin corner smoothing.
- **Physical Millimeter Sizing & Extrusion**: Control physical width and height (mm) with optional aspect-ratio lock, polyline stroke width (mm) with thin-wall nozzle warnings, extrusion thickness (mm), and optional border frame.
- **Dual Base / Stand Modes**:
  - **Flat Backing Plate**: Rounded rectangle, sharp rectangle, circular medallion, or contour-fitted silhouette plate.
  - **Upright Standing Base**: Slotted separate pedestal (with configurable fit clearance and optional auto-lay-flat export for support-free printing) or fused one-piece pedestal, with optional structural back connector for floating details.
- **3D Filament Color Rendering**: Real-time Three.js PBR viewport with studio lighting, `220×220 mm` bed reference grid, per-part filament colors (`Matte PLA`, `Standard PLA`, `Silk Metallic`, `Translucent PETG`), camera presets, and PNG render snapshots.
- **Slicer-Ready Exporters**:
  - Multi-color `.3mf` (OPC ZIP with millimeter units and `<basematerials>` part color assignments for Bambu Studio, OrcaSlicer, and PrusaSlicer)
  - Combined binary `.stl` and split per-part STLs (`.zip`)
  - Millimeter-scaled `.svg` vector polylines

## Running Locally

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

### Scripts

- `npm run dev` — Start the Next.js development server
- `npm run build` — Build for production
- `npm run typecheck` — Run TypeScript type checking
- `npm run lint` — Run ESLint
- `npm test` — Run Vitest unit tests
