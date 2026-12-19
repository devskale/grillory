# AGENTS.md — Grillory (Hausverwaltung)

Statische **One-Pager-Website** für **Grillory**, eine Hausverwaltung. Erst ein
Entwurf unter **`https://rokkasa.com/grillory/`** — die Hausverwaltungstexte
kommen Schritt für Schritt dazu, editierbar per **CaretCMS** (wie baumschneider).
Alles hier ist ein lebendes Dokument.

## Stack

- **Astro 7**, static output → `dist/`. Datei-basiertes Routing aus `src/pages/`.
  Kein Framework-Runtime, **Zero-JS**.
- **CaretCMS** (`@caretcms/core`) — Inline-Editing auf der Seite + Studio, nur
  bei `CARET_EDIT=1` gebunden (Editor-Devserver).
- **pnpm** für alles. Node ≥ 22.12.
- **Sprache**: de-AT Inhalte, englischer Code.
- Gleicher Aufbau wie `../skalego/` (skale.dev) und `../baumschneider/`:
  `src/data/site.js` als Single Source, Content-Collections in `src/content/`,
  Design-Tokens in `src/styles/global.css`, Self-Hosted-Fonts (`@fontsource`).

## Commands

```bash
pnpm install
pnpm dev            # ansehen:  http://localhost:4321/grillory/   (base = /grillory)
pnpm dev:cms        # EDITOR:   BASE= CARET_EDIT=1 astro dev → http://localhost:4321/ · Login /admin
pnpm build          # → dist/  (dist/ WIRD unter /grillory/ ausgeliefert)
pnpm preview        # Build lokal ausliefern: http://localhost:4321/grillory/
BASE= pnpm build    # Root-Build (falls die Seite je auf eine eigene Domain wandert)
```

**Astro 7.5 läuft `astro dev` als Daemon im Hintergrund**: `pnpm exec astro dev status | logs | stop`.
`.astro/` nicht löschen, solange der Daemon läuft — sonst verliert `astro dev stop` ihn und der
Port bleibt belegt (dann `lsof -nP -iTCP:4321 -sTCP:LISTEN` und die PID killen).

## Editieren mit CaretCMS

1. `pnpm dev:cms` → `/admin`. Ohne `CARET_EDIT_PASSWORD` gilt ein temporäres Dev-Passwort:
   `pnpm exec astro dev logs | grep -i -A3 password` (liegt in `.caret/dev-password`).
   Eigenes Passwort: `.env` mit `CARET_EDIT_PASSWORD=…` (Host-Betrieb: zusätzlich
   `CARET_SESSION_SECRET`, siehe Caret-README „Production checklist").
   **Lokal eingerichtet, nur dieser Rechner:** `grillory/.env` mit `CARET_EDIT_PASSWORD=demo` —
   Demo-Passwort zum lokalen Testen, der Server lauscht nur auf 127.0.0.1. Nie committen,
   nie auf einen Host kopieren; der gehostete Editor bekommt ein eigenes Passwort + Session-Secret.
2. Editierbar ist alles mit `data-caret`-Marker (Hero, Abschnitts-Titel/Kicker, Kontakt) **und
   automatisch der Markdown-Rumpf** der Abschnitte (Absätze, Listen, H3).
3. Studio (`/admin/cms`): Abschnitte anlegen / löschen / **Reihenfolge ändern** — Reorder
   schreibt `order` ins Frontmatter, die Seite sortiert danach.
4. **Publish schreibt direkt `src/content/*.md`** → committen nicht vergessen. Publish
   deployt nichts.

- **Gate**: Caret ist nur bei `CARET_EDIT=1` gebunden. Ohne Env ist der Build CMS-frei und
  **byte-identisch** zum `CARET_EDIT`-Build (beide strippen die `data-caret`-Marker).
  Check: CMS-freien Build wegsichern → `CARET_EDIT=1 pnpm build` → `diff -r`.
- **Groundhog-Day** (Lehre aus baumschneider): zeigt der Editor alten Content, liegt ein
  Draft-Overlay drüber → Daemon stoppen, `rm -rf .caret .caretcms`, neu starten.
- **Gehosteter Editor** (später): Carets Bootstrap redet mit **root-absoluten** Pfaden
  (`/admin`, `/api/cms`, `/__caret/*`, `/@vite`, `/node_modules`, `/@id`) — unabhängig von
  `base`. Deshalb den Editor auf Root-Base fahren (`BASE=`, macht `dev:cms`) und per nginx
  unter einem Präfix proxen — Muster: `~/configs/machines/ubugrill-timos/nginx-grill-timos.conf`
  (`/timos/timo-editor/` → `:4321/`). Auf einem geteilten Host kollidieren die Root-Pfade
  (rokkasa.com: `/api/` ist Immich) → eigener Host bzw. Subdomain für den Editor.

## Wo die Texte hinkommen

| Was | Datei | Inhalt |
|-----|-------|--------|
| Hero, Kontakt-Aufforderung, Meta-Description | `src/content/site/grillory.md` | Frontmatter-Felder (Schema in `src/content.config.ts`) |
| **Seitenabschnitte** (Leistungen, Über uns, …) | `src/content/sections/*.md` | Frontmatter `title` / `kicker` / `order`, Rumpf = Markdown |
| Kontakt + Firmendaten | `src/data/site.js` | `business.phone` / `email` / `address` / `legalName` — **nur verifizierte Daten** |

Neuer Abschnitt = neue `.md` in `src/content/sections/` (oder im Studio anlegen). Die Nav
holt ihre Anker automatisch aus den Abschnitten.

**Nichts erfinden:** leere Kontaktfelder werden nicht gerendert, JSON-LD gibt es erst mit
echten Daten. Alle aktuellen Texte sind Platzhalter.

## Project Structure

```
astro.config.mjs        ← base (Default /grillory, Env BASE), site, Caret-Gate + Studio-Config
src/
  pages/index.astro     ← die eine Seite: Hero + Abschnitte + Kontakt (data-caret-Marker)
  layouts/BaseLayout.astro   ← EINZIGER <head> (SEO, Fonts, Canonical, robots)
  components/Nav.astro, Footer.astro
  content/site/grillory.md   ← Seiten-Texte
  content/sections/*.md      ← Hausverwaltungstexte
  content.config.ts     ← Schemas der Collections
  data/site.js          ← Brand, draft-Flag, Kontaktdaten
  lib/withBase.ts      ← JEDER root-absolute Pfad läuft hier durch
  styles/global.css    ← Tokens → Base → Komponenten
public/                 ← favicon.svg, Caret-Uploads (public/uploads/)
```

## Konventionen

- **Base-Pfad**: `grillory` lebt unter `rokkasa.com/grillory/`. Jeder `href`/`src` im
  Template per `withBase('/…')` — nie `"/images/x.webp"` hardcoded (sonst 404 unter dem
  Präfix; der Timo-Deploy brauchte dafür einen Post-Fix).
- **`render(entry)`** gibt `{ Content, headings, … }` zurück — destrukturieren, das
  Component ist NICHT der Rückgabewert (sonst `NoMatchingRenderer`).
- **Entwurf-Modus**: `business.draft = true` in `src/data/site.js` → `noindex, follow` +
  gelber Entwurf-Hinweis. Vor dem Livegang auf `false`.
- **Rechtliches vor Live**: Impressum (§ 5 ECG) + Datenschutzerklärung (DSGVO) als eigene
  Seiten (LegalLayout-Muster aus `../baumschneider/`), Footer-Links erst dann.
- **Vor Live auch**: `@astrojs/sitemap` + robots.txt am Origin
  (`pi5:/var/www/rokkasa-robots.txt`, siehe `~/configs/nginx/rokkasa-unified.md` — gilt für
  **beide** Server-Blöcke; im Entwurf dort `Disallow: /grillory/`), og:image 1200×630,
  favicon.ico + apple-touch-icon.
- Build-Verifikation am gerenderten `dist/`, nicht am Quelltext
  (`grep -o 'href="/grillory/[^"]*"' dist/index.html`).

## Deploy (später — „wohin es gehört")

`dist/` komplett in das Verzeichnis kopieren, das auf `/grillory/` zeigt — ohne weitere
Anpassung, da `base` bereits `/grillory` ist. Muster: statisch auf pi5
(`/var/www/html/grillory/`) oder ein nginx `location /grillory/` auf einem anderen Host.
Kein Auto-Deploy.

## Boundaries

- **Never modify**: `node_modules/`, `dist/`, `.astro/`
- **Never commit**: secrets, tokens, `.env`, `.caret/`
- **Safe without asking**: Copy-Edits, neue Abschnitte, CSS-Tweaks
