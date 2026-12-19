// src/content.config.ts — content collections for Grillory.
// Plain markdown files under src/content/ — no CMS, edit and commit.

import { defineCollection, z } from 'astro:content';
import { glob } from 'astro/loaders';

// Page copy for the one-pager — singleton entry `grillory`.
const site = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/site' }),
  schema: z.object({
    heroKicker: z.string().optional(),
    heroTitle: z.string(),
    heroLead: z.string().optional(),
    heroCta: z.string().optional(),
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

export const collections = { site, sections, docs, contacts, faqs, floors };
