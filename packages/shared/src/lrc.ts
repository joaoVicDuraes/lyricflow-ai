import type {AudioClipWindow, LyricRow} from './types.js';

export const AUDIO_CLIP_PADDING_SEC = 1;

// Um verso cantado de 4–12 palavras dura tipicamente 2–8s; janelas brutas >10s
// indicam pausa instrumental ou outro sem timestamp e degradam foco auditivo e wordsPerSec.
export const MAX_SINGLE_LINE_RAW_SEC = 10;

export function parseLrc(source: string): LyricRow[] {
  const rows: LyricRow[] = [];
  for (const line of source.split(/\r?\n/)) {
    const tags = [...line.matchAll(/\[(\d+):(\d{2}(?:\.\d+)?)\]/g)];
    const text = line.replace(/\[[^\]]*\]/g, '').trim();
    for (const tag of tags) {
      rows.push({start: Number(tag[1]) * 60 + Number(tag[2]), text});
    }
  }
  return rows.sort((a, b) => a.start - b.start);
}

export function activeIndex(rows: LyricRow[], seconds: number): number {
  for (let i = rows.length - 1; i >= 0; i--) {
    if (rows[i].start <= seconds) return i;
  }
  return -1;
}

// Calcula a janela de áudio de um verso garantindo folga de 1s antes e 1s depois,
// evitando que qualquer palavra comece ou termine cortada.
export function computeClipWindow(
  rows: LyricRow[],
  absoluteIndex: number,
  trackDuration = 0,
  paddingSec = AUDIO_CLIP_PADDING_SEC
): AudioClipWindow {
  const safePadding = Math.max(0, Number(paddingSec) || 0);
  const rawStart = Math.max(0, rows[absoluteIndex]?.start ?? 0);
  let rawEnd = Number.isFinite(trackDuration) && trackDuration > rawStart ? trackDuration : rawStart + 4;
  for (let i = absoluteIndex + 1; i < rows.length; i++) {
    if (rows[i].start > rawStart) {
      rawEnd = rows[i].start;
      break;
    }
  }
  rawEnd = Math.min(rawEnd, rawStart + MAX_SINGLE_LINE_RAW_SEC);
  const start = Math.max(0, Number((rawStart - safePadding).toFixed(3)));
  const paddedEnd = Number((rawEnd + safePadding).toFixed(3));
  const end =
    Number.isFinite(trackDuration) && trackDuration > 0 ? Math.min(trackDuration, paddedEnd) : paddedEnd;
  return {start, end, rawStart, rawEnd, paddingSec: safePadding};
}

// Quebra estrofes com mais de `max` versos em sub-blocos de até `max`,
// renumerando as estrofes em sequência. Preserva a ordem e os tempos.
export function splitLongStanzas(rows: LyricRow[], max = 6): LyricRow[] {
  const out: LyricRow[] = [];
  let next = 0;
  let seenStanza: number | null = null;
  let countInBlock = 0;
  let mapped: number | null = null;
  for (const row of rows) {
    if (!row.text || row.stanza == null) {
      out.push({...row, stanza: null});
      continue;
    }
    if (row.stanza !== seenStanza) {
      seenStanza = row.stanza;
      countInBlock = 0;
      mapped = next++;
    } else if (countInBlock >= max) {
      countInBlock = 0;
      mapped = next++;
    }
    countInBlock++;
    out.push({...row, stanza: mapped});
  }
  return out;
}

export function assignStanzas(rows: LyricRow[], plain = ''): LyricRow[] {
  const paragraphs = (plain || '').trim().split(/\r?\n\s*\n/);
  const plainLines = paragraphs.flatMap((p, stanza) =>
    p.split(/\r?\n/).map(text => ({text: text.trim(), stanza})).filter(line => line.text)
  );
  const normalize = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
  const sung = rows.filter(row => row.text);
  const aligned =
    paragraphs.length > 1 &&
    plainLines.length === sung.length &&
    sung.every((row, i) => normalize(row.text) === normalize(plainLines[i].text));

  let count = 0;
  let stanza = -1;
  let previous: LyricRow | null = null;
  let cursor = 0;

  return rows.map(row => {
    if (!row.text) {
      previous = null;
      return {...row, stanza: null};
    }
    if (aligned) {
      stanza = plainLines[cursor++].stanza;
    } else {
      if (!previous || count >= 4 || row.start - previous.start >= 7) {
        stanza++;
        count = 0;
      }
      count++;
    }
    previous = row;
    return {...row, stanza};
  });
}
