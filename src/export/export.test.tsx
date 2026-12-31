import { expect, it } from 'vitest';
import { render } from '@testing-library/preact';
import storyPage from '../../tests/fixtures/qq/thread-story.html?raw';
import { Content } from '../components/Content';
import { parseChapterPage } from '../qq/chapters';
import type { Content as C } from '../qq/content';
import { fold } from '../reading/findInPage';
import { textMap } from '../reading/textPos';
import { epubName, esc, xhtml } from './epub';
import { contentText, hitsIn } from './text';
import { crc32, zip } from './zip';

const posts = parseChapterPage(new DOMParser().parseFromString(storyPage, 'text/html'), 'https://forum.questionablequesting.com/threads/x.1/').posts;
const tricky: C = [
  'One', { t: 'br' }, { t: 'br' }, { t: 'quote', by: 'Ann', c: ['Hi', { t: 'spoiler', title: 'T', c: ['deep ', { t: 'ispoiler', c: ['secret'] }] }] },
  'after', { t: 'hr' }, { t: 'ul', c: [{ t: 'li', c: ['a'] }, { t: 'li', c: [{ t: 'b', c: ['b'] }] }] }, { t: 'media', href: 'https://www.example.com/v' },
  { t: 'img', src: 'https://e.com/a.png', alt: 'pic' }, { t: 'center', c: ['mid'] }, { t: 'p', c: [] }, 'end & <done>',
];

it('counts positions exactly as the reader does, so a match opens at its line', () => {
  for (const body of [tricky, ...posts.map((p) => p.body)]) {
    const { container, unmount } = render(<Content content={body} />);
    expect(contentText(body)).toBe(textMap(container).text);
    unmount();
  }
});

it('finds matches with the words around them; extremes', () => {
  const text = `${'word '.repeat(30)}the Old Lighthouse stood ${'word '.repeat(30)}`;
  const [h, ...rest] = hitsIn(text, fold(text), ' lightHOUSE ', 10);
  expect(rest).toEqual([]);
  expect(text.slice(h!.at, h!.at + 10)).toBe('Lighthouse');
  expect(h).toMatchObject({ match: 'Lighthouse' });
  expect(h!.before).toMatch(/^…word .*the Old $/);
  expect(h!.after).toMatch(/^ stood word.*…$/);
  expect(hitsIn(text, fold(text), 'word', 7)).toHaveLength(7);
  expect(hitsIn(text, fold(text), 'w', 7)).toEqual([]);
  expect(hitsIn('ab', 'ab', 'ab', 7)).toEqual([{ at: 0, before: '', match: 'ab', after: '' }]);
});

it('e-book pages are valid XML, with nothing from QQ able to run', () => {
  for (const body of [tricky, ...posts.map((p) => p.body), ['<script>x</script>\u0001"&']] as C[]) {
    const doc = new DOMParser().parseFromString(`<body xmlns="http://www.w3.org/1999/xhtml">${xhtml(body)}</body>`, 'application/xhtml+xml');
    expect(doc.querySelector('parsererror')).toBeNull();
    expect(doc.querySelector('script, img, a, span div')).toBeNull();
  }
  expect(esc('a\u0000<b>')).toBe('a&lt;b&gt;');
  expect(epubName('A/B: "C"?')).toBe('A B C.epub');
  expect(epubName('???')).toBe('Story.epub');
});

it('makes a zip whose first file is stored plainly', async () => {
  expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926);
  const z = await zip([{ name: 'mimetype', text: 'application/epub+zip', plain: true }, { name: 'é.txt', text: 'hello '.repeat(1000) }]);
  expect(new TextDecoder().decode(z.subarray(30, 58))).toBe('mimetypeapplication/epub+zip');
});
