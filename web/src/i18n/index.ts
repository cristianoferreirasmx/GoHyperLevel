import { use, useSyncExternalStore } from 'react';
import { CATALOGS, LOCALES, SOURCE_LOCALE, type Catalog, type Locale, type Namespace, type PluralForms } from './registry';

/**
 * Language layer. POLCRM IA defaults to Brazilian Portuguese. Where a pt-BR entry is not ready yet,
 * the complete English catalog is used instead of exposing German source strings.
 */
export type { Locale, Namespace } from './registry';
export type Vars = Record<string, string | number>;
export interface TFn {
  (text: string, vars?: Vars): string;
  plural(n: number, forms: PluralForms, vars?: Vars): string;
  readonly locale: Locale;
}

const STORAGE_KEY = 'pghl.lang';
const has = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);
export const isLocale = (v: unknown): v is Locale => typeof v === 'string' && has(LOCALES, v);
export const localeNames = () => (Object.keys(LOCALES) as Locale[]).map((id) => ({ id, name: LOCALES[id].name }));

let current: Locale = SOURCE_LOCALE;
const catalogs = new Map<string, Catalog>();
const pending = new Map<string, Promise<void>>();
type Tracked = Promise<void> & { status?: 'fulfilled'; value?: undefined };
const DONE: Tracked = Object.assign(Promise.resolve(), { status: 'fulfilled' as const, value: undefined });
const loads = new Map<string, Tracked>();
const FAILED: Catalog = Object.freeze({});
const used = new Set<Namespace>(['core', 'errors']);
const listeners = new Set<() => void>();

const slot = (l: Locale, ns: Namespace) => `${l}:${ns}`;
const ready = (l: Locale, ns: Namespace) => l === SOURCE_LOCALE || catalogs.has(slot(l, ns));

function load(l: Locale, ns: Namespace): Promise<void> {
  if (ready(l, ns)) return Promise.resolve();
  const k = slot(l, ns);
  let p = pending.get(k);
  if (!p) {
    const loader = (CATALOGS as Partial<Record<Locale, Partial<Record<Namespace, () => Promise<{ default: Catalog }>>>>>)[l]?.[ns];
    const source = loader ? loader().then((m) => m.default) : Promise.resolve({} as Catalog);
    // pt-BR uses the complete English catalog as an interim fallback, never German source text.
    const tracked: Tracked = source
      .then((catalog) => (l === 'pt' ? load('en', ns).then(() => catalog) : catalog))
      .then((catalog) => {
        catalogs.set(k, catalog);
        Object.assign(tracked, { status: 'fulfilled', value: undefined });
      }, () => {
        catalogs.set(k, FAILED);
        Object.assign(tracked, { status: 'fulfilled', value: undefined });
      });
    p = tracked;
    p.finally(() => pending.delete(k));
    pending.set(k, p);
    loads.set(k, tracked);
  }
  return p;
}

export function preloadLocale(l: Locale, namespaces: Iterable<Namespace> = used): Promise<void> {
  const list = [...namespaces];
  for (const ns of list) if (catalogs.get(slot(l, ns)) === FAILED) catalogs.delete(slot(l, ns));
  return Promise.all(list.map((ns) => load(l, ns))).then(() => undefined);
}

export const getLocale = () => current;
const subscribe = (fn: () => void) => (listeners.add(fn), () => void listeners.delete(fn));
export const useLocale = () => useSyncExternalStore(subscribe, getLocale, getLocale);

export async function setLocale(l: Locale, { remember = true, also = [] }: { remember?: boolean; also?: Namespace[] } = {}): Promise<void> {
  if (!isLocale(l)) return;
  await preloadLocale(l, [...used, ...also]);
  if (remember) {
    try {
      localStorage.setItem(STORAGE_KEY, l);
    } catch {
      /* private mode */
    }
  }
  if (l === current) return;
  current = l;
  if (typeof document !== 'undefined') document.documentElement.lang = LOCALES[l].intl;
  listeners.forEach((fn) => fn());
}

export function storedLocale(): Locale | null {
  try {
    const v = localStorage.getItem(STORAGE_KEY);
    return isLocale(v) ? v : null;
  } catch {
    return null;
  }
}

/** First supported language in navigator.languages / Accept-Language order; pt-BR is the fallback for POLCRM IA. */
export function pickLocale(tags: readonly string[] | undefined): Locale {
  for (const tag of tags ?? []) {
    const base = String(tag).trim().toLowerCase().split(/[-_]/)[0];
    if (isLocale(base)) return base;
  }
  return 'pt';
}
const browserTags = (): readonly string[] => (typeof navigator === 'undefined' ? [] : navigator.languages?.length ? navigator.languages : [navigator.language]);
export const browserLocale = () => pickLocale(browserTags());

function lookup(l: Locale, ns: Namespace, text: string): string | PluralForms | undefined {
  if (l === SOURCE_LOCALE) return undefined;
  for (const n of [ns, 'core'] as Namespace[]) {
    const own = catalogs.get(slot(l, n));
    if (own && has(own, text)) return own[text];
    // A missing Portuguese entry falls back to the English translation, not the German source string.
    if (l === 'pt') {
      const english = catalogs.get(slot('en', n));
      if (english && has(english, text)) return english[text];
    }
  }
  return undefined;
}

export function interpolate(s: string, vars?: Vars): string {
  if (!vars) return s;
  return s.replace(/\{(\w+)\}/g, (m, k: string) => (has(vars, k) ? String(vars[k]) : m));
}

const rules = new Map<string, Intl.PluralRules>();
const pluralRule = (l: Locale) => rules.get(l) ?? rules.set(l, new Intl.PluralRules(l)).get(l)!;

function translate(l: Locale, ns: Namespace, text: string, vars?: Vars): string {
  const hit = lookup(l, ns, text);
  return interpolate(hit === undefined ? text : typeof hit === 'string' ? hit : hit.other, vars);
}

function plural(l: Locale, ns: Namespace, n: number, forms: PluralForms, vars?: Vars): string {
  const hit = lookup(l, ns, forms.other);
  const own: PluralForms = hit === undefined ? forms : typeof hit === 'string' ? { other: hit } : hit;
  const by: Locale = hit === undefined ? SOURCE_LOCALE : l;
  const s = (n === 0 && own.zero) || own[pluralRule(by).select(n) as keyof PluralForms] || own.other;
  return interpolate(s, { n, ...vars });
}

const bound = new Map<string, TFn>();
function translator(l: Locale, ns: Namespace): TFn {
  const k = slot(l, ns);
  let fn = bound.get(k);
  if (!fn) {
    const t = ((text: string, vars?: Vars) => translate(l, ns, text, vars)) as TFn & { locale: Locale };
    t.plural = (n, forms, vars) => plural(l, ns, n, forms, vars);
    t.locale = l;
    bound.set(k, (fn = t));
  }
  return fn;
}

export function useT(ns: Namespace): TFn {
  const l = useLocale();
  used.add(ns);
  use(ready(l, ns) ? (loads.get(slot(l, ns)) ?? DONE) : load(l, ns));
  return translator(l, ns);
}

export function tr(ns: Namespace): TFn {
  used.add(ns);
  const t = ((text: string, vars?: Vars) => translate(current, ns, text, vars)) as TFn;
  Object.defineProperty(t, 'plural', { value: (n: number, forms: PluralForms, vars?: Vars) => plural(current, ns, n, forms, vars) });
  Object.defineProperty(t, 'locale', { get: () => current });
  return t;
}

const ERROR_PATTERNS: [RegExp, string][] = [
  [/^Interner Fehler \(Request-ID ([\w-]+)\)$/, 'Interner Fehler (Request-ID {id})'],
  [/^Fehler (\d{3})$/, 'Fehler {id}'],
];
export function serverText(message: string): string {
  if (current === SOURCE_LOCALE || !message) return message;
  const exact = lookup(current, 'errors', message);
  if (exact !== undefined) return translate(current, 'errors', message);
  for (const [re, key] of ERROR_PATTERNS) {
    const m = re.exec(message);
    if (m) return translate(current, 'errors', key, { id: m[1] });
  }
  // Do not leak untranslated German server errors into the Brazilian Portuguese UI.
  if (current === 'pt') return 'Ocorreu um erro. Tente novamente.';
  return message;
}

export function intlLocale(l: Locale = current): string {
  if (l === SOURCE_LOCALE) return LOCALES[l].intl;
  const own = browserTags().find((tag) => tag.toLowerCase().startsWith(`${l}-`));
  return own ?? LOCALES[l].intl;
}
export const fmtNumber = (n: number, opts?: Intl.NumberFormatOptions) => new Intl.NumberFormat(intlLocale(), opts).format(n || 0);
export const fmtMoney = (cents: number, currency = current === 'pt' ? 'BRL' : 'EUR', opts?: Intl.NumberFormatOptions) => new Intl.NumberFormat(intlLocale(), { style: 'currency', currency: currency || (current === 'pt' ? 'BRL' : 'EUR'), ...opts }).format((cents || 0) / 100);
export const fmtDate = (v: string | number | Date, opts?: Intl.DateTimeFormatOptions) => new Date(v).toLocaleDateString(intlLocale(), opts);
export const fmtDateTime = (v: string | number | Date, opts?: Intl.DateTimeFormatOptions) => new Date(v).toLocaleString(intlLocale(), opts);
export const fmtTime = (v: string | number | Date, opts: Intl.DateTimeFormatOptions = { hour: '2-digit', minute: '2-digit' }) => new Date(v).toLocaleTimeString(intlLocale(), opts);

/** POLCRM IA starts in Brazilian Portuguese unless the user has explicitly selected another language. */
export function initialLocale(): Locale {
  return storedLocale() ?? browserLocale();
}
