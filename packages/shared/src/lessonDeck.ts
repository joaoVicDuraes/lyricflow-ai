import type {
  LessonExercise,
  LessonPhase,
  LyricRow,
  ScoredExcerpt,
  TextMatchEvaluation
} from './types.js';
import {buildClozeChallenge, normalizeAnswer} from './game.js';
import {selectBestExcerpts} from './excerptSelector.js';

export const PHASE_ORDER: readonly LessonPhase[] = ['reading', 'listening', 'speaking', 'writing'];

export const PHASE_META: Record<LessonPhase, {label: string; shortLabel: string; description: string}> = {
  reading: {
    label: 'Reading',
    shortLabel: 'Reading',
    description: 'Leitura, ordem das palavras e sentido no contexto'
  },
  listening: {
    label: 'Listening',
    shortLabel: 'Listening',
    description: 'Escuta ativa com áudio de ±1s de folga'
  },
  speaking: {
    label: 'Speaking',
    shortLabel: 'Speaking',
    description: 'Pronúncia em voz alta e ritmo natural'
  },
  writing: {
    label: 'Writing',
    shortLabel: 'Writing',
    description: 'Escrita ativa e transcrição curta'
  }
};

function seededShuffle<T>(list: readonly T[], seed: number): T[] {
  const arr = [...list];
  let state = (seed * 1664525 + 1013904223) >>> 0;
  for (let i = arr.length - 1; i > 0; i--) {
    state = (state * 1664525 + 1013904223) >>> 0;
    const j = state % (i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function splitSentenceTokens(line: string): string[] {
  return line
    .trim()
    .split(/\s+/)
    .map(token => token.replace(/^[^\w']+|[^\w']+$/g, ''))
    .filter(Boolean);
}

function normalizeWordsForComparison(text: string): string[] {
  return String(text || '')
    .replace(/[\u2018\u2019\u02BC]/g, "'")
    .toLowerCase()
    .replace(/[^a-z0-9'\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .map(w => w.replace(/'/g, ''));
}

function longestCommonSubsequenceLength(expected: readonly string[], actual: readonly string[]): number {
  const rows = expected.length;
  const cols = actual.length;
  if (!rows || !cols) return 0;
  let prev = new Array<number>(cols + 1).fill(0);
  let curr = new Array<number>(cols + 1).fill(0);
  for (let i = 1; i <= rows; i++) {
    for (let j = 1; j <= cols; j++) {
      if (expected[i - 1] === actual[j - 1]) {
        curr[j] = prev[j - 1] + 1;
      } else {
        curr[j] = Math.max(prev[j], curr[j - 1]);
      }
    }
    [prev, curr] = [curr, prev];
    curr.fill(0);
  }
  return prev[cols];
}

// Avalia fala (Web Speech API) por correspondência de palavras normalizadas.
export function evaluateTextMatch(input: string, target: string, minAccuracy = 70): TextMatchEvaluation {
  const expected = normalizeWordsForComparison(target);
  const actual = normalizeWordsForComparison(input);
  if (!expected.length) {
    return {passed: false, accuracy: 0, matchedWords: 0, totalWords: 0};
  }
  const actualPool = [...actual];
  let matched = 0;
  for (const word of expected) {
    const idx = actualPool.indexOf(word);
    if (idx >= 0) {
      matched++;
      actualPool.splice(idx, 1);
    }
  }
  const accuracy = Math.round((matched / expected.length) * 100);
  return {
    passed: accuracy >= minAccuracy,
    accuracy,
    matchedWords: matched,
    totalWords: expected.length
  };
}

// Avalia ordenação de palavras (reading-order) com correspondência posicional estrita.
export function evaluateWordOrder(input: string, target: string): TextMatchEvaluation {
  const expected = normalizeWordsForComparison(target);
  const actual = normalizeWordsForComparison(input);
  if (!expected.length) {
    return {passed: false, accuracy: 0, matchedWords: 0, totalWords: 0};
  }
  const len = Math.min(expected.length, actual.length);
  let matched = 0;
  for (let i = 0; i < len; i++) {
    if (actual[i] === expected[i]) matched++;
  }
  const denominator = Math.max(expected.length, actual.length);
  const accuracy = Math.round((matched / denominator) * 100);
  return {
    passed: actual.length === expected.length && matched === expected.length,
    accuracy,
    matchedWords: matched,
    totalWords: expected.length
  };
}

export function evaluateSpokenText(transcript: string, target: string): TextMatchEvaluation {
  return evaluateTextMatch(transcript, target, 70);
}

// Avalia ditado curto (writing-dictation) preservando ordem sequencial (LCS) e penalizando excesso de ruído.
export function evaluateDictation(input: string, target: string): TextMatchEvaluation {
  const expected = normalizeWordsForComparison(target);
  const actual = normalizeWordsForComparison(input);
  if (!expected.length) {
    return {passed: false, accuracy: 0, matchedWords: 0, totalWords: 0};
  }
  const matched = longestCommonSubsequenceLength(expected, actual);
  const denominator = Math.max(expected.length, actual.length);
  const accuracy = Math.round((matched / denominator) * 100);
  return {
    passed: accuracy >= 80,
    accuracy,
    matchedWords: matched,
    totalWords: expected.length
  };
}

function pickHighlightPhrase(line: string): string {
  const words = splitSentenceTokens(line);
  if (words.length <= 3) return line;
  // Prioriza contração ou trecho central de 2–3 palavras
  const contractionIdx = words.findIndex(w => w.includes("'"));
  if (contractionIdx >= 0) {
    const start = Math.max(0, contractionIdx - 1);
    return words.slice(start, Math.min(words.length, start + 3)).join(' ');
  }
  const mid = Math.floor(words.length / 2);
  return words.slice(Math.max(0, mid - 1), Math.min(words.length, mid + 2)).join(' ');
}

function pickSentenceDistractors(target: ScoredExcerpt, pool: ScoredExcerpt[], seed: number): string[] {
  const others = pool
    .filter(item => item.rowIndex !== target.rowIndex && normalizeAnswer(item.row.text) !== normalizeAnswer(target.row.text))
    .map(item => item.row.text);
  const unique = [...new Set(others)];
  const distractors = seededShuffle(unique, seed + target.rowIndex).slice(0, 2);
  return seededShuffle([target.row.text, ...distractors], seed + 31);
}

// Monta uma lição curta estilo Duolingo intercalando sempre:
// Reading → Listening → Speaking → Writing, com tipos variados por rodada.
export function buildLessonDeck(
  rows: LyricRow[],
  trackDuration = 0,
  options: {rounds?: number; seed?: number} = {}
): LessonExercise[] {
  const requestedRounds = Math.max(1, Math.min(2, options.rounds ?? 2));
  const seed = options.seed ?? 0;

  const excerpts = selectBestExcerpts(rows, trackDuration, 10);
  if (!excerpts.length) return [];

  // Só cria 2 rodadas (8 exercícios curtos) se houver trechos distintos suficientes (>= 5)
  const rounds = requestedRounds === 2 && excerpts.length >= 5 ? 2 : 1;
  const exercises: LessonExercise[] = [];

  const pickExcerpt = (slot: number): ScoredExcerpt => {
    return excerpts[(slot + Math.abs(seed)) % excerpts.length];
  };

  for (let round = 1; round <= rounds; round++) {
    const baseSlot = (round - 1) * 4;

    // 1. READING
    const rEx = pickExcerpt(baseSlot);
    if (round === 1) {
      const tokens = splitSentenceTokens(rEx.row.text);
      let shuffled = seededShuffle(tokens, seed + round * 13 + rEx.rowIndex);
      if (tokens.length > 1 && shuffled.join(' ') === tokens.join(' ')) {
        shuffled = [...tokens.slice(1), tokens[0]];
      }
      exercises.push({
        id: `r${round}-reading`,
        round,
        phase: 'reading',
        kind: 'reading-order',
        prompt: 'Coloque as palavras na ordem certa para formar a frase natural em inglês.',
        rowIndex: rEx.rowIndex,
        originalLine: rEx.row.text,
        clip: rEx.clip,
        excerptScore: rEx.score,
        excerptBreakdown: rEx.breakdown,
        answer: tokens.join(' '),
        tokens: shuffled
      });
    } else {
      const cloze = buildClozeChallenge([rEx.row], rows, seed + round * 7);
      exercises.push({
        id: `r${round}-reading`,
        round,
        phase: 'reading',
        kind: 'reading-cloze',
        prompt: 'Leia a frase com atenção e escolha a palavra que completa o sentido.',
        rowIndex: rEx.rowIndex,
        originalLine: rEx.row.text,
        clip: rEx.clip,
        excerptScore: rEx.score,
        excerptBreakdown: rEx.breakdown,
        maskedLine: cloze?.maskedLine || rEx.row.text,
        answer: cloze?.answer || '',
        options: cloze?.options || []
      });
    }

    // 2. LISTENING (sempre com áudio de ±1s de folga!)
    const lEx = pickExcerpt(baseSlot + 1);
    if (round === 1 || excerpts.length < 3) {
      const cloze = buildClozeChallenge([lEx.row], rows, seed + round * 11 + 1);
      exercises.push({
        id: `r${round}-listening`,
        round,
        phase: 'listening',
        kind: 'listening-cloze',
        prompt: 'Ouça o trecho e escolha a palavra que você escutou.',
        rowIndex: lEx.rowIndex,
        originalLine: lEx.row.text,
        clip: lEx.clip,
        excerptScore: lEx.score,
        excerptBreakdown: lEx.breakdown,
        maskedLine: cloze?.maskedLine || lEx.row.text,
        answer: cloze?.answer || '',
        options: cloze?.options || []
      });
    } else {
      const options = pickSentenceDistractors(lEx, excerpts, seed + round * 17);
      exercises.push({
        id: `r${round}-listening`,
        round,
        phase: 'listening',
        kind: 'listening-match',
        prompt: 'Ouça o trecho com atenção e identifique qual frase foi cantada.',
        rowIndex: lEx.rowIndex,
        originalLine: lEx.row.text,
        clip: lEx.clip,
        excerptScore: lEx.score,
        excerptBreakdown: lEx.breakdown,
        answer: lEx.row.text,
        options
      });
    }

    // 3. SPEAKING (ouvir modelo ±1s + falar em voz alta)
    const sEx = pickExcerpt(baseSlot + 2);
    if (round === 1) {
      exercises.push({
        id: `r${round}-speaking`,
        round,
        phase: 'speaking',
        kind: 'speaking-repeat',
        prompt: 'Ouça o modelo e repita a frase em voz alta no seu microfone.',
        rowIndex: sEx.rowIndex,
        originalLine: sEx.row.text,
        clip: sEx.clip,
        excerptScore: sEx.score,
        excerptBreakdown: sEx.breakdown,
        answer: sEx.row.text
      });
    } else {
      const phrase = pickHighlightPhrase(sEx.row.text);
      exercises.push({
        id: `r${round}-speaking`,
        round,
        phase: 'speaking',
        kind: 'speaking-phrase',
        prompt: 'Dê atenção especial ao trecho destacado e fale a frase no ritmo natural.',
        rowIndex: sEx.rowIndex,
        originalLine: sEx.row.text,
        clip: sEx.clip,
        excerptScore: sEx.score,
        excerptBreakdown: sEx.breakdown,
        highlightPhrase: phrase,
        answer: sEx.row.text
      });
    }

    // 4. WRITING (escrita ativa: lacuna digitada / ditado curto)
    const wEx = pickExcerpt(baseSlot + 3);
    if (round === 1) {
      const cloze = buildClozeChallenge([wEx.row], rows, seed + round * 19 + 2);
      exercises.push({
        id: `r${round}-writing`,
        round,
        phase: 'writing',
        kind: 'writing-fill',
        prompt: 'Ouça o trecho e escreva a palavra exata que completa a frase.',
        rowIndex: wEx.rowIndex,
        originalLine: wEx.row.text,
        clip: wEx.clip,
        excerptScore: wEx.score,
        excerptBreakdown: wEx.breakdown,
        maskedLine: cloze?.maskedLine || wEx.row.text,
        answer: cloze?.answer || ''
      });
    } else {
      exercises.push({
        id: `r${round}-writing`,
        round,
        phase: 'writing',
        kind: 'writing-dictation',
        prompt: 'Ouça o trecho e transcreva a frase completa em inglês.',
        rowIndex: wEx.rowIndex,
        originalLine: wEx.row.text,
        clip: wEx.clip,
        excerptScore: wEx.score,
        excerptBreakdown: wEx.breakdown,
        answer: wEx.row.text
      });
    }
  }

  return exercises;
}
