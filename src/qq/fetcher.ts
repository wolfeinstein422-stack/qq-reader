// Gets pages from QQ, gently: one request at a time, at most about one per
// second, and recently seen pages are reused instead of asked for again.
import { Capacitor, CapacitorHttp } from '@capacitor/core';
import { QQ_ORIGIN, qqUrl } from './site';
import { sessionFromDoc, setSession } from './session';

export type QQErrorKind = 'offline' | 'notfound' | 'noaccess' | 'server' | 'bad';

export class QQError extends Error {
  constructor(
    message: string,
    public kind: QQErrorKind,
  ) {
    super(message);
    this.name = 'QQError';
  }
}

export interface RawResponse {
  status: number;
  url: string;
  body: string;
}
export type Transport = (url: string) => Promise<RawResponse>;

export interface QQPage {
  /** Final address after QQ's redirects. */
  url: string;
  doc: Document;
  /** The page as QQ sent it (kept when a story is saved for offline reading). */
  html: string;
  /** True if it came from the pages saved for offline reading. */
  saved?: boolean;
}

/**
 * Pages saved for offline reading (step 2.5, see offline/). Chapters are read
 * from the saved copy first (no request needed); any other saved page is used
 * only when QQ can't be reached.
 */
export interface SavedPages {
  /** A saved chapter page to use instead of asking QQ. */
  first(url: string): Promise<{ url: string; html: string } | null>;
  /** Any saved copy of this page, for when there's no connection. */
  fallback(url: string): Promise<{ url: string; html: string } | null>;
  /** A saved page was loaded again from QQ (pull to refresh): keep the newer copy. */
  refreshed(url: string, html: string): void;
  /** Waits until the background saver's last request was at least a second ago, then counts this one. */
  gate?(): Promise<void>;
}
let savedPages: SavedPages | null = null;
export function useSavedPages(s: SavedPages | null): void {
  savedPages = s;
}

// On the phone, Android makes the request (with the QQ login, and no browser
// "other site" block). In the browser preview, an ordinary request is used.
const phoneTransport: Transport = async (url) => {
  const r = await CapacitorHttp.get({
    url,
    headers: { Accept: 'text/html', 'User-Agent': navigator.userAgent },
    responseType: 'text',
    connectTimeout: 20000,
    readTimeout: 30000,
  });
  return { status: r.status, url: r.url || url, body: typeof r.data === 'string' ? r.data : String(r.data ?? '') };
};

const browserTransport: Transport = async (url) => {
  const r = await fetch(url, { credentials: 'include', headers: { Accept: 'text/html' } });
  return { status: r.status, url: r.url || url, body: await r.text() };
};

let transport: Transport = Capacitor.isNativePlatform() ? phoneTransport : browserTransport;
let minGapMs = 1000;
let now = () => Date.now();
let sleep = (ms: number) => new Promise<void>((res) => setTimeout(res, ms));

/** For tests: swap how pages are fetched and how time passes. */
export function _testing(opts: { transport?: Transport; minGapMs?: number; now?: () => number; sleep?: (ms: number) => Promise<void> }) {
  if (opts.transport) transport = opts.transport;
  if (opts.minGapMs !== undefined) minGapMs = opts.minGapMs;
  if (opts.now) now = opts.now;
  if (opts.sleep) sleep = opts.sleep;
  clearPageCache();
  lastStart = -Infinity;
}

// One request at a time, spaced out.
let lastStart = -Infinity;
let queue: Promise<unknown> = Promise.resolve();
function politely<T>(job: () => Promise<T>): Promise<T> {
  const run = queue.then(async () => {
    const wait = lastStart + minGapMs - now();
    if (wait > 0) await sleep(wait);
    // Shared with the background saver, so both together stay at about one request a second.
    if (savedPages?.gate) await savedPages.gate().catch(() => undefined);
    lastStart = now();
    return job();
  });
  queue = run.catch(() => undefined);
  return run;
}

/** One request through the same polite queue, with no checks (used by the offline saver in the browser preview and tests). */
export function fetchRaw(url: string): Promise<RawResponse> {
  return politely(() => transport(url));
}

/** The problem a QQ page shows instead of its content (log in, not found…), if any. */
export function pageProblem(doc: Document): QQError | null {
  return errorFromPage(doc, 200);
}

// Recently seen pages (the page text, not the drawn page), newest last.
const CACHE_MS = 5 * 60 * 1000;
const CACHE_MAX = 20;
const cache = new Map<string, { at: number; url: string; body: string }>();
const inFlight = new Map<string, Promise<RawResponse>>();

export function clearPageCache(): void {
  cache.clear();
}

function remember(key: string, r: RawResponse) {
  cache.delete(key);
  cache.set(key, { at: now(), url: r.url, body: r.body });
  while (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value!);
}

function toPage(url: string, body: string, saved?: boolean): QQPage {
  const doc = new DOMParser().parseFromString(body, 'text/html');
  return saved ? { url, doc, html: body, saved } : { url, doc, html: body };
}

function errorFromPage(doc: Document, status: number): QQError | null {
  const template = doc.documentElement.getAttribute('data-template') ?? '';
  const message = doc.querySelector('.blockMessage')?.textContent?.replace(/\s+/g, ' ').trim();
  if (template === 'login' || (status === 403 && template !== 'error')) {
    return new QQError(message || 'You need to log in to see this.', 'noaccess');
  }
  if (template === 'error' || status >= 400) {
    if (status === 404) return new QQError(message || 'This page was not found on QQ.', 'notfound');
    if (status === 403) return new QQError(message || 'You need to log in to see this.', 'noaccess');
    if (status >= 500) return new QQError('QQ is having problems right now. Try again later.', 'server');
    return new QQError(message || 'QQ could not show this page.', 'notfound');
  }
  return null;
}

/**
 * Loads a QQ page (path like "/forums/x.19/" or a full QQ address).
 * `fresh` skips the saved copy (pull to refresh, after log in/out). `offline`
 * reads only the copy saved on the phone (QQ just turned out not to answer).
 */
export async function getPage(pathOrUrl: string, opts: { fresh?: boolean; offline?: boolean } = {}): Promise<QQPage> {
  const url = qqUrl(pathOrUrl);
  if (!url) throw new QQError('That link is not on QQ.', 'bad');
  if (opts.offline) return offlineCopy(url);

  const saved = cache.get(url);
  if (!opts.fresh && saved && now() - saved.at < CACHE_MS) return toPage(saved.url, saved.body);
  if (!opts.fresh && savedPages) {
    const s = await savedPages.first(url).catch(() => null);
    if (s) return toPage(s.url, s.html, true);
  }

  let pending = inFlight.get(url);
  if (!pending || opts.fresh) {
    pending = politely(() => transport(url));
    inFlight.set(url, pending);
    pending.finally(() => inFlight.get(url) === pending && inFlight.delete(url)).catch(() => undefined);
  }

  let r: RawResponse;
  try {
    r = await pending;
  } catch {
    return offlineCopy(url);
  }
  if (!r.status) return offlineCopy(url);

  const page = toPage(qqUrl(r.url) ?? url, r.body);
  if (page.doc.documentElement.getAttribute('data-app') !== null || page.doc.querySelector('html#XF')) {
    setSession(sessionFromDoc(page.doc));
  }
  const err = errorFromPage(page.doc, r.status);
  if (err) throw err;
  if (r.status >= 200 && r.status < 300) {
    remember(url, r);
    if (page.url !== url) remember(page.url, { ...r, url: page.url });
    savedPages?.refreshed(url, r.body);
  }
  return page;
}

/** No connection: a saved copy if there is one, else the "no connection" problem. */
async function offlineCopy(url: string): Promise<QQPage> {
  const s = savedPages ? await savedPages.fallback(url).catch(() => null) : null;
  if (s) return toPage(s.url, s.html, true);
  throw new QQError(
    savedPages ? "You're offline, and this page isn't saved on the phone. Stories saved from their chapter list can be read without internet." : "Can't reach QQ. Check the internet connection and try again.",
    'offline',
  );
}

export { QQ_ORIGIN };
