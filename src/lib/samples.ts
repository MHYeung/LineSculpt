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
      <path d="M 156 266 L 200 318 L 244 266" fill="none" stroke="#efece2" stroke-width="6" stroke-linejoin="round"/>
    </svg>`,
  },
  {
    id: "person-and-pet",
    name: "Companion & Pet",
    subtitle: "Wide 4:3 person and pet scene",
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 360" width="480" height="360">
      <rect width="480" height="360" fill="#e8ece0"/>
      <!-- Subtle background horizon & tree lines -->
      <path d="M 0 265 Q 140 245 260 265 T 480 260" fill="none" stroke="#cfd5c4" stroke-width="4"/>
      <!-- Person on left -->
      <path d="M 70 340 C 74 260 112 228 145 218 L 145 190 C 126 174 118 148 118 120 C 118 82 142 54 176 54 C 210 54 234 82 234 120 C 234 148 226 174 207 190 L 207 218 C 240 228 274 260 278 340 Z" fill="#2c242b"/>
      <ellipse cx="176" cy="120" rx="36" ry="44" fill="#ebd7c5"/>
      <path d="M 140 112 C 142 74 166 58 184 58 C 206 58 216 78 214 108 C 196 90 166 88 140 112 Z" fill="#2c242b"/>
      <path d="M 158 120 Q 164 116 170 120 M 184 120 Q 190 116 196 120" fill="none" stroke="#2c242b" stroke-width="3" stroke-linecap="round"/>
      <path d="M 166 146 Q 176 153 186 146" fill="none" stroke="#6f4343" stroke-width="3" stroke-linecap="round"/>
      <!-- Seated Dog on right -->
      <path d="M 294 340 L 294 260 C 294 218 318 194 342 184 L 336 148 C 332 132 346 116 364 118 L 372 96 L 386 120 C 402 126 418 134 422 148 C 424 160 412 170 398 172 L 386 174 L 392 222 C 406 238 414 264 410 340 L 382 340 L 380 282 L 346 282 L 342 340 Z" fill="#3a2f2a"/>
      <path d="M 398 296 C 424 290 434 268 426 248" fill="none" stroke="#3a2f2a" stroke-width="11" stroke-linecap="round"/>
      <circle cx="378" cy="142" r="4.5" fill="#f2ede2"/>
      <circle cx="415" cy="148" r="5.5" fill="#181210"/>
      <path d="M 332 204 Q 362 216 392 202" fill="none" stroke="#e8ece0" stroke-width="5" stroke-linecap="round"/>
    </svg>`,
  },
];

export function sampleToDataUrl(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
