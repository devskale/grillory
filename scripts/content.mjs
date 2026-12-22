#!/usr/bin/env node
// content.mjs — read and edit source content safely (the agentic way, no editor).
//
//   pnpm content list [collection]
//   pnpm content show <collection>/<id>
//   pnpm content get <collection>/<id> <field>
//   pnpm content set <collection>/<id> <field> <value> [--file <path> | --stdin] [--json] [--unset] [--force]
//   pnpm content body <collection>/<id> [--set] [--append] [--file <path> | --stdin] [--force]
//   pnpm content new <collection> <id> --title "…" [--kicker "…"] [--description "…"] [--parent <id>] [--order N] [--body-file <path>]
//
//   - Arrays (accepts, rejects, examples, places, coords, items, wohnungen) with --json: pnpm content set waste/10-restmuell accepts '["a", "b"]' --json
//     — a list of strings is written as a readable block list (one `  - "…"` line per item), other JSON as a YAML flow value.
//
// Guarantees:
//   - Frontmatter values are written YAML-safe: strings always double-quoted (JSON escapes),
//     numbers for `order` unquoted. No more "Nested mappings are not allowed".
//   - A file is only written if its frontmatter still parses and required fields exist.
//   - Refuses to touch an entry that has an open draft in the Caret editor (Caret would hold
//     that publish back and show the editor a conflict) — override with --force.
//   - `parent` must name an existing entry of the same collection (and not itself).
//   - `set` changes exactly one frontmatter line; the body stays byte-identical.
import { existsSync, readdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
process.chdir(root);

// Field registry — keep in sync with src/content.config.ts.
const FIELDS = {
  site: ['heroKicker', 'heroTitle', 'heroLead', 'heroCta', 'heroRequest', 'heroImage', 'heroImageAlt', 'anliegenButton', 'contactTitle', 'contactLead', 'docsTitle', 'docsLead', 'faqTitle', 'metaDescription'],
  sections: ['title', 'kicker', 'order'],
  docs: ['title', 'kicker', 'description', 'parent', 'floors', 'lead', 'guide', 'order'],
  contacts: ['role', 'name', 'street', 'zip', 'city', 'email', 'email2', 'phone', 'phoneHref', 'whatsapp', 'note', 'order'],
  faqs: ['q', 'a', 'order'],
  floors: ['label', 'wohnungen', 'order'],
  waste: ['title', 'icon', 'where', 'home', 'accepts', 'rejects', 'gallery', 'section', 'examples', 'info', 'tip', 'note', 'places', 'allPlaces', 'coords', 'mobile', 'mobileCoords', 'order'],
  donts: ['kind', 'title', 'fix', 'icon', 'items', 'image', 'alt', 'order'],
  // Romanian: ro/<collection>/<id>, only translated fields
  ro: ['title', 'kicker', 'description', 'lead', 'heroKicker', 'heroTitle', 'heroLead', 'heroCta', 'heroRequest', 'heroImageAlt', 'anliegenButton', 'faqTitle', 'contactTitle', 'contactLead', 'docsTitle', 'docsLead', 'metaDescription', 'role', 'city', 'note', 'q', 'a', 'label', 'accepts', 'rejects', 'tip', 'alt'],
};
const REQUIRED = { site: [], sections: ['title'], docs: ['title'], contacts: ['role'], floors: ['label'], waste: ['title', 'icon', 'where'], donts: ['title'] };
const NUMERIC = new Set(['order']);
const BOOLEAN = new Set(['floors', 'home', 'allPlaces']);
const BASE = (process.env.BASE ?? '/grillory').replace(/\/+$/, '');
const ORIGINS = { editor: 'http://localhost:4321', staging: 'https://rokkasa.com/grillory-stage', live: 'https://rokkasa.com' + BASE };

// YAML parser for validation only (Astro's own dependency; no new package).
const require = createRequire(import.meta.url);
const yaml = (() => {
  try {
    return require(require.resolve('yaml', { paths: [dirname(require.resolve('astro'))] }));
  } catch {
    return null;
  }
})();

// ── helpers ──
const fail = (msg, code = 1) => {
  console.error(`✗ ${msg}`);
  process.exit(code);
};
const show = (s, max = 100) => {
  const t = String(s).replace(/\s+/g, ' ');
  return `„${t.length > max ? t.slice(0, max - 1) + '…' : t}“`;
};
const readStdin = () => {
  try {
    return readFileSync(0, 'utf8');
  } catch {
    return '';
  }
};

function parseArgs(argv) {
  const pos = [];
  const opts = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--stdin') opts.stdin = true;
    else if (a.startsWith('--')) {
      const key = a.slice(2);
      const next = argv[i + 1];
      if (next !== undefined && !next.startsWith('--')) {
        opts[key] = next;
        i++;
      } else opts[key] = true;
    } else pos.push(a);
  }
  return { pos, opts };
}

function collections() {
  return readdirSync('src/content', { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name);
}

function entryPath(collection, id) {
  return join('src/content', collection, `${id}.md`);
}

function parseEntry(arg) {
  const slash = arg.indexOf('/');
  if (slash === -1) fail(`Entry als <collection>/<id> angeben, z. B. docs/hausordnung (ist: ${arg})`);
  const collection = arg.slice(0, slash);
  const id = arg.slice(slash + 1);
  if (!collections().includes(collection)) fail(`Unbekannte Collection „${collection}“. Vorhanden: ${collections().join(', ')}`);
  return { collection, id, file: entryPath(collection, id) };
}

function hasDraft(collection, id) {
  const dir = '.caret/drafts';
  if (!existsSync(dir)) return false;
  for (const editor of readdirSync(dir)) {
    if (existsSync(join(dir, editor, 'data', collection, `${id}.json`))) return editor.slice(0, 8);
  }
  return false;
}

/** Split a markdown file into frontmatter lines and the raw body lines (unchanged). */
function split(file) {
  if (!existsSync(file)) fail(`Datei fehlt: ${file}`);
  const lines = readFileSync(file, 'utf8').split('\n');
  if (lines[0] !== '---') fail(`${file}: beginnt nicht mit Frontmatter (---)`);
  const end = lines.indexOf('---', 1);
  if (end === -1) fail(`${file}: Frontmatter wird nicht geschlossen (---)`);
  return { fm: lines.slice(1, end), rest: lines.slice(end + 1) };
}

function parseFrontmatter(fmLines) {
  const text = fmLines.join('\n');
  if (yaml) {
    try {
      return yaml.parse(text) ?? {};
    } catch (err) {
      fail(`Frontmatter parsest nicht: ${String(err.message).split('\n')[0]}`);
    }
  }
  // Fallback without the yaml package: top-level "key: value" pairs, double-quoted or plain.
  const out = {};
  for (const l of fmLines) {
    const m = l.match(/^([A-Za-z_][\w]*):\s*(.*)$/);
    if (!m) continue;
    let v = m[2];
    if (v.startsWith('"')) {
      try {
        v = JSON.parse(v);
      } catch {
        v = v.slice(1, -1);
      }
    }
    out[m[1]] = v;
  }
  return out;
}

const bodyText = (rest) => rest.join('\n').replace(/^\n+/, '').replace(/\s+$/, '');
const words = (s) => s.split(/\s+/).filter(Boolean).length;

function pagePath(collection, id, data) {
  if (collection === 'docs') {
    const parent = data.parent ? String(data.parent) : '';
    return parent ? `/${parent}/${id}/` : `/${id}/`;
  }
  if (collection === 'sections') return `/#${id}`;
  if (collection === 'contacts') return '/#kontakt';
  if (collection === 'faqs') return '/#faq';
  if (collection === 'floors') return '/das-haus/';
  if (collection === 'waste' || collection === 'donts') return '/hausordnung/muellordnung/';
  return '/';
}

function guard(collection, id, opts) {
  const editor = hasDraft(collection, id);
  if (editor && !opts.force) {
    fail(
      `Für ${collection}/${id} liegt ein Entwurf im Editor offen (Editor ${editor}).\n` +
        '  Caret würde das spätere „Send to staging“ zurückhalten. Erst im Editor veröffentlichen oder verwerfen,\n' +
        '  oder --force, wenn du weißt, was du tust. Stand: pnpm changes',
    );
  }
}

/** Write the file only if the result still parses and required fields are present. */
function writeChecked(file, fmLines, rest) {
  const data = parseFrontmatter(fmLines);
  const collection = file.split('/')[2];
  for (const key of REQUIRED[collection] ?? []) {
    if (!data[key] || String(data[key]).trim() === '') fail(`${file}: Pflichtfeld „${key}“ darf nicht leer sein — nichts geschrieben`);
  }
  if (collection === 'docs' && data.parent) {
    const parent = String(data.parent);
    const self = file.split('/').slice(3).join('/').replace(/\.md$/, '');
    if (parent === self) fail(`${file}: parent darf nicht die Seite selbst sein — nichts geschrieben`);
    if (!existsSync(entryPath('docs', parent))) fail(`${file}: parent „${parent}“ gibt es nicht (src/content/docs/${parent}.md) — nichts geschrieben`);
  }
  const tmp = `${file}.tmp-${process.pid}`;
  const text = ['---', ...fmLines, '---', ...rest].join('\n');
  writeFileSync(tmp, text.endsWith('\n') ? text : text + '\n');
  renameSync(tmp, file);
}

function valueFrom(opts, pos, what) {
  if (opts.stdin) {
    const v = readStdin().replace(/\n+$/, '');
    if (!v.trim()) fail(`--stdin: keine Daten gelesen`);
    return v;
  }
  if (opts.file) {
    if (!existsSync(String(opts.file))) fail(`Datei fehlt: ${opts.file}`);
    return readFileSync(String(opts.file), 'utf8').replace(/\n+$/, '');
  }
  if (pos.length) return String(pos[0]);
  fail(`${what} fehlt (als Argument, mit --file <Datei> oder --stdin)`);
}

const setLine = (key, value) => (NUMERIC.has(key) && /^-?\d+(\.\d+)?$/.test(value) ? `${key}: ${value}` : `${key}: ${JSON.stringify(value)}`);

// `set` writes frontmatter lines: scalars as one YAML-safe line, a JSON list of strings (--json)
// as a readable block list, other JSON (--json) as a YAML flow value.
const setLines = (key, value, opts) => {
  if (!opts.json) return [setLine(key, value)];
  let parsed;
  try {
    parsed = JSON.parse(value);
  } catch {
    fail('--json: Wert ist kein gültiges JSON');
  }
  if (!Array.isArray(parsed) && (parsed === null || typeof parsed !== 'object')) fail('--json: Wert muss eine Liste oder ein Objekt sein');
  if (Array.isArray(parsed) && parsed.every((v) => ['string', 'number', 'boolean'].includes(typeof v)))
    return [`${key}:`, ...parsed.map((v) => `  - ${typeof v === 'string' ? JSON.stringify(v) : String(v)}`)];
  return [`${key}: ${JSON.stringify(parsed)}`];
};

// ── commands ──
const [cmd, ...rest] = process.argv.slice(2);
const { pos, opts } = parseArgs(rest);

const HELP = `content — Quelle lesen und editieren
  pnpm content list [collection]
  pnpm content show <collection>/<id>
  pnpm content get <collection>/<id> <field>
  pnpm content set <collection>/<id> <field> <value> [--file <path> | --stdin] [--json] [--unset] [--force]
  pnpm content body <collection>/<id> [--set] [--append] [--file <path> | --stdin] [--force]
  pnpm content new <collection> <id> --title "…" [--kicker "…"] [--description "…"] [--parent <id>] [--order N] [--body-file <path>]
Collections: ${collections().join(', ')} · Felder: ${Object.entries(FIELDS).map(([c, f]) => `${c}: ${f.join(', ')}`).join(' · ')}`;

if (!cmd || cmd === '--help' || cmd === 'help') {
  console.log(HELP);
  process.exit(0);
}

if (cmd === 'list') {
  const colls = pos[0] ? [pos[0]] : collections();
  if (pos[0] && !collections().includes(pos[0])) fail(`Unbekannte Collection „${pos[0]}“. Vorhanden: ${collections().join(', ')}`);
  const rows = [];
  for (const collection of colls) {
    const dir = join('src/content', collection);
    for (const f of readdirSync(dir, { recursive: true, withFileTypes: true })) {
      if (!f.isFile() || !f.name.endsWith('.md')) continue;
      const id = join(f.parentPath ?? f.path, f.name).slice(dir.length + 1).replace(/\.md$/, '');
      const file = entryPath(collection, id);
      const { fm, rest } = split(file);
      const data = parseFrontmatter(fm);
      rows.push({
        collection,
        id,
        title: String(data.title ?? data.heroTitle ?? data.role ?? data.q ?? data.label ?? '—'),
        parent: data.parent ? String(data.parent) : '',
        order: data.order ?? '',
        words: words(bodyText(rest)),
        draft: hasDraft(collection, id) ? 'ja' : '',
      });
    }
  }
  rows.sort((a, b) => a.collection.localeCompare(b.collection) || String(a.order).localeCompare(String(b.order), undefined, { numeric: true }) || a.id.localeCompare(b.id));
  const w = (k, min) => Math.max(min, ...rows.map((r) => String(r[k]).length));
  const wc = w('collection', 10), wi = w('id', 8), wt = w('title', 6), wp = w('parent', 6);
  console.log(`${'COLLECTION'.padEnd(wc)}  ${'ID'.padEnd(wi)}  ${'TITEL'.padEnd(wt)}  ${'PARENT'.padEnd(wp)}  ORDER  WÖRTER  ENTWURF`);
  for (const r of rows) {
    console.log(`${r.collection.padEnd(wc)}  ${r.id.padEnd(wi)}  ${r.title.slice(0, wt.length > 60 ? 60 : wt).padEnd(Math.min(wt, 60))}  ${r.parent.padEnd(wp)}  ${String(r.order).padStart(5)}  ${String(r.words).padStart(6)}  ${r.draft}`);
  }
  console.log(`\n${rows.length} Einträge · Pfad: src/content/<collection>/<id>.md`);
  process.exit(0);
}

if (cmd === 'new') {
  const [collection, id] = pos;
  if (!collection || !id) fail('Usage: pnpm content new <collection> <id> --title "…"');
  if (!collections().includes(collection)) fail(`Unbekannte Collection „${collection}“. Vorhanden: ${collections().join(', ')}`);
  if (!/^[a-z0-9][a-z0-9-]*$/.test(id)) fail(`Id darf nur a–z, 0–9 und Bindestriche enthalten (ist: ${id}) — sie ist die URL.`);
  const file = entryPath(collection, id);
  if (existsSync(file)) fail(`${file} existiert bereits`);
  if (!opts.title) fail(`--title fehlt`);
  const fm = [];
  for (const key of ['title', 'kicker', 'description', 'parent', 'order']) {
    const v = opts[key];
    if (v === undefined || v === true) continue;
    fm.push(setLine(key, String(v)));
  }
  const body = opts['body-file'] ? readFileSync(String(opts['body-file']), 'utf8') : 'Platzhalter: Text folgt.\n';
  const rest = ['', ...body.replace(/\s+$/, '').split('\n')];
  writeChecked(file, fm, rest);
  console.log(`✓ ${file} angelegt`);
  const data = parseFrontmatter(fm);
  console.log(`  Seite: ${pagePath(collection, id, data)} · Staging: ${ORIGINS.staging}${pagePath(collection, id, data)}`);
  console.log('  Nächster Schritt: Editor neu starten (pnpm cms:stop && pnpm dev:cms), dann pnpm check und pnpm deploy stage');
  process.exit(0);
}

if (!['show', 'get', 'set', 'body'].includes(cmd)) fail(`Unbekannter Befehl „${cmd}".\n\n${HELP}`);

const { collection, id, file } = parseEntry(pos[0] ?? '');
const { fm, rest: bodyLines } = split(file);
const data = parseFrontmatter(fm);
const path = pagePath(collection, id, data);

if (cmd === 'show') {
  console.log(`Datei:  ${file}`);
  console.log(`Seite:   ${path}   · ${words(bodyText(bodyLines))} Wörter im Text${hasDraft(collection, id) ? '   · ENTWURF IM EDITOR OFFEN' : ''}`);
  console.log(`Editor:  ${ORIGINS.editor}${path}`);
  console.log(`Staging: ${ORIGINS.staging}${path}`);
  console.log(`Live:    ${ORIGINS.live}${path}`);
  console.log('Frontmatter:');
  for (const l of fm) console.log(`  ${l}`);
  console.log('Text:');
  console.log(bodyText(bodyLines));
  process.exit(0);
}

if (cmd === 'get') {
  const field = pos[1];
  if (!field) fail('Usage: pnpm content get <collection>/<id> <field>');
  if (!(data[field] !== undefined)) fail(`${collection}/${id}: Feld „${field}“ ist nicht gesetzt`);
  process.stdout.write(`${data[field]}\n`);
  process.exit(0);
}

if (cmd === 'set') {
  const field = pos[1];
  if (!field) fail('Usage: pnpm content set <collection>/<id> <field> <value> [--file <path> | --stdin] [--json] [--unset]');
  if (!(FIELDS[collection] ?? []).includes(field)) console.error(`! Hinweis: „${field}“ steht nicht im Schema von ${collection} (${(FIELDS[collection] ?? []).join(', ')}) — wird trotzdem geschrieben.`);
  guard(collection, id, opts);
  const index = fm.findIndex((l) => l.startsWith(`${field}:`));
  // A block list (`field:` followed by `  - item` lines) is replaced or removed as a whole.
  const blockEnd = (from) => {
    let j = from + 1;
    while (j < fm.length && /^\s+-\s/.test(fm[j])) j++;
    return j;
  };
  if (opts.unset) {
    if (index === -1) fail(`${collection}/${id}: Feld „${field}“ ist nicht gesetzt`);
    fm.splice(index, blockEnd(index) - index);
    writeChecked(file, fm, bodyLines);
    console.log(`✓ ${collection}/${id}: ${field} entfernt`);
  } else {
    const value = valueFrom(opts, pos.slice(2), 'Wert');
    const lines = setLines(field, value, opts);
    if (index === -1) fm.push(...lines);
    else fm.splice(index, blockEnd(index) - index, ...lines);
    writeChecked(file, fm, bodyLines);
    console.log(`✓ ${collection}/${id}: ${field} = ${show(value)}${index === -1 ? ' (neu angelegt)' : ''}`);
  }
  console.log('  Nächster Schritt: pnpm check && pnpm deploy stage');
  process.exit(0);
}

// body
if (!opts.set && !opts.append) {
  process.stdout.write(bodyText(bodyLines) + '\n');
  process.exit(0);
}
guard(collection, id, opts);
const value = valueFrom(opts, [], 'Text');
const current = bodyText(bodyLines);
const next = opts.append ? `${current}\n\n${value}` : value;
writeChecked(file, fm, ['', ...next.split('\n')]);
console.log(`✓ ${collection}/${id}: Text ${opts.append ? 'ergänzt' : 'ersetzt'} (${words(current)} → ${words(next)} Wörter)`);
console.log('  Nächster Schritt: pnpm check && pnpm deploy stage');
