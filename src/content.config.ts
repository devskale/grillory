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
    contactTitle: z.string().optional(),
    contactLead: z.string().optional(),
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

export const collections = { site, sections };
