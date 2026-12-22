// page-checks.js — the in-page half of pnpm verify. scripts/verify.mjs reads it as TEXT and sends it
// to the browser, so it stays a plain function expression (no imports, no template syntax).
// Every check returns { rule, ok, value, want, detail }; the engine only collects.
// Arguments: L = cases.layout · P = cases.page · HOME = { binId: boolean } from src/content/waste.
([L, P], HOME) => {
const vis = (el) => { if (!el.checkVisibility()) return false; /* content of a closed <details> */ const s = getComputedStyle(el); return s.display !== 'none' && s.visibility !== 'hidden' && !el.classList.contains('sr-only') && el.getBoundingClientRect().width > 0; };
const tag = (el) => el.tagName.toLowerCase() + (el.classList.length ? '.' + [...el.classList].join('.') : '');
const textRect = (e) => { const rg = document.createRange(); rg.selectNodeContents(e); const q = [...rg.getClientRects()].filter((x) => x.width > 0); return q.length ? { left: +Math.min(...q.map((x) => x.left)).toFixed(1), top: +Math.min(...q.map((x) => x.top)).toFixed(1), h: +(Math.max(...q.map((x) => x.bottom)) - Math.min(...q.map((x) => x.top))).toFixed(1) } : null; };
const cs = (el) => getComputedStyle(el), r = (el) => el.getBoundingClientRect();

  const out = [];
  // — page
  const h1 = document.querySelectorAll('h1').length;
  out.push({ rule: 'h1', ok: h1 === P.maxH1, value: h1, want: P.maxH1 });
  const ox = document.documentElement.scrollWidth - document.documentElement.clientWidth;
  out.push({ rule: 'noHorizontalOverflow', ok: !P.noHorizontalOverflow || ox <= 1, value: ox, want: '≤ 1px' });
  const broken = [...document.images].filter((i) => !i.complete || !i.naturalWidth).length;
  out.push({ rule: 'noBrokenImages', ok: !P.noBrokenImages || broken === 0, value: broken, want: 0 });
  // — header: the links stay on one line, "De / Ro" stands beside the brand
  const links = [...document.querySelectorAll('.nav-links a')], brand = document.querySelector('.brand'), lang = document.querySelector('.nav-lang');
  if (brand && lang) {
    const mid = (e) => r(e).top + r(e).height / 2;
    const rows = new Set(links.map((a) => Math.round(r(a).top))).size, beside = Math.abs(mid(brand) - mid(lang)) < 14;
    out.push({ rule: 'nav', ok: rows <= 1 && beside, value: rows + ' rows, De/Ro ' + (beside ? 'beside' : 'not beside') + ' the brand', want: '1 row, beside' });
  }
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
  // — cards are measured twice: as the page loads, and with every <details> open (everything else: open)
  const cardBad = [];
  const measureCards = () => {
  for (const sel of L.cards) for (const card of document.querySelectorAll(sel)) {
    const c = r(card);
    // text can run out of a box that itself fits — measure the words too
    const words = document.createTreeWalker(card, NodeFilter.SHOW_TEXT);
    while (words.nextNode()) {
      const el = words.currentNode.parentElement; if (!words.currentNode.data.trim() || !vis(el)) continue;
      const rg = document.createRange(); rg.selectNodeContents(words.currentNode);
      const over = Math.max(...[...rg.getClientRects()].map((q) => q.right - c.right), 0);
      if (over > 0.6) cardBad.push({ card: tag(card), el: 'text „' + words.currentNode.data.trim().slice(0, 30) + '“', over: +over.toFixed(1) });
    }
    for (const el of card.querySelectorAll('*')) { if (!vis(el)) continue; const b = r(el); if (b.right > c.right + 0.6 || b.left < c.left - 0.6) cardBad.push({ card: tag(card), name: card.querySelector('strong,h3')?.textContent.trim().slice(0, 20), el: tag(el), over: +Math.max(b.right - c.right, c.left - b.left).toFixed(1) }); }
  }
  };
  measureCards();
  const tiles = [...document.querySelectorAll('.bin')];
  // — the tiles are all the same size, and on a desktop the whole guide fits one screen
  if (tiles.length) {
    const sizes = [...new Set(tiles.map((t) => Math.round(r(t).width) + '×' + Math.round(r(t).height)))];
    out.push({ rule: 'tileSize', ok: sizes.length === 1, value: sizes.join(' '), want: 'one size' });
    const end = Math.round(r(document.querySelector('.doc-body')).bottom + scrollY);
    if (innerWidth >= 1280) out.push({ rule: 'oneScreen', ok: end <= L.oneScreenPx, value: end + 'px', want: '≤ ' + L.oneScreenPx + 'px' });
  }
  document.querySelectorAll('details').forEach((d) => { d.open = true; });
  // — a tile = 3 ✓ lines, 1 ✗ line, 1 tip, each on ONE line; a public bin links to the map (owner, 22.12.)
  const tileBad = tiles.filter((t) => {
    const li = [...t.querySelectorAll('.bin-lines li')], no = t.querySelectorAll('.bin-no').length, tip = t.querySelector('.bin-tip');
    const oneLine = [...li, tip].every((e) => e && r(e).height < parseFloat(cs(e).lineHeight) * 1.5);
    const signs = t.querySelectorAll('.mark--yes').length === 1 && t.querySelectorAll('.mark--no').length === 1;
    const edges = new Set([...li.map((e) => textRect(e.lastElementChild).left), tip && textRect(tip).left, textRect(t.querySelector('h3')).left].map((x) => Math.round(x)));
    return !signs || edges.size !== 1 || li.length - no !== 3 || no !== 1 || !oneLine || (t.closest('.zone--away') && !t.querySelector('a.bin-route'));
  }).map((t) => t.getAttribute('aria-labelledby'));
  out.push({ rule: 'tileLines', ok: tileBad.length === 0, value: tileBad.length + ' tiles not 3 ✓ + 1 ✗ + 1 tip', want: 0, detail: tileBad });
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
  measureCards();
  out.push({ rule: 'cards', ok: !L.card.noOverflow || cardBad.length === 0, value: cardBad.length + ' elements outside their card', want: 0, detail: cardBad.slice(0, 5) });
  // — bins: every tile stands in the right zone (house / collection points); the truth comes from
  //   the content (home: true in src/content/waste/*.md), handed in as HOME
  if (L.bins.zones) {
    const Z = L.bins.zones;
    const zoneBad = [...document.querySelectorAll('.bin')]
      .map((b) => ({ id: b.getAttribute('aria-labelledby').replace(/^bin-/, ''), el: b }))
      .filter((x) => !x.el.closest(HOME[x.id] ? Z.inHouse : Z.outside))
      .map((x) => x.id);
    out.push({ rule: 'binZone', ok: zoneBad.length === 0, value: zoneBad.length + ' tiles in the wrong zone', want: 0, detail: zoneBad });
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
