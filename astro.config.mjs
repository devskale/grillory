// @ts-check
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import { fileURLToPath } from 'node:url';
import { readDotEnv } from './scripts/lib/dotenv.mjs';
import { editorDictionary } from './scripts/lib/editor-dictionary.mjs';

// Grillory lives under a path prefix: https://rokkasa.com/grillory/
// `base` is env-overridable (BASE= → root build); default = the target path.
// Every root-absolute URL in the templates goes through withBase() — so the
// build needs no prefix post-fixing afterwards.
// GitHub Pages serves a project under /<repo>/ — same shape as the Rokkasa prefix, so the build
// needs only SITE_URL for canonical, sitemap and og:image (see .github/workflows/pages.yml).
const BASE = process.env.BASE ?? '/grillory';
const base = BASE.replace(/\/+$/, ''); // '' (root) stays '', anything else without trailing slash

// CaretCMS is OPT-IN: only CARET_EDIT=1 binds the
// integration — the editor dev server (`pnpm dev:cms`). Without the env the
// build is CMS-free and byte-identical to a CARET_EDIT build: both strip the
// data-caret editor markers from the HTML.
const CARET_EDIT = process.env.CARET_EDIT === '1';

// data-caret strip: the editor markers in the templates never reach the static
// HTML. A CARET_EDIT build strips them itself (bake) — this mini-integration
// does the same for the CMS-free build, so both builds stay byte-identical.
function stripDataCaret() {
  return {
    name: 'strip-data-caret',
    hooks: {
      'astro:build:done': async ({ dir, pages, logger }) => {
        const { glob } = await import('node:fs/promises');
        const fs = await import('node:fs');
        const files = [];
        for await (const f of glob('**/*.html', { cwd: dir })) files.push(f);
        let n = 0;
        for (const f of files) {
          const p = new URL(f, dir);
          const src = fs.readFileSync(p, 'utf8');
          const out = src.replace(/\s*data-caret="[^"]*"/g, '');
          if (out !== src) {
            fs.writeFileSync(p, out);
            n++;
          }
        }
        logger.info(`data-caret-Strip: ${n}/${files.length} HTML-Dateien bereinigt`);
      },
    },
  };
}

const caret = CARET_EDIT ? (await import('@caretcms/core')).default : null;
const { markdownStorage, localUploads } = CARET_EDIT
  ? await import('@caretcms/core')
  : { markdownStorage: null, localUploads: null };

// Where the editor lands after login: the one page, under the current base.
const editorHome = base === '' ? '/' : `${base}/`;

// Staging/live pipeline (scripts/publish-hook.mjs). Caret's own publish only
// sends to STAGING; going live is the separate, explicit "Publish · go live" step.
// The hook token is shared with the listener via .env (never committed).
const HOOK_URL = 'http://localhost:4398';
const STAGING_URL = 'https://rokkasa.com/grillory-stage/';
const LIVE_URL = 'https://rokkasa.com/grillory/';
const hookToken = CARET_EDIT ? (readDotEnv(fileURLToPath(new URL('./.env', import.meta.url))).PUBLISH_HOOK_TOKEN ?? '') : '';

// The editor's wording follows our flow: Caret's publish = staging, "Publish" = live.
const dictionary = editorDictionary;

// https://astro.build/config
export default defineConfig({
  base,
  site: process.env.SITE_URL ?? 'https://rokkasa.com',
  // Dev toolbar off: it covers content in the editor — draft/publish state is
  // shown by the Caret toolbar.
  devToolbar: { enabled: false },
  // Editor only: LiveWidget reads hook URL + token from this define (dev, never a build).
  ...(CARET_EDIT
    ? { vite: { define: { __GRILLORY_HOOK__: JSON.stringify({ url: HOOK_URL, token: hookToken, staging: STAGING_URL, live: LIVE_URL }) } } }
    : {}),
  integrations: [
    ...(CARET_EDIT ? [] : [stripDataCaret()]),
    // A sitemap invites crawlers — only when the site is indexable (INDEXABLE=1). GitHub Pages: never.
    ...(process.env.INDEXABLE === '1' ? [sitemap()] : []),
    // CaretCMS: inline editing on the page + Studio. Publish writes the same
    // src/content/*.md files. NUR bei CARET_EDIT=1 aktiv.
    ...(caret
      ? [
          caret({
            storage: markdownStorage({ contentRoot: './src/content' }),
            uploads: localUploads({ uploadsDir: './public/uploads' }),
            editorHome,
            collections: {
              site: {
                label: 'Seiten-Texte',
                entryLabel: 'Seite',
                titleField: 'heroTitle',
                description: 'Hero- und Kontakttexte der Startseite',
                icon: 'settings',
                order: 5,
                singletonId: 'grillory',
                creatable: false,
                deletable: false,
                orderable: false,
                previewPath: editorHome,
              },
              sections: {
                label: 'Abschnitte',
                entryLabel: 'Abschnitt',
                titleField: 'title',
                subtitleField: 'kicker',
                description: 'Seitenabschnitte der Startseite — hier stehen die Hausverwaltungstexte',
                icon: 'list',
                order: 10,
                creatable: true,
                deletable: true,
                orderable: true, // Studio-Reorder schreibt `order` ins Frontmatter
                previewPath: editorHome,
              },
              docs: {
                label: 'Seiten',
                entryLabel: 'Seite',
                titleField: 'title',
                subtitleField: 'kicker',
                description:
                  'Eigene Seiten: Hausordnung und ihre Anhänge. Dateiname = URL, parent = übergeordnete Seite',
                icon: 'file',
                order: 15,
                creatable: true,
                deletable: true,
                orderable: true,
              },
              waste: {
                label: 'Tonnen & Abfallarten',
                entryLabel: 'Tonne',
                titleField: 'title',
                subtitleField: 'where',
                description: 'Trenn-Hilfe der Müllordnung: eine Datei je Tonne oder Abfallart — was hineingehört (accepts) und was nicht (rejects)',
                icon: 'list',
                order: 18,
                creatable: true,
                deletable: true,
                orderable: true,
                previewPath: `${editorHome}hausordnung/muellordnung/`,
              },
              contacts: {
                label: 'Kontakte',
                entryLabel: 'Kontakt',
                titleField: 'role',
                subtitleField: 'name',
                description: 'Kontakte im Kontakt-Block und Footer — eine Datei je Funktion (Hausverwaltung, Hausbetreuung)',
                icon: 'user',
                order: 20,
                creatable: true,
                deletable: true,
                orderable: true,
                previewPath: `${editorHome}#kontakt`,
              },
              floors: {
                label: 'Geschoße',
                entryLabel: 'Geschoß',
                titleField: 'label',
                description: 'Geschoße des Hauses mit ihren Wohnungsnummern (Abschnitt „Das Haus“)',
                icon: 'list',
                order: 12,
                creatable: true,
                deletable: true,
                orderable: true,
                previewPath: `${editorHome}das-haus/`,
              },
              faqs: {
                label: 'Fragen & Antworten',
                entryLabel: 'Frage',
                titleField: 'q',
                description: 'Häufige Fragen auf der Startseite — eine Datei je Frage',
                icon: 'list',
                order: 30,
                creatable: true,
                deletable: true,
                orderable: true,
                previewPath: `${editorHome}#faq`,
              },
            },
            delivery: {
              mode: 'auto',
              bake: true,
              // Nach jedem Publish: Hook committet Content und deployt die STAGING-URL.
              // Live geht nur über den expliziten Schritt ( nie als Publish-Nebenwirkung).
              ...(hookToken
                ? { publish: { webhookUrl: `${HOOK_URL}/stage`, timeoutMs: 8000, headers: { authorization: `Bearer ${hookToken}` } } }
                : {}),
            },
            locale: 'en',
            dictionary,
          }),
        ]
      : []),
  ],
  build: {
    // Directory URLs (/grillory/, /grillory/<page>/) — what nginx serves natively.
    format: 'directory',
    inlineStylesheets: 'auto',
  },
});
