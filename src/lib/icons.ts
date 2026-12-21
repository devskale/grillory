// Icons — two kinds, two components:
//
//  • 3D app icons (`icons`): one raster per bin/waste type in src/assets/icons/<name>.webp
//    (512×512, transparent, normalised). Generated one by one on 2026-12-19 with
//    tu@qwen-image-2-1-turbo — "3D render in the style of a premium app icon … soft studio
//    lighting from the upper left … isolated on a pure white background" — then cut out
//    with macOS Vision (VNGenerateForegroundInstanceMaskRequest). The house bins are boxy
//    and grey, on the owner's word. Each icon has its tile gradient (light → dark).
//    New icon: drop the file in src/assets/icons/, add a key here — a name without a file
//    fails the build, and so does a content `icon:` that is not a key here (zod enum).
// Pure data on purpose — no image imports: content.config.ts imports `iconNames`.

export const icons = {
  // Tile gradients are chosen against the object's colours (a grey bin on a grey tile vanishes).
  restmuell: { tile: ['#f5f6f8', '#dde1e6'] }, // silver-white — the mid-grey house bin needs a light ground
  papier: { tile: ['#f8cfc9', '#e0675a'] }, // red — like the red lid of Vienna's paper bins (Altpapier)
  plastik: { tile: ['#fbd96a', '#e9b31e'] }, // Gelbe Tonne yellow — deep enough for white bottles
  alu: { tile: ['#a3b8d5', '#46618a'] }, // steel blue for the silver cans
  altglas: { tile: ['#9fdcd6', '#3fa9a0'] }, // teal — the dark green bottle and the white jar
  bio: { tile: ['#ead9c3', '#c59a66'] }, // Biotonne brown — red apple, orange carrot
  holz: { tile: ['#dde9d1', '#9dbf8a'] }, // sage — the brown wood needs a cool ground
  sondermuell: { tile: ['#fde6a0', '#f5a623'] }, // warning amber — grey paint can with red paint
  sperrmuell: { tile: ['#e4dcf5', '#a28fd6'] }, // lavender — apart from the red paper tile, fine with the teal armchair
  pfand: { tile: ['#e6f1ea', '#2e6b57'] }, // green with the gold coin — money back, not a bin: no clash with the material bins
} as const;

export type IconName = keyof typeof icons;
export const iconNames = Object.keys(icons) as [IconName, ...IconName[]];

// Line glyphs (`glyphs`) — the four signs of the site, inline SVG on a 24×24 grid, one line family
// (stroke 2, round caps): the house (bin stands in the house), the pin (outside, take it there),
// the check and the cross. Rendered by components/Mark.astro on the small tile.
export const glyphs = {
  house: `
    <path d="m3 10 9-7.5 9 7.5V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
    <path d="M9 21v-7.5h6V21" />`,
  pin: `
    <path d="M20 10c0 5.5-8 12-8 12s-8-6.5-8-12a8 8 0 0 1 16 0Z" />
    <circle cx="12" cy="10" r="3" />`,
  check: `<path d="m5 12.5 4.5 4.5L19 7.5" />`,
  x: `<path d="m6.5 6.5 11 11M17.5 6.5l-11 11" />`,
} as const;
export type GlyphName = keyof typeof glyphs;
