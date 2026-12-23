#!/usr/bin/env node
// verify.mjs — die Seite im echten Browser prüfen, nicht hinsehen: jede Seite in allen Breiten der Fixture (320 bis 1280),
// alle Netzwerk-Antworten, JS-Fehler, Überlauf, Bilder — dazu die Layout-Regeln des Design-Systems
// (4-px-Abstände, .media-Ausrichtung, .inline-Zeilen, keine Rahmen, ✗/✓-Grenzen je Tonne).
// Die Fälle stehen in scripts/fixtures/verify.json; dieser Code ist nur die Engine.
//
//   pnpm verify                 → gegen den Build (startet astro preview auf Port 4399, BASE=/grillory)
//   pnpm verify --dev           → gegen den laufenden Editor-Server (http://localhost:4321/, Basis leer)
//   pnpm verify --json          → maschinenlesbar (alles, auch die Bestandswerte)
// Exit 1 bei einem Befund. Braucht nur Node ≥ 22 und Chrome (kein Puppeteer).
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openBrowser, PORT } from './lib/browser.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const cases = JSON.parse(readFileSync(join(root, 'scripts/fixtures/verify.json'), 'utf8'));
const args = new Set(process.argv.slice(2));
const jsonOut = args.has('--json');

const ORIGIN = args.has('--dev') ? 'http://localhost:4321/' : 'http://127.0.0.1:4399/grillory/';
const OUT = join(root, '.verify');
if (!jsonOut) console.log(`verify — ${args.has('--dev') ? 'Editor-Server' : 'Build'} ${ORIGIN}`);

let preview;
if (!args.has('--dev')) {
  preview = spawn('pnpm', ['-s', 'exec', 'astro', 'preview', '--port', '4399', '--host', '127.0.0.1'], { cwd: root, env: { ...process.env, BASE: '/grillory' }, stdio: 'ignore' });
  for (let i = 0; i < 40; i++) { try { if ((await fetch(ORIGIN)).ok) break; } catch {} await new Promise((r) => setTimeout(r, 250)); }
}

// The in-page part: every check returns { ok, value, detail } — the engine only collects.
// The in-page half lives in its own plain file (no template-literal escaping to get wrong).
const PAGE_CHECKS = readFileSync(join(root, 'scripts/lib/page-checks.js'), 'utf8');

// Where each bin stands — from the content, not from this file: `home: true` in src/content/waste/*.md
const HOME = {};
for (const f of readdirSync(join(root, 'src/content/waste')).filter((f) => f.endsWith('.md'))) {
  const fm = readFileSync(join(root, 'src/content/waste', f), 'utf8').split('\n---')[0];
  HOME[f.replace(/\.md$/, '')] = /^home:\s*true\s*$/m.test(fm);
}
const findings = [];
const results = {};
// One short-lived browser per viewport, three at a time (more would only fight for the CPU). Short on
// purpose: a Chrome with a fresh profile quits by itself after about 30 s on macOS (measured 22.12.).
const LANES = 3;
const byViewport = cases.viewports.map(() => ({ lines: [], found: [] }));
const queue = cases.viewports.map((vp, n) => ({ vp, n }));
const runs = Array.from({ length: LANES }, async () => {
  for (let job; (job = queue.shift()); ) {
    const { vp, n } = job;
    const { lines, found } = byViewport[n];
    const browser = await openBrowser(PORT + n);
    try {
      await browser.viewport({ width: vp.width, mobile: vp.width < 700 });
      results[vp.name] = {};
      for (const p of [...cases.pages, ...(args.has('--dev') ? cases.devPages ?? [] : [])]) {
        const from = browser.events.length;
        await browser.goto(ORIGIN + p);
        await new Promise((r) => setTimeout(r, 600));
        const ev = browser.events.slice(from);
        const resp = ev.filter((m) => m.method === 'Network.responseReceived').map((m) => m.params.response);
        const http = resp.filter((x) => x.status >= cases.page.noHttpResponse).map((x) => `${x.status} ${x.url.replace(ORIGIN, '/')}`);
        const netfail = ev.filter((m) => m.method === 'Network.loadingFailed' && !m.params.canceled).map((m) => `${m.params.errorText} (${m.params.type})`);
        const js = ev.filter((m) => m.method === 'Runtime.exceptionThrown').map((m) => (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text).split('\n')[0]);
        const checks = await browser.eval(`(${PAGE_CHECKS})(${JSON.stringify([cases.layout, cases.page])}, ${JSON.stringify(HOME)})`).then((x) => x).catch((e) => [{ rule: 'engine', ok: false, value: String(e.message).slice(0, 200) }]);
        // Printing, once (first viewport): number of A4 sheets, and the QR code carries this page's address
        const sheets = [];
        if (n === 0 && p in cases.print.maxSheets) {
          const count = ((await browser.pdf()).toString('latin1').match(/\/Type\s*\/Page\b/g) ?? []).length, max = cases.print.maxSheets[p];
          const qr = await browser.eval("document.querySelector('.print-qr')?.dataset.url === document.querySelector('link[rel=canonical]').href");
          sheets.push({ rule: 'print', ok: count > 0 && count <= max && qr, value: `${count} sheets, QR ${qr ? 'ok' : 'wrong'}`, want: `≤ ${max}` });
        }
        const rows = [
          { rule: 'http', ok: http.length === 0, value: http.length ? http.join(', ') : resp.length + ' responses ok' },
          { rule: 'network', ok: netfail.length === 0, value: netfail.join(', ') || 'ok' },
          { rule: 'js', ok: !(cases.page.noJsExceptions && js.length), value: js.join(' | ') || 'ok' },
          ...checks,
        ...sheets,
        ];
        const bad = rows.filter((x) => !x.ok);
        results[vp.name]['/' + p] = rows;
        for (const b of bad) found.push({ viewport: vp.name, page: '/' + p, ...b });
        lines.push(`  ${vp.name.padEnd(7)} /${p.padEnd(30)} ${bad.length ? '✗' : '✓'}  ${rows.filter((x) => ['media', 'inline', 'cards', 'borders', 'spacingGrid', 'tileLines'].includes(x.rule)).map((x) => x.rule + ':' + x.value).join(' · ')}`);
      }
    } finally {
      await browser.close();
    }
  }
});
try {
  await Promise.all(runs);
  for (const { lines, found } of byViewport) {
    if (!jsonOut) lines.forEach((l) => console.log(l));
    findings.push(...found);
  }
} finally {
  if (preview) { try { process.kill(preview.pid); } catch {} const { execSync } = await import('node:child_process'); try { execSync("lsof -nP -t -iTCP:4399 -sTCP:LISTEN | xargs kill 2>/dev/null", { stdio: 'ignore' }); } catch {} }
}

if (jsonOut) {
  mkdirSync(OUT, { recursive: true });
  writeFileSync(join(OUT, 'verify.json'), JSON.stringify({ origin: ORIGIN, results, findings }, null, 1));
  console.log(JSON.stringify({ ok: findings.length === 0, findings }, null, 1));
} else {
  if (findings.length) {
    console.log('\nBefunde:');
    for (const f of findings) console.log(`  ✗ [${f.viewport}] ${f.page} · ${f.rule}: ${f.value}${f.detail ? '\n      ' + JSON.stringify(f.detail) : ''}`);
  }
  console.log(findings.length ? `\n✗ ${findings.length} Befund${findings.length === 1 ? '' : 'e'}` : '\n✓ ALL GREEN');
}
process.exit(findings.length ? 1 : 0);
