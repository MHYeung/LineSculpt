export interface SampleArtwork {
  id: string;
  name: string;
  subtitle: string;
  svg: string;
}

export const SAMPLE_ARTWORKS: SampleArtwork[] = [
  {
    id: "mountain-sun",
    name: "Alpine Horizon",
    subtitle: "Geometric peaks & solar rings",
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400" width="400" height="400">
      <rect width="400" height="400" fill="#ffffff"/>
      <circle cx="275" cy="115" r="46" fill="none" stroke="#111111" stroke-width="10"/>
      <circle cx="275" cy="115" r="24" fill="#111111"/>
      <path d="M 30 300 L 135 130 L 210 235 L 265 170 L 370 300 Z" fill="none" stroke="#111111" stroke-width="12" stroke-linejoin="round"/>
      <path d="M 102 184 L 135 208 L 172 186" fill="none" stroke="#111111" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M 45 330 Q 125 305 200 330 T 355 330" fill="none" stroke="#111111" stroke-width="9" stroke-linecap="round"/>
      <path d="M 75 356 Q 145 340 215 356 T 330 356" fill="none" stroke="#111111" stroke-width="7" stroke-linecap="round"/>
    </svg>`,
  },
  {
    id: "botanical-leaf",
    name: "Botanical Crest",
    subtitle: "Organic leaf veins & stem",
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400" width="400" height="400">
      <rect width="400" height="400" fill="#ffffff"/>
      <path d="M 200 50 C 295 85 330 185 280 280 C 250 335 200 350 200 350 C 200 350 150 335 120 280 C 70 185 105 85 200 50 Z" fill="none" stroke="#111111" stroke-width="11" stroke-linejoin="round"/>
      <path d="M 200 72 L 200 368" fill="none" stroke="#111111" stroke-width="10" stroke-linecap="round"/>
      <path d="M 200 140 C 235 128 260 112 278 96" fill="none" stroke="#111111" stroke-width="8" stroke-linecap="round"/>
      <path d="M 200 195 C 245 180 278 160 296 140" fill="none" stroke="#111111" stroke-width="8" stroke-linecap="round"/>
      <path d="M 200 250 C 242 238 272 222 288 205" fill="none" stroke="#111111" stroke-width="8" stroke-linecap="round"/>
      <path d="M 200 140 C 165 128 140 112 122 96" fill="none" stroke="#111111" stroke-width="8" stroke-linecap="round"/>
      <path d="M 200 195 C 155 180 122 160 104 140" fill="none" stroke="#111111" stroke-width="8" stroke-linecap="round"/>
      <path d="M 200 250 C 158 238 128 222 112 205" fill="none" stroke="#111111" stroke-width="8" stroke-linecap="round"/>
    </svg>`,
  },
  {
    id: "origami-cat",
    name: "Geometric Cat",
    subtitle: "Clean silhouette & linework",
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400" width="400" height="400">
      <rect width="400" height="400" fill="#ffffff"/>
      <polygon points="105,70 155,125 245,125 295,70 305,190 275,260 285,345 115,345 125,260 95,190" fill="none" stroke="#111111" stroke-width="11" stroke-linejoin="round"/>
      <polyline points="125,105 142,140 112,155" fill="none" stroke="#111111" stroke-width="7" stroke-linejoin="round"/>
      <polyline points="275,105 258,140 288,155" fill="none" stroke="#111111" stroke-width="7" stroke-linejoin="round"/>
      <circle cx="162" cy="182" r="11" fill="#111111"/>
      <circle cx="238" cy="182" r="11" fill="#111111"/>
      <polygon points="188,208 212,208 200,225" fill="#111111"/>
      <path d="M 162 232 L 90 222 M 162 246 L 86 254" stroke="#111111" stroke-width="7" stroke-linecap="round"/>
      <path d="M 238 232 L 310 222 M 238 246 L 314 254" stroke="#111111" stroke-width="7" stroke-linecap="round"/>
      <path d="M 285 330 C 345 330 355 250 322 228" fill="none" stroke="#111111" stroke-width="10" stroke-linecap="round"/>
    </svg>`,
  },
  {
    id: "compass-rose",
    name: "Compass Emblem",
    subtitle: "Symmetrical medallion art",
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400" width="400" height="400">
      <rect width="400" height="400" fill="#ffffff"/>
      <circle cx="200" cy="200" r="148" fill="none" stroke="#111111" stroke-width="10"/>
      <circle cx="200" cy="200" r="116" fill="none" stroke="#111111" stroke-width="7"/>
      <polygon points="200,45 228,172 355,200 228,228 200,355 172,228 45,200 172,172" fill="none" stroke="#111111" stroke-width="9" stroke-linejoin="round"/>
      <polygon points="200,110 218,182 290,200 218,218 200,290 182,218 110,200 182,182" fill="none" stroke="#111111" stroke-width="6" stroke-linejoin="round"/>
      <circle cx="200" cy="200" r="18" fill="#111111"/>
    </svg>`,
  },
];

export function sampleToDataUrl(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
