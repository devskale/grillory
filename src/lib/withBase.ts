// Prefix root-absolute asset/page paths with the Astro base path.
// `/favicon.svg` → `/grillory/favicon.svg` (or unchanged on a root build).
// Data-URLs and external URLs pass through.
export function withBase(src: string): string {
  if (/^(https?:|data:|\/\/)/.test(src)) return src;
  const base = import.meta.env.BASE_URL.replace(/\/$/, '');
  return base + src;
}
