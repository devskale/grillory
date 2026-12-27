#!/usr/bin/env node
// pnpm pdf — the Müllordnung in German and Romanian in docs/pdf/, for the notice board:
// sheet 1 the rules, sheet 2 the map with the collection points (needs the internet for the base map).
// Builds with the public address, so the QR code leads to the published page.
import { execSync } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openBrowser } from './lib/browser.mjs';
import { addMapSheet, addPosterLayout } from './lib/poster.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const env = { ...process.env, BASE: '/grillory', SITE_URL: 'https://devskale.github.io' };
delete env.CARET_EDIT;
execSync('pnpm -s build', { cwd: root, env, stdio: ['ignore', 'ignore', 'inherit'] });

const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml' };
const server = createServer((req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/^\/grillory/, '').replace(/\/$/, '/index.html');
  try {
    const body = readFileSync(join(root, 'dist', path));
    res.writeHead(200, { 'content-type': TYPES[extname(path)] ?? 'application/octet-stream' }).end(body);
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));

mkdirSync(join(root, 'docs/pdf'), { recursive: true });
const browser = await openBrowser();
try {
  await browser.viewport({ width: 1280, mobile: false });
  for (const [lang, prefix] of [['de', ''], ['ro', 'ro/']]) {
    await browser.goto(`http://127.0.0.1:${server.address().port}/grillory/${prefix}hausordnung/muellordnung/`);
    await addPosterLayout(browser);
    await addMapSheet(browser, lang);
    const file = `docs/pdf/muellordnung-${lang}.pdf`;
    const pdf = await browser.pdf();
    const sheets = (pdf.toString('latin1').match(/\/Type\s*\/Page\b(?!s)/g) ?? []).length;
    if (sheets !== 2) throw new Error(`${file}: ${sheets} sheets, expected 2 — text too long for the poster (scripts/lib/poster.mjs)`);
    writeFileSync(join(root, file), pdf);
    console.log(`✓ ${file}`);
  }
} finally {
  await browser.close();
  server.closeAllConnections();
  server.close();
}
