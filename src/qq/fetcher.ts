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
    lastStart = now();
    return job();
  });
  queue = run.catch(() => undefined);
  return run;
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

function toPage(url: string, body: string): QQPage {
  const doc = new DOMParser().parseFromString(body, 'text/html');
  return { url, doc };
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
 * `fresh` skips the saved copy (pull to refresh, after log in/out).
 */
export async function getPage(pathOrUrl: string, opts: { fresh?: boolean } = {}): Promise<QQPage> {
  const url = qqUrl(pathOrUrl);
  if (!url) throw new QQError('That link is not on QQ.', 'bad');

  const saved = cache.get(url);
  if (!opts.fresh && saved && now() - saved.at < CACHE_MS) return toPage(saved.url, saved.body);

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
    throw new QQError("Can't reach QQ. Check the internet connection and try again.", 'offline');
  }
  if (!r.status) throw new QQError("Can't reach QQ. Check the internet connection and try again.", 'offline');

  const page = toPage(qqUrl(r.url) ?? url, r.body);
  if (page.doc.documentElement.getAttribute('data-app') !== null || page.doc.querySelector('html#XF')) {
    setSession(sessionFromDoc(page.doc));
  }
  const err = errorFromPage(page.doc, r.status);
  if (err) throw err;
  if (r.status >= 200 && r.status < 300) {
    remember(url, r);
    if (page.url !== url) remember(page.url, { ...r, url: page.url });
  }
  return page;
}

export { QQ_ORIGIN };
