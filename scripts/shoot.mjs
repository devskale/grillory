#!/usr/bin/env node
// shoot.mjs — einen Abschnitt der Seite fotografieren, wie ein Leser ihn sieht. Der Ausschnitt
// kommt aus der gemessenen Element-Position (kein Anker-Sprung, der im Headless-Browser nicht
// zuverlässig landet), Bilder werden vor dem Foto vollständig geladen (sonst fehlen lazy Icons).
//
//   pnpm shoot .waste--home                       → .shots/desktop--waste--home.png (gegen den Build)
//   pnpm shoot #bin-35-pfand --page hausordnung/muellordnung/ --card
//   pnpm shoot .hero --phone --scale 1            → Handy-Breite (390 px)
//   pnpm shoot main --dev                         → gegen den laufenden Editor-Server
// Optionen: --page <pfad> (ohne Basis) · --phone · --scale <f> · --dev · --open (alle Kacheln/Fragen offen) · --out <datei>
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openBrowser } from './lib/browser.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const opt = (name, fallback) => { const i = args.indexOf(name); return i > 0 ? args[i + 1] : fallback; };
const selector = args.find((a, i) => !a.startsWith('--') && !['--page', '--scale', '--out'].includes(args[i - 1]));
if (!selector) { console.error('usage: pnpm shoot <selector> [--page <pfad>] [--phone] [--card] [--scale <f>] [--dev] [--out <datei>]'); process.exit(64); }

const phone = args.includes('--phone');
const origin = args.includes('--dev') ? 'http://localhost:4321/' : 'http://127.0.0.1:4399/grillory/';
const page = opt('--page', '');
const file = opt('--out', join(root, '.shots', `${phone ? 'phone' : 'desktop'}--${selector.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '')}.png`));
mkdirSync(dirname(file), { recursive: true });

const browser = await openBrowser();
try {
  await browser.viewport({ width: phone ? 390 : 1280, mobile: phone });
  await browser.goto(origin + page);
  if (args.includes('--open')) await browser.eval("document.querySelectorAll('details').forEach((d) => { d.open = true; })");
  // --card: not the element itself but the card it sits in (a heading id → its whole card)
  // the selector travels as a JS expression (quoted once) — shot() evaluates it as given
  const target = args.includes('--card') ? `(document.querySelector(${JSON.stringify(selector)})?.closest('.bin, .dont, .do, .tile'))` : selector;
  await browser.shot({ selector: target, file, scale: Number(opt('--scale', phone ? 0.8 : 0.7)) });
  console.log(file);
} finally {
  await browser.close();
}
