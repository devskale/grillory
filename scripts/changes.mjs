#!/usr/bin/env node
// changes.mjs — where do content changes stand, and what do they change?
//
// Layers, in the order they reach the site:
//   1. Editor drafts  .caret/drafts/<editor>/data/**  — private to the editor, files untouched
//   2. Files          src/content/**, public/uploads/** — uncommitted = not staged yet
//   3. Staging / Live — last deploy runs of the hook (scripts/publish-hook.mjs)
//
//   pnpm changes            report
//   pnpm changes --diff     full new/removed paragraphs of every draft
//   pnpm changes --json     machine-readable
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { readDotEnv } from './lib/dotenv.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
process.chdir(root);

const args = new Set(process.argv.slice(2));
const JSON_OUT = args.has('--json');
const FULL = args.has('--diff');
const HOOK = 'http://localhost:4398';

// ── helpers ──
const stripHtml = (html) =>
  String(html ?? '')
    .replace(/<(script|style|svg)\b[\s\S]*?<\/\1>/g, ' ')
    .replace(/<[^>]+>/g, ' ');
const norm = (s) =>
  stripHtml(s)
    .replace(/\s+/g, ' ')
    .trim();
const dec = (s) =>
  String(s).replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
    if (e[0] === '#') return String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10));
    return { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }[e] ?? m;
  });
const decNorm = (s) => dec(norm(s));
const quote = (s, max = 110) => {
  const t = String(s);
  return `„${t.length > max ? t.slice(0, max - 1) + '…' : t}“`;
};
const localTime = (d) => new Date(d).toLocaleTimeString('de-AT', { hour: '2-digit', minute: '2-digit' });
const localDate = (d) => new Date(d).toLocaleDateString('de-AT', { day: '2-digit', month: '2-digit' });

function walk(dir, out = []) {
  if (!existsSync(dir)) return out;
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}

function git(...a) {
  try {
    return execFileSync('git', a, { encoding: 'utf8' }).trim();
  } catch {
    return '';
  }
}

async function hookStatus() {
  const token = readDotEnv(join(root, '.env')).PUBLISH_HOOK_TOKEN ?? '';
  if (!token) return null;
  try {
    const res = await fetch(`${HOOK}/status`, { headers: { authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(1500) });
    return res.ok ? await res.json() : null;
  } catch {
    return null;
  }
}

// ── 1. editor drafts ──
function drafts() {
  const list = [];
  for (const file of walk(join(root, '.caret/drafts'))) {
    const m = file.match(/\/\.caret\/drafts\/([^/]+)\/data\/(.+)\.json$/);
    if (!m) continue;
    const [, editor, rel] = m;
    const slash = rel.indexOf('/');
    const collection = rel.slice(0, slash);
    const id = rel.slice(slash + 1);
    /** @type {any} */
    let data;
    try {
      data = JSON.parse(readFileSync(file, 'utf8'));
    } catch {
      continue;
    }
    const base = data?.__caret_draft__?.baseData ?? {};
    const fields = [];
    for (const [key, value] of Object.entries(data ?? {})) {
      if (key === '__caret_draft__' || key === '__body') continue;
      if (typeof value === 'string' && value !== base[key]) fields.push({ field: key, before: String(base[key] ?? ''), after: value });
    }
    const blocks = [];
    for (const [blockPath, blk] of Object.entries(data?.__body ?? {})) {
      const originals = (blk.sources ?? []).map((s) => decNorm(s.html)).filter(Boolean);
      const news = (Array.isArray(blk.paragraphs) && blk.paragraphs.length ? blk.paragraphs : String(blk.md ?? '').split(/\n\s*\n/))
        .map((p) => decNorm(p))
        .filter(Boolean);
      const added = news.filter((n) => !originals.includes(n));
      const removed = originals.filter((o) => !news.includes(o));
      if (added.length || removed.length) blocks.push({ blockPath, ts: blk.ts, added, removed });
    }
    list.push({ editor, collection, id, modified: statSync(file).mtime.toISOString(), fields, blocks });
  }
  return list.sort((a, b) => a.collection.localeCompare(b.collection) || a.id.localeCompare(b.id));
}

// ── 2. files ──
function uncommitted() {
  return git('status', '--porcelain', '--', 'src/content', 'public/uploads')
    .split('\n')
    .filter(Boolean)
    .map((l) => ({ status: l.slice(0, 2).trim(), file: l.slice(3) }));
}

// ── report ──
const head = git('rev-parse', '--short', 'HEAD');
// Staging deploys content: compare the deployed commit with HEAD on content paths only —
// code commits after the last deploy do not change what is on staging.
const contentDiffers = (sha) => {
  if (!sha) return false;
  try {
    execFileSync('git', ['diff', '--quiet', sha, 'HEAD', '--', 'src/content', 'public/uploads']);
    return false;
  } catch {
    return true;
  }
};
const hook = await hookStatus();
const last = (k) => hook?.last?.[k] ?? null;
const report = {
  head,
  drafts: drafts(),
  uncommitted: uncommitted(),
  hookOnline: Boolean(hook),
  staging: last('stage') ? { ok: last('stage').ok, at: last('stage').at, commit: last('stage').commit?.sha ?? null, url: 'https://rokkasa.com/grillory-stage/' } : null,
  live: last('live') ? { ok: last('live').ok, at: last('live').at, commit: last('live').commit?.sha ?? null, url: 'https://rokkasa.com/grillory/' } : null,
};

const stagingVsHead = !report.staging
  ? 'noch nie deployt'
  : !report.staging.commit
    ? 'Deploy ohne eigenen Commit'
    : contentDiffers(report.staging.commit)
      ? `≠ HEAD (Inhalt geändert seit Staging-Stand ${report.staging.commit})`
      : '= HEAD (Inhalt)';
const summary = [];
if (report.drafts.length) summary.push(`${report.drafts.length} Entwurf${report.drafts.length > 1 ? 'e' : ''} wartet auf „Send to staging“`);
if (report.uncommitted.length) summary.push(`${report.uncommitted.length} Dateiänderung${report.uncommitted.length > 1 ? 'en' : ''} noch nicht auf Staging — pnpm deploy stage`);
if (report.staging && !stagingVsHead.startsWith('= HEAD')) summary.push('Staging ist nicht auf dem Inhalt-Stand von HEAD — pnpm deploy stage');
if (!summary.length && report.staging) summary.push('Staging = HEAD, keine Entwürfe, keine offenen Dateien');
report.summary = summary.join(' · ');

if (JSON_OUT) {
  console.log(JSON.stringify(report, null, 2));
  process.exit(0);
}

const out = [];
out.push('INHALT — WO STEHT WAS?');
out.push('');
out.push('1. Editor-Entwürfe (nur im Editor sichtbar, Dateien unverändert):');
if (!report.drafts.length) out.push('   keine');
for (const d of report.drafts) {
  out.push(`   ${d.collection}/${d.id}`.padEnd(30) + ` Editor ${d.editor.slice(0, 8)} · ${localTime(d.modified)}`);
  for (const f of d.fields) out.push(`      Feld ${f.field}: ${quote(f.before)} → ${quote(f.after)}`);
  for (const b of d.blocks) {
    for (const a of b.added) out.push(`      + ${FULL ? a : quote(a)}`);
    if (b.removed.length) {
      if (FULL) for (const r of b.removed) out.push(`      − ${r}`);
      else out.push(`      − ${b.removed.length} ${b.removed.length > 1 ? 'Absätze' : 'Absatz'} (${b.removed.join(' ').length} Zeichen) — pnpm changes --diff`);
    }
  }
}
out.push('');
out.push('2. Dateien (src/content, public/uploads):');
if (!report.uncommitted.length) out.push('   sauber — nichts uncommittet');
for (const u of report.uncommitted) out.push(`   ${u.status.padEnd(2)} ${u.file}`);
out.push('');
out.push('3. Staging / Live:');
out.push(
  '   Staging: ' +
    (report.staging
      ? `${report.staging.ok ? '✓' : '✗'} ${localDate(report.staging.at)} ${localTime(report.staging.at)} · Commit ${report.staging.commit ?? '–'} · ${stagingVsHead}`
      : 'noch nie deployt') +
    (report.hookOnline ? '' : '   (Hook offline — pnpm dev:cms)'),
);
out.push('   Live:    ' + (report.live ? `${report.live.ok ? '✓' : '✗'} ${localDate(report.live.at)} ${localTime(report.live.at)} · Commit ${report.live.commit ?? '–'}` : 'noch nie deployt'));
out.push('');
out.push(`FAZIT: ${report.summary}`);
console.log(out.join('\n'));
