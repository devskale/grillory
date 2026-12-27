// Languages: German is the source, Romanian lives under /ro/ with the same slugs.
// Texts of the content = src/content/ro/<collection>/<id>.md (only the translated fields; everything
// else — addresses, coordinates, icons, order — keeps coming from the German file).
// Fixed words of the templates = `ui` below. A missing translation shows the German text (so a new
// entry from the editor never breaks a build) and `pnpm check` lists it.
import { getEntry } from 'astro:content';
import { withBase } from './withBase';

export type Lang = 'de' | 'ro';
export const LANGUAGES: Record<Lang, string> = { de: 'Deutsch', ro: 'Română' };

const sitePath = (url: URL) => {
  const base = import.meta.env.BASE_URL.replace(/\/$/, '');
  return (url.pathname.startsWith(base) ? url.pathname.slice(base.length) : url.pathname) || '/';
};
export const langOf = (url: URL): Lang => (/^\/ro(\/|$)/.test(sitePath(url)) ? 'ro' : 'de');

/** Site path → href in this language, base included. In-page anchors stay as they are. */
export const href = (path: string, lang: Lang) =>
  path.startsWith('#') ? path : withBase(lang === 'ro' ? `/ro${path}` : path);

/** The same page in the other language. */
export const otherLanguage = (url: URL): { href: string } => {
  const path = sitePath(url);
  return langOf(url) === 'ro'
    ? { href: href(path.replace(/^\/ro/, '') || '/', 'de') }
    : { href: href(path, 'ro') };
};

type Entry = { id: string; collection: string; data: object };
export const translationOf = (entry: Entry) => getEntry('ro', `${entry.collection}/${entry.id}`);

/** The entry in this language: the translated fields laid over the German ones. */
export async function localize<T extends Entry>(entry: T, lang: Lang): Promise<T> {
  if (lang === 'de') return entry;
  const tr = await translationOf(entry);
  return tr ? { ...entry, data: { ...entry.data, ...tr.data } } : entry;
}
export const localizeAll = <T extends Entry>(entries: T[], lang: Lang) => Promise.all(entries.map((e) => localize(e, lang)));

/** The entry whose Markdown body is rendered: the translation, if it has a text. */
export async function bodyOf<T extends Entry>(entry: T, lang: Lang) {
  const tr = lang === 'de' ? undefined : await translationOf(entry);
  return tr?.body?.trim() ? tr : entry;
}

/** Editor marker — German only: on a translated page it would write into the German file. */
export const caret = (key: string, lang: Lang) => (lang === 'de' ? key : undefined);

// Small numbers as words for the sentence on /das-haus/.
const word = (words: string[]) => (n: number) => words[n] ?? String(n);
const de = word(['null', 'eine', 'zwei', 'drei', 'vier', 'fünf', 'sechs', 'sieben', 'acht', 'neun', 'zehn', 'elf', 'zwölf']);
const ro = word(['zero', 'un', 'două', 'trei', 'patru', 'cinci', 'șase', 'șapte', 'opt', 'nouă', 'zece', 'unsprezece', 'douăsprezece']);

export const ui = {
  de: {
    htmlLang: 'de-AT',
    ogLocale: 'de_AT',
    skip: 'Zum Inhalt springen',
    draft: 'Entwurf — Texte sind Platzhalter, nicht zur Veröffentlichung',
    ogImageAlt: 'Illustration des Hauses Grillgasse 22 in Wien',
    start: 'Start',
    contact: 'Kontakt',
    mainNav: 'Hauptnavigation',
    toTop: 'Nach oben',
    print: 'Drucken',
    thisPageOnline: 'Seite online',
    translationNote: '',
    annexes: 'Anhänge',
    floors: (floors: number, flats: number) =>
      `Das Haus hat ${floors === 1 ? 'ein' : de(floors)} ${floors === 1 ? 'Geschoß' : 'Geschoße'} mit ${de(flats)} Wohnungen.`,
    faq: 'Häufige Fragen',
    request: 'Anfrage',
    overview: 'Überblick',
    pages: 'Hausordnung',
    concern: 'Anliegen',
    reportConcern: 'Anliegen oder Schaden melden',
    email: 'E-Mail',
    phone: 'Telefon',
    contactPending: 'Kontaktangaben folgen.',
    inHouse: 'Im Haus',
    publicBins: 'Öffentliche Sammelstellen',
    notLikeThis: 'So nicht',
    not: 'Nicht',
    wayTo: 'Weg zu',
    map: 'Karte',
    mapAlt: 'Karte: Grillgasse 22 und die nächsten öffentlichen Sammelstellen',
    offMap: 'Nicht auf der Karte',
  },
  ro: {
    htmlLang: 'ro',
    ogLocale: 'ro_RO',
    skip: 'Salt la conținut',
    draft: 'Schiță — textele sunt provizorii, nu sunt destinate publicării',
    ogImageAlt: 'Ilustrație a clădirii din Grillgasse 22, Viena',
    start: 'Start',
    contact: 'Contact',
    mainNav: 'Meniu principal',
    toTop: 'Sus',
    print: 'Tipărire',
    thisPageOnline: 'Pagina online',
    translationNote: 'Traducere. Este valabilă versiunea în limba germană.',
    annexes: 'Anexe',
    floors: (floors: number, flats: number) =>
      `Clădirea are ${ro(floors)} ${floors === 1 ? 'nivel' : 'niveluri'} cu ${ro(flats)} ${flats === 1 ? 'apartament' : 'apartamente'}.`,
    faq: 'Întrebări frecvente',
    request: 'Întrebare',
    overview: 'Prezentare',
    pages: 'Regulament',
    concern: 'Solicitare (rumänisch)',
    reportConcern: 'Anunțați o problemă sau o defecțiune',
    email: 'E-mail',
    phone: 'Telefon',
    contactPending: 'Datele de contact urmează.',
    inHouse: 'În clădire',
    publicBins: 'Puncte publice de colectare',
    notLikeThis: 'Așa nu',
    not: 'Nu',
    wayTo: 'Drumul până la',
    map: 'Hartă',
    mapAlt: 'Hartă: Grillgasse 22 și cele mai apropiate puncte publice de colectare',
    offMap: 'Nu este pe hartă',
  },
} satisfies Record<Lang, Record<string, unknown>>;
