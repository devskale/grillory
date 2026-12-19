// cleanText — strip the invisible "binding" characters Caret appends to text values
// during a signed-in editor's request (Unicode Tags block U+E0000–U+E007F).
// Visitors and builds never see them. Apply to every value that code COMPARES or
// LOOKS UP (e.g. a parent slug) and to everything that ends up in an attribute
// (href, src, alt, <title>, meta description). Dependency-free on purpose: the
// CMS-free build must not import @caretcms/core.
const TAG_CHARS = /[\u{E0000}-\u{E007F}]/gu;

export function cleanText(value: string): string {
  return TAG_CHARS.test(value) ? value.replace(TAG_CHARS, '') : value;
}
