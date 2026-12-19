// @ts-check
import { defineConfig } from 'astro/config';
import { fileURLToPath } from 'node:url';
import { readDotEnv } from './scripts/lib/dotenv.mjs';

// Grillory lives under a path prefix: https://rokkasa.com/grillory/
// `base` is env-overridable (BASE= → root build); default = the target path.
// Every root-absolute URL in the templates goes through withBase() — so the
// build needs no prefix post-fixing (lesson from baumschneider/scripts/deploy.sh).
const BASE = process.env.BASE ?? '/grillory';
const base = BASE.replace(/\/+$/, ''); // '' (root) stays '', anything else without trailing slash

// CaretCMS is OPT-IN (same gate as baumschneider): only CARET_EDIT=1 binds the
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

// The editor's wording follows our flow. Caret's publish = staging; the word
// "Publish" is reserved for going live (LiveWidget). Placeholders are kept.
const dictionary = {
  'editor.toolbar.publish': 'Send to staging',
  'editor.toolbar.publishChanges': 'Send {changes} to staging',
  'editor.toolbar.publishCount': 'Send {count} to staging',
  'editor.toolbar.publishConfirmOne': 'Send 1 change to staging? It will not go live.',
  'editor.toolbar.publishConfirmOther': 'Send {count} changes to staging? They will not go live.',
  'editor.toolbar.publishTitle': 'Send your drafts to the staging site — going live is a separate step',
  'editor.toolbar.publishing': 'Sending to staging…',
  'editor.toolbar.published': 'On staging',
  'editor.toolbar.publishedAfterReload': 'Sent {changes} to staging',
  'editor.toolbar.publishAndSignOut': 'Send to staging and sign out',
  'editor.toolbar.publishFailed': 'Staging failed',
  'editor.publish.nowOne': 'Staged {changes}. Not live yet — “Publish · go live” is the next step.',
  'editor.publish.nowOther': 'Staged {changes}. Not live yet — “Publish · go live” is the next step.',
  'editor.publish.siteUpdating': 'The staging site is updating',
  'editor.publish.notUpdated': 'Staged, but the staging site was not updated',
  'editor.publish.unfinished': 'Staging didn’t finish',
  'editor.edit.draftSaved': 'Draft saved. Send it to staging when ready.',
  'editor.conflict.keptMine': 'Your version is kept. Send it to staging to continue.',
  'entry.publish': 'Send to staging',
  'entry.publishing': 'Sending to staging…',
  'home.publishAll': 'Send all to staging',
};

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
