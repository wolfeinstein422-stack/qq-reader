import type { ForumNode } from '../qq/parse';
import { forumHash } from '../routes';
import { go } from '../navigate';
import { timeLabel } from '../ui/format';
import { Star } from './Star';

/** One forum in a list: name, counts, latest activity, sub-forums, star. */
export function ForumRow({ f }: { f: ForumNode }) {
  const href = forumHash(f.id);
  return (
    <li class="row forum-row">
      <a class="row-main" href={href} onClick={(e) => { e.preventDefault(); go(href); }}>
        <span class="row-title">{f.title}</span>
        {f.description && <span class="row-desc">{f.description}</span>}
        <span class="row-meta">
          {f.threads && <span>{f.threads} threads</span>}
          {f.messages && <span>{f.messages} messages</span>}
        </span>
        {f.latest && (
          <span class="row-latest">
            <span class="row-latest-title">{f.latest.title}</span>
            <span class="row-latest-when">{[timeLabel(f.latest.when), f.latest.by].filter(Boolean).join(' · ')}</span>
          </span>
        )}
      </a>
      <Star id={f.id} title={f.title} />
      {f.subforums.length > 0 && (
        <div class="chips sub-chips">
          {f.subforums.map((s) => (
            <a key={s.id} class="chip" href={forumHash(s.id)} onClick={(e) => { e.preventDefault(); go(forumHash(s.id)); }}>
              {s.title}
            </a>
          ))}
        </div>
      )}
    </li>
  );
}
