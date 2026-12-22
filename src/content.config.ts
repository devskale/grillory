// src/content.config.ts — content collections for Grillory.
// Plain markdown files under src/content/ — no CMS, edit and commit.

import { defineCollection, z } from 'astro:content';
import { glob } from 'astro/loaders';
import { iconNames } from './lib/icons';

// Page copy for the one-pager — singleton entry `grillory`.
const site = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/site' }),
  schema: z.object({
    heroKicker: z.string().optional(),
    heroTitle: z.string(),
    heroLead: z.string().optional(),
    heroCta: z.string().optional(), // first button → the page overview (#seiten)
    heroRequest: z.string().optional(), // second button ("Anfrage") → e-mail to the caretaker
    heroImage: z.string().optional(), // path under public/, e.g. /images/haus.jpg
    heroImageAlt: z.string().optional(),
    anliegenButton: z.string().optional(),
    faqTitle: z.string().optional(),
    contactTitle: z.string().optional(),
    contactLead: z.string().optional(),
    // Block on the home page that lists the document pages (Hausordnung + Anhänge).
    docsTitle: z.string().optional(),
    docsLead: z.string().optional(),
    metaDescription: z.string().optional(),
  }),
});

// Content sections of the page — THIS is where the Hausverwaltung texts go.
// One markdown file per section: frontmatter = title/kicker/order,
// body = prose (paragraphs, lists, sub-headings).
const sections = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/sections' }),
  schema: z.object({
    title: z.string(),
    kicker: z.string().optional(),
    order: z.number().default(99),
  }),
});

// Document pages — Hausordnung and its annexes (Müllordnung, Parkplatzordnung …).
// Filename = URL slug. `parent` nests a page under another page (one level only).
// The Markdown body is the page text, edited inline in Caret or as a file.
const docs = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/docs' }),
  schema: z.object({
    title: z.string(),
    kicker: z.string().optional(),
    description: z.string().optional(), // meta description
    parent: z.string().optional(), // slug of the parent page
    floors: z.boolean().optional(), // show the floors/apartments list on this page
    lead: z.string().optional(), // introductory paragraph under the title, before the body
    guide: z.enum(['waste']).optional(), // structured guide rendered between lead and body
    // Legal pages (Impressum, Datenschutz): linked in the footer only — never in the page list or the nav
    legal: z.boolean().default(false),
    order: z.number().default(99),
  }),
});

// Contacts for the contact block and footer — one file per role (Hausverwaltung,
// Hausbetreuung …). Only verified data; empty fields are not rendered.
const contacts = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/contacts' }),
  schema: z.object({
    role: z.string(),
    name: z.string().optional(),
    street: z.string().optional(),
    zip: z.string().optional(),
    city: z.string().optional(),
    email: z.string().optional(),
    email2: z.string().optional(), // a second address, shown under the first
    phone: z.string().optional(),
    phoneHref: z.string().optional(),
    whatsapp: z.string().optional(), // shown as a wa.me link
    note: z.string().optional(),
    order: z.number().default(99),
  }),
});

// FAQ on the home page — one file per question. Answers should point to the
// documents (Hausordnung, Müllordnung …) instead of repeating rules.
const faqs = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/faqs' }),
  schema: z.object({ q: z.string(), a: z.string(), order: z.number().default(99) }),
});

// Floors of the house with their apartment numbers — shown as "Das Haus" on the home page.
const floors = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/floors' }),
  schema: z.object({ label: z.string(), wohnungen: z.array(z.string()), order: z.number().default(99) }),
});

// Bins of the Müllordnung sorting help — one file per bin or waste type.
// Frontmatter = icon, where it stands, what goes in (accepts) and what does not (rejects) —
// both plain keywords, no arrows, no target icons (less is more, owner 20.12.2026).
// Rendered by WasteGuide.astro.
// The lists follow the MA 48 (wien.gv.at, Mist-ABC) — only verified facts.
const waste = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/waste' }),
  schema: z.object({
    title: z.string(),
    icon: z.enum(iconNames),
    where: z.string(),
    home: z.boolean().default(false), // the bin stands in the house (highlighted chip)
    accepts: z.array(z.string()).default([]),
    rejects: z.array(z.string()).default([]),
    // Pictures of what is meant: "icon:Label|Beispiele" (icon = key in lib/icons.ts),
    // e.g. "alu:Getränkedosen|Bier · Energy-Drinks · Limo"
    gallery: z.array(z.string().regex(/^[a-z]+:.+$/)).default([]),
    // gallery and section are no longer rendered (kept in the schema so old entries keep loading)
    section: z.string().optional(),
    // 1–3 short examples for the overview "Was kommt wohin?" (the full list is in the card)
    examples: z.array(z.string()).max(3).default([]),
    // The MA 48 page that explains this bin in detail — "Mehr dazu" at the end of the meta line
    info: z.string().url().optional(),
    tip: z.string().optional(), // one short tip on the tile, e.g. "Sack zubinden"
    note: z.string().optional(),
    // Nearest public bins, e.g. "Lorystraße 55 (gegenüber)", and — same order — their
    // positions "lon,lat" (WGS84, from the city's OGD datasets ALTSTOFFSAMMLUNGOGD /
    // MISTPLATZOGD). With a position the map link shows the walking route from the house;
    // without one it searches the address (the text before " (").
    places: z.array(z.string()).default([]),
    allPlaces: z.boolean().default(false), // show every place, not only the nearest (Pfand: shops)
    coords: z.array(z.string().regex(/^\d+\.\d+,\d+\.\d+$/)).default([]),
    // A collection point that is there only on some days (mobile Problemstoffsammlung):
    // text with place and dates, and its position for the route link. Dates go stale —
    // check once a year (wien.gv.at, "mobile Problemstoffsammlung", Termine).
    mobile: z.string().optional(),
    mobileCoords: z.string().regex(/^\d+\.\d+,\d+\.\d+$/).optional(),
    order: z.number().default(99),
  }),
});

// "So ja / so nicht" of the Müllordnung — one file per rule.
//  • kind "do":   a short rule with the pictogram of a bin (`icon`) and 1–3 `items` as examples.
//  • kind "dont": a photo from the house (`image`, src/assets/donts/, metadata stripped, no people,
//                 no names) — `title` says what is wrong, `fix` what to do instead. No sorting list under the
//                 photo (the mapping lives in the overview and the detail cards); `items` is only
//                 for the "do" rules (their examples).
// Rendered by WasteGuide.astro right below the overview.
const donts = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/donts' }),
  schema: ({ image }) =>
    z
      .object({
        kind: z.enum(['do', 'dont']).default('dont'),
        title: z.string(),
        fix: z.string().optional(),
        icon: z.enum(iconNames).optional(),
        items: z.array(z.string()).default([]),
        image: image().optional(),
        alt: z.string().optional(),
        order: z.number().default(99),
      })
      .refine((d) => d.kind === 'do' || (d.image && d.alt), { message: 'Ein „dont“ braucht image und alt.' })
      .refine((d) => d.kind === 'dont' || d.icon, { message: 'Ein „do“ braucht ein icon.' }),
});

// Romanian — one file per German entry, same path below ro/ (ro/waste/10-restmuell.md …). Holds ONLY
// translated fields and the translated body; facts stay in the German file. See lib/i18n.ts.
const text = z.string().optional();
const ro = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/ro' }),
  schema: z
    .object({
      title: text, kicker: text, description: text, lead: text, // docs, sections, waste, donts
      heroKicker: text, heroTitle: text, heroLead: text, heroCta: text, heroRequest: text, heroImageAlt: text,
      anliegenButton: text, faqTitle: text, contactTitle: text, contactLead: text, docsTitle: text, docsLead: text,
      metaDescription: text, // site
      role: text, city: text, note: text, // contacts
      q: text, a: text, // faqs
      label: text, // floors
      accepts: z.array(z.string()).optional(), rejects: z.array(z.string()).optional(), tip: text, // waste
      alt: text, // donts
    })
    .strict(),
});

export const collections = { site, sections, docs, contacts, faqs, floors, waste, donts, ro };
