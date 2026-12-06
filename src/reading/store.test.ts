import { describe, expect, it } from 'vitest';
import {
  addBookmark, getBookmarks, getReading, markDone, MAX_BOOKMARKS, MAX_NOTE, MAX_STORIES, placeHash, removeBookmark,
  saveSpot, setBookmarkNote, storyKey, type Place,
} from './store';
import { parseRoute } from '../routes';

const place = (over: Partial<Place> = {}): Place => ({
  thread: 'my-story.123', post: '500', group: 1, r: 2, story: 'My Story', chapter: 'Chapter 7',
  offset: 1200, para: 1180, snippet: 'She stopped at the bank', ...over,
});

describe('reading spots (step 2.2)', () => {
  it('saves one spot per story and finds it whatever the title part of the address says', () => {
    saveSpot({ ...place(), pct: 58.4 });
    const r = getReading('renamed-story.123');
    expect(r.spot).toMatchObject({ post: '500', offset: 1200, pct: 58, chapter: 'Chapter 7', r: 2 });
    expect(storyKey('a.b.123')).toBe('123');
    saveSpot({ ...place({ post: '600', offset: 0 }), pct: 0 });
    expect(getReading('my-story.123').spot!.post).toBe('600');
  });

  it('nothing saved: no spot, nothing done', () => {
    const r = getReading('other.9');
    expect(r.spot).toBeUndefined();
    expect(r.done.size).toBe(0);
  });

  it('marks finished chapters once each', () => {
    markDone('s.1', '10');
    markDone('s.1', '10');
    markDone('s.1', '11');
    expect([...getReading('s.1').done]).toEqual(['10', '11']);
  });

  it(`keeps only the ${MAX_STORIES} most recent stories`, () => {
    let now = 1_000_000;
    const real = Date.now;
    Date.now = () => now;
    try {
      for (let i = 0; i < MAX_STORIES + 5; i++) {
        now += 1000;
        saveSpot({ ...place({ thread: `s.${i}` }), pct: 1 });
      }
    } finally {
      Date.now = real;
    }
    expect(getReading('s.0').spot).toBeUndefined();
    expect(getReading('s.4').spot).toBeUndefined();
    expect(getReading('s.5').spot).toBeDefined();
    expect(getReading(`s.${MAX_STORIES + 4}`).spot).toBeDefined();
  });

  it('broken or tampered saved data is ignored, not crashed on', () => {
    localStorage.setItem('qq.reading', '{not json');
    expect(getReading('s.1').spot).toBeUndefined();
    localStorage.setItem('qq.reading', JSON.stringify({ 1: { spot: { thread: 's.1', post: '<script>' }, done: [1, 'x', '5'] } }));
    const r = getReading('s.1');
    expect(r.spot).toBeUndefined();
    expect([...r.done]).toEqual(['5']);
    localStorage.setItem('qq.bookmarks', JSON.stringify([null, 5, { id: 'a', thread: 's.1', post: '5', note: 7 }]));
    expect(getBookmarks('s.1')).toMatchObject([{ id: 'a', note: '' }]);
  });

  it('a full phone storage does not crash saving', () => {
    const real = Storage.prototype.setItem;
    Storage.prototype.setItem = () => {
      throw new Error('QuotaExceededError');
    };
    try {
      expect(() => saveSpot({ ...place(), pct: 5 })).not.toThrow();
      expect(addBookmark(place())).toBeNull();
    } finally {
      Storage.prototype.setItem = real;
    }
  });
});

describe('bookmarks (step 2.2)', () => {
  it('adds, notes, lists in story order, and removes', () => {
    const b1 = addBookmark(place({ post: '700', offset: 50 }), '  funny bit  ')!;
    const b2 = addBookmark(place({ post: '500', offset: 900 }))!;
    const b3 = addBookmark(place({ post: '500', offset: 100 }))!;
    addBookmark(place({ thread: 'other.9' }));
    expect(getBookmarks('my-story.123').map((b) => b.id)).toEqual([b3.id, b2.id, b1.id]);
    expect(b1.note).toBe('funny bit');
    setBookmarkNote(b2.id, 'later');
    expect(getBookmarks('my-story.123').find((b) => b.id === b2.id)!.note).toBe('later');
    removeBookmark(b3.id);
    expect(getBookmarks('my-story.123')).toHaveLength(2);
    expect(getBookmarks('other.9')).toHaveLength(1);
  });

  it('extremes: empty note, very long note, and the bookmark limit', () => {
    expect(addBookmark(place(), '')!.note).toBe('');
    expect(addBookmark(place(), 'x'.repeat(MAX_NOTE + 100))!.note).toHaveLength(MAX_NOTE);
    localStorage.setItem('qq.bookmarks', JSON.stringify(Array.from({ length: MAX_BOOKMARKS }, (_, i) => ({ ...place(), id: `b${i}`, note: '', at: 1 }))));
    expect(addBookmark(place())).toBeNull();
  });

  it('links open the exact chapter and spot', () => {
    const r = parseRoute(placeHash(place()));
    expect(r).toEqual({ kind: 'read', id: 'my-story.123', post: '500', group: 1, r: 2, o: 1200 });
    expect(parseRoute(placeHash(place({ r: undefined, t: 4, group: 2, offset: 0 })))).toEqual({ kind: 'read', id: 'my-story.123', post: '500', group: 2, t: 4, o: 0 });
    expect(parseRoute('#/threads/my-story.123/bookmarks')).toEqual({ kind: 'bookmarks', id: 'my-story.123' });
    expect(parseRoute('#/threads/x.1/read/5?o=-3')).toEqual({ kind: 'read', id: 'x.1', post: '5', group: 1 });
  });
});
