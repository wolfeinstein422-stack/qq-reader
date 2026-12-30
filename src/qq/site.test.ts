import { describe, expect, it } from 'vitest';
import { appRouteForQQ, qqUrl, safeExternalUrl, safeImageUrl } from './site';
import { parseRoute, qqPathFor, tagHash } from '../routes';

describe('QQ links', () => {
  it('turns QQ forum, thread and post links into app pages', () => {
    expect(appRouteForQQ('/forums/creative-writing.19/')).toBe('#/forums/creative-writing.19');
    expect(appRouteForQQ('/forums/creative-writing.19/page-3')).toBe('#/forums/creative-writing.19/page-3');
    expect(appRouteForQQ('https://forum.questionablequesting.com/threads/a-story.41752/page-2')).toBe('#/threads/a-story.41752/page-2');
    expect(appRouteForQQ('/threads/a-story.41752/page-1')).toBe('#/threads/a-story.41752');
    expect(appRouteForQQ('/threads/a-story.41752/post-14049077')).toBe('#/threads/a-story.41752/post-14049077');
    expect(appRouteForQQ('/threads/a-story.41752/#post-5')).toBe('#/threads/a-story.41752/post-5');
    expect(appRouteForQQ('/goto/post?id=13974781')).toBe('#/posts/13974781');
    expect(appRouteForQQ('https://questionablequesting.com/posts/12/')).toBe('#/posts/12');
    expect(appRouteForQQ('/members/someone.12/')).toBe('#/members/someone.12');
    expect(appRouteForQQ('/')).toBe('#/forums');
  });

  it('a link to one post keeps the post, however QQ or the writer wrote it', () => {
    expect(appRouteForQQ('/threads/a-story.41752/page-5#post-123')).toBe('#/threads/a-story.41752/post-123');
    expect(appRouteForQQ('https://forum.questionablequesting.com/threads/a-story.41752/page-12?x=1#post-123')).toBe('#/threads/a-story.41752/post-123');
    expect(appRouteForQQ('/threads/a-story.41752/page-1#post-7')).toBe('#/threads/a-story.41752/post-7');
    expect(appRouteForQQ('/threads/a-story.41752/latest#post-7')).toBe('#/threads/a-story.41752/post-7');
    expect(appRouteForQQ('/threads/a-story.41752/post-8#post-8')).toBe('#/threads/a-story.41752/post-8');
    expect(appRouteForQQ('#post-55')).toBe('#/posts/55');
    expect(appRouteForQQ('/threads/a-story.41752/reader/page-2?threadmark_category=2#post-9')).toBe('#/threads/a-story.41752/read/9?g=2');
    // Not a post: the page itself.
    expect(appRouteForQQ('/threads/a-story.41752/page-5#top')).toBe('#/threads/a-story.41752/page-5');
  });

  it('leaves other sites and pages the app cannot show alone', () => {
    expect(appRouteForQQ('https://example.com/threads/x.1/')).toBeNull();
    expect(appRouteForQQ('/members/')).toBeNull();
    expect(appRouteForQQ('javascript:alert(1)')).toBeNull();
    expect(appRouteForQQ('')).toBeNull();
    expect(appRouteForQQ(null)).toBeNull();
  });

  it('never fetches anything but QQ, and only safe links and pictures', () => {
    expect(qqUrl('/forums/x.1/')).toBe('https://forum.questionablequesting.com/forums/x.1/');
    expect(qqUrl('http://forum.questionablequesting.com/x')).toBe('https://forum.questionablequesting.com/x');
    expect(qqUrl('https://evil.example/')).toBeNull();
    expect(qqUrl('//evil.example/')).toBeNull();
    expect(safeExternalUrl('javascript:alert(1)')).toBeNull();
    expect(safeExternalUrl('data:text/html,hi')).toBeNull();
    expect(safeExternalUrl('https://example.com/a')).toBe('https://example.com/a');
    expect(safeImageUrl('data:image/gif;base64,AAAA')).toBeNull();
    expect(safeImageUrl('http://example.com/a.png')).toBeNull();
    expect(safeImageUrl('/data/avatars/l/1/1.jpg')).toBe('https://forum.questionablequesting.com/data/avatars/l/1/1.jpg');
  });
});

describe('app addresses', () => {
  it('reads forum, thread and post pages, and falls back to the menu sections', () => {
    expect(parseRoute('#/forums/creative-writing.19/page-4')).toEqual({ kind: 'forum', id: 'creative-writing.19', page: 4 });
    expect(parseRoute('#/threads/x.5')).toEqual({ kind: 'thread', id: 'x.5', page: 1 });
    expect(parseRoute('#/threads/x.5/page-0')).toEqual({ kind: 'thread', id: 'x.5', page: 1, posts: true });
    expect(parseRoute(tagHash('nsfw.7', 'fate/grand order & co', 2))).toEqual({ kind: 'tag', id: 'nsfw.7', tag: 'fate/grand order & co', page: 2 });
    expect(parseRoute('#/forums/nsfw.7/tagged')).toEqual({ kind: 'tab', tab: 'forums' });
    expect(parseRoute('#/threads/x.5/post-99')).toEqual({ kind: 'thread', id: 'x.5', page: 1, post: '99' });
    expect(parseRoute('#/posts/77')).toEqual({ kind: 'post', post: '77' });
    expect(parseRoute('#/library')).toEqual({ kind: 'tab', tab: 'library' });
    expect(parseRoute('#/forums/<script>')).toEqual({ kind: 'tab', tab: 'forums' });
    expect(parseRoute('')).toEqual({ kind: 'tab', tab: 'forums' });
  });

  it('asks QQ for the matching page', () => {
    expect(qqPathFor({ kind: 'forum', id: 'a.1', page: 1 })).toBe('/forums/a.1/');
    expect(qqPathFor({ kind: 'forum', id: 'a.1', page: 3 })).toBe('/forums/a.1/page-3');
    expect(qqPathFor({ kind: 'thread', id: 'b.2', page: 7 })).toBe('/threads/b.2/page-7');
    expect(qqPathFor({ kind: 'thread', id: 'b.2', page: 1, post: '9' })).toBe('/threads/b.2/post-9');
    expect(qqPathFor({ kind: 'post', post: '9' })).toBe('/posts/9/');
  });
});
