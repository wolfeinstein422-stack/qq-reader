import { describe, expect, it } from 'vitest';
import { nodeAt, offsetAtY, offsetOf, paragraphAt, rangeOf, relocate, skipSpace, snippetAt, textMap } from './textPos';

function el(html: string): HTMLElement {
  const d = document.createElement('div');
  d.innerHTML = html;
  return d;
}

describe('positions in a chapter (step 2.2)', () => {
  it('QQ-style text: line breaks and blocks become paragraph breaks', () => {
    const m = textMap(el('First line.<br>Second <b>bold</b> line.<br><br><div>A block</div>After<p>Para</p><span data-no-text>skip</span>'));
    expect(m.text).toBe('First line.\nSecond bold line.\n\nA block\nAfter\nPara\n');
  });

  it('finds paragraphs, nodes and offsets both ways', () => {
    const root = el('One two.<br>Three <i>four</i> five.<br>Six.');
    const m = textMap(root);
    const at = m.text.indexOf('four');
    expect(paragraphAt(m, at)).toEqual({ start: 9, end: m.text.indexOf('\nSix') });
    const n = nodeAt(m, at)!;
    expect(n.node.data).toBe('four');
    expect(offsetOf(m, n.node, 2)).toBe(at + 2);
    expect(offsetOf(m, root.querySelector('i')!, 0)).toBe(at);
    expect(offsetOf(m, document.createTextNode('x'), 0)).toBe(-1);
    expect(rangeOf(m, 9, at + 4)!.toString()).toBe('Three four');
    expect(snippetAt(m, at)).toEqual({ para: 9, snippet: 'Three four five.' });
  });

  it('blank spacer lines (QQ puts " <br> <br> " between paragraphs) are skipped', () => {
    const m = textMap(el('One. <br> <br> Two.'));
    expect(m.text).toBe('One. \n \n Two.');
    expect(skipSpace(m, 5)).toBe(m.text.indexOf('Two'));
    expect(skipSpace(m, m.text.length)).toBe(m.text.length);
    expect(skipSpace(textMap(el('end.  ')), 4)).toBe(4); // nothing after: stays
  });

  it('extremes: empty chapter, start and end', () => {
    const empty = textMap(el(''));
    expect(empty.text).toBe('');
    expect(nodeAt(empty, 0)).toBeNull();
    expect(paragraphAt(empty, 5)).toEqual({ start: 0, end: 0 });
    const m = textMap(el('Only.'));
    expect(paragraphAt(m, 0)).toEqual({ start: 0, end: 5 });
    expect(paragraphAt(m, 99)).toEqual({ start: 0, end: 5 });
    expect(nodeAt(m, 99)!.local).toBe(5);
  });

  it('finds a saved spot again after the chapter was edited', () => {
    const before = textMap(el('Intro.<br>She stopped at the bank and looked back.<br>End.'));
    const para = before.text.indexOf('She');
    const saved = { offset: para + 4, ...snippetAt(before, para + 4) };
    // Unchanged: same number.
    expect(relocate(before, saved.offset, saved.para, saved.snippet)).toBe(saved.offset);
    // Author added a paragraph above: the spot moves with its paragraph.
    const after = textMap(el('Intro.<br>A new paragraph the author added.<br>She stopped at the bank and looked back.<br>End.'));
    expect(after.text.slice(relocate(after, saved.offset, saved.para, saved.snippet))).toMatch(/^stopped/);
    // Paragraph gone: stays at the old number (kept inside the text).
    const gone = textMap(el('Short.'));
    expect(relocate(gone, saved.offset, saved.para, saved.snippet)).toBe(6);
  });
});

describe('the line at the top of the screen (step 2.3 bug)', () => {
  it('a line that wraps at a space: the spot is the next line\'s first word, not the word before the space', () => {
    // Fake layout: "one two" on line 1 (y 0–20), "three four" on line 2 (y 26–46); the space where it wraps has no box.
    const root = el('one two three four');
    const node = root.firstChild as Text;
    const orig = Range.prototype.getClientRects;
    Range.prototype.getClientRects = function (this: Range) {
      if (this.startContainer !== node) return [] as unknown as DOMRectList;
      const out: DOMRect[] = [];
      for (let i = this.startOffset; i < this.endOffset; i++) {
        if (i === 7) continue; // the wrap space
        const top = i < 7 ? 0 : 26;
        out.push({ top, bottom: top + 20, left: 0, right: 8, width: 8, height: 20 } as DOMRect);
      }
      return out as unknown as DOMRectList;
    };
    try {
      const m = textMap(root);
      expect(m.text.slice(offsetAtY(m, 30))).toBe('three four');
      expect(offsetAtY(m, 10)).toBe(0);
    } finally {
      Range.prototype.getClientRects = orig;
    }
  });
});
