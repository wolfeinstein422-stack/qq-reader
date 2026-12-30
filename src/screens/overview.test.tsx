import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/preact';
import { App } from '../app';
import { parseOverview } from '../qq/overview';
import { plainText } from '../qq/content';
import { _testing } from '../qq/fetcher';
import { fixtureDoc, fixtureTransport } from '../testing/fixtures';
import { qqState } from '../testing/setup';

const STORY = 'reaching-for-home-exalted-si-halo.41752';
const QQ = 'https://forum.questionablequesting.com';
const URL1 = `${QQ}/threads/${STORY}/`;
const TAGS = ['ai assisted', 'exalted', 'halo', 'infernal exalted'];
const parse = (html: string) => parseOverview(new DOMParser().parseFromString(html, 'text/html'), URL1);
/** The real page as QQ shows a short story: only the rows it holds, none hidden. */
const shortStory = () => {
  const doc = fixtureDoc('thread-story.html');
  doc.querySelector('.structItem--threadmark-filler')!.remove();
  return ('<!DOCTYPE html>' + doc.documentElement.outerHTML).replace('Statistics (21 threadmarks', 'Statistics (5 threadmarks');
};

beforeEach(() => {
  location.hash = '';
});
afterEach(cleanup);

describe('Story overview: reading the real saved story page', () => {
  it('tags, facts, description, statistics and tab', () => {
    const o = parseOverview(fixtureDoc('thread-story.html'), URL1);
    expect(o.title).toBe('Reaching for home (Exalted SI/Halo)');
    expect(o.labels).toEqual([]);
    expect(o.started?.label).toBe('Nov 10, 2026');
    expect(o.tags).toEqual(TAGS.map((name) => ({ name, forum: 'creative-writing.19' })));
    expect(o.list.info.map((x) => [x.label, x.value])).toEqual([
      ['Created', 'Nov 10, 2026'], ['Status', 'Incomplete'], ['Watchers', '29'], ['Recent readers', '91'], ['Threadmarks', '21'],
    ]);
    expect(plainText(o.description)).toMatch(/^I survived a zombie apocalypse[\s\S]*the same thing\.$/);
    expect(o.list.stats).toEqual({ label: 'Statistics (21 threadmarks, 113k words)', rows: [{ name: 'Yzarc', total: '21' }] });
    expect(o.list.groups).toEqual([{ id: 1, label: 'Threadmarks' }]);
    expect(o.list.member).toBe('yzarc.1120');
    expect(o.complete).toBe(false); // QQ hides 16 chapters in the middle
  });

  it('complete only when the box holds every chapter; a prefix is split from the title', () => {
    expect(parse(shortStory()).complete).toBe(true);
    expect(parse(shortStory().replace('Statistics (5 threadmarks', 'Statistics (6 threadmarks')).complete).toBe(false);
    const o = parse('<h1 class="p-title-value"><a class="labelLink"><span class="label">[NSFW]</span></a><span class="label-append">&nbsp;</span>Good Ending?</h1>');
    expect([o.labels, o.title, o.tags, o.description, o.complete]).toEqual([['[NSFW]'], 'Good Ending?', [], [], false]);
  });
});

describe('Story overview: the page', () => {
  it('a story opened by its plain address lands here; Back skips the plain address; All posts opens the posts', async () => {
    location.hash = `#/threads/${STORY}`;
    render(<App />);
    await screen.findByText('Chapter 21 — The Spartan-IVs', undefined, { timeout: 5000 });
    expect(location.hash).toBe(`#/threads/${STORY}/chapters`);
    expect(screen.getByRole('link', { name: '▶ Start reading' }).getAttribute('href')).toBe(`#/threads/${STORY}/read/13937046?r=1`);
    expect(screen.getByText(/^I survived a zombie apocalypse/)).toBeTruthy();
    expect(qqState.calls).toEqual([URL1, `${URL1}threadmarks`]); // the first page is asked for once
    fireEvent.click(screen.getByRole('link', { name: 'All posts' }));
    await waitFor(() => expect(document.querySelectorAll('article.post')).toHaveLength(27), { timeout: 5000 });
    expect(location.hash).toBe(`#/threads/${STORY}/page-1`);
  });

  it('a chat thread still opens on its posts', async () => {
    location.hash = '#/threads/fanfic-search-thread.953';
    render(<App />);
    await screen.findByText('#871');
    expect(location.hash).toBe('#/threads/fanfic-search-thread.953');
  });

  it('a short story needs one request', async () => {
    const body = shortStory();
    _testing({ transport: async (url) => { qqState.calls.push(url); return { status: 200, url, body }; } });
    location.hash = `#/threads/${STORY}/chapters`;
    render(<App />);
    await screen.findByText('Chapter 21 — The Spartan-IVs');
    expect(document.querySelectorAll('.chapter-row')).toHaveLength(5);
    expect(qqState.calls).toEqual([URL1]);
  });

  it("the first page can't be read: the chapter list still shows", async () => {
    const normal = fixtureTransport(qqState);
    _testing({ transport: async (url) => (url === URL1 ? { status: 500, url, body: '' } : normal(url)) });
    location.hash = `#/threads/${STORY}/chapters`;
    render(<App />);
    await screen.findByText('Chapter 21 — The Spartan-IVs');
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Reaching for home (Exalted SI/Halo)');
  });

  it('tapping a tag lists the stories with that tag in the same section, without touching the saved filters', async () => {
    localStorage.setItem('qq-forum-filters', '{"creative-writing.19":"order=title"}');
    location.hash = `#/threads/${STORY}/chapters`;
    render(<App />);
    fireEvent.click(await screen.findByRole('link', { name: 'Stories tagged infernal exalted' }));
    await waitFor(() => expect(document.querySelector('.thread-row')).toBeTruthy(), { timeout: 5000 });
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Creative Writing');
    expect(qqState.calls.at(-1)).toBe(`${QQ}/forums/creative-writing.19/?tags%5B0%5D=infernal+exalted`);
    expect(document.querySelector('.thread-row.sticky')).toBeNull(); // pinned threads without the tag are left out
    expect(localStorage.getItem('qq-forum-filters')).toBe('{"creative-writing.19":"order=title"}');
    fireEvent.click(screen.getAllByRole('link', { name: 'Next page' })[0]!);
    await waitFor(() => expect(qqState.calls.at(-1)).toBe(`${QQ}/forums/creative-writing.19/page-2?tags%5B0%5D=infernal+exalted`));
    fireEvent.click(await screen.findByRole('button', { name: 'Remove tag infernal exalted' }));
    await waitFor(() => expect(location.hash).toBe('#/forums/creative-writing.19'));
  });

  it('a tag nobody uses says so', async () => {
    _testing({ transport: async (url) => ({ status: 200, url, body: '<html id="XF"><h1 class="p-title-value">Creative Writing</h1></html>' }) });
    location.hash = '#/forums/creative-writing.19/tagged?tag=x';
    render(<App />);
    await screen.findByText('No stories with this tag here.');
  });

  it('opened with no connection, then Try again: tags and description come too', async () => {
    const normal = fixtureTransport(qqState);
    let down = true;
    _testing({ minGapMs: 0, transport: async (url) => { if (down) throw new Error('offline'); return normal(url); } });
    location.hash = `#/threads/${STORY}/chapters`;
    render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }).then((b) => ((down = false), b)));
    await screen.findByRole('link', { name: 'Stories tagged halo' });
    await waitFor(() => expect(document.querySelectorAll('.chapter-row')).toHaveLength(21));
  });

  it('a refresh with no connection keeps the tags and description on screen', async () => {
    const normal = fixtureTransport(qqState);
    let down = false;
    let failed = 0;
    _testing({ minGapMs: 0, transport: async (url) => { if (down) { failed++; throw new Error('offline'); } return normal(url); } });
    location.hash = `#/threads/${STORY}/chapters`;
    render(<App />);
    await screen.findByText('Chapter 21 — The Spartan-IVs');
    down = true;
    const m = document.getElementById('main')!;
    const at = (y: number) => ({ touches: [{ clientX: 100, clientY: y }], changedTouches: [{ clientX: 100, clientY: y }] });
    fireEvent.touchStart(m, at(100));
    fireEvent.touchMove(m, at(200));
    fireEvent.touchMove(m, at(450));
    fireEvent.touchEnd(m, at(450));
    await waitFor(() => expect(failed).toBeGreaterThan(1));
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.getByRole('link', { name: 'Stories tagged halo' })).toBeTruthy();
    expect(screen.getByText(/^I survived a zombie apocalypse/)).toBeTruthy();
  });
});
