<div align="center">

<img src="public/images/haus-grillgasse-22.jpg" alt="Zeichnung des Hauses Grillgasse 22" width="560">

# Grillgasse 22

**Die Website für ein Haus in 1110 Wien.**
Hausordnung, Müll, Parken und Kontakt. So einfach wie möglich, auf Deutsch und Rumänisch.

### [→ Website öffnen](https://devskale.github.io/grillory/)

[![Pages](https://github.com/devskale/grillory/actions/workflows/pages.yml/badge.svg)](https://github.com/devskale/grillory/actions/workflows/pages.yml)

</div>

## Seiten

| Seite | Deutsch | Română |
|---|---|---|
| Start | [öffnen](https://devskale.github.io/grillory/) | [deschide](https://devskale.github.io/grillory/ro/) |
| Das Haus | [öffnen](https://devskale.github.io/grillory/das-haus/) | [deschide](https://devskale.github.io/grillory/ro/das-haus/) |
| Hausordnung | [öffnen](https://devskale.github.io/grillory/hausordnung/) | [deschide](https://devskale.github.io/grillory/ro/hausordnung/) |
| Müllordnung | [öffnen](https://devskale.github.io/grillory/hausordnung/muellordnung/) | [deschide](https://devskale.github.io/grillory/ro/hausordnung/muellordnung/) |
| Parkplatzordnung | [öffnen](https://devskale.github.io/grillory/hausordnung/parkplatzordnung/) | [deschide](https://devskale.github.io/grillory/ro/hausordnung/parkplatzordnung/) |

**Müllordnung zum Aushängen (PDF, A4, Seite 2 mit Karte):** [Deutsch](docs/pdf/muellordnung-de.pdf) · [Română](docs/pdf/muellordnung-ro.pdf)

<img src="docs/muellordnung.webp" alt="Müllordnung: Tonnen im Haus und öffentliche Sammelstellen als Kacheln">

## Was sie ausmacht

- **Wenig Text.** Bilder, ✓ und ✗ statt langer Sätze.
- **Karte.** Die nächsten Sammelstellen mit Fußweg, ohne fremde Dienste einzubetten.
- **Zum Aushängen.** „Drucken“ macht ein sauberes A4-Blatt, mit QR-Code zur Seite.
- **Für jedes Gerät.** Vom kleinen Handy bis zum großen Bildschirm.
- **Privat.** Keine Cookies, keine Statistik, keine fremden Schriften. Nicht für Suchmaschinen.

## Starten

Voraussetzung: Node ab 22.12 und [pnpm](https://pnpm.io).

```bash
pnpm install
pnpm dev       # http://localhost:4321/grillory/
pnpm check     # bauen und Seiten prüfen
pnpm verify    # den Build im echten Browser prüfen (6 Breiten, Druck); vorher pnpm check
```

`pnpm pdf` erzeugt die Aushänge in `docs/pdf/` neu, zum Beispiel wenn sich Termine ändern.

## Texte ändern

Alle Texte liegen als Markdown in `src/content/`:

| Ordner | Inhalt |
|---|---|
| `site/`, `sections/` | Startseite |
| `docs/` | Hausordnung, Müll, Parken, Impressum, Datenschutz |
| `waste/`, `donts/` | Kacheln und Fotos der Müllordnung |
| `contacts/`, `faqs/`, `floors/` | Kontakte, häufige Fragen, Wohnungen |
| `ro/` | rumänische Übersetzung; Deutsch ist die Quelle |

## Veröffentlichen

Ein Push auf `main` genügt. GitHub baut die Seite, prüft sie und stellt sie online.

## Technik

[Astro](https://astro.build), statisch, gehostet auf GitHub Pages. Regeln, Aufbau und Arbeitsweise im Detail: [AGENTS.md](AGENTS.md).
