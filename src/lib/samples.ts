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
    id: "human-portrait",
    name: "Portrait Figure",
    subtitle: "Human silhouette & portrait lines",
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400" width="400" height="400">
      <defs>
        <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#e9ece4"/>
          <stop offset="100%" stop-color="#dfe4d7"/>
        </linearGradient>
      </defs>
      <rect width="400" height="400" fill="url(#bg)"/>
      <path d="M 65 390 C 68 308 112 276 160 264 L 160 232 C 138 214 128 182 128 148 C 128 96 158 62 200 62 C 242 62 272 96 272 148 C 272 182 262 214 240 232 L 240 264 C 288 276 332 308 335 390 Z" fill="#2b2229"/>
      <ellipse cx="200" cy="148" rx="46" ry="58" fill="#ebd7c5"/>
      <path d="M 152 138 C 152 92 178 72 204 72 C 234 72 252 95 250 132 C 232 108 188 104 152 138 Z" fill="#2b2229"/>
      <path d="M 176 146 Q 184 140 192 146" fill="none" stroke="#2b2229" stroke-width="4" stroke-linecap="round"/>
      <path d="M 208 146 Q 216 140 224 146" fill="none" stroke="#2b2229" stroke-width="4" stroke-linecap="round"/>
      <path d="M 200 148 L 198 168 L 205 170" fill="none" stroke="#7d5c4f" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M 186 186 Q 200 194 214 186" fill="none" stroke="#6f4343" stroke-width="4" stroke-linecap="round"/>
      <path d="M 156 266 L 200 318 L 244 266" fill="none" stroke="#edf1e2" stroke-width="6" stroke-linejoin="round"/>
    </svg>`,
  },
];

export function sampleToDataUrl(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
