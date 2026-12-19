#!/usr/bin/env node
// publish-hook.mjs — the staging/live pipeline behind the Caret editor (this Mac).
//
//   Caret "Send to staging"           ──webhook──▶  POST /stage  → commit content → deploy.sh stage
//   "Publish · go live" (widget/page) ──────────▶  POST /live   → deploy.sh live (committed state only)
//   GET /status · GET / (small status page)
//
//   node scripts/publish-hook.mjs            → --start (daemon on 127.0.0.1:4398)
//                     --serve | --start | --stop | --status
//
// Binds 127.0.0.1 only. Token from .env (PUBLISH_HOOK_TOKEN), sent as
// `authorization: Bearer <token>`. Jobs run one at a time, in order. State in .hook/.
import { spawn, execFileSync } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import { readDotEnv } from './lib/dotenv.mjs';

const self = fileURLToPath(import.meta.url);
const root = join(dirname(self), '..');
process.chdir(root);

const HOST = '127.0.0.1';
const PORT = 4398;
const ORIGIN = 'http://localhost:4398';
const STAGING_URL = 'https://rokkasa.com/grillory-stage/';
const LIVE_URL = 'https://rokkasa.com/grillory/';
const CONTENT_PATHS = ['src/content', 'public/uploads'];
const STATE_DIR = join(root, '.hook');
const PID_FILE = join(STATE_DIR, 'hook.pid');
const LOG_FILE = join(STATE_DIR, 'hook.log');
const STATE_FILE = join(STATE_DIR, 'state.json'); // survives restarts → pnpm changes

const token = readDotEnv(join(root, '.env')).PUBLISH_HOOK_TOKEN ?? '';
const mode = process.argv[2] ?? '--start';

// ── helpers ──
function log(msg) {
  const line = `${new Date().toISOString()} ${msg}\n`;
  try {
    mkdirSync(STATE_DIR, { recursive: true });
    appendFileSync(LOG_FILE, line);
  } catch {}
  if (mode === '--serve' && process.env.PUBLISH_HOOK_FOREGROUND) process.stderr.write(line);
}

const cleanEnv = { ...process.env };
delete cleanEnv.CARET_EDIT; // deploys are always CMS-free

/** @returns {Promise<{ ok: boolean, secs: number, tail: string, out: string }>} */
function run(cmd, args) {
  return new Promise((resolve) => {
    const started = Date.now();
    const child = spawn(cmd, args, { cwd: root, env: cleanEnv });
    let out = '';
    const take = (buf) => {
      out += buf.toString();
    };
    child.stdout.on('data', take);
    child.stderr.on('data', take);
    child.on('close', (code) =>
      resolve({ ok: code === 0, secs: Math.round((Date.now() - started) / 1000), tail: out.trim().split('\n').slice(-12).join('\n'), out }),
    );
    child.on('error', (err) => resolve({ ok: false, secs: 0, tail: String(err), out: String(err) }));
  });
}

function gitOut(args) {
  try {
    return execFileSync('git', args, { cwd: root, env: cleanEnv, encoding: 'utf8' }).trim();
  } catch {
    return '';
  }
}

// One content commit per "send to staging" — what is live is always a commit.
async function commitContent() {
  const paths = CONTENT_PATHS.filter((p) => existsSync(join(root, p)));
  if (!paths.length) return null;
  await run('git', ['add', '--', ...paths]);
  const files = gitOut(['diff', '--cached', '--name-only', '--', ...paths]);
  if (!files) return null;
  const list = files.split('\n');
  const stamp = new Date().toISOString().slice(0, 16).replace('T', ' ');
  const msgFile = join(STATE_DIR, `commit-${randomUUID()}.txt`);
  mkdirSync(STATE_DIR, { recursive: true });
  writeFileSync(msgFile, `content: auf Staging (${stamp})\n\n${list.map((f) => `- ${f}`).join('\n')}\n`);
  const res = await run('git', ['commit', '-q', '-F', msgFile, '--', ...paths]);
  rmSync(msgFile, { force: true });
  if (!res.ok) throw new Error(`commit fehlgeschlagen:\n${res.tail}`);
  const sha = gitOut(['rev-parse', '--short', 'HEAD']);
  // Keep GitHub current: push after every content commit (a failed push never blocks staging).
  if (gitOut(['remote', 'get-url', 'origin'])) {
    const push = await run('git', ['push', '-q', 'origin', 'HEAD']);
    log(push.ok ? `pushed ${sha} → origin` : `push fehlgeschlagen (nicht blockierend):\n${push.tail}`);
  }
  return { sha, files: list };
}

// ── job queue (serial) ──
/** @type {Promise<void>} */
let chain = Promise.resolve();
let active = 0;
let pending = 0;
let activeJob = null;
/** @type {Record<string, any>} */
const last = { stage: null, live: null };
// Restore the last runs of a previous daemon so status stays truthful across restarts.
try {
  const saved = JSON.parse(readFileSync(STATE_FILE, 'utf8'));
  if (saved && typeof saved === 'object') Object.assign(last, saved);
} catch {}

async function runJob(kind) {
  const started = Date.now();
  activeJob = kind;
  log(`job ${kind} start`);
  /** @type {any} */
  const rec = { ok: false, at: new Date().toISOString(), commit: null, error: null };
  try {
    if (kind === 'stage') rec.commit = await commitContent();
    const res = await run('bash', ['scripts/deploy.sh', kind]);
    Object.assign(rec, { ok: res.ok, secs: res.secs, url: kind === 'stage' ? STAGING_URL : LIVE_URL });
    if (!res.ok) rec.error = res.tail;
  } catch (err) {
    rec.error = String(err?.message ?? err);
  }
  rec.secs = Math.round((Date.now() - started) / 1000);
  last[kind] = rec;
  try {
    mkdirSync(STATE_DIR, { recursive: true });
    writeFileSync(STATE_FILE, JSON.stringify(last, null, 1));
  } catch {}
  log(`job ${kind} ${rec.ok ? 'ok' : 'FAIL'} (${rec.secs}s)${rec.error ? `\n${rec.error}` : ''}`);
  activeJob = null;
}

function schedule(kind) {
  pending++;
  chain = chain.then(async () => {
    active++;
    pending--;
    try {
      await runJob(kind);
    } finally {
      active--;
    }
  });
}

function status() {
  return { busy: active > 0 || pending > 0, activeJob, last, staging: STAGING_URL, live: LIVE_URL };
}

// ── HTTP ──
function cors(req, res) {
  const origin = String(req.headers.origin ?? '');
  res.setHeader('access-control-allow-origin', /^http:\/\/(localhost|127\.0\.0\.1):4321$/.test(origin) ? origin : 'null');
  res.setHeader('vary', 'Origin');
  res.setHeader('access-control-allow-headers', 'authorization, content-type');
  res.setHeader('access-control-allow-methods', 'GET, POST, OPTIONS');
}

function json(res, code, body) {
  res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  res.end(JSON.stringify(body));
}

function authed(req) {
  return token !== '' && req.headers.authorization === `Bearer ${token}`;
}

function readBody(req) {
  return new Promise((resolve) => {
    let raw = '';
    req.on('data', (c) => {
      raw += c;
      if (raw.length > 1e6) req.destroy();
    });
    req.on('end', () => resolve(raw));
    req.on('error', () => resolve(raw));
  });
}

function page(st) {
  const line = (rec, url) =>
    rec
      ? `${rec.ok ? '✓' : '✗'} ${new Date(rec.at).toLocaleString('de-AT')} · ${rec.secs}s${rec.commit ? ` · Commit ${rec.commit.sha}` : ''}${rec.error ? `\n      <pre>${escapeHtml(rec.error)}</pre>` : ''}`
      : '— noch nie';
  return `<!doctype html><html lang="de"><meta charset="utf-8"><title>Grillory · Staging &amp; Live</title>
<body style="font:15px/1.5 system-ui,sans-serif;max-width:720px;margin:40px auto;padding:0 20px">
<h1 style="font-size:22px;margin:0 0 4px">Grillory · Staging &amp; Live</h1>
<p style="color:#666;margin:0 0 24px">Publish im Editor geht auf Staging. „Publish · go live" nimmt den letzten committeten Stand online.</p>
<section style="border:1px solid #ddd;border-radius:8px;padding:16px 20px;margin-bottom:16px">
  <div style="display:flex;justify-content:space-between;align-items:baseline"><b>Staging</b><a href="${STAGING_URL}">${STAGING_URL}</a></div>
  <pre id="stage" style="white-space:pre-wrap;margin:8px 0 12px">${line(st.last.stage)}</pre>
  <button data-act="stage" style="padding:8px 14px;border-radius:6px;border:1px solid #bbb;background:#f6f6f6;cursor:pointer">Staging neu deployen</button>
</section>
<section style="border:1px solid #ddd;border-radius:8px;padding:16px 20px;margin-bottom:16px">
  <div style="display:flex;justify-content:space-between;align-items:baseline"><b>Live</b><a href="${LIVE_URL}">${LIVE_URL}</a></div>
  <pre id="live" style="white-space:pre-wrap;margin:8px 0 12px">${line(st.last.live)}</pre>
  <button data-act="live" style="padding:8px 14px;border-radius:6px;border:1px solid #17463d;background:#1f5f52;color:#fff;font-weight:600;cursor:pointer">Publish · go live</button>
</section>
<p id="state" style="color:#666"></p>
<script>
  var TOKEN = ${JSON.stringify(token)};
  function render(st) {
    var f = function (rec) {
      if (!rec) return '— noch nie';
      return (rec.ok ? '✓ ' : '✗ ') + new Date(rec.at).toLocaleString('de-AT') + ' · ' + rec.secs + 's' +
        (rec.commit ? ' · Commit ' + rec.commit.sha : '') + (rec.error ? '\\n' + rec.error : '');
    };
    stage.textContent = f(st.last.stage); live.textContent = f(st.last.live);
    state.textContent = st.busy ? 'läuft: ' + st.activeJob + ' …' : 'bereit';
    setTimeout(poll, st.busy ? 2000 : 10000);
  }
  function poll() { fetch('/status', { headers: { authorization: 'Bearer ' + TOKEN } }).then(function (r) { return r.json(); }).then(render).catch(function () { state.textContent = 'offline'; }); }
  document.addEventListener('click', function (e) {
    var b = e.target.closest('button[data-act]'); if (!b) return;
    var act = b.dataset.act;
    if (act === 'live' && !confirm('Jetzt online gehen? ' + ${JSON.stringify(LIVE_URL)} + ' bekommt den letzten committeten Stand.')) return;
    fetch('/' + act, { method: 'POST', headers: { authorization: 'Bearer ' + TOKEN } }).then(function (r) { return r.json(); }).then(function (x) { state.textContent = x.accepted ? (x.queued ? 'eingereiht …' : 'gestartet …') : ('Fehler: ' + (x.error || '?')); poll(); });
  });
  poll();
</script></body></html>`;
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
}

async function alive() {
  try {
    const res = await fetch(`${ORIGIN}/status`, { headers: { authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(1500) });
    return res.ok;
  } catch {
    return false;
  }
}

async function serve() {
  if (!token) {
    console.error('❌ PUBLISH_HOOK_TOKEN fehlt in .env — der Hook startet nicht.');
    process.exit(1);
  }
  mkdirSync(STATE_DIR, { recursive: true });
  const server = createServer(async (req, res) => {
    cors(req, res);
    const path = new URL(req.url ?? '/', ORIGIN).pathname;
    if (req.method === 'OPTIONS') return res.writeHead(204).end();
    if (req.method === 'GET' && path === '/') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
      return res.end(page(status()));
    }
    if (!authed(req)) return json(res, 401, { ok: false, error: 'unauthorized' });
    if (req.method === 'GET' && path === '/status') return json(res, 200, status());
    if (req.method === 'POST' && (path === '/stage' || path === '/live')) {
      const body = await readBody(req);
      const kind = path.slice(1);
      const queued = active > 0 || pending > 0;
      log(`${kind} requested${body ? ` (${body.slice(0, 400)})` : ''}`);
      schedule(kind);
      return json(res, 202, { accepted: true, queued, job: kind });
    }
    json(res, 404, { ok: false, error: 'not found' });
  });
  server.listen(PORT, HOST, () => {
    writeFileSync(PID_FILE, String(process.pid));
    log(`listening on ${ORIGIN} (pid ${process.pid})`);
    if (process.env.PUBLISH_HOOK_FOREGROUND) console.log(`publish-hook: ${ORIGIN}  (log: ${LOG_FILE})`);
  });
  const shutdown = () => {
    server.close(() => process.exit(0));
    try {
      if (readFileSync(PID_FILE, 'utf8').trim() === String(process.pid)) rmSync(PID_FILE, { force: true });
    } catch {}
    setTimeout(() => process.exit(0), 1500).unref();
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

async function start() {
  if (!token) {
    console.error('❌ PUBLISH_HOOK_TOKEN fehlt in .env');
    process.exit(1);
  }
  if (await alive()) return console.log(`publish-hook läuft schon: ${ORIGIN}`);
  rmSync(PID_FILE, { force: true });
  const child = spawn(process.execPath, [self, '--serve'], { detached: true, stdio: 'ignore', cwd: root, env: cleanEnv });
  child.unref();
  for (let i = 0; i < 20; i++) {
    await new Promise((r) => setTimeout(r, 250));
    if (await alive()) return console.log(`publish-hook gestartet: ${ORIGIN}  (Log: .hook/hook.log)`);
  }
  console.error('❌ publish-hook ist nicht erreichbar — .hook/hook.log');
  process.exit(1);
}

async function stop() {
  let pid = 0;
  try {
    pid = Number(readFileSync(PID_FILE, 'utf8').trim());
  } catch {}
  // Only kill what is verifiably OUR daemon (pid file + command line).
  let cmd = '';
  if (pid) {
    try {
      cmd = execFileSync('ps', ['-p', String(pid), '-o', 'command='], { encoding: 'utf8' });
    } catch {}
  }
  if (pid && cmd.includes('publish-hook.mjs')) {
    process.kill(pid, 'SIGTERM');
    console.log(`publish-hook gestoppt (pid ${pid})`);
  } else {
    console.log('publish-hook lief nicht');
  }
  rmSync(PID_FILE, { force: true });
}

async function showStatus() {
  try {
    const res = await fetch(`${ORIGIN}/status`, { headers: { authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(1500) });
    console.log(JSON.stringify(await res.json(), null, 1));
  } catch {
    console.log('publish-hook: offline');
    process.exit(1);
  }
}

if (mode === '--serve') serve();
else if (mode === '--start') start();
else if (mode === '--stop') stop();
else if (mode === '--status') showStatus();
else {
  console.error('Usage: node scripts/publish-hook.mjs [--serve|--start|--stop|--status]');
  process.exit(1);
}
