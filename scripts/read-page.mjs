#!/usr/bin/env node
// read-page.mjs — print what a reader sees on a page (for agents and quick reviews):
// title, meta description, outline (h1–h3), the text of <main>, word count.
//
//   pnpm page /hausordnung/                  → local editor server if it runs, else staging
//   pnpm page /hausordnung/ --source live    → local | staging | live
//   pnpm page / --outline                    → outline only
//   pnpm page / --json                       → machine-readable (title, description, outline, text, words)
//
// Paths are site-relative (without base); the base is added per source.
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
void root;
const base = (process.env.BASE ?? '/grillory').replace(/\/+$/, '');

const args = process.argv.slice(2);
const path = args.find((a) => !a.startsWith('--')) ?? '/';
const source = args.includes('--source') ? args[args.indexOf('--source') + 1] : null;
const outlineOnly = args.includes('--outline');
const jsonOut = args.includes('--json');

const ENTITIES = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', szlig: 'ß',
  auml: 'ä', ouml: 'ö', uuml: 'ü', Auml: 'Ä', Ouml: 'Ö', Uuml: 'Ü', laquo: '«', raquo: '»', hellip: '…',
};
const dec = (s) =>
  s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
    if (e[0] === '#') return String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10));
    return ENTITIES[e] ?? m;
  });

function visibleText(html) {
  return dec(
    html
      .replace(/<(script|style|svg)\b[\s\S]*?<\/\1>/g, ' ')
      .replace(/<li\b[^>]*>/g, '\n– ')
      .replace(/<br\s*\/?>/g, '\n')
      .replace(/<\/(p|li|h[1-6]|div|section|article|ul|ol|aside|header|nav|blockquote|tr)>/g, '\n')
      .replace(/<[^>]+>/g, ' '),
  )
    .replace(/[ \t]+/g, ' ')
    .replace(/\n[ \t]+/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function analyze(html) {
  const main = (html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/) || [null, html])[1];
  const title = dec((html.match(/<title[^>]*>([\s\S]*?)<\/title>/) || [null, ''])[1]).trim();
  const description = dec((html.match(/<meta\s[^>]*name="description"[^>]*content="([^"]*)"/) || [null, ''])[1]).trim();
  const outline = [...main.matchAll(/<h([1-3])\b[^>]*>([\s\S]*?)<\/h\1>/g)].map((m) => ({ level: Number(m[1]), text: visibleText(m[2]) }));
  const text = visibleText(main);
  return { title, description, outline, text, words: text.split(/\s+/).filter(Boolean).length };
}

async function get(url) {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(15000), headers: { 'user-agent': 'grillory-read-page' } });
    if (!res.ok) return null;
    return { url, html: await res.text() };
  } catch {
    return null;
  }
}

async function firstOk(urls) {
  for (const url of urls) {
    const hit = await get(url);
    if (hit) return hit;
  }
  return null;
}

const local = process.env.LOCAL_ORIGIN ?? 'http://localhost:4321';
const SOURCES = {
  // The editor runs on the root base (pnpm dev:cms); `pnpm dev` uses the site base.
  local: () => firstOk([`${local}${path}`, `${local}${base}${path}`]),
  staging: () => get(`https://rokkasa.com/grillory-stage${path}`),
  live: () => get(`https://rokkasa.com${base}${path}`),
};

const sourceName = source ?? (process.env.READ_PAGE_SOURCE ?? 'auto');
const tried = sourceName === 'auto' ? ['local', 'staging'] : [sourceName];
if (sourceName !== 'auto' && !SOURCES[sourceName]) {
  console.error('Unknown --source. Use local | staging | live.');
  process.exit(1);
}

let hit = null;
let used = null;
for (const name of tried) {
  hit = await SOURCES[name]();
  if (hit) {
    used = name;
    break;
  }
}
if (!hit) {
  console.error(`✗ ${path} nicht erreichbar (${tried.join(', ')}). Editor running? pnpm dev:cms`);
  process.exit(1);
}

const page = analyze(hit.html);
if (jsonOut) {
  console.log(JSON.stringify({ source: used, url: hit.url, ...page }, null, 2));
  process.exit(0);
}
console.log(`Quelle:       ${used}  ${hit.url}`);
console.log(`Titel:        ${page.title}`);
console.log(`Beschreibung: ${page.description}`);
console.log('Gliederung:');
for (const h of page.outline) console.log(`${'  '.repeat(h.level)}H${h.level} ${h.text}`);
console.log(`Umfang:       ${page.words} Wörter`);
if (!outlineOnly) {
  console.log('\nText:');
  console.log(page.text);
}
