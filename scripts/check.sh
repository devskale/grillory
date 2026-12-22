#!/usr/bin/env bash
#
# check.sh — Build + strukturelle Checks am GERENDERTEN dist/ (für Agenten und vor jedem Staging).
#
#   pnpm check                        → BASE=/grillory
#   BASE=/grillory-stage pnpm check   → Staging-Build
#
# Geprüft wird pro Seite: genau ein H1, Titel + Beschreibung, Sprache (de-AT / ro) und Sprachwechsel, keine
# Editor-Marker, keine ungerenderten Literale, jedes interne Link-Ziel existiert,
# jeder Anker (#id) existiert auf der Zielseite. „Platzhalter" ist nur ein Hinweis.
# Exit 1 bei Fehlern. Löszt nie .astro/ (der Editor-Daemon hält dort seinen Zustand).
set -uo pipefail
cd "$(dirname "$0")/.."

BASE="${BASE:-/grillory}"
LOG="${TMPDIR:-/tmp}/grillory-check-build.log"
rm -rf dist
if ! env -u CARET_EDIT BASE="$BASE" pnpm run build >"$LOG" 2>&1; then
  echo "❌ Build fehlgeschlagen — $LOG"
  tail -20 "$LOG"
  exit 1
fi

BASE="$BASE" python3 - <<'PY'
import glob, html as H, os, re, sys

BASE = os.environ.get('BASE', '/grillory').rstrip('/')
pages = sorted(glob.glob('dist/**/index.html', recursive=True))
errors, hints = [], []

def site_path(file):
    rel = os.path.relpath(os.path.dirname(file), 'dist')
    return '/' if rel == '.' else '/' + rel.replace(os.sep, '/') + '/'

def visible(html):
    body = re.search(r'<main\b[^>]*>([\s\S]*?)</main>', html)
    t = body.group(1) if body else html
    t = re.sub(r'<(script|style|svg)\b[\s\S]*?</\1>', ' ', t)
    return H.unescape(re.sub(r'<[^>]+>', ' ', t))

rows = []
for f in pages:
    html = open(f, encoding='utf8').read()
    path = site_path(f)
    errs = 0
    def bad(msg):
        global errs
        errors.append(f'{path}: {msg}'); 
    title = re.search(r'<title[^>]*>([^<]*)</title>', html)
    if not title or not title.group(1).strip(): bad('kein <title>')
    desc = re.search(r'<meta\s[^>]*name="description"[^>]*content="([^"]*)"', html)
    if not desc or not desc.group(1).strip(): bad('keine meta description')
    h1 = len(re.findall(r'<h1[\s>]', html))
    if h1 != 1: bad(f'{h1}× H1 (erwartet 1)')
    want = 'ro' if path.startswith('/ro/') else 'de-AT'
    if f'<html lang="{want}"' not in html: bad(f'lang="{want}" fehlt')
    twin = path[3:] if want == 'ro' else '/ro' + path
    if f'href="{BASE}{twin}"' not in html: bad(f'Sprachwechsel fehlt → {twin}')
    if 'data-caret' in html: bad('data-caret-Marker im Build')
    if re.search(r'(href|src)="\{', html): bad('ungerenderte {…}-Literale')
    if f == 'dist/index.html' and f'href="{BASE}/favicon.svg"' not in html:
        bad(f'Basis-Präfix {BASE} fehlt')
    # links + anchors
    page_dir = os.path.dirname(f)
    for href in sorted(set(re.findall(r'href="([^"]+)"', html))):
        if re.match(r'^(https?:|mailto:|tel:)', href):
            continue
        target_html, anchor, target = html, None, path
        rest = href
        if rest.startswith('#'):
            anchor = rest[1:]
        else:
            if rest.startswith(BASE + '/') or rest == BASE + '/':
                rest = rest[len(BASE):]
            elif rest.startswith('/'):
                bad(f'Link ohne Basis-Präfix: {href}'); errs += 1; continue
            if not rest.startswith('/'):
                # relativer Link aus Markdown (z. B. "muellordnung/") — vom Seitenverzeichnis aus auflösen
                head, _, a = rest.partition('#')
                rest = '/' + os.path.normpath(os.path.join(os.path.relpath(page_dir, 'dist'), head)) + ('#' + a if a else '')
            target, _, a = rest.partition('#')
            if a: anchor = a
            t = target.lstrip('/')
            cand = os.path.join('dist', t) if t else 'dist/index.html'
            if os.path.isdir(cand): cand = os.path.join(cand, 'index.html')
            if not os.path.isfile(cand):
                bad(f'toter Link → {href}'); errs += 1; continue
            # Only HTML pages are read (for anchors) — images, fonts, icons are files, not pages
            target_html = open(cand, encoding='utf8').read() if (cand.endswith('.html') and cand != f) else html
        if anchor and f'id="{anchor}"' not in target_html:
            bad(f'Anker fehlt: {href}'); errs += 1
    text = visible(html)
    words = len(text.split())
    ph = text.count('Platzhalter')
    if ph: hints.append(f'{path}: {ph}× „Platzhalter"')
    rows.append((path, (title.group(1).strip() if title else '—')[:46], h1, words, errs))

# Rumänisch: jede deutsche Datei hat eine Übersetzung (sonst steht dort der deutsche Text), keine verwaiste
de = {os.path.relpath(f, 'src/content') for f in glob.glob('src/content/**/*.md', recursive=True)}
ro = {f[3:] for f in de if f.startswith('ro/')}
de = {f for f in de if not f.startswith('ro/')}
for f in sorted(de - ro): hints.append(f'ro/{f} fehlt — die rumänische Seite zeigt dort Deutsch')
for f in sorted(ro - de): errors.append(f'src/content/ro/{f}: kein deutsches Gegenstück')

w = max(len(r[0]) for r in rows) if rows else 10
print(f'{"Seite":<{w}}  {"Titel":<48} H1  Wörter  Fehler')
for path, title, h1, words, errs in rows:
    print(f'{path:<{w}}  {title:<48} {h1:>2}  {words:>6}  {"✓" if errs == 0 else "✗ " + str(errs)}')
for h in hints: print('Hinweis: ' + h)
print()
for e in errors: print('✗ ' + e)
print('════════════════════════════════════════')
print(f'ERGEBNIS: {len(rows)} Seiten, {len(errors)} Fehler')
sys.exit(1 if errors else 0)
PY
