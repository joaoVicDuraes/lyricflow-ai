import {describe, it, expect} from 'vitest';
import {
  parseLrc,
  activeIndex,
  assignStanzas,
  splitLongStanzas,
  computeClipWindow,
  MAX_SINGLE_LINE_RAW_SEC
} from './lrc.js';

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

  it('encerra computeClipWindow em linha LRC vazia (pausa instrumental) e aplica teto MAX_SINGLE_LINE_RAW_SEC = 10', () => {
    expect(MAX_SINGLE_LINE_RAW_SEC).toBe(10);

    // Linha LRC vazia marca fim da frase cantada antes da pausa instrumental
    const withInstrumentalBreak = [
      {start: 10, text: 'I will always stay right here', stanza: 0},
      {start: 14.5, text: '', stanza: null},
      {start: 42, text: 'Next verse after solo', stanza: 1}
    ];
    const clipBreak = computeClipWindow(withInstrumentalBreak, 0, 90);
    expect(clipBreak.rawStart).toBe(10);
    expect(clipBreak.rawEnd).toBe(14.5);
    expect(clipBreak.start).toBe(9);
    expect(clipBreak.end).toBe(15.5);

    // Sem linha vazia intermediária, aplica teto bruto de 10s (evita janela de 32s!)
    const longGapWithoutEmptyRow = [
      {start: 10, text: 'I will always stay right here', stanza: 0},
      {start: 42, text: 'Next verse after long gap', stanza: 1}
    ];
    const clipCapped = computeClipWindow(longGapWithoutEmptyRow, 0, 90);
    expect(clipCapped.rawStart).toBe(10);
    expect(clipCapped.rawEnd).toBe(20);
    expect(clipCapped.end).toBe(21);

    // Último verso com outro instrumental longo (60s até o fim) também respeita teto de 10s
    const lastLineLongOutro = [{start: 120, text: 'Final sung line before outro', stanza: 3}];
    const clipOutro = computeClipWindow(lastLineLongOutro, 0, 180);
    expect(clipOutro.rawStart).toBe(120);
    expect(clipOutro.rawEnd).toBe(130);
    expect(clipOutro.end).toBe(131);

    // Integração parseLrc -> assignStanzas -> computeClipWindow com pausa instrumental e clamp em trackDuration
    const parsed = parseLrc('[00:10.00]First sung line\n[00:14.50]\n[00:42.00]After instrumental');
    const stanzas = assignStanzas(parsed);
    const clipParsed = computeClipWindow(stanzas, 0, 14.8);
    expect(clipParsed.rawStart).toBe(10);
    expect(clipParsed.rawEnd).toBe(14.5);
    expect(clipParsed.end).toBe(14.8);
  });
});
