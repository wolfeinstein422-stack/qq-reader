import { describe, expect, it } from 'vitest';
import { fixture } from './testing/fixtures';
import { longChapterPage, practiceTransport, PRACTICE_POST, PRACTICE_STORY } from './practice';
import { parseChapterPage } from './qq/chapters';

const words = (s: string) => s.split(/\s+/).filter(Boolean).length;

describe('practice build (crash check only)', () => {
  const saved = fixture('thread-story.html');

  it('makes the practice chapter very long and still readable as a chapter', () => {
    const html = longChapterPage(saved, 20);
    const page = parseChapterPage(new DOMParser().parseFromString(html, 'text/html'), `https://forum.questionablequesting.com/threads/${PRACTICE_STORY}/`);
    const ch = page.posts.find((p) => p.id === PRACTICE_POST);
    expect(ch).toBeTruthy();
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const text = doc.querySelector(`[data-content="post-${PRACTICE_POST}"] .bbWrapper`)!.textContent!;
    expect(words(text)).toBeGreaterThan(60000);
  });

  it('extremes: one repeat leaves the chapter as saved; a page without the chapter is left alone', () => {
    const one = new DOMParser().parseFromString(longChapterPage(saved, 1), 'text/html');
    const orig = new DOMParser().parseFromString(saved, 'text/html');
    const sel = `[data-content="post-${PRACTICE_POST}"] .bbWrapper`;
    expect(one.querySelector(sel)!.textContent).toBe(orig.querySelector(sel)!.textContent);
    expect(longChapterPage('<html><body><p>x</p></body></html>', 5)).toContain('<p>x</p>');
  });

  it('answers only the practice story; everything else is "not found", never the internet', async () => {
    const t = practiceTransport('<html>story</html>');
    expect((await t(`https://forum.questionablequesting.com/posts/${PRACTICE_POST}/`)).status).toBe(200);
    expect((await t(`https://forum.questionablequesting.com/threads/${PRACTICE_STORY}/page-2`)).body).toBe('<html>story</html>');
    expect((await t('https://forum.questionablequesting.com/forums/creative-writing.19/')).status).toBe(404);
  });
});
