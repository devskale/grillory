// Places of the Müllordnung — positions, distances and links to the Stadtplan Wien.
// Pure helpers, shared by WasteGuide.astro and RouteLink.astro.
import { cleanText } from './clean';
import type { IconName } from './icons';

// Stadtplan Wien with all collection points — an external link, so the map loads only after
// a click (same rule as the embedded map in the Markdown body). With the bin's position it
// opens the walking route from the house to the bin, zoomed to fit; else it searches the address.
export const MAP_LAYERS =
  'problemstoffsammelstellen,mistplaetze,altstoffsammelstellen,altpapier,altglas,problemstoffsammelstellen_mobil,biom%C3%BCll,leichtverpackung';
export const HOME = [16.41363, 48.17255]; // Grillgasse 22 (OGD address service)
const MAP = 'https://stadtplan.wien.gv.at/#/';
// A place reads "Lorystraße 55 (gegenüber)" or, for shops, "Eurospar, Grillgasse 19":
// the name before ", " becomes the link label ("Eurospar → 70 m").
export type Place = { address: string; label?: string; to?: number[]; metres?: number };
export const toPlace = (place: string, coords?: string): Place => {
  const text = cleanText(place).replace(/\s*\(.*\)\s*$/, '');
  const comma = text.indexOf(', ');
  const label = comma > 0 ? text.slice(0, comma) : undefined;
  const address = comma > 0 ? text.slice(comma + 2) : text;
  const to = coords ? cleanText(coords).split(',').map(Number) : [];
  if (to.length !== 2 || to.some(Number.isNaN)) return { address, label };
  // Straight-line distance (good enough at this scale: 1° lon ≈ 74 km, 1° lat ≈ 111 km in Vienna)
  const metres = Math.hypot((to[0] - HOME[0]) * 74_000, (to[1] - HOME[1]) * 111_000);
  return { address, label, to, metres };
};
// "70 m" (rounded to 10 m) or "1,9 km"
export const distance = (m: number) =>
  m < 1000 ? `${Math.max(10, Math.round(m / 10) * 10)} m` : `${(m / 1000).toFixed(1).replace('.', ',')} km`;
export const mapLink = ({ address, to, metres }: Place) => {
  if (!to || metres === undefined) {
    return `${MAP}@${HOME.join(',')},16,0,0,standard/map=${MAP_LAYERS}/area=11/themes/address=${encodeURIComponent(address)}`;
  }
  const zoom = metres < 450 ? 17.5 : metres < 1200 ? 16 : 14.5;
  const centre = [(HOME[0] + to[0]) / 2, (HOME[1] + to[1]) / 2].map((n) => n.toFixed(5));
  return `${MAP}@${centre.join(',')},${zoom},0,0,walk_routing/map=${MAP_LAYERS}/area=11/routing=walk,${HOME.join(',')},${to.join(',')}`;
};

// Places shown for a bin: only the nearest one — or all of them with `allPlaces` (Pfand: two shops).
export const shownPlaces = (bin: { data: { home: boolean; places: string[]; coords: string[]; allPlaces: boolean } }) => {
  if (bin.data.home) return [];
  const sorted = bin.data.places
    .map((p, i) => toPlace(p, bin.data.coords[i]))
    .sort((x, y) => (x.metres ?? Infinity) - (y.metres ?? Infinity));
  return bin.data.allPlaces ? sorted : sorted.slice(0, 1);
};

// A reject reads "Papier → Papiertonnen": the target after the arrow gets the pictogram of
// its bin, so the way is clear without reading. The icon sits outside the editable text.
export const TARGETS: [RegExp, IconName][] = [
  [/pfand/i, 'alu'],
  [/papier/i, 'papier'],
  [/gelbe/i, 'plastik'],
  [/glas|container/i, 'altglas'],
  [/bio/i, 'bio'],
  [/problem/i, 'sondermuell'],
  [/mistplatz|sperrm/i, 'sperrmuell'],
  [/restm/i, 'restmuell'],
];
export const targetIcon = (reject: string): IconName | undefined => {
  const target = cleanText(reject).split('→')[1];
  return target ? TARGETS.find(([re]) => re.test(target))?.[1] : undefined;
};


