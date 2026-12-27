// The two sheets of the Müllordnung PDF (docs/pdf/, for the notice board): the page itself in a poster
// layout that uses the whole sheet, and a map with the public collection points. Only for `pnpm pdf` —
// what a visitor prints from the site is styles/print.css, with more room to spare for other browsers.
// Everything on the map comes from the rendered page (tiles → icon, name, distance, route link), so there is
// no second list of places. Base map: basemap.at (CC BY 4.0), fetched only while the PDF is made —
// the website itself still loads nothing from others.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { encode } from 'uqr';

// The map picture is shared with the website (PlacesMap.astro, lib/map.ts): fetched and saved only when
// the frame changes (a bin moved) — otherwise no network is needed.
const MAP = new URL('../../src/assets/map/sammelstellen', import.meta.url);
const MAP_IMAGE = new URL(`${MAP}.webp`);
const MAP_FRAME = new URL(`${MAP}.json`);

const T = { de: { qr: 'Karte am Handy', off: 'nicht auf der Karte' }, ro: { qr: 'Harta pe telefon', off: 'nu este pe hartă' } };
const ZOOM = 17;
const TILE = 64; // mm on paper per map tile
const W = 186; // mm
const H = 172;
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

const POSTER = `
  :root:has(.waste) { font-size: 14.5px; }
  .print-head, .doc-title, .footer-inner .footer-meta { display: none !important; }
  .pdf-head { display: flex; justify-content: space-between; align-items: flex-end; margin-bottom: 5mm; }
  .pdf-head h1 { margin: 0; font-size: 31pt; line-height: 1; }
  .pdf-head p { margin: 0; text-align: right; font-size: 10.5pt; line-height: 1.35; }
  .pdf-head strong { display: block; }
  .doc-main, .waste { margin-top: 0 !important; }
  .waste { position: relative; gap: 4mm; }
  .bin-lines { line-height: 1.38; }
  .waste > .print-qr { position: absolute; top: 4mm; right: 0; width: 58mm; margin: 0; }
  .waste > .print-qr svg { width: 36mm; margin: 0 auto; }
  .waste > .print-qr figcaption { margin-top: 2mm; font-size: 11pt; font-weight: 600; }
  .doc-main > .rules { margin-top: 5mm; }
  .dont-photo img { aspect-ratio: 1.95; }
  .pdf-info { display: grid; grid-template-columns: 2.2fr 1.25fr 0.75fr; gap: 3mm; margin-top: 5mm; }
  .pdf-info div { padding: 2.5mm 3.5mm; border-radius: 2.5mm; background: #eef2f7; font-size: 9.2pt; line-height: 1.4; }
  .pdf-info strong { display: block; color: #2f5d9e; font-size: 11pt; }
  .footer { padding: 4mm 0 0 !important; }
  .footer-contact { display: flex; justify-content: space-between; width: 100%; font-size: 8.8pt; white-space: nowrap; flex-wrap: nowrap; gap: 4mm; }
  .footer-contact a { text-decoration: none; }
  .pdf-note { margin: 2mm 0 0; font-size: 8.5pt; }`;

/** Turns the open Müllordnung page into the first sheet. */
export async function addPosterLayout(browser) {
  await browser.eval(`(async () => {
    const q = (s) => document.querySelector(s);
    document.head.insertAdjacentHTML('beforeend', ${JSON.stringify(`<style>@media print {${POSTER}}</style>`)});
    // Paper is sharper than a screen: always the largest version of each picture
    for (const i of document.images) {
      const best = i.srcset.split(', ').at(-1)?.split(' ')[0];
      if (best) { i.removeAttribute('srcset'); i.src = best; }
    }
    const brand = q('.print-head .brand-name').textContent + ' ' + q('.print-head .brand-sub').textContent;
    q('.doc').insertAdjacentHTML('afterbegin', '<header class="pdf-head"><h1>' + q('h1').textContent + '</h1><p><strong>' + brand + '</strong>' + q('.print-head p').textContent + '</p></header>');
    q('.waste').append(q('.print-qr'));
    // Times and dates: one box each; the line with links only is of no use on paper
    const boxes = q('.doc-body p').innerHTML.split(/<br\\s*\\/?>/).map((l) => l.trim()).filter((l) => l.startsWith('<strong>')).map((l) => '<div>' + l.replace(':</strong>', '</strong>') + '</div>');
    q('.doc-body').outerHTML = '<div class="pdf-info">' + boxes.join('') + '</div>';
    const note = q('.translation-note');
    if (note) q('.footer-inner').insertAdjacentHTML('beforeend', '<p class="pdf-note">' + note.textContent + '</p>');
    await Promise.all([...document.images].map((i) => { i.loading = 'eager'; return i.decode(); }));
    // Photos as JPEG: a PDF stores WebP uncompressed (megabytes)
    for (const i of document.querySelectorAll('.dont-photo > img')) {
      const c = document.createElement('canvas');
      c.width = i.naturalWidth; c.height = i.naturalHeight;
      c.getContext('2d').drawImage(i, 0, 0);
      i.src = c.toDataURL('image/jpeg', 0.88);
      await i.decode();
    }
    return true;
  })()`);
}

/** Appends the map sheet to the open Müllordnung page. */
export async function addMapSheet(browser, lang) {
  const t = T[lang];
  const { title, head, house, bins } = await browser.eval(`({
    title: document.querySelector('.zone--away > h2').textContent.trim(),
    head: document.querySelector('.pdf-head p').innerHTML,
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
  const frame = JSON.stringify({ zoom: ZOOM, x: +(mid[0] - W / 2 / TILE).toFixed(6), y: +(mid[1] - H / 2 / TILE).toFixed(6), w: W / TILE, h: H / TILE });
  const saved = existsSync(MAP_IMAGE) && existsSync(MAP_FRAME) && readFileSync(MAP_FRAME, 'utf8').trim() === frame;
  const images = saved ? [] : await Promise.all(tiles.map(async ([x, y]) => ({ src: await tile(x, y), x: (x - mid[0]) * TILE + W / 2, y: (y - mid[1]) * TILE + H / 2 })));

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
    rows.push(`<li><b class="${on ? '' : 'ms-off'}">${on ? number : '↖'}</b><span class="ms-icons">${icons}</span><span class="ms-text"><strong>${names}</strong>${s.address}${s.note ? ` · ${s.note}` : ''}${on ? '' : ` (${t.off})`}</span><span class="ms-dist">${s.dist}</span></li>`);
  }
  const [hx, hy] = mm(home);
  const houseNumber = house.split(',')[0].split(' ').pop(); // the street name is on the map
  // The QR code: all collection points, with the way to the first shared point (bins for plastic and glass)
  const target = spots.find((s) => s.bins.length > 1) ?? spots[0];

  const html = `<section class="ms">
    <header class="pdf-head"><h1>${title}</h1><p>${head}</p></header>
    <div class="ms-map"><img class="ms-base" alt="">${pins.join('')}<div class="ms-home" style="left:${hx}mm;top:${hy}mm"><em>${houseNumber}</em></div><small>Grundkarte: basemap.at</small></div>
    <div class="ms-foot"><ol>${rows.join('')}</ol><figure>${qr(target.href)}<figcaption>${t.qr}</figcaption></figure></div></section>`;
  const css = `
    .ms { break-before: page; height: 272mm; padding-top: 4mm; box-sizing: border-box; overflow: hidden; font-size: 11pt; color: var(--ink); }
    .ms-foot { display: flex; justify-content: space-between; align-items: center; gap: 10mm; margin-top: 6mm; }
    .ms figure { flex: none; width: 36mm; margin: 0; text-align: center; font-size: 11pt; font-weight: 600; } .ms figure svg { display: block; width: 100%; margin-bottom: 2mm; }
    .ms-map { position: relative; width: ${W}mm; height: ${H}mm; overflow: hidden; border-radius: 3mm; }
    .ms-map .ms-base { width: 100%; height: 100%; display: block; }
    .ms em { font-style: normal; font-weight: 600; }
    .ms b { display: grid; place-items: center; flex: none; width: 7.5mm; height: 7.5mm; border-radius: 50%; background: #2f5d9e; color: #fff; font-size: 11pt; }
    .ms b.ms-off { background: none; color: #2f5d9e; font-size: 15pt; }
    .ms-pin { position: absolute; display: flex; align-items: center; gap: 1mm; transform: translate(-3.75mm, -50%); }
    .ms-pin b { border: 0.5mm solid #fff; box-sizing: content-box; }
    .ms-pin span:not(.app-icon) { display: flex; align-items: center; gap: 1.2mm; padding: 1mm 2.5mm 1mm 1mm; border-radius: 2mm; background: #fff; white-space: nowrap; font-size: 10.5pt; }
    .ms .app-icon { flex: none; width: 8mm !important; height: 8mm !important; }
    .ms .app-icon img { max-width: 100%; height: auto; }
    .ms-home { position: absolute; transform: translate(-50%, -100%); width: 12mm; padding: 5mm 0 1mm; text-align: center; font-size: 13pt; line-height: 1.2; background: var(--accent); color: #fff; white-space: nowrap; clip-path: polygon(50% 0, 100% 5mm, 100% 100%, 0 100%, 0 5mm); }
    .ms-map small { position: absolute; right: 0; bottom: 0; padding: 0.5mm 2mm; background: #ffffffd9; font-size: 7pt; }
    .ms ol { list-style: none; flex: 1; margin: 0; padding: 0; display: grid; gap: 2.5mm; }
    .ms li { display: grid; grid-template-columns: 7.5mm 17mm 1fr auto; align-items: center; column-gap: 3mm; margin: 0; }
    .ms-icons { display: flex; gap: 1mm; } .ms-dist { font-weight: 600; }
    .ms-text { font-size: 10.5pt; line-height: 1.25; } .ms-text strong { display: block; font-size: 11.5pt; }`;
  const picture = await browser.eval(`(async () => {
    document.head.insertAdjacentHTML('beforeend', ${JSON.stringify(`<style>${css}</style>`)});
    document.body.insertAdjacentHTML('beforeend', ${JSON.stringify(html)});
    await Promise.all([...document.querySelectorAll('.ms .app-icon img')].map((i) => { i.loading = 'eager'; return i.decode(); }));
    const saved = ${JSON.stringify(saved ? `data:image/webp;base64,${readFileSync(MAP_IMAGE).toString('base64')}` : '')};
    // Base map in one piece and in quiet colours, so that house and pins stand out
    const canvas = document.createElement('canvas');
    const px = 512 / ${TILE}; // tile pixels per mm
    canvas.width = ${W} * px; canvas.height = ${H} * px;
    const ctx = canvas.getContext('2d');
    ctx.filter = 'saturate(0.3) brightness(1.05)';
    if (saved) {
      const img = new Image(); img.src = saved; await img.decode();
      ctx.filter = 'none';
      ctx.drawImage(img, 0, 0);
    }
    for (const m of ${JSON.stringify(images)}) {
      const img = new Image(); img.src = m.src; await img.decode();
      ctx.drawImage(img, Math.round(m.x * px), Math.round(m.y * px));
    }
    const base = document.querySelector('.ms-base');
    base.src = canvas.toDataURL('image/jpeg', 0.88);
    await base.decode();
    return saved ? '' : canvas.toDataURL('image/webp', 0.9);
  })()`);
  if (picture) {
    mkdirSync(new URL('.', MAP), { recursive: true });
    writeFileSync(MAP_IMAGE, Buffer.from(picture.split(',')[1], 'base64'));
    writeFileSync(MAP_FRAME, `${frame}\n`);
    console.log('✓ src/assets/map/ (new map picture, base map: basemap.at) — run pnpm pdf again so the page has it too');
  }
}
