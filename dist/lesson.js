export function parseLrc(source) {
  const rows = [];
  for (const line of source.split(/\r?\n/)) {
    const tags = [...line.matchAll(/\[(\d+):(\d{2}(?:\.\d+)?)\]/g)];
    const text = line.replace(/\[[^\]]*\]/g, '').trim();
    for (const tag of tags) rows.push({start: Number(tag[1]) * 60 + Number(tag[2]), text});
  }
  return rows.sort((a, b) => a.start - b.start);
}
export function activeIndex(rows, seconds) {
  return rows.findLastIndex(row => row.start <= seconds);
}
// Quebra estrofes com mais de `max` versos em sub-blocos de até `max`,
// renumerando as estrofes em sequência. Preserva a ordem e os tempos.
export function splitLongStanzas(rows, max = 6) {
  const out = [];
  let next = 0;           // próximo número de estrofe a emitir
  let seenStanza = null;  // estrofe original em processamento
  let countInBlock = 0;   // versos já emitidos no sub-bloco atual
  let mapped = null;      // número de estrofe emitido para a original atual
  for (const row of rows) {
    if (!row.text || row.stanza == null) { out.push({...row, stanza: null}); continue; }
    if (row.stanza !== seenStanza) { seenStanza = row.stanza; countInBlock = 0; mapped = next++; }
    else if (countInBlock >= max) { countInBlock = 0; mapped = next++; }
    countInBlock++;
    out.push({...row, stanza: mapped});
  }
  return out;
}
export function assignStanzas(rows, plain = '') {
  const paragraphs = (plain || '').trim().split(/\r?\n\s*\n/);
  const plainLines = paragraphs.flatMap((p, stanza) =>
    p.split(/\r?\n/).map(text => ({text:text.trim(), stanza})).filter(line => line.text));
  const normalize = s => s.toLowerCase().replace(/[^a-z0-9]/g,'');
  const sung = rows.filter(row => row.text);
  const aligned = paragraphs.length > 1 && plainLines.length === sung.length &&
    sung.every((row,i) => normalize(row.text) === normalize(plainLines[i].text));
  let count = 0, stanza = -1, previous = null, cursor = 0;
  return rows.map(row => {
    if (!row.text) { previous = null; return {...row, stanza:null}; }
    if (aligned) stanza = plainLines[cursor++].stanza;
    else {
      if (!previous || count >= 4 || row.start - previous.start >= 7) { stanza++; count = 0; }
      count++;
    }
    previous = row;
    return {...row, stanza};
  });
}
