import {describe, it, expect} from 'vitest';
import {parseLrc, activeIndex, assignStanzas, splitLongStanzas} from './lrc.js';

describe('LRC & Stanzas', () => {
  it('ordena carimbos repetidos e preserva pausas instrumentais', () => {
    const rows = parseLrc('[ar:Teste]\n[00:08.50][00:02.00]Example\n[00:05.25]');
    expect(rows.map(row => row.start)).toEqual([2, 5.25, 8.5]);
    expect(activeIndex(rows, 1)).toBe(-1);
    expect(rows[activeIndex(rows, 6)].text).toBe('');
    expect(activeIndex(rows, 8.5)).toBe(2);
  });

  it('respeita estrofes, pausas instrumentais e retorno no tempo', () => {
    const rows = ['One', 'Two', 'Three', '', 'Four'].map((text, start) => ({text, start}));
    const marked = assignStanzas(rows, 'One\n\nTwo\nThree\n\nFour');
    expect(marked.map(r => r.stanza)).toEqual([0, 1, 1, null, 2]);
    expect([0.9, 3.5, 2.5, -1].map(s => activeIndex(marked, s))).toEqual([0, 3, 2, -1]);
    expect(assignStanzas(rows).map(r => r.stanza)).toEqual([0, 0, 0, null, 1]);
  });

  it('divide estrofes longas em sub-blocos e renumera em sequência', () => {
    const rows = [];
    for (let i = 0; i < 7; i++) rows.push({text: 'A' + i, start: i, stanza: 0});
    rows.push({text: '', start: 7, stanza: null});
    rows.push({text: 'B0', start: 8, stanza: 1});
    rows.push({text: 'B1', start: 9, stanza: 1});
    const split = splitLongStanzas(rows, 4);
    expect(split.filter(r => r.text).map(r => r.stanza)).toEqual([0, 0, 0, 0, 1, 1, 1, 2, 2]);
    expect(split[7].stanza).toBeNull();
    expect(split.map(r => r.start)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(splitLongStanzas(rows, 10).filter(r => r.text).map(r => r.stanza)).toEqual([0, 0, 0, 0, 0, 0, 0, 1, 1]);
  });
});
