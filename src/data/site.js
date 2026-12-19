// src/data/site.js — global config for Grillory (Hausverwaltung).
// Holds ONLY what belongs in code: brand, draft flag, verified contact/company
// data. All page copy (hero, sections) lives in src/content/ — that is where
// the Hausverwaltung texts go.
//
// STATUS 2026-12-19: DRAFT. Contact/company fields are intentionally EMPTY
// until confirmed by the client — nothing is made up. Empty fields are simply
// not rendered, and no JSON-LD is emitted without real data.

export const business = {
  name: 'Grillory',
  tagline: 'Hausverwaltung',

  // Draft mode: noindex + visible draft notice. Flip to false before go-live
  // (see AGENTS.md "Vor Go-Live").
  draft: true,

  // ── Contact — enter only verified data (WKO/Firmenbuch) ──
  phone: '', // display, e.g. '+43 676 000 0000'
  phoneHref: '', // tel: target, e.g. '+436760000000'
  email: '',
  address: { street: '', zip: '', city: '' },
  legalName: '', // legal entity per WKO/Firmenbuch (Impressum)
};
