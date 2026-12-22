// Shared content access: site copy, document pages (Hausordnung + annexes), nav.
import { getCollection, getEntry, type CollectionEntry } from 'astro:content';
import { cleanText } from './clean';
import { localize, localizeAll, ui, type Lang } from './i18n';

export type SiteEntry = CollectionEntry<'site'>;
export type DocEntry = CollectionEntry<'docs'>;
export type NavLink = { href: string; label: string };

export type DocNode = {
  entry: DocEntry;
  id: string;
  /** Path without base and without trailing slash, e.g. "/hausordnung/muellordnung". */
  path: string;
  parent: DocNode | null;
  children: DocNode[];
  /** The other children of the same parent — empty for top-level pages. */
  siblings: DocNode[];
};

type Ordered = { id: string; data: { order: number } };
const byOrder = (a: Ordered, b: Ordered) => a.data.order - b.data.order || a.id.localeCompare(b.id);
const byOrderNode = (a: DocNode, b: DocNode) => byOrder(a.entry, b.entry);

export async function getSite(lang: Lang = 'de'): Promise<SiteEntry> {
  const site = await getEntry('site', 'grillory');
  if (!site) throw new Error('src/content/site/grillory.md fehlt (Collection `site`).');
  return localize(site, lang);
}

// Document pages: filename = slug. `parent` nests a page under another one
// (one level only). Invalid parents fail the build — early, not in the browser.
export async function getDocs(lang: Lang = 'de') {
  const entries = (await localizeAll(await getCollection('docs'), lang)).sort(byOrder);
  const nodes = new Map<string, DocNode>();
  for (const entry of entries) {
    nodes.set(entry.id, { entry, id: entry.id, path: '', parent: null, children: [], siblings: [] });
  }
  for (const node of nodes.values()) {
    // In editor requests the value carries invisible binding characters — compare the clean one.
    const parentId = node.entry.data.parent ? cleanText(node.entry.data.parent) : undefined;
    if (!parentId) continue;
    const parent = nodes.get(parentId);
    if (!parent) throw new Error(`src/content/docs/${node.id}.md: parent "${parentId}" gibt es nicht.`);
    if (parent.entry.data.parent) {
      throw new Error(`src/content/docs/${node.id}.md: nur eine Ebene — "${parentId}" ist selbst ein Anhang.`);
    }
    node.parent = parent;
    parent.children.push(node);
  }
  for (const parent of nodes.values()) {
    parent.children.sort(byOrderNode);
    for (const child of parent.children) child.siblings = parent.children.filter((c) => c !== child);
  }
  const pathOf = (node: DocNode): string => (node.parent ? `${pathOf(node.parent)}/${node.id}` : `/${node.id}`);
  for (const node of nodes.values()) node.path = pathOf(node);

  const nodesList = [...nodes.values()];
  return {
    all: entries.map((e) => nodes.get(e.id)!),
    // what tenants read — legal pages (imprint, privacy) are footer links, not pages of the house
    top: nodesList.filter((n) => !n.parent && !n.entry.data.legal).sort(byOrderNode),
    legal: nodesList.filter((n) => !n.parent && n.entry.data.legal).sort(byOrderNode),
  };
}

// One nav for every page: on the home page the section anchors, elsewhere a
// "Start" link; then the top-level document pages; then contact.
export async function buildNav(opts: { anchors?: NavLink[]; contact: string }, lang: Lang = 'de'): Promise<NavLink[]> {
  const docs = await getDocs(lang);
  const onHome = Boolean(opts.anchors);
  return [
    ...(onHome ? [] : [{ href: '/', label: ui[lang].start }]),
    ...(opts.anchors ?? []),
    ...docs.top.map((d) => ({ href: `${d.path}/`, label: d.entry.data.title })),
    { href: onHome ? '#kontakt' : '/#kontakt', label: opts.contact },
  ];
}
