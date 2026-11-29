// Reading QQ's search form and results (made-up pages in QQ's layout).
import { describe, expect, it } from 'vitest';
import { madeupDoc } from '../testing/fixtures';
import {
  filterFields, filtersOn, isNoResults, isResultsPath, parseSearchForm, parseSearchResults, queryFor, resultsPage,
  sortField, startValues, valuesFromQuery,
} from './search';

const form = () => parseSearchForm(madeupDoc('search-form.html'))!;

describe('search form', () => {
  it('finds every option QQ offers', () => {
    const f = form();
    expect(f.type).toBe('post');
    expect(f.kinds.map((k) => k.label)).toEqual(['Search everything', 'Search threads', 'Search threadmarks', 'Search profile posts', 'Search tags']);
    expect(f.fields.map((x) => `${x.kind}:${x.name}`)).toEqual([
      'text:keywords', 'check:c[title_only]', 'check:c[first_post_only]', 'text:c[users]', 'date:c[newer_than]',
      'number:c[min_reply_count]', 'choice:c[prefixes][]', 'choice:c[nodes][]', 'check:c[child_nodes]', 'choice:order', 'check:grouped',
    ]);
    const labels = Object.fromEntries(f.fields.map((x) => [x.name + (x.kind === 'check' ? '' : ''), x.label]));
    expect(labels['c[title_only]']).toBe('Search titles only');
    expect(labels['c[users]']).toBe('Posted by');
    expect(labels['c[nodes][]']).toBe('Search in forums');
  });

  it('never sends the form\'s security token anywhere', () => {
    const f = form();
    expect(f.hidden).toEqual([['search_type', 'post']]);
    expect(queryFor(f, startValues(f))).not.toContain('SECRET');
  });

  it('sort order is its own menu; everything else is a filter', () => {
    const f = form();
    expect(sortField(f)?.choices.map((c) => c.label)).toEqual(['Relevance', 'Date', 'Most replies']);
    expect(filterFields(f).map((x) => x.name)).not.toContain('order');
    expect(filterFields(f).map((x) => x.name)).not.toContain('keywords');
  });

  it('sub-forums are indented under their forum', () => {
    const nodes = form().fields.find((x) => x.name === 'c[nodes][]');
    expect(nodes?.kind === 'choice' && nodes.choices.map((c) => `${c.depth}:${c.label}`)).toEqual(['0:All forums', '0:Creative Writing', '1:Quests', '1:Fanfiction', '0:General']);
  });

  it('counts filters that are on, and builds what is sent to QQ', () => {
    const f = form();
    const v = startValues(f);
    expect(filtersOn(f, v)).toBe(0);
    v['keywords'] = ['dragon'];
    v['order'] = ['date']; // sort is not a filter
    expect(filtersOn(f, v)).toBe(0);
    v['c[title_only]'] = ['1'];
    v['c[child_nodes]'] = []; // turned off
    v['c[nodes][]'] = ['20', '21'];
    expect(filtersOn(f, v)).toBe(3);
    const q = queryFor(f, v);
    const p = new URLSearchParams(q);
    expect(p.get('search_type')).toBe('post');
    expect(p.get('keywords')).toBe('dragon');
    expect(p.getAll('c[nodes][]')).toEqual(['20', '21']);
    expect(p.get('c[title_only]')).toBe('1');
    expect(p.has('c[child_nodes]')).toBe(false);
    expect(p.has('c[users]')).toBe(false); // empty boxes are left out
    expect(p.get('order')).toBe('date');
    // Coming back to the page shows the same choices again.
    const back = valuesFromQuery(f, q);
    expect(filtersOn(f, back)).toBe(3);
    expect(back['keywords']).toEqual(['dragon']);
  });

  it('a page without a search form gives nothing (not a crash)', () => {
    expect(parseSearchForm(new DOMParser().parseFromString('<html><body><p>Hi</p></body></html>', 'text/html'))).toBeNull();
  });
});

describe('search results', () => {
  const doc = () => madeupDoc('search-results.html');
  const url = 'https://forum.questionablequesting.com/search/777/?q=quest&o=relevance';

  it('reads title, labels, where, who, when and first lines', () => {
    const r = parseSearchResults(doc(), url);
    expect(r.pages).toBe(3);
    expect(r.page).toBe(1);
    const first = r.results[0]!;
    expect(first).toMatchObject({ title: 'The Long Road Quest', labels: ['Quest'], href: '#/threads/the-long-road-quest.12345', author: 'WriterOne', forum: 'Quests', what: 'Thread' });
    expect(first.when?.time).toBe(1795600800);
    expect(r.results[1]!.href).toBe('#/threads/other-story.999/post-5555');
  });

  it('page code in results is shown as plain words, never run', () => {
    const r = parseSearchResults(doc(), url);
    expect(r.results[0]!.snippet).toBe('Chapter one. The rain had not stopped for three days when she arrived.');
    // A link to a script is not opened.
    expect(r.results.find((x) => x.title === 'Bad link')?.href).toBeNull();
  });

  it('other pages of the same results', () => {
    expect(resultsPage(url, 2)).toBe('/search/777/?q=quest&o=relevance&page=2');
    expect(resultsPage('/search/777/?page=2&q=quest', 1)).toBe('/search/777/?q=quest');
  });

  it('only QQ result lists can be opened from the app address', () => {
    expect(isResultsPath('/search/777/?page=2')).toBe(true);
    expect(isResultsPath('/search/search?keywords=x')).toBe(true);
    expect(isResultsPath('https://evil.example/search/777/')).toBe(false);
    expect(isResultsPath('/logout/?t=1')).toBe(false);
    expect(isResultsPath('/account/')).toBe(false);
  });

  it('knows QQ\'s "no results" message', () => {
    expect(isNoResults('No results found.')).toBe(true);
    expect(isNoResults('You must wait at least 10 seconds before performing this action.')).toBe(false);
  });
});
