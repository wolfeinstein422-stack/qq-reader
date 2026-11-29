// Reading a forum's Filters menu (made-up page in QQ's layout) and remembering choices.
import { beforeEach, describe, expect, it } from 'vitest';
import { madeupDoc } from '../testing/fixtures';
import { activeChips, forumQuery, isDefault, parseForumFilters, saveQuery, savedQuery, sortLabel, valuesFor } from './forumFilters';

const f = () => parseForumFilters(madeupDoc('forum-filters.html'))!;

beforeEach(() => localStorage.clear());

describe('forum filters', () => {
  it('finds every option in QQ\'s Filters menu, never the security token', () => {
    expect(f().fields.map((x) => `${x.name}:${x.label}`)).toEqual([
      'prefix_id:Prefix', 'starter:Started by', 'last_days:Last updated', 'order:Sort by', 'direction:Sort direction',
    ]);
    expect(JSON.stringify(f())).not.toContain('SECRET');
  });

  it('starts with nothing on; only changed choices go on the forum address', () => {
    const v = valuesFor(f(), '');
    expect(isDefault(f(), v)).toBe(true);
    expect(forumQuery(f(), v)).toBe('');
    expect(sortLabel(f(), v)).toBe('Last message ↓');
    v['prefix_id'] = ['1'];
    v['order'] = ['title'];
    v['direction'] = ['asc'];
    const q = forumQuery(f(), v);
    expect(q).toBe('prefix_id=1&order=title&direction=asc');
    const back = valuesFor(f(), q);
    expect(sortLabel(f(), back)).toBe('Title ↑');
    expect(activeChips(f(), back).map((c) => c.label)).toEqual(['Prefix: Quest']);
  });

  it('chips name text filters too', () => {
    const v = valuesFor(f(), 'starter=WriterOne&last_days=7');
    expect(activeChips(f(), v).map((c) => c.label)).toEqual(['Started by: WriterOne', 'Last updated: 7 days']);
  });

  it('each forum remembers its own choices', () => {
    saveQuery('quests.20', 'order=title');
    saveQuery('creative-writing.19', 'prefix_id=1');
    expect(savedQuery('quests.20')).toBe('order=title');
    expect(savedQuery('creative-writing.19')).toBe('prefix_id=1');
    expect(savedQuery('general.40')).toBe('');
    saveQuery('quests.20', '');
    expect(savedQuery('quests.20')).toBe('');
    expect(savedQuery('creative-writing.19')).toBe('prefix_id=1');
  });

  it('broken saved data does not crash', () => {
    localStorage.setItem('qq-forum-filters', '{not json');
    expect(savedQuery('quests.20')).toBe('');
    saveQuery('quests.20', 'order=title');
    expect(savedQuery('quests.20')).toBe('order=title');
  });

  it('a page without a Filters menu gives nothing', () => {
    expect(parseForumFilters(new DOMParser().parseFromString('<form action="/search/search"></form>', 'text/html'))).toBeNull();
  });
});
