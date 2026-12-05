import type {
  GuidedLessonAnchor,
  GuidedTargetCard,
  StanzaContextCheck,
  TransferScenario
} from '@lyricflow/shared';

export const TARGET_KIND_LABEL: Record<GuidedTargetCard['kind'], string> = {
  phrasal_verb: 'Phrasal verb',
  grammar_pattern: 'Estrutura',
  idiom: 'Expressão',
  contraction_reduction: 'Contração / redução'
};

export interface ContextCheckOption {
  text: string;
  isCorrect: boolean;
}

export interface TransferOption {
  text: string;
  isCorrect: boolean;
  reasonPt?: string;
}

export interface LineChunkSegment {
  text: string;
  target: GuidedTargetCard | null;
}

export function seededShuffle<T>(items: readonly T[], seed: number): T[] {
  const arr = [...items];
  let state = (Math.floor(seed) * 1664525 + 1013904223) >>> 0;
  for (let i = arr.length - 1; i > 0; i--) {
    state = (state * 1664525 + 1013904223) >>> 0;
    const j = state % (i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function buildContextCheckOptions(
  context: StanzaContextCheck,
  seed: number
): ContextCheckOption[] {
  return seededShuffle(
    [
      {text: context.correctOptionPt, isCorrect: true},
      {text: context.distractorOptionPt, isCorrect: false}
    ],
    seed + context.globalQuestionPt.length * 7
  );
}

export function buildTransferOptions(
  scenario: TransferScenario,
  seed: number
): TransferOption[] {
  const raw: TransferOption[] = [
    {text: scenario.answer, isCorrect: true},
    ...scenario.distractors.map(d => ({
      text: d.text,
      isCorrect: false,
      reasonPt: d.reasonPt
    }))
  ];
  return seededShuffle(raw, seed + scenario.answer.length * 11 + scenario.excerptIndex * 5);
}

export function fillTransferSentence(sentenceWithBlank: string, answer: string): string {
  if (!sentenceWithBlank.includes('_____')) return sentenceWithBlank;
  return sentenceWithBlank.replace('_____', answer.trim());
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function splitLineByTargets(
  line: string,
  targets: readonly GuidedTargetCard[]
): LineChunkSegment[] {
  if (!line || targets.length === 0) {
    return line ? [{text: line, target: null}] : [];
  }

  // Ordena por tamanho decrescente para priorizar chunks compostos (ex.: "count on me" antes de "count")
  const sorted = [...targets]
    .filter(t => t.chunk.trim().length > 0)
    .sort((a, b) => b.chunk.trim().length - a.chunk.trim().length);

  interface MatchSpan {
    start: number;
    end: number;
    target: GuidedTargetCard;
  }

  const spans: MatchSpan[] = [];
  for (const target of sorted) {
    const parts = target.chunk
      .trim()
      .replace(/[\u2018\u2019\u02BC]/g, "'")
      .split(/\s+/)
      .filter(Boolean);
    if (!parts.length) continue;
    const body = parts
      .map(part => escapeRegExp(part).replace(/'/g, "['\\u2018\\u2019\\u02BC]"))
      .join('[\\s,.;!?—–-]+');
    const re = new RegExp(`(?<![A-Za-z0-9'])${body}(?![A-Za-z0-9])`, 'i');
    const match = re.exec(line);
    if (!match || match.index === undefined) continue;
    const start = match.index;
    const end = start + match[0].length;
    const overlaps = spans.some(s => start < s.end && end > s.start);
    if (!overlaps) {
      spans.push({start, end, target});
    }
  }

  if (spans.length === 0) {
    return [{text: line, target: null}];
  }

  spans.sort((a, b) => a.start - b.start);
  const segments: LineChunkSegment[] = [];
  let cursor = 0;

  for (const span of spans) {
    if (span.start > cursor) {
      segments.push({text: line.slice(cursor, span.start), target: null});
    }
    segments.push({text: line.slice(span.start, span.end), target: span.target});
    cursor = span.end;
  }

  if (cursor < line.length) {
    segments.push({text: line.slice(cursor), target: null});
  }

  return segments;
}

export function resolveAnchorsWithRealClips(
  responseAnchors: readonly GuidedLessonAnchor[],
  localAnchors: readonly GuidedLessonAnchor[]
): GuidedLessonAnchor[] {
  if (!responseAnchors.length) return [...localAnchors];
  const byRow = new Map<number, GuidedLessonAnchor>();
  for (const local of localAnchors) {
    byRow.set(local.rowIndex, local);
  }
  return responseAnchors.map((anchor, idx) => {
    const fallback = byRow.get(anchor.rowIndex) ?? localAnchors[idx];
    const hasRealClip =
      anchor.clip &&
      Number.isFinite(anchor.clip.start) &&
      Number.isFinite(anchor.clip.end) &&
      anchor.clip.end > anchor.clip.start &&
      !(anchor.clip.start === 0 && anchor.clip.end === 5 && fallback && fallback.clip.start > 0);
    return {
      ...anchor,
      excerptIndex: idx,
      clip: hasRealClip ? anchor.clip : fallback?.clip ?? anchor.clip,
      highlightPhrase: anchor.highlightPhrase || fallback?.highlightPhrase
    };
  });
}

export function isStepInAct3(stepNumber: number): boolean {
  return stepNumber === 5 || stepNumber === 6;
}
