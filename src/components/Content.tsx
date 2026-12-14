// Draws a cleaned QQ post (see qq/content.ts). Only these known pieces are
// drawn, so nothing from QQ can add scripts, styles or forms to the app.
import { useState } from 'preact/hooks';
import type { JSX } from 'preact';
import type { CNode, Content as ContentData } from '../qq/content';
import { go } from '../navigate';
import { useSetting } from '../settings';
import { savedPicture } from '../offline/store';
import { getSaver } from '../offline/native';

/** A picture saved for offline reading is shown from the phone. */
function pictureSrc(src: string): string {
  const file = savedPicture(src);
  return (file && getSaver().fileUrl(file)) || src;
}

// Spoilers and pictures follow the Settings page (folded / always open / hidden;
// pictures shown or tap to show). Only these small pieces redraw when a setting
// changes, never the whole chapter. Hidden spoiler text stays on the page
// (just not shown) and the placeholders don't count as text, so saved reading
// spots and bookmarks point at the same words whatever the settings.
function InlineSpoiler({ c }: { c: CNode[] }) {
  const mode = useSetting('spoilers');
  const [tapped, setShown] = useState(false);
  const shown = tapped || mode === 'open';
  return (
    <span
      class={shown ? 'ispoiler shown' : 'ispoiler'}
      hidden={mode === 'hidden'}
      role={shown ? undefined : 'button'}
      tabIndex={shown ? undefined : 0}
      aria-label={shown ? undefined : 'Hidden text, tap to show'}
      onClick={() => setShown(true)}
      onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && setShown(true)}
    >
      {!shown && <span data-no-text aria-hidden="true">■■■■</span>}
      <span class="ispoiler-c" hidden={!shown}>{nodes(c)}</span>
    </span>
  );
}

function Spoiler({ title, c }: { title: string; c: CNode[] }) {
  const mode = useSetting('spoilers');
  return (
    <details class="c-spoiler" open={mode === 'open' ? true : undefined} hidden={mode === 'hidden'}>
      <summary>Spoiler{title ? `: ${title}` : ''}</summary>
      <div class="c-spoiler-body">{nodes(c)}</div>
    </details>
  );
}

function Picture({ src, alt }: { src: string; alt: string }) {
  const hide = useSetting('pictures') === 'tap';
  const [tapped, setTapped] = useState(false);
  if (hide && !tapped) {
    return (
      <button
        type="button"
        class="pic-hidden"
        data-no-text
        onClick={(e) => {
          // QQ pictures are often links too: this tap only shows the picture.
          e.preventDefault();
          e.stopPropagation();
          setTapped(true);
        }}
      >
        🖼 Picture — tap to show
      </button>
    );
  }
  return <img class="c-img" src={pictureSrc(src)} alt={alt || 'Picture'} loading="lazy" decoding="async" referrerpolicy="no-referrer" />;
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
        <img key={key} class="c-smilie" src={pictureSrc(n.src)} alt={n.alt} loading="lazy" decoding="async" referrerpolicy="no-referrer" />
      ) : (
        <Picture key={key} src={n.src} alt={n.alt} />
      );
    case 'quote':
      return (
        <blockquote key={key} class="c-quote">
          {n.by && <div class="c-quote-by">{n.by} said:</div>}
          {nodes(n.c)}
        </blockquote>
      );
    case 'spoiler':
      return <Spoiler key={key} title={n.title} c={n.c} />;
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
