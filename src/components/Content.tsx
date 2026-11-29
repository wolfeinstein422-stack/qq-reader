// Draws a cleaned QQ post (see qq/content.ts). Only these known pieces are
// drawn, so nothing from QQ can add scripts, styles or forms to the app.
import { useState } from 'preact/hooks';
import type { JSX } from 'preact';
import type { CNode, Content as ContentData } from '../qq/content';
import { go } from '../navigate';

function InlineSpoiler({ c }: { c: CNode[] }) {
  const [shown, setShown] = useState(false);
  return (
    <span
      class={shown ? 'ispoiler shown' : 'ispoiler'}
      role="button"
      tabIndex={0}
      aria-label={shown ? undefined : 'Hidden text, tap to show'}
      onClick={() => setShown(true)}
      onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && setShown(true)}
    >
      {shown ? nodes(c) : '■■■■'}
    </span>
  );
}

function hostOf(href: string) {
  try {
    return new URL(href).hostname.replace(/^www\./, '');
  } catch {
    return 'link';
  }
}

function node(n: CNode, key: number): JSX.Element | string {
  if (typeof n === 'string') return n;
  switch (n.t) {
    case 'br':
      return <br key={key} />;
    case 'hr':
      return <hr key={key} />;
    case 'b':
      return <strong key={key}>{nodes(n.c)}</strong>;
    case 'i':
      return <em key={key}>{nodes(n.c)}</em>;
    case 'u':
      return <u key={key}>{nodes(n.c)}</u>;
    case 's':
      return <s key={key}>{nodes(n.c)}</s>;
    case 'p':
      return <p key={key}>{nodes(n.c)}</p>;
    case 'div':
      return <div key={key}>{nodes(n.c)}</div>;
    case 'center':
      return <div key={key} class="c-center">{nodes(n.c)}</div>;
    case 'right':
      return <div key={key} class="c-right">{nodes(n.c)}</div>;
    case 'ul':
      return <ul key={key}>{nodes(n.c)}</ul>;
    case 'ol':
      return <ol key={key}>{nodes(n.c)}</ol>;
    case 'li':
      return <li key={key}>{nodes(n.c)}</li>;
    case 'h':
      return <div key={key} class="c-heading">{nodes(n.c)}</div>;
    case 'sub':
      return <sub key={key}>{nodes(n.c)}</sub>;
    case 'sup':
      return <sup key={key}>{nodes(n.c)}</sup>;
    case 'pre':
      return <pre key={key} class="c-pre">{nodes(n.c)}</pre>;
    case 'a':
      if (n.route) {
        const route = n.route;
        return (
          <a key={key} href={route} onClick={(e) => { e.preventDefault(); go(route); }}>
            {nodes(n.c)}
          </a>
        );
      }
      return (
        <a key={key} href={n.href} target="_blank" rel="noopener noreferrer nofollow" referrerpolicy="no-referrer">
          {nodes(n.c)}
        </a>
      );
    case 'img':
      return n.smilie ? (
        <img key={key} class="c-smilie" src={n.src} alt={n.alt} loading="lazy" decoding="async" referrerpolicy="no-referrer" />
      ) : (
        <img key={key} class="c-img" src={n.src} alt={n.alt || 'Picture'} loading="lazy" decoding="async" referrerpolicy="no-referrer" />
      );
    case 'quote':
      return (
        <blockquote key={key} class="c-quote">
          {n.by && <div class="c-quote-by">{n.by} said:</div>}
          {nodes(n.c)}
        </blockquote>
      );
    case 'spoiler':
      return (
        <details key={key} class="c-spoiler">
          <summary>Spoiler{n.title ? `: ${n.title}` : ''}</summary>
          <div class="c-spoiler-body">{nodes(n.c)}</div>
        </details>
      );
    case 'ispoiler':
      return <InlineSpoiler key={key} c={n.c} />;
    case 'media':
      return (
        <a key={key} class="c-media" href={n.href} target="_blank" rel="noopener noreferrer nofollow" referrerpolicy="no-referrer">
          ▶ Open video or embed ({hostOf(n.href)})
        </a>
      );
  }
}

function nodes(list: CNode[]) {
  return list.map(node);
}

export function Content({ content }: { content: ContentData }) {
  return <div class="content">{nodes(content)}</div>;
}
