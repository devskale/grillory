// page-checks.js — the in-page half of pnpm verify. scripts/verify.mjs reads it as TEXT and sends it
// to the browser, so it stays a plain function expression (no imports, no template syntax).
// Every check returns { rule, ok, value, want, detail }; the engine only collects.
// Arguments: L = cases.layout · P = cases.page · HOME = { binId: boolean } from src/content/waste.
([L, P], HOME) => {
const vis = (el) => { const s = getComputedStyle(el); return s.display !== 'none' && s.visibility !== 'hidden' && !el.classList.contains('sr-only') && el.getBoundingClientRect().width > 0; };
const tag = (el) => el.tagName.toLowerCase() + (el.classList.length ? '.' + [...el.classList].join('.') : '');
const textRect = (e) => { const rg = document.createRange(); rg.selectNodeContents(e); const q = [...rg.getClientRects()].filter((x) => x.width > 0); return q.length ? { top: +Math.min(...q.map((x) => x.top)).toFixed(1), h: +(Math.max(...q.map((x) => x.bottom)) - Math.min(...q.map((x) => x.top))).toFixed(1) } : null; };
const cs = (el) => getComputedStyle(el), r = (el) => el.getBoundingClientRect();

  const out = [];
  // — page
  const h1 = document.querySelectorAll('h1').length;
  out.push({ rule: 'h1', ok: h1 === P.maxH1, value: h1, want: P.maxH1 });
  const ox = document.documentElement.scrollWidth - document.documentElement.clientWidth;
  out.push({ rule: 'noHorizontalOverflow', ok: !P.noHorizontalOverflow || ox <= 1, value: ox, want: '≤ 1px' });
  const broken = [...document.images].filter((i) => !i.complete || !i.naturalWidth).length;
  out.push({ rule: 'noBrokenImages', ok: !P.noBrokenImages || broken === 0, value: broken, want: 0 });
  // — spacing on the 4 px grid (component margins, paddings, gaps — typography in em is exempt)
  const off = {};
  for (const el of document.querySelectorAll('main *, footer *')) {
    if (!vis(el) || cs(el).display === 'inline') continue;
    const s = cs(el), t = el.tagName.toLowerCase();
    const typo = L.typographyTags.includes(t);
    for (const [k, v] of Object.entries({ mt: s.marginTop, mb: s.marginBottom, pt: s.paddingTop, pb: s.paddingBottom, rowGap: s.rowGap })) {
      const px = parseFloat(v); if (!(px > 0.5)) continue;
      if (Math.abs(px / L.spacingGrid - Math.round(px / L.spacingGrid)) > 0.2) { const key = (typo ? 'typo ' : '') + tag(el) + ' ' + k + '=' + px.toFixed(1); off[key] = (off[key] || 0) + 1; }
    }
  }
  const offComponent = Object.entries(off).filter(([k]) => !k.startsWith('typo'));
  out.push({ rule: 'spacingGrid', ok: offComponent.length === 0, value: offComponent.length + ' component values off the ' + L.spacingGrid + 'px grid', want: 0, detail: offComponent.slice(0, 8).map((x) => x[0]) });
  // — .media: mark left, first line flush with the mark's top, every text line at one left edge
  const media = [...document.querySelectorAll('.media')];
  const mediaBad = media.map((m) => { const mark = m.firstElementChild, rest = [...m.children].slice(1).filter(vis); if (!mark || !rest.length) return null; const mr = r(mark); const lefts = [...new Set(rest.map((e) => +r(e).left.toFixed(1)))]; const firstTop = +(r(rest[0]).top - mr.top).toFixed(1); return (lefts.length === 1 && Math.abs(firstTop) <= L.media.firstLineFlushMaxPx) ? null : { m: tag(m), lefts, firstTop }; }).filter(Boolean);
  out.push({ rule: 'media', ok: mediaBad.length === 0, value: media.length + ' blocks, ' + mediaBad.length + ' bad', want: '0 bad', detail: mediaBad.slice(0, 5) });
  // — .inline: one text line (same top and height) unless the column is narrow and it stacks
  const inline = [...document.querySelectorAll('.inline')];
  const inlineBad = inline
    .map((m) => {
      const w = m.getBoundingClientRect().width;
      // children with text only — the little sign tile is an icon, not a word
      const items = [...m.children]
        .filter((e) => vis(e) && e.textContent.trim())
        .map((e) => ({ t: e.textContent.trim().replace(/\s+/g, ' ').slice(0, 26), ...textRect(e) }))
        .filter((it) => it.h);
      const tops = [...new Set(items.map((it) => it.top))];
      const hs = [...new Set(items.map((it) => it.h))];
      if (w < L.inline.stackBelowRem * 16) return hs.length > 1 ? { m: tag(m), why: 'stacked but different text heights', hs } : null;
      return tops.length === 1 && hs.length === 1 ? null : { m: tag(m), tops, hs, w: Math.round(w), items: items.map((it) => it.t) };
    })
    .filter(Boolean);
  out.push({ rule: 'inline', ok: inlineBad.length === 0, value: inline.length + ' lines, ' + inlineBad.length + ' bad', want: '0 bad', detail: inlineBad.slice(0, 5) });
  // — cards: nothing sticks out of its card
  const cardBad = [];
  for (const sel of L.cards) for (const card of document.querySelectorAll(sel)) {
    const c = r(card);
    for (const el of card.querySelectorAll('*')) { if (!vis(el)) continue; const b = r(el); if (b.right > c.right + 0.6 || b.left < c.left - 0.6) cardBad.push({ card: tag(card), name: card.querySelector('strong,h3')?.textContent.trim().slice(0, 20), el: tag(el), over: +Math.max(b.right - c.right, c.left - b.left).toFixed(1) }); }
  }
  out.push({ rule: 'cards', ok: !L.card.noOverflow || cardBad.length === 0, value: cardBad.length + ' elements outside their card', want: 0, detail: cardBad.slice(0, 5) });
  // — bins: ✓ / ✗ limits
  const binBad = [...document.querySelectorAll('.bin')].map((b) => ({ bin: b.querySelector('h3')?.textContent.trim(), check: b.querySelectorAll('.bin-row--yes li').length, cross: b.querySelectorAll('.bin-row--no li').length })).filter((b) => b.cross > L.bins.maxCrosses || b.check > L.bins.maxChecks);
  out.push({ rule: 'bins', ok: binBad.length === 0, value: binBad.length + ' bins over the limit', want: '0 (✗ ≤ ' + L.bins.maxCrosses + ', ✓ ≤ ' + L.bins.maxChecks + ')', detail: binBad });
  // — bins: the one-second sign (house = in the house, pin = outside) on every card; the truth
  //   comes from the content (home: true in src/content/waste/*.md), handed in as HOME
  if (L.bins.sign) {
    const S = L.bins.sign;
      // the sign is one of our four glyphs (lib/icons.ts) — recognised by its first path
      const signOf = (svg) => {
        const d = svg ? [...svg.querySelectorAll('path')].map((p) => p.getAttribute('d') || '').join(' ') : '';
        if (!svg) return 'none';
        if (/^m3 10 9-7\.5/i.test(d)) return 'house';
        if (/^M20 10c0 5\.5-8 12/i.test(d)) return 'map-pin';
        return 'unknown';
      };
      const signBad = [...document.querySelectorAll('.bin')]
        .map((b) => ({ id: b.getAttribute('aria-labelledby').replace(/^bin-/, ''), want: HOME[b.getAttribute('aria-labelledby').replace(/^bin-/, '')] ? S.inHouse : S.outside, got: signOf(b.querySelector(S.selector)) }))
        .filter((x) => x.want !== x.got);
    out.push({ rule: 'binSign', ok: signBad.length === 0, value: signBad.length + ' cards with the wrong sign', want: 0, detail: signBad });
  }
  // — icons: every svg in the content is one of OUR four signs (lib/icons.ts: round caps, stroke 2,
  //   not filled) or a listed exception — no icon library, no stray drawings
  if (L.icons && L.icons.allSignsFromRegistry) {
    const svgs = [...document.querySelectorAll('main svg')];
    const allowed = (x) => L.icons.exceptions.some((sel) => x.closest(sel));
    const foreign = svgs.filter((x) => !(x.getAttribute('stroke-linecap') === 'round' && x.getAttribute('stroke-linejoin') === 'round' && (x.getAttribute('fill') === 'none' || !x.getAttribute('fill')) && x.getAttribute('stroke-width') === '2') && !allowed(x)).map((x) => 'svg in ' + (x.parentElement?.className || x.parentElement?.tagName || '?'));
    out.push({ rule: 'signs', ok: foreign.length === 0, value: svgs.length + ' svgs, ' + foreign.length + ' not from the registry', want: 0, detail: foreign.slice(0, 6) });
  }
  // — borders: no frames anywhere but the allowed ones (link underlines = border-bottom only are fine)
  const borderBad = [];
  for (const el of document.querySelectorAll('main *, footer *, .nav *')) {
    if (!vis(el)) continue; const s = cs(el);
    const w = [s.borderTopWidth, s.borderRightWidth, s.borderBottomWidth, s.borderLeftWidth].map(parseFloat);
    if (!w.some((v) => v > 0)) continue;
    if (w[0] === 0 && w[1] === 0 && w[3] === 0) continue; // underline only
    if (L.borders.allowed.some((a) => el.matches(a))) continue;
    borderBad.push(tag(el) + ' ' + w.join('/'));
  }
  out.push({ rule: 'borders', ok: borderBad.length === 0, value: borderBad.length + ' framed elements', want: 0, detail: borderBad.slice(0, 6) });
  return out;
}
