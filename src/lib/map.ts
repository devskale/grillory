// The map picture of the Müllordnung (src/assets/map/): which piece of the world it shows.
// Picture and frame are written by `pnpm pdf` (scripts/lib/poster.mjs); base map: basemap.at (CC BY 4.0).
import frame from '../assets/map/sammelstellen.json';

/** Position on the picture in % — undefined if the point lies outside (or too close to the edge). */
export function onMap([lon, lat]: number[]): { x: number; y: number } | undefined {
  const n = 2 ** frame.zoom; // Web Mercator tile coordinates, like the picture
  const tx = ((lon + 180) / 360) * n;
  const ty = ((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * n;
  const x = ((tx - frame.x) / frame.w) * 100;
  const y = ((ty - frame.y) / frame.h) * 100;
  return x > 4 && x < 96 && y > 4 && y < 96 ? { x, y } : undefined;
}
