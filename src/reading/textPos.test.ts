import { describe, expect, it } from 'vitest';
import { nodeAt, offsetOf, paragraphAt, rangeOf, relocate, skipSpace, snippetAt, textMap } from './textPos';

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
