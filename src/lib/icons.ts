// Icons — two kinds, one component (components/Icon.astro):
//
//  • 3D app icons (`icons`): one raster per bin/waste type in src/assets/icons/<name>.webp
//    (512×512, transparent, normalised). Generated one by one on 2026-12-19 with
//    tu@qwen-image-2-1-turbo — "3D render in the style of a premium app icon … soft studio
//    lighting from the upper left … isolated on a pure white background" — then cut out
//    with macOS Vision (VNGenerateForegroundInstanceMaskRequest). The house bins are boxy
//    and grey, on the owner's word. Each icon has its tile gradient (light → dark).
//    New icon: drop the file in src/assets/icons/, add a key here — a name without a file
//    fails the build, and so does a content `icon:` that is not a key here (zod enum).
//  • Line glyphs (`glyphs`): small UI marks (check, x, pin, house, walk) as inline SVG on a 24×24 grid.
//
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

export const glyphs = {
  check: `<path d="m5 12.5 4.5 4.5L19 7.5"/>`,
  x: `<path d="m6.5 6.5 11 11M17.5 6.5l-11 11"/>`,
  // House — the group "Im Haus" (the bins in our house)
  house: `
    <path d="M3.5 11 12 4l8.5 7"/>
    <path d="M5.5 9.5V20h13V9.5"/>
    <path d="M10 20v-5.5h4V20"/>`,
  // Walking person — kept for the day the groups need it again; currently unused
  walk: `
    <circle cx="13" cy="4.5" r="1.75"/>
    <path d="m9.5 21 2.2-6.2"/>
    <path d="m15.5 21-1.8-4.4-2-2.2.9-5.4"/>
    <path d="M7.5 12.5 9 9.4l3.6-.8 2.4 2.6 3 1"/>`,
  pin: `
    <path d="M12 21.5S5.5 15.7 5.5 10.5a6.5 6.5 0 0 1 13 0c0 5.2-6.5 11-6.5 11z"/>
    <circle cx="12" cy="10.5" r="2.25"/>`,
  external: `
    <path d="M14 4h6v6"/>
    <path d="M20 4l-9 9"/>
    <path d="M19 14v5a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 19V8a1.5 1.5 0 0 1 1.5-1.5H12"/>`,
} as const;

export type GlyphName = keyof typeof glyphs;
