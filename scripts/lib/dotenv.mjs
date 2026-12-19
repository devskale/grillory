// Minimal .env reader shared by astro.config.mjs and scripts/publish-hook.mjs
// (the config is evaluated before Astro/Caret load .env themselves).
// KEY=VALUE per line, `#` comments, optional surrounding quotes. Never logs values.
import { readFileSync } from 'node:fs';

/** @param {string} file @returns {Record<string, string>} */
export function readDotEnv(file) {
  let text = '';
  try {
    text = readFileSync(file, 'utf8');
  } catch {
    return {};
  }
  /** @type {Record<string, string>} */
  const out = {};
  for (const line of text.split('\n')) {
    const m = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (!m || m[1] === '__proto__') continue;
    out[m[1]] = m[2].replace(/^(["'])(.*)\1$/, '$2');
  }
  return out;
}
