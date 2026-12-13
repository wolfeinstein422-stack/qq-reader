import { describe, expect, it } from 'vitest';
import { render, waitFor } from '@testing-library/preact';
import { cleanContent, plainText, type CNode } from './content';
import { Content } from '../components/Content';

const clean = (html: string) => {
  const d = new DOMParser().parseFromString(`<div class="bbWrapper">${html}</div>`, 'text/html');
  return cleanContent(d.querySelector('.bbWrapper')!);
};
const drawn = (html: string) => render(<Content content={clean(html)} />).container;

describe('cleaning QQ posts (nothing from QQ can run in the app)', () => {
  it('drops scripts, styles, forms, frames, event handlers and javascript: links', () => {
    const c = drawn(
      `<script>alert(1)</script><style>body{display:none}</style><b onclick="alert(2)" style="color:red" class="x">bold</b>` +
        `<a href="javascript:alert(3)">bad link</a><form action="/x"><input name="q"><button>Go</button></form>` +
        `<img src="x" onerror="alert(4)"><svg onload="alert(5)"></svg><object data="x"></object><iframe srcdoc="<script>alert(6)</script>"></iframe>` +
        `<a href="data:text/html,<script>alert(7)</script>">data</a>`,
    );
    const html = c.innerHTML;
    for (const bad of ['<script', '<style', 'onclick', 'onerror', 'onload', 'javascript:', 'data:text', '<form', '<input', '<iframe', '<object', '<svg', 'srcdoc', 'style="color']) {
      expect(html, bad).not.toContain(bad);
    }
    expect(c.textContent).toContain('bold');
    expect(c.textContent).toContain('bad link'); // words kept, link removed
    expect(c.querySelectorAll('a').length).toBe(0);
  });

  it('keeps bold, italics, lists, line breaks and centring', () => {
    const c = drawn('<b>B</b> <i>I</i> <u>U</u> <s>S</s><br><ul><li>one</li><li>two</li></ul><div style="text-align: center">mid</div><hr>');
    expect(c.querySelector('strong')!.textContent).toBe('B');
    expect(c.querySelector('em')!.textContent).toBe('I');
    expect(c.querySelectorAll('li').length).toBe(2);
    expect(c.querySelector('.c-center')!.textContent).toBe('mid');
    expect(c.querySelector('br')).toBeTruthy();
    expect(c.querySelector('hr')).toBeTruthy();
  });

  it('quotes become a box with "Name said:"; spoilers are folded until tapped', async () => {
    const c = drawn(
      `<blockquote data-quote="Yzarc" class="bbCodeBlock bbCodeBlock--expandable bbCodeBlock--quote"><div class="bbCodeBlock-title"><a href="/goto/post?id=1">Yzarc said:</a></div>` +
        `<div class="bbCodeBlock-content"><div class="bbCodeBlock-expandContent">Quoted words</div><div class="bbCodeBlock-expandLink"><a>Click to expand...</a></div></div></blockquote>` +
        `<div class="bbCodeSpoiler"><button class="bbCodeSpoiler-button"><span>Spoiler: <span class="bbCodeSpoiler-button-title">Secret</span></span></button>` +
        `<div class="bbCodeSpoiler-content"><div class="bbCodeBlock bbCodeBlock--spoiler"><div class="bbCodeBlock-content">Hidden words</div></div></div></div>` +
        `Inline <span class="bbCodeInlineSpoiler">surprise</span>`,
    );
    expect(c.querySelector('.c-quote-by')!.textContent).toBe('Yzarc said:');
    expect(c.querySelector('.c-quote')!.textContent).toContain('Quoted words');
    expect(c.textContent).not.toContain('Click to expand');
    const spoiler = c.querySelector('details.c-spoiler') as HTMLDetailsElement;
    expect(spoiler.open).toBe(false);
    expect(spoiler.querySelector('summary')!.textContent).toBe('Spoiler: Secret');
    expect(c.querySelector('button')).toBeNull();
    // Folded inline spoiler: its words stay on the page (so reading spots don't move) but aren't shown.
    const inner = c.querySelector('.ispoiler-c') as HTMLElement;
    expect(inner.textContent).toBe('surprise');
    expect(inner.hidden).toBe(true);
    (c.querySelector('.ispoiler') as HTMLElement).click();
    await waitFor(() => expect((c.querySelector('.ispoiler-c') as HTMLElement).hidden).toBe(false));
  });

  it('pictures: QQ\'s copy (not the 1-pixel placeholder), https only; emoji as text', () => {
    const nodes = clean(
      `<img src="data:image/gif;base64,R0lGOD" data-src="/proxy.php?image=https%3A%2F%2Fi.ibb.co%2Fa.png&amp;hash=1" data-url="https://i.ibb.co/a.png" class="bbImage lazyload" alt="a.png">` +
        `<img src="http://insecure.example/x.png" class="bbImage"><img class="smilie smilie--emoji" alt="😀" src="/emoji.png">`,
    );
    expect(nodes).toEqual([{ t: 'img', src: 'https://forum.questionablequesting.com/proxy.php?image=https%3A%2F%2Fi.ibb.co%2Fa.png&hash=1', alt: 'a.png' }, '😀']);
  });

  it('links: QQ thread links open inside the app, other sites outside it', () => {
    const nodes = clean('<a href="/threads/a.5/page-2">in app</a> <a href="https://example.com/x">outside</a>');
    expect(nodes[0]).toMatchObject({ t: 'a', route: '#/threads/a.5/page-2' });
    expect(nodes[2]).toEqual({ t: 'a', href: 'https://example.com/x', c: ['outside'] });
    const c = drawn('<a href="https://example.com/x">outside</a>');
    expect(c.querySelector('a')!.getAttribute('rel')).toContain('noopener');
  });

  it('very deeply nested or empty posts do not break', () => {
    expect(clean('')).toEqual([]);
    const deep = '<div>'.repeat(500) + 'deep words' + '</div>'.repeat(500);
    expect(plainText(clean(deep))).toContain('deep words');
    const many = '<b>x</b>'.repeat(20000);
    expect(clean(many).filter((n: CNode) => typeof n !== 'string').length).toBe(20000);
  });
});
