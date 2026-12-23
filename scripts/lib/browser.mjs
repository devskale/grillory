// browser.mjs — headless Chrome over the DevTools protocol, with nothing but Node (≥ 22: global
// WebSocket). The base of verify.mjs and shoot.mjs: start, load, evaluate, photograph, stop.
//
//   const b = await openBrowser();                // spawns Chrome, connects
//   await b.goto('http://…/hausordnung/');        // loads, waits for fonts and every image
//   const v = await b.eval('document.title');     // runs in the page, returns JSON
//   await b.shot({ selector: '.waste--home', file: '.shots/im-haus.png' });
//   await b.close();
//
// Chrome path and debugging port can be overridden (CHROME, CDP_PORT); the profile lives in the
// OS temp dir, so nothing leaks into the repo.
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
export const PORT = Number(process.env.CDP_PORT ?? 9333);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// A second browser at the same time needs its own port: openBrowser(PORT + 1).
export async function openBrowser(port = PORT) {
  const profile = mkdtempSync(join(tmpdir(), 'grillory-chrome-'));
  const chrome = spawn(CHROME, ['--headless=new', '--disable-gpu', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, 'about:blank'], { stdio: 'ignore' });
  const exit = () => { try { chrome.kill(); } catch {} };
  process.once('exit', exit);

  let list;
  for (let i = 0; i < 60 && !list; i++) {
    try { list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); } catch { await sleep(250); }
  }
  if (!list) throw new Error(`Chrome did not open the debugging port ${port} (is another probe still running?)`);
  const target = list.find((t) => t.type === 'page');
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = () => j(new Error('CDP socket failed')); });

  let id = 0;
  const pending = new Map();
  const listeners = new Set();
  const events = [];
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
    else if (m.method) { events.push(m); for (const l of listeners) l(m); }
  };
  // Nothing waits forever: a lost browser or a page that never loads ends in an error that says so.
  const LIMIT = 20_000;
  const within = (what, start) => new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`no answer within ${LIMIT / 1000} s: ${what} (port ${port}, socket ${ws.readyState === 1 ? 'open' : 'closed'})`)), LIMIT);
    start((v) => { clearTimeout(timer); resolve(v); });
  });
  const send = (method, params = {}) => within(method, (r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  const waitFor = (method, what = method) => within(what, (r) => { const l = (m) => { if (m.method === method) { listeners.delete(l); r(m); } }; listeners.add(l); });

  await send('Page.enable');
  await send('Runtime.enable');
  await send('Network.enable');
  await send('Log.enable');

  const b = {
    events,
    send,
    /** Sets the viewport: { width, height, mobile } — mobile < 600 px wide. */
    async viewport({ width, height = 900, mobile }) {
      await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: mobile ?? width < 600 });
    },
    /** Loads a page and waits until fonts and every image are in (lazy ones are forced eager). */
    async goto(url) {
      await Promise.all([waitFor('Page.loadEventFired', `load ${url}`), send('Page.navigate', { url })]);
      await sleep(250);
      await send('Runtime.evaluate', { expression: "for (const i of document.images) i.loading = 'eager'" });
      await send('Runtime.evaluate', { expression: "(async () => { await Promise.all([...document.images].map((i) => i.complete ? 0 : new Promise((r) => { i.onload = i.onerror = r; }))); })()", awaitPromise: true });
      await sleep(150);
    },
    /** Runs an expression (may be async) in the page and returns its JSON result. */
    async eval(expression) {
      const res = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
      if (res.result?.exceptionDetails) {
        const d = res.result.exceptionDetails;
        throw new Error((d.exception?.description || d.text || 'evaluation failed') + (d.lineNumber !== undefined ? ` (line ${d.lineNumber + 1}, col ${d.columnNumber + 1})` : ''));
      }
      return res.result?.result?.value;
    },
    /** Photographs a section — the clip comes from the element's measured position, never from a
     *  guessed anchor. opts: { selector | clip:{x,y,width,height}, file, scale (default 0.7) } */
    /** `selector`: a CSS selector (string, goes through querySelector) — or, wrapped in
     *  parentheses, a JS expression that yields an element, e.g. `("#x").closest('.bin')`
     *  (how shoot.mjs --card passes a whole card). */
    async shot({ selector, clip, file, scale = 0.7 }) {
      const el = selector.trim().startsWith('(') ? selector : `document.querySelector(${JSON.stringify(selector)})`;
      const c = clip ?? await this.eval(`(() => { const el = ${el}; if (!el) throw new Error('shoot: nothing matches ' + ${JSON.stringify(selector)}); const a = el.getBoundingClientRect(); return { x: Math.max(0, a.left + scrollX), y: Math.max(0, a.top + scrollY - 8), width: a.width, height: a.height + 16 }; })()`);
      const png = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { x: c.x, y: c.y, width: c.width, height: c.height, scale } });
      const { writeFileSync } = await import('node:fs');
      writeFileSync(file, Buffer.from(png.result.data, 'base64'));
      return file;
    },
    /** The page as an A4 PDF, printed the way a person does it: background graphics off. */
    async pdf() {
      const res = await send('Page.printToPDF', { printBackground: false, preferCSSPageSize: true });
      return Buffer.from(res.result.data, 'base64');
    },
    async close() { try { ws.close(); } catch {} exit(); process.removeListener('exit', exit); },
  };
  return b;
}
