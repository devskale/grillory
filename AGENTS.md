# AGENTS.md — Grillory (Hausverwaltung)

Statische **One-Pager-Website** für **Grillory**, eine Hausverwaltung. Erst ein
Entwurf unter **`https://rokkasa.com/grillory/`** — die Texte kommen Schritt für
Schritt dazu, editierbar per **CaretCMS** mit **Staging-Flow**. Alles hier ist ein lebendes Dokument.

## Stack

- **Astro 7**, static output → `dist/`. Datei-basiertes Routing aus `src/pages/`.
  Kein Framework-Runtime, **Zero-JS**.
- **CaretCMS** (`@caretcms/core`) — Inline-Editing auf der Seite + Studio, nur
  bei `CARET_EDIT=1` gebunden (Editor-Devserver). **Läuft auf dem Upstream-`main`**
  (siehe unten „Caret aus dem Upstream-Worktree").
- **pnpm** für alles. Node ≥ 22.12.
- **Sprache**: de-AT Inhalte, englischer Code.
- Gleicher Aufbau wie die Schwester-Sites im `www`-Verzeichnis:
  `src/data/site.js` als Single Source, Content-Collections in `src/content/`,
  Design-Tokens in `src/styles/global.css`, Self-Hosted-Fonts (`@fontsource`).
- Neuer One-Pager nach diesem Muster: `../_scaffold/onepager/` (noch auf npm 0.7.2).

## Commands

```bash
pnpm install
pnpm dev            # ansehen:  http://localhost:4321/grillory/   (base = /grillory)
pnpm dev:cms        # EDITOR + HOOK:  http://localhost:4321/ · Login /admin
pnpm cms:stop       # Editor-Daemon und Hook stoppen
pnpm build          # → dist/  (dist/ WIRD unter /grillory/ ausgeliefert)
pnpm preview        # Build lokal ausliefern: http://localhost:4321/grillory/
pnpm ship stage     # Staging von Hand deployen (analog live;  --dry = ohne Upload)
                    # (heißt ship: `pnpm deploy` ist ein eingebautes pnpm-Kommando und erreicht das Skript nicht)
pnpm check         # Build + Seiten-Checks (ein H1, Titel, Links, Anker, Marker, Präfix)
pnpm verify        # die Seite im echten Browser prüfen: 6 Breiten (320, 360, 390, 768, 1024, 1280), Netzwerk, JS, Überlauf, Layout-Regeln
pnpm verify --dev  # dasselbe gegen den laufenden Editor-Server (inkl. /admin)
pnpm shoot <css>   # einen Abschnitt fotografieren (--page, --card, --phone, --scale, --dev)
pnpm page /hausordnung/ [--outline] [--json] [--source local|staging|live]   # gerenderte Seite lesen
pnpm changes       # wo steht Inhalt: Editor-Entwürfe (+Diff), uncommittete Dateien, Staging/Live
pnpm content …     # Quelle lesen/editieren: list · show · get · set · body · new (mit Schutz)
BASE= pnpm build    # Root-Build (falls die Seite je auf eine eigene Domain wandert)
```

**Astro 7.5 läuft `astro dev` als Daemon im Hintergrund**: `pnpm exec astro dev status | logs | stop`.
**`.astro/` nie löschen, solange der Editor läuft** — dort liegt der Daemon-Zustand; ohne ihn
meldet `astro dev stop` „No dev server running", der Port bleibt aber belegt (dann Lauscher per
`lsof -nP -iTCP:4321 -sTCP:LISTEN` finden und genau diese PID killen). Builds neben dem laufenden
Editor sind okay (`rm -rf dist` genügt — macht `scripts/deploy.sh` so).

## Workflow: Entwurf → Staging → Live

In diesem Projekt heißt **„Publish" nur eines: die Seite geht online.** Carets eigener
Publish geht auf **Staging** und heißt im Editor durchgehend „Send to staging".

| Schritt | Wo | Was passiert |
|---|---|---|
| Save | Editor | persönlicher Entwurf (nur dieser Browser), liegt in `.caret/drafts/` |
| **Send to staging** | Caret-Button | Webhook an den Hook → Content-Commit (einer je Lauf) + Push nach GitHub → Build `BASE=/grillory-stage` → Deploy auf den Server → `https://rokkasa.com/grillory-stage/` |
| **Publish · go live** | schwarzes Widget unten links im Editor oder http://localhost:4398/ | Build `BASE=/grillory` aus dem **committeten** Stand → Deploy auf den Server → `https://rokkasa.com/grillory/` |

- **Login:** das lokale Editor-Passwort steht nur in `grillory/.env` (`CARET_EDIT_PASSWORD`, nicht
  getrackt; Vorlage `.env.example`). Abruf: `cat grillory/.env`. Server lauscht auf 127.0.0.1. Nie
  committen, nie auf einen Host kopieren; der gehostete Editor bekommt ein eigenes Passwort + `CARET_SESSION_SECRET`.
  **Keine Credentials im Repo** (öffentlich): auch kein Demo-Wert in der Doku — steht er doch mal
  drin, Wert wechseln und rausnehmen.
- **Editierbar** ist alles mit `data-caret`-Marker (Hero, Abschnitts-Titel/Kicker, Kontakt)
  und automatisch der Markdown-Rumpf der Abschnitte (Absätze, Listen, H3). Studio
  (`/admin/cms`): Abschnitte anlegen / löschen / Reihenfolge (schreibt `order`).
- **Hook** `scripts/publish-hook.mjs`: lauscht `127.0.0.1:4398`, Token aus `.env`
  (`PUBLISH_HOOK_TOKEN`), `authorization: Bearer …`; startet mit `pnpm dev:cms`. Status:
  `node scripts/publish-hook.mjs --status`, Seite http://localhost:4398/, Log `.hook/hook.log`.
  Läuft er nicht, zeigt der Editor „staging site was not updated" — der Entwurf ist trotzdem
  in den Dateien; `pnpm dev:cms`, dann erneut senden (oder auf der Hook-Seite „Staging neu deployen").
- **Deploy** `scripts/deploy.sh stage|live [--dry]`: immer CMS-freier Build (CARET_EDIT wird
  entfernt), Checks am gerenderten `dist/` (richtiges Präfix, keine Marker, keine Literale),
  rsync auf den Server (Host und Verzeichnis stehen in der nicht getrackten `.env`), atomarer Swap
  über `/tmp`, Rechte `a+rX` (rsync -a übernimmt sonst die 700
  des mktemp-Quellordners → nginx 403). `live` verlangt einen sauberen Tree.
- **Rollback:** `git revert <Content-Commit>` + „Publish · go live".
- **GitHub:** Repo `devskale/grillory` (`origin`, **öffentlich**). Darum gilt: keine Credentials und keine
  Infrastruktur im getrackten Bestand. Content-Commits des Hooks
  pusht der Hook selbst; Code-Commits pusht, wer sie macht (`git push`).
- **Auslieferung: GitHub Pages** (Eigentümer, 21.12.: „github served die seite“). Workflow
  `.github/workflows/pages.yml` baut bei jedem Push auf `main` (`pnpm check`, `SITE_URL=https://devskale.github.io`)
  und veröffentlicht über `actions/deploy-pages` → **https://devskale.github.io/grillory/**. Das Repo ist öffentlich,
  Actions-Minuten sind damit frei.
- **Rokkasa zeigt hin:** `rokkasa.com/grillory/…` ist ein permanenter Redirect auf Pages (nginx-Snippet
  `/etc/nginx/snippets/grillory-redirect.conf`, in beide server-Blocks von `sites-enabled/default` eingebunden —
  Infrastruktur, steht nicht im Repo). Achtung: `$request_uri` beginnt schon mit `/grillory/`, das Ziel darf es nicht
  wiederholen (21.12.: kurz `/grillory/grillory/` → 404).
- **Nicht indexieren — bewusst und unabhängig vom Draft-Flag** (Eigentümer: „bitte nicht von Google indexieren“):
  `noindex, nofollow, noarchive` auf jeder Seite (`INDEXABLE=1` wäre der einzige Ausweg), `public/robots.txt`
  mit `Disallow: /` (Pages liefert sie aus), **keine** Sitemap (nur bei `INDEXABLE=1`). `draft: true` bleibt
  darüber für den Entwurf-Banner — ihn wegzunehmen ist eine eigene Entscheidung, die Indexierung öffnet er nicht.
- **Server-Einrichtung** (Verzeichnisse, robots.txt am Origin, Deploy-Rechte) ist Infrastruktur und steht
  **nicht im Repo**, sondern in `~/configs/nginx/grillory-rokkasa.md`. Rokkasa liefert `/grillory/` nicht mehr selbst
  aus (`pnpm ship live` ist damit gegenstandslos; `pnpm ship stage` legt weiter nach `/grillory-stage/` ab).
- **Gate:** Caret ist nur bei `CARET_EDIT=1` gebunden. Ohne Env ist der Build CMS-frei und
  **byte-identisch** zum `CARET_EDIT`-Build. Check: Build sichern → `rm -rf dist &&
    CARET_EDIT=1 pnpm build` → `diff -r`. Token und Widget stehen in keinem Build
  (`grep -rl -E 'live-widget|4398' dist` → leer).
- **Groundhog-Day**: zeigt der Editor alten Content, liegt ein
  Draft-Overlay drüber → `pnpm cms:stop`, `rm -rf .caret .caretcms`, `pnpm dev:cms`.

## Caret aus dem Upstream-Worktree

`@caretcms/core` ist per `link:../caretcms-upstream/packages/core` verknüpft — ein
**Git-Worktree von `../caretcms`** auf Branch `upstream-main`, der `upstream/main`
(web-stacked/caretcms) folgt. Genutzt: Commit `571238b` (2026-11-25), funktional
identisch mit npm 0.7.2 (dort nur `export` an einer Testfunktion, Doku, Repo-Hooks).

- Im Repo ist `dist/` nicht eingecheckt und das Paket hat kein `prepare`, das baut —
  deshalb **nach jedem Update selbst bauen**:
  ```bash
  git -C ../caretcms-upstream pull --ff-only
  npm install -w @caretcms/core --no-audit --no-fund && npm run build -w @caretcms/core   # in ../caretcms-upstream
  pnpm cms:stop && pnpm dev:cms                                                           # in grillory/
  ```
  Danach die 81 Wörterbuch-Schlüssel gegen den neuen Build prüfen (Meldungen in
  `packages/core/{dist,static}` nach `"<key>":` durchsuchen) und einen Staging-Lauf machen.
- Das Skeleton/der Deploy brauchen Caret **nicht** (CMS-freier Build) — der Link ist nur
  auf dem Editor-Rechner nötig.
- Der eigene Fork `devskale/caretcms` ist für das Betreiben nicht mehr nötig: seine
  Runtime-Fixes sind upstream (PR #6 vom 17.09., PR #17 vom 23.11.), nur die
  Verpackungs-Commits (dist bauen für Git-Installs) hat upstream nicht übernommen.

## Wo die Texte hinkommen

| Was | Datei | Inhalt |
|-----|-------|--------|
| Hero, Kontakt-Aufforderung, Meta-Description | `src/content/site/grillory.md` | Frontmatter-Felder (Schema in `src/content.config.ts`) |
| **Seitenabschnitte** (Leistungen, Über uns, …) | `src/content/sections/*.md` | Frontmatter `title` / `kicker` / `order`, Rumpf = Markdown |
| **Kontakte** (Hausverwaltung, Hausbetreuung …) | `src/content/contacts/*.md` | eine Datei je Funktion: `role`, `name`, `street`/`zip`/`city`, `email`, `email2`, `phone`, `whatsapp`, `note`, `order` — **nur verifizierte Daten**; leere Felder werden nicht gerendert |
| **FAQ** der Startseite | `src/content/faqs/*.md` | eine Datei je Frage: `q`, `a`, `order` — Antworten verweisen auf die Ordnungen |
| **Tonnen der Müllordnung** (Trenn-Hilfe „Was gehört wohin?") | `src/content/waste/*.md` | eine Datei je Tonne oder Abfallart: `title`, `icon` (Schlüssel aus `src/lib/icons.ts`), `where`, `home` (steht im Haus), `accepts` / `rejects` (✓ hinein / ✗ nicht hinein — beides nur **Stichworte**, keine Pfeile, keine Ziel-Icons; max. 3 ✓, max. 2 ✗ in einer Zeile — less is more, Eigentümer 20.12.), `gallery` (Bilder mit Beispielen, „icon:Name|Beispiele“), `examples` (1–3 Wörter, derzeit ungenutzt — die Karten tragen die `accepts`), `info` (URL der MA-48-Seite dieser Tonne, seit 22.12. **nicht mehr angezeigt** — so wenig Text wie möglich; das Mist-ABC ist am Seitenende verlinkt), `note`, `mobile` + `mobileCoords` (Sammelstelle nur an Terminen, z. B. mobile Problemstoffsammlung — **Termine jährlich prüfen**, wien.gv.at „mobile Problemstoffsammlung“), `places` (nächste öffentliche Tonnen, „Adresse (Hinweis)“) + `coords` (gleiche Reihenfolge, „lon,lat“ aus OGD `ALTSTOFFSAMMLUNGOGD`/`MISTPLATZOGD` → angezeigt wird nur die nächste, im Kartenkopf als Knopf „🚶 150 m“ = Fußweg im Stadtplan ab dem Haus, Abstand Luftlinie auf 10 m gerundet; mit `allPlaces: true` alle Orte mit Namen, z. B. Pfand „Eurospar → 70 m · Hofer → 100 m“), `order` — **Stichworte statt Sätze**, Listen nach MA 48 (Mist-ABC) |
| **„So nicht“ der Müllordnung** | `src/content/donts/*.md` | ein Foto aus dem Haus je Datei: `kind: dont`, `image` (in `src/assets/donts/`), `alt`, `title` (was falsch ist, eine kurze Zeile). Fotos **ohne Metadaten** (`magick -strip`), keine Personen, keine Namen an Türen |
| Brand, Entwurf-Flag, Firmierung | `src/data/site.js` | `name` („Waldherr“), `tagline` („Hausverwaltung“), `draft`, `legalName` (Impressum) — keine Kontaktdaten mehr |

Neuer Abschnitt = neue `.md` in `src/content/sections/` (oder im Studio anlegen). Die Nav
holt ihre Anker automatisch aus den Abschnitten.

**Nichts erfinden:** leere Kontaktfelder werden nicht gerendert, JSON-LD gibt es erst mit
echten Daten. Abschnitttexte der Startseite sind noch Platzhalter.

**Beschriftungen außerhalb editierbarer Elemente:** Was im Editor anklickbar ist
(`data-caret`), enthält nur den Feldwert. Feste Vorgänger wie „E-Mail“, „WhatsApp“ stehen in einem
eigenen `<span class="contact-label">` davor — sonst speichert ein Klick das Label mit im Feld.

## Verifizierte Fakten (vom Eigentümer genannt, 19.12.2026)

- Hausverwaltung: **seit 2001**, und zwar **ausschließlich für dieses Haus** — es gibt keine anderen Objekte.
  Texte dürfen also nicht wie eine Verwaltung klingen, die neue Mandate sucht (keine „Leistungen für Eigentümer“-Werbung).
- Hausverwaltung und Hausbesitzer sind **dieselben** (Eigentümer, 23.12.2026) — keine Texte, die beide trennen.
- Haus: **Grillgasse 22, 1110 Wien** (Postleitzahl laut Stadtmessungsamt Wien bestätigt).
- **Eckhaus, sieben Wohnungen:** Erdgeschoß 1, 2, 3; Obergeschoß 11, 12, 13, 14
  (`src/content/floors/`, angezeigt auf der Seite `/das-haus/`).
- **Foto des Hauses:** lokal `bilder/` (gitignored: EXIF mit GPS, Passanten) — Vorlage für die Skizze.
  Laut Foto (vom Eigentümer bestätigt: **zwei Geschoße**, EG + 1 OG — eine Bildbeschreibung zählte fälschlich drei):
  Satteldach mit Schornsteinen, zweifarbig (helles EG, dunkles OG), Eckeingang mit Gitter, vier Fenster je Fassade.
  Bild auf der Seite: Illustration vom Eigentümer (Gemini generiert, Original lokal in `bilder/`,
  `Gemini_Generated_Image_2f59224b33de83c9.jpeg`), als Web-Kopie in `public/images/`.
- Altkleider-Container im öffentlichen Raum sind in Wien ab 1.1.2027 verboten (Presse Stadt Wien, 17.12.2026) —
  gut erhaltene Kleidung: Gut-Kleider-Box am Mistplatz, 48er-Tandler, Caritas, Volkshilfe; kaputte: Restmüll.
- Kontakte: siehe `src/content/contacts/` — Hausverwaltung Stefan Waldherr (WhatsApp +43 664 2250390),
  Hausbetreuung Johann Waldherr. Im Haus nur **Restmüll- und Papiertonnen**.
- Nicht bekannt und deshalb nirgends behauptet: Firmierung (Impressum), Telefonnummer der Hausbetreuung,
  Mitgliedschaften, freie Wohnungen.

## Startseite: eine Seite fürs Haus

Reihenfolge (nach dem Vorbild Wiener Hausverwaltungen: Zielgruppen sofort trennen):

1. **Kopf:** Adresse (`heroKicker` „Waldherr Hausverwaltung · seit 2001“, `heroTitle` „Grillgasse 22“,
   `heroLead` „1110 Wien“), zwei Buttons — „Anfrage“ (`heroRequest`, E-Mail an die Hausbetreuung) und
   „Überblick“ (`heroCta`, zur Seitenliste) — und das **Bild** des Hauses
   (`heroImage` → `public/images/haus-grillgasse-22.jpg`, 1000×750; im Editor ersetzbar). Der Hero nutzt die
   gemeinsame Container-Breite (`--maxw`), Spalten 4 : 6, damit das Bild groß ist. Darin fliegen ab und zu drei
   gezeichnete Vögel (`.bird`: zwei Bögen in Tinte, gestaffelt in Größe, Höhe und Tempo) — nur CSS, bei
   `prefers-reduced-motion` aus; gezeichnet, weil das Bild eine Zeichnung ist (bewusst kein 3D-Icon).
2. **Für Mieterinnen und Mieter** (`docsTitle`/`docsLead`): Hausordnung mit Anhängen plus
   „Anliegen oder Schaden melden“ (`anliegenButton`) → E-Mail an die Hausbetreuung.
3. **Die Hausverwaltung für dieses Haus:** der Abschnitt `sections/10-leistungen.md` (editierbar).
4. **FAQ** (`faqTitle` + `content/faqs`), 5. **Kontakt** (beide Ansprechpersonen, mit E-Mail und WhatsApp).

Nicht übernommen (fehlende Fakten bzw. Backend): Rezensionen, Eigentümer-Login, Online-Formulare, Notfallnummer.
Eine eigene „Anfrage Wohnung“-Sektion gab es kurz und wurde als redundant entfernt (die Kontakte decken das ab).

## Eigene Seiten: Hausordnung + Anhänge

- **Eine Datei = eine Seite** in `src/content/docs/`. Dateiname = URL-Slug. `parent` hängt eine
  Seite unter eine andere (nur eine Ebene): `muellordnung.md` mit `parent: hausordnung` →
  `/hausordnung/muellordnung/`. `order` sortiert, `kicker`/`description` wie auf der Startseite.
  `floors: true` zeigt auf der Seite die Geschoße mit Wohnungsnummern aus `content/floors/` (Seite `/das-haus/`).
  `lead` ist der Einleitungssatz unter dem Titel; `guide: waste` rendert die Trenn-Hilfe aus
  `content/waste/` zwischen Lead und Text (`WasteGuide.astro`) — in zwei Bereichen nach dem Feld `home`.
- **Der Text ist der Markdown-Rumpf** (Absätze, Überschriften ab `##`, Listen, **fett**) und im
  Editor direkt editierbar. **Hausordnung so einfach wie irgend möglich**
  (Eigentümer, 23.12.): kurze Stichworte, „uns“ statt „die Hausverwaltung“, keine Amtssprache, gedruckt höchstens 2 Blatt.
  Bei „Tiere“ muss die Ausnahme für übliche Kleintiere ausdrücklich dastehen, sonst kann die Erlaubnis-Regel ungültig sein (OGH 2 Ob 73/10i).
- **Neue Seite:** Datei anlegen oder im Studio („Seiten“ → neu). Danach den Editor neu starten
  (`pnpm cms:stop && pnpm dev:cms`) — der Daemon lädt neue Routen und Collections nicht nach.
- Die Startseite listet die obersten Seiten samt Anhängen im Block „Hausordnung“ (`docsTitle`,
  `docsLead` in `site/grillory.md`); die Nav zeigt die obersten Seiten auf jeder Seite.
- **Müll- und Parkplatzordnung: so wenig Text wie möglich** (Eigentümer, 22.12.). Parkplatzordnung = Listen „So ja“ /
  „So nicht“: die Überschriften-IDs `so-ja` / `so-nicht` geben Kachel und ✓/✗-Listenzeichen (CSS). Titel unter einem ✗
  nennen das Falsche („Müll am Boden“), nie „Kein …“ (doppelte Verneinung).
- **Müllordnung = Kacheln in zwei Bereichen** (Eigentümer, 22.12.: „wirkt überladen, UX neu denken“). „Im Haus“ ist als
  Haus mit Dach gezeichnet (CSS, grün), daneben „Öffentliche Sammelstellen“ (blau) — kein Haus-/Pin-Zeichen auf den
  Kacheln, das wäre doppelt. **Kachel = ein ✓ mit 3 Zeilen (`accepts`), ein ✗ mit 1 Zeile (`rejects`), 1 Tipp (`tip`)** — Name, Wörter und
  Tipp an einer linken Kante, die Zeichen mittig unter dem Bild;
  Bild links, daneben Name und Entfernung — die Entfernung ist der Link zum Fußweg im Stadtplan. Nichts zum Aufklappen.
  `pnpm verify`: `tileLines`. Darunter drei Fotos „So nicht“ mit einem ✗ und einer Zeile. `note`, `mobile`, `gallery`,
  `where` und `allPlaces`-Namen stehen in den Dateien, werden aber nicht angezeigt.
- **Problemstoffe-Termine 2027** (mobile Sammelstelle Gottschalkgasse, 190 m) stehen im Rumpf von `docs/muellordnung.md` und in
  `mobile` von `waste/80-sondermuell.md` — jedes Jahr an beiden Stellen erneuern.
- **Alles auf einer Seite** (Eigentümer, 22.12.: „super Idee“): am Computer (1280 × 800; geprüft werden 900 px:
  35 px Entwurf-Hinweis fallen mit dem Live-Gang weg, der Rest sind die größeren Abstände, Eigentümer 22.12.) passt die ganze
  Müllordnung fast ohne Scrollen auf den Bildschirm, alle Kacheln sind gleich groß — `pnpm verify`: `oneScreen`, `tileSize`.
  Darum: jede Zeile höchstens etwa 18 Zeichen, Foto-Text im Bild, Zeiten und Links am Computer neben den Fotos (Fotos nie flacher als 16:9).
- **Karte auf der Müllordnung** (Eigentümer, 24.12.: „sehr hilfreich“): ganz unten, `PlacesMap.astro`. Ein eigenes Bild
  (`src/assets/map/`, von basemap.at, Quellenangabe bleibt drauf), keine Einbettung. Nummern und Liste kommen aus `coords` in
  `content/waste/`; ändert sich ein Standort, zeichnet `pnpm pdf` das Bild neu.
- **Keine Redundanz:** keine Brotkrumen, auf Anhang-Seiten keine Liste der anderen Seiten (das Menü reicht).
- **Breiten in Stufen, nicht in vw** (Eigentümer, 22.12.): Müllordnung unter 340 px 1 Kachel je Reihe, ab 340 2, ab 600 3 (Haus darüber,
  genau 2 Kacheln breit), ab 1000 Haus neben den Sammelstellen. Menü ab 1100 einzeilig, darunter Links als eine wischbare Zeile.
- **Drucken / PDF** (Eigentümer, 22.12.): `styles/print.css`, A4. Knopf „Drucken“ neben dem Titel jeder Dokumentseite (`window.print()` —
  die einzige Zeile Script der Site). Gedruckt wird ohne Menü, Knöpfe und Entwurf-Hinweis, mit Farben, Adresse und einem **QR-Code zur
  selben Seite** (`PrintHead.astro`, beim Build als SVG gezeichnet, Adresse = canonical). Müll- und Parkplatzordnung = genau ein Blatt;
  `pnpm verify` zählt die Blätter (`print.maxSheets`).
  Fertige Aushänge der Müllordnung (de/ro, QR auf Pages; Blatt 2 = Karte der Sammelstellen, `lib/poster.mjs`, Grundkarte basemap.at — Quellenangabe muss draufbleiben) liegen in `docs/pdf/`: nach jeder Änderung daran `pnpm pdf` (baut `dist/` mit Pages-Adresse) und mit-committen.
- **Zweite Sprache: Rumänisch** (Eigentümer, 22.12.) unter `/ro/…`, gleiche Slugs; der Sprachwechsel „De / Ro“ steht im Kopf jeder Seite (aktive Sprache unterstrichen).
  Deutsch ist die Quelle. `src/content/ro/<collection>/<id>.md` enthält **nur** übersetzte Felder und den übersetzten Rumpf —
  Adressen, Koordinaten, Icons, Reihenfolge kommen immer aus der deutschen Datei. Feste Wörter der Vorlagen: `ui` in `lib/i18n.ts`.
  - **Wer einen deutschen Text ändert, ändert die rumänische Datei mit** (Termine der Problemstoffe: auch `ro/docs/muellordnung.md`).
    Fehlt eine Übersetzung, steht dort der deutsche Text; `pnpm check` meldet das als Hinweis. Veraltete Übersetzungen meldet nichts.
  - Rumänisch wird agentisch gepflegt (`pnpm content set ro/waste/10-restmuell tip "…"`), nicht im Editor: `caret()` setzt die
    Marker nur auf deutschen Seiten, sonst schriebe ein Klick in die deutsche Datei.
  - Zeichen ș/ț mit Komma, nie ş/ţ mit Cedille. Geist Sans hat kein Latin-Ext → `styles/fonts-latin-ext.css`.
  - Icons der Dokumentseiten hängen an der Überschrift-ID: rumänisches Stichwort steht je Regel in `:is(…)`.
- Layout bewusst schlicht (`DocLayout.astro`) — Visuelles kommt später.

## Zwei Wege, die Seite zu ändern

**A — Editor (CaretCMS).** `pnpm dev:cms` → `/admin` → Text anklicken → Save → „Send to staging“
→ „Publish · go live“. Für alle, die am Bildschirm schreiben.

**B — Agentisch.** Der Agent liest, editiert und prüft direkt an den Dateien, mit diesen Befehlen:

1. **Stand:** `pnpm changes` — welche Entwürfe im Editor offen sind (mit Alt/Neu), welche Dateien
   uncommittet sind, ob Staging = HEAD ist. Vor jedem Editieren: ein offener Entwurf am selben
   Eintrag heißt, die Datei nicht anfassen (`pnpm content …` verweigert das ohne `--force`).
2. **Lesen:** `pnpm content list` (alle Einträge) · `pnpm content show docs/hausordnung` (Quelle
   und URLs) · `pnpm page /hausordnung/ --outline` (gerendert: Titel, Beschreibung, Gliederung,
   Wortzahl; `--json` für maschinell, `--source staging|live` für die Quelle).
3. **Editieren:** `pnpm content set docs/hausordnung kicker "…"` (ein Frontmatter-Feld,
   YAML-sicher) · Listen als JSON: `pnpm content set waste/10-restmuell accepts '["…", "…"]' --json`
   (ersetzt die ganze Blockliste) · `pnpm content body docs/hausordnung --set --stdin` oder `--append` ·
   `pnpm content new docs <slug> --title "…" --parent hausordnung`. Die Skripte quoten Werte
   selbst, schreiben erst nach erfolgreichem Parse-Check und prüfen `parent`. Wer von Hand
   editiert, beachtet die drei Regeln unter „Editieren“ unten.
4. **Prüfen:** `pnpm check` (Build + strukturelle Checks am gerenderten `dist/`) → `pnpm page …`
   lesen → `pnpm ship stage` (oder ein „Send to staging“ im Editor) → Staging-URL ansehen.
5. **Committen** mit expliziten Pfaden (oder den Hook committen lassen). **Live nur auf Ansage**
   (`pnpm ship live` oder „Publish · go live“).

Zusammenspiel A ↔ B:

- Nicht dieselbe Datei gleichzeitig im Editor und agentisch ändern. Caret hält beim „Send to
  staging“ einen Eintrag zurück, dessen Datei sich inzwischen geändert hat, und zeigt den Text
  zum Kopieren.
- **Unsichtbare Bindungszeichen:** In angemeldeten Editor-Anfragen hängt Caret an Textwerte
  Zeichen aus dem Unicode-Tags-Block an. Alles, was Code vergleicht oder nachschlägt (z. B.
  `parent`) und alles, was in Attribute geht (`<title>`, meta, href), durch `cleanText()`
  (`src/lib/clean.ts`) schicken — bewusst ohne Caret-Import, der CMS-freie Build bleibt CMS-frei.

## Project Structure

```
astro.config.mjs        ← base (Default /grillory, Env BASE), site, Caret-Gate, Webhook, vite.define
scripts/
  deploy.sh             ← stage|live: Build + Checks + Deploy (Host/Webroot aus .env)
  publish-hook.mjs      ← Staging/Live-Hook (127.0.0.1:4398)
  lib/dotenv.mjs        ← .env-Leser für Config und Hook
  lib/editor-dictionary.mjs ← Caret-Meldungen: „Send to staging" statt „Publish" (81 Schlüssel)
  check.sh             ← pnpm check: Build + Seiten-Checks am gerenderten dist/
  verify.mjs           ← pnpm verify: Headless-Chrome (CDP), Fälle in fixtures/verify.json, Regeln in lib/page-checks.js
  shoot.mjs            ← pnpm shoot: Abschnitt aus gemessener Position fotografieren
  lib/browser.mjs      ← Headless-Chrome über CDP (nur Node ≥ 22, kein Puppeteer)
  read-page.mjs        ← pnpm page: gerenderte Seite als Text/Gliederung ausgeben
src/
  pages/index.astro, pages/ro/index.astro ← nur <HomePage />
  components/HomePage.astro  ← Startseite: Haus/Skizze · Für Mieter · Verwaltung · FAQ · Kontakt
  pages/[...path].astro ← jede Dokumentseite: /<slug>/ bzw. /<parent>/<slug>/
  layouts/BaseLayout.astro   ← EINZIGER <head> (SEO, Fonts, Canonical, robots) + LiveWidget
  layouts/DocLayout.astro     ← Dokumentseite: Titel, Lead, Slot „guide", Text, Anhänge
  components/Nav.astro, Footer.astro, LiveWidget.astro (Guard), LiveWidgetPanel.astro
  components/WasteGuide.astro ← Müllordnung: Haus + Öffentliche Sammelstellen (Kacheln), darunter Fotos „So nicht“
  components/BinCard.astro    ← eine Kachel: Bild, Name, Entfernung, 3 Beispiele, Tipp; offen: Weg, ✗, Zeiten
  components/RouteLink.astro  ← Link „→ 150 m“ (Fußweg im Stadtplan); Rechnung in lib/places.ts
  components/PlacesMap.astro  ← Müllordnung: Karte der Sammelstellen + Liste mit Fußwegen (eigenes Bild, lib/map.ts)
  components/PrintHead.astro  ← Kopf der gedruckten Seite: Name, Adresse, QR-Code
  components/Icon.astro       ← 3D-Icon auf App-Kachel (astro:assets) — nur die 3D-Icons
  components/Mark.astro       ← kleines Linien-Zeichen auf der Nano-Kachel — die vier Glyphen aus lib/icons.ts
  assets/icons/*.webp         ← die 3D-Icons (512×512, transparent, normalisiert) — Quelle für den Build
  content/site/grillory.md   ← Seiten-Texte
  content/sections/*.md      ← Abschnitte der Startseite
  content/docs/*.md          ← Hausordnung + Anhänge (eine Datei = eine Seite)
  content/waste/*.md         ← Tonnen der Trenn-Hilfe (eine Datei je Tonne oder Abfallart)
  content/donts/*.md         ← „So nicht“ der Müllordnung: Fotos (assets/donts/)
  content/contacts/*.md      ← Kontakte: Hausverwaltung, Hausbetreuung (eine Datei je Funktion)
  content/ro/<collection>/*.md ← rumänische Übersetzung (nur übersetzte Felder + Rumpf)
  content/faqs/*.md          ← Häufige Fragen der Startseite (eine Datei je Frage)
  content.config.ts     ← Schemas der Collections
  data/site.js          ← Brand, draft-Flag, Kontaktdaten
  lib/withBase.ts      ← JEDER root-absolute Pfad läuft hier durch
  lib/content.ts       ← Seiten-Baum (docs, parent/Anhänge) + Nav
  lib/i18n.ts          ← Sprachen: langOf(URL), href(), localize() (ro über de), ui-Wörter
  lib/clean.ts         ← unsichtbare Caret-Zeichen aus Werten entfernen (Editor-Anfragen)
  lib/icons.ts         ← Icon-Registry: 3D-Icons mit Kachelfarbe + die vier Linien-Glyphen (house, pin, check, x)
  styles/global.css    ← Tokens → Base → Komponenten
public/                 ← favicon.svg, images/ (Skizze), Caret-Uploads (public/uploads/)
```

## Konventionen

- **Keine Icon-Library, keine freien Zeichnungen** (Eigentümer, 20.12.: „keine Lucide-Icons“ — nach einem
  kurzen Versuch mit `lucide-astro` wieder raus). Die vier Linien-Zeichen der Site stehen als Glyphen in
  `lib/icons.ts` (`house`, `pin`, `check`, `x`: 24×24, Strich 2, runde Enden — eine Familie), gerendert durch
  `components/Mark.astro` auf der Nano-Kachel. Kein Abtippen fremder Icons, keine zweiten Tabellen. Einzige
  bewusste Ausnahme: die gezeichneten Vögel im Hero (`.bird`). `pnpm verify` prüft das (`icons` in
  `scripts/fixtures/verify.json`).
- **In 1 Sekunde verstehen** (Eigentümer: „unsere Mieter können kein Deutsch“): das grüne Haus mit Dach = steht im Haus,
  das blaue Feld = draußen. `pnpm verify` prüft je Kachel den Bereich gegen `home` der Tonnen-Datei (`bins.zones`).
- **3D-Icons (Apple-Stil):** einzeln generiert mit `tu@qwen-image-2-1-turbo` (fester Stil-Block:
  premium app icon, weiche Studiolicht von oben links, reiner weißer Hintergrund), freigestellt mit
  macOS Vision (`VNGenerateForegroundInstanceMaskRequest`), auf 512×512 normalisiert, Kachelfarbe
  in `lib/icons.ts` **am Objekt** gewählt (graue Tonne auf grauer Kachel verschwindet). Neues Icon =
  Datei in `src/assets/icons/` + Schlüssel in `lib/icons.ts`; ein Name ohne Datei scheitert im Build.
- **Trenn-Hilfe = Bilder statt Text** (viele Mieter lesen schlecht) — Aufbau siehe „Müllordnung = Kacheln“ oben.
  Mobile-Layout per Device-Emulation messen (CDP), nicht per Headless-Screenshot mit kleiner
  Fensterbreite: der schneidet nur die linken 390 px eines breiteren Layouts aus.

- **Ein System, keine Seiten-Sonderfälle** (Eigentümer, 20.12.2026): alle Werte sind Tokens in `global.css` —
  keine Seite setzt eigene Breiten, Abstände, Rahmen oder Ausrichtungen, keine Komponente baut ihr eigenes Flex/Grid.
  - **Breiten:** `--maxw` (One-Pager inkl. Hero) und `--docw` (Lese-Seiten; die Müllordnung mit ihren Kacheln nutzt `--maxw`); Fließtext zusätzlich in `ch` begrenzt.
  - **Abstände:** eine 4-px-Skala `--s1` … `--s9` (4, 8, 12, 16, 24, 32, 48, 64, 80 px) — kleine Schritte im Block,
    große zwischen Blöcken (`--block`, `--space`), nach Überschriften `--after-h1` / `--after-h2`; Absätze `--s4`. Einzige Ausnahme: typografische Abstände in `em`.
  - **Karten = Fläche, nie Rahmen:** `--card-bg` + `--card-pad`, `--card-border: 0`. Keine Trennlinien auf der ganzen
    Site (Nav, Hero, FAQ, Footer, Anhänge). Hover = hellere Fläche. Einzige Linien: Outline-Button, Link-Unterstreichung.
  - **Ausrichtung — zwei Primitiven, sonst nichts:** `.media` (Marke links in eigener Spalte; erste Textzeile bündig
    mit der Marken-Oberkante, alles weitere darunter in der Textspalte; `--mark-gap` setzt den Abstand, die Spalte
    passt sich der Marke an — sr-only-Elemente bleiben außen vor) für Icon-neben-Text und ✓/✗-Zeilen. `.inline`
    (eine Textzeile in einer Schriftgröße, Elemente durch „ · “ getrennt, nie umbrechend) für Ort-und-Weg-Zeilen.
    Kontaktzeilen: Label-Spalte fester Breite (`.contact-line`). Überschriften mit Kachel: eine Regel, Kachel zentriert.
  - **Prüfen = messen, nicht schauen:** Headless-Chrome über das DevTools-Protokoll, `getBoundingClientRect` /
    `getComputedStyle` am Build (Anker-Screenshots landen im Headless nicht zuverlässig; Abschnitte per
    `Page.captureScreenshot` mit `clip` aus gemessener Position). Geprüft in 1280 und 390 px: Rahmen = 0 außer
    Button/Link, Komponenten-Abstände Vielfache von 4 px, je `.media` eine linke Textkante + erste Zeile bündig +
    erwarteter Abstand, `.inline`-Textboxen gleiche Oberkante und Höhe, ✗ je Tonne ≤ 3.
  Überschriften `text-wrap: balance`, Absätze `pretty`.
  **Keine Großbuchstaben-Texte** (Regel der Einfachen Sprache): Kicker, Brotkrumen, Navigation, Beschriftungen in
  normaler Schreibweise; Mono-Großbuchstaben nur noch für die Marke („Hausverwaltung“) und den Entwurf-Hinweis.
  Navigation am Handy: wischbare Zeile unter der Marke.
- **Icons der Dokumentseiten** (Hausordnung, Parkplatzordnung): reines CSS in `global.css`, zugeordnet über die
  erzeugte ID der Überschrift — nichts im Markdown, Caret bleibt sauber. Jedes Icon ist EINE selbstständige Regel
  `.doc-body h2[id*="müll"]::before { content: ''; --h2-icon: url(…) }` (24×24-SVG, weißer Strich); Überschrift
  ohne passenden Eintrag = kein Icon. Achtung Falle: die gemeinsame Kachel-Regel („Eine Kachel für alle kleinen
  Icons", unten) darf für `::before` **kein background** setzen — sie steht später in der Datei und würde den
  Icon-Layer überschreiben (genau das hat am 20.12. die Glyphen gefressen).
- **Einfache Sprache, aber genau** (Leitfaden Lebenshilfe, ÖNORM ISO 24495-1): kurze Sätze, aktiv, keine
  Abkürzungen („Montag bis Samstag, 7 bis 18 Uhr“, nicht „Mo–Sa 7–18“), Zahlen als Ziffern, eine Information pro
  Zeile; jede Aussage mit Quelle (MA 48 Mist-ABC, BMLUK Pfand, Stadt Wien). Farben der Tonnen-Kacheln wie die
  echten Tonnen in Wien (Papier rot, Gelbe Tonne gelb, Bio braun, Restmüll grau).
- **Styling der Müllordnung schlicht:** weiße Kacheln auf dem Farbfeld, Titel fett in der Grundschrift, keine „Pillen“.
  ✓/✗ sind flache Strich-Zeichen ohne Kachel; nur das ✗ auf einem Foto und die Abschnitts-Icons der Dokumentseiten
  tragen die Verlaufs-Kachel (ihr `background` siehe oben). Genau eine ✗-Zeile je Kachel, nie ein ✗ ohne ✓.

- **Base-Pfad**: `grillory` lebt unter `rokkasa.com/grillory/`. Jeder `href`/`src` im
  Template per `withBase('/…')` — nie hardcoded (sonst 404 unter dem Präfix).
- **`render(entry)`** gibt `{ Content, headings, … }` zurück — destrukturieren, das Component
  ist NICHT der Rückgabewert (sonst `NoMatchingRenderer`).
- **Keine eingebetteten Drittanbieter:** Der Stadtplan-Wien-iframe war in der Müllordnung und blieb je nach
  Gerät weiß (schwere Fremdseite, dazu deren Besucherstatistik) — am 20.12.2026 raus (Eigentümer: „wenn Karte
  nicht geht, dann raus"). Der Weg zu den Tonnen steht als Link in jeder Karte (RouteLink → Stadtplan, öffnet
  extern). Soll je wieder etwas Drittes eingebettet werden: `<details>` mit lazy iframe, erst der Klick lädt.
- **Widget-CSS/JS**: `LiveWidgetPanel` wird nur gerendert, wenn der Hook konfiguriert ist
  (dev + CARET_EDIT) — ein bloß importiertes, nicht gerendertes Component lässt weder CSS
  noch Script in die Seite.
- **Entwurf-Modus**: `business.draft = true` → `noindex, follow` + gelber Entwurf-Hinweis.
- **Datenschutzerklärung vor Live:** Selbst gehostete Fonts, keine Drittanbieter-Einbettungen mehr; externe
  Links (Stadtplan, MA 48) laden erst beim Klick — in der Erklärung nur allgemein nennen.
- **Rechtliches**: Impressum (§ 5 ECG) und Datenschutzerklärung (DSGVO) sind eigene Seiten in
  `src/content/docs/` mit `legal: true` — dadurch nur Footer-Links, nie in der Seitenliste oder Navigation. **Vor Live:** im Impressum die Firmierung laut Firmenbuch eintragen (im Markdown markiert) und
  `legalName` in `src/data/site.js` setzen — beides ist laut Eigentümer noch nicht bekannt, nichts ist erfunden.
  - **og:image** (`public/og.jpg`, 1200×630, Zuschnitt des Hero-Bilds), `apple-touch-icon.png` (180 px),
  `@astrojs/sitemap` — alles da. (`favicon.ico` ist da: grünes Squircle mit weißem G, 64/48/32/16 px in `public/`.)
- Build-Verifikation am gerenderten `dist/`, nicht am Quelltext.

## Deploy

Drei Wege, ein Build:
- **Pages (die Seite):** push auf `main` → Workflow „Pages“ → https://devskale.github.io/grillory/.
- **Staging (Vorschau):** `pnpm ship stage` → https://rokkasa.com/grillory-stage/ (Hook/Editor „Send to staging“).
- **Rokkasa `/grillory/`:** kein Deploy mehr dorthin — Redirect auf Pages (oben).
`base` ist im Build schon richtig; nur `SITE_URL` unterscheidet Pages von Rokkasa.

## Boundaries

- **Never modify**: `node_modules/`, `dist/`, `.astro/` (lauft der Editor), `../caretcms/`
- **Never commit**: secrets, tokens, `.env`, `.caret/`, `.hook/`
- **Safe without asking**: Copy-Edits, neue Abschnitte, CSS-Tweaks
