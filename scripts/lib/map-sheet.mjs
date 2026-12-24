// The second sheet of the Müllordnung PDF: a map with the public collection points.
// Everything comes from the rendered page (tiles → icon, name, distance, route link), so there is
// no second list of places. Base map: basemap.at (CC BY 4.0), fetched only while the PDF is made —
// the website itself still loads nothing from others.
import { encode } from 'uqr';

const T = { de: { qr: 'Karte am Handy', off: 'nicht auf der Karte' }, ro: { qr: 'Harta pe telefon', off: 'nu este pe hartă' } };
const ZOOM = 17;
const TILE = 64; // mm on paper per map tile
const W = 186; // mm
const H = 164;
const MARGIN = 8; // a point closer to the edge than this is "not on the map"

const n = 2 ** ZOOM;
const project = ([lon, lat]) => [((lon + 180) / 360) * n, ((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * n];

async function tile(x, y) {
  const url = `https://mapsneu.wien.gv.at/basemap/bmaphidpi/normal/google3857/${ZOOM}/${y}/${x}.jpeg`;
  const res = await fetch(url, { signal: AbortSignal.timeout(15000) });
  if (!res.ok) throw new Error(`base map: ${res.status} ${url}`);
  return `data:image/jpeg;base64,${Buffer.from(await res.arrayBuffer()).toString('base64')}`;
}

function qr(url) {
  const { size, data } = encode(url, { ecc: 'M', border: 0 });
  const d = data.flatMap((row, y) => row.map((on, x) => (on ? `M${x} ${y}h1v1h-1z` : ''))).join('');
  return `<svg viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges"><path d="${d}" fill="#000"/></svg>`;
}

/** Appends the map sheet to the open Müllordnung page. */
export async function addMapSheet(browser, lang) {
  const t = T[lang];
  const { title, house, bins } = await browser.eval(`({
    title: document.querySelector('.zone--away > h2').textContent.trim(),
    house: document.querySelector('.print-head p').textContent.trim(),
    bins: [...document.querySelectorAll('.zone--away .bin')].map((b) => {
      const a = b.querySelector('.bin-route');
      return { name: b.querySelector('h3').textContent.trim(), icon: b.querySelector('.app-icon').outerHTML,
        // a collection on a few dates only (Problemstoffe) needs its tip next to the address
        note: b.getAttribute('aria-labelledby').includes('sondermuell') ? b.querySelector('.bin-tip')?.textContent.trim() : '',
        way: a.getAttribute('aria-label').replace(/, [\\d,]+ k?m$/, ''), dist: a.textContent.replace('→', '').trim(), href: a.href };
    }),
  })`);

  // Bins at the same address share one point
  const spots = [];
  let home;
  for (const bin of bins) {
    const [hx, hy, x, y] = bin.href.split('routing=walk,')[1].split(',').map(Number);
    home = [hx, hy];
    const spot = spots.find((s) => s.at[0] === x && s.at[1] === y);
    if (spot) spot.bins.push(bin);
    else spots.push({ at: [x, y], bins: [bin], href: bin.href, dist: bin.dist, address: bin.way, note: bin.note });
  }
  // "Fußweg zu Lorystraße 55": the address is what the titles do not have in common
  const words = spots.map((s) => s.address.split(' '));
  let common = 0;
  while (words.every((w) => w[common] === words[0][common])) common++;
  for (const s of spots) s.address = s.address.split(' ').slice(common).join(' ');

  // Centre: the middle of house and near points (straight-line distance in metres, not kilometres)
  const near = [home, ...spots.filter((s) => !s.dist.includes('km')).map((s) => s.at)].map(project);
  const mid = [0, 1].map((i) => (Math.min(...near.map((p) => p[i])) + Math.max(...near.map((p) => p[i]))) / 2);
  const mm = (at) => project(at).map((v, i) => (v - mid[i]) * TILE + [W, H][i] / 2);

  const x0 = Math.floor(mid[0] - W / 2 / TILE), x1 = Math.floor(mid[0] + W / 2 / TILE);
  const y0 = Math.floor(mid[1] - H / 2 / TILE), y1 = Math.floor(mid[1] + H / 2 / TILE);
  const tiles = [];
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) tiles.push([x, y]);
  const images = (await Promise.all(tiles.map(async ([x, y]) =>
    `<img src="${await tile(x, y)}" alt="" style="left:${(x - mid[0]) * TILE + W / 2}mm;top:${(y - mid[1]) * TILE + H / 2}mm">`))).join('');

  let number = 0;
  const pins = [], rows = [];
  for (const s of spots.sort((a, b) => parseFloat(a.dist) * (a.dist.includes('km') ? 1000 : 1) - parseFloat(b.dist) * (b.dist.includes('km') ? 1000 : 1))) {
    const [x, y] = mm(s.at);
    const on = x > MARGIN && x < W - MARGIN && y > MARGIN && y < H - MARGIN;
    const icons = s.bins.map((b) => b.icon).join('');
    const names = s.bins.map((b) => b.name).join(', ');
    if (on) {
      number++;
      pins.push(`<div class="ms-pin" style="left:${x}mm;top:${y}mm"><b>${number}</b><span>${icons}<em>${names}</em></span></div>`);
    }
    rows.push(`<li><b class="${on ? '' : 'ms-off'}">${on ? number : '↖'}</b><span class="ms-icons">${icons}</span><strong>${names}</strong><span>${s.address}${s.note ? ` · ${s.note}` : ''}${on ? '' : ` (${t.off})`}</span><span class="ms-dist">${s.dist}</span></li>`);
  }
  const [hx, hy] = mm(home);
  const street = house.split(',')[0];
  // The QR code: all collection points, with the way to the first shared point (bins for plastic and glass)
  const target = spots.find((s) => s.bins.length > 1) ?? spots[0];

  const html = `<section class="ms">
    <header><div><h1>${title}</h1><p>${house}</p></div><figure>${qr(target.href)}<figcaption>${t.qr}</figcaption></figure></header>
    <div class="ms-map">${images}${pins.join('')}<div class="ms-home" style="left:${hx}mm;top:${hy}mm"><em>${street}</em></div><small>Grundkarte: basemap.at</small></div>
    <ol>${rows.join('')}</ol></section>`;
  const css = `
    .ms { break-before: page; height: 272mm; overflow: hidden; font-size: 11pt; color: var(--ink); }
    .ms header { display: flex; justify-content: space-between; align-items: flex-end; margin-bottom: 5mm; }
    .ms h1 { margin: 0; } .ms header p { margin: 1mm 0 0; }
    .ms figure { width: 28mm; margin: 0; text-align: center; font-size: 8pt; } .ms figure svg { display: block; width: 100%; margin-bottom: 1mm; }
    .ms-map { position: relative; width: ${W}mm; height: ${H}mm; overflow: hidden; border-radius: 3mm; }
    .ms-map > img { position: absolute; width: ${TILE + 0.1}mm; height: ${TILE + 0.1}mm; max-width: none; border-radius: 0; }
    .ms em { font-style: normal; font-weight: 600; }
    .ms b { display: grid; place-items: center; flex: none; width: 7.5mm; height: 7.5mm; border-radius: 50%; background: #2f5d9e; color: #fff; font-size: 11pt; }
    .ms b.ms-off { background: none; color: #2f5d9e; font-size: 15pt; }
    .ms-pin { position: absolute; display: flex; align-items: center; gap: 1mm; transform: translate(-3.75mm, -50%); }
    .ms-pin b { border: 0.5mm solid #fff; box-sizing: content-box; }
    .ms-pin span:not(.app-icon) { display: flex; align-items: center; gap: 1.2mm; padding: 1mm 2.5mm 1mm 1mm; border-radius: 2mm; background: #fff; white-space: nowrap; font-size: 10.5pt; }
    .ms .app-icon { flex: none; width: 8mm !important; height: 8mm !important; }
    .ms .app-icon img { max-width: 100%; height: auto; }
    .ms-home { position: absolute; transform: translate(-50%, -100%); padding: 6mm 3mm 1.2mm; background: var(--accent); color: #fff; white-space: nowrap; clip-path: polygon(50% 0, 100% 5mm, 100% 100%, 0 100%, 0 5mm); }
    .ms-map small { position: absolute; right: 0; bottom: 0; padding: 0.5mm 2mm; background: #ffffffd9; font-size: 7pt; }
    .ms ol { list-style: none; margin: 5mm 0 0; padding: 0; display: grid; gap: 2mm; }
    .ms li { display: grid; grid-template-columns: 7.5mm 18mm 48mm 1fr auto; align-items: center; column-gap: 3mm; margin: 0; }
    .ms-icons { display: flex; gap: 1mm; } .ms-dist { font-weight: 600; }`;
  await browser.eval(`(async () => {
    document.head.insertAdjacentHTML('beforeend', ${JSON.stringify(`<style>${css}</style>`)});
    document.body.insertAdjacentHTML('beforeend', ${JSON.stringify(html)});
    await Promise.all([...document.querySelectorAll('.ms img')].map((i) => { i.loading = 'eager'; return i.decode().catch(() => { throw new Error('map sheet: image failed'); }); }));
    return true;
  })()`);
}
