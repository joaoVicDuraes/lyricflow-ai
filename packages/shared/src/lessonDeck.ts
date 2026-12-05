import type {
  ClozeChallenge,
  LessonExercise,
  LessonExerciseKind,
  LessonPhase,
  LyricRow,
  ScoredExcerpt,
  TextMatchEvaluation
} from './types.js';
import {buildClozeChallenge, normalizeAnswer} from './game.js';
import {
  hasLikelyTypo,
  isPureInterjectionLine,
  normalizeSentenceKey,
  selectBestExcerpts
} from './excerptSelector.js';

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
    description: 'Fala em voz alta com checagem automática de palavras (ASR en-US)'
  },
  writing: {
    label: 'Writing',
    shortLabel: 'Writing',
    description: 'Escrita ativa e transcrição curta'
  }
};

const LEADING_APOSTROPHE_CONTRACTIONS = new Set([
  "'cause", "'til", "'till", "'em", "'round", "'bout", "'n'", "'n", "'fore", "'neath", "'tween", "'tis", "'twas"
]);

const AMBIGUOUS_APOSTROPHE_CONTRACTIONS = new Set([
  "it's", "we're", "we'll", "we'd", "i'll", "he'll", "she'll", "he's", "she's", "i'd", "he'd", "she'd", "let's"
]);

const ASR_NUMBER_WORDS: Record<string, string> = {
  '0': 'zero',
  '1': 'one',
  '2': 'two',
  '3': 'three',
  '4': 'four',
  '5': 'five',
  '6': 'six',
  '7': 'seven',
  '8': 'eight',
  '9': 'nine',
  '10': 'ten',
  '11': 'eleven',
  '12': 'twelve',
  '13': 'thirteen',
  '14': 'fourteen',
  '15': 'fifteen',
  '16': 'sixteen',
  '17': 'seventeen',
  '18': 'eighteen',
  '19': 'nineteen',
  '20': 'twenty'
};

const ASR_NON_LEXICAL_INTERJECTIONS = new Set([
  'oh', 'ooh', 'oooh', 'ooooh', 'ah', 'aah', 'uh', 'uhh', 'mm', 'mmm', 'hmm',
  'la', 'na', 'da', 'woah', 'whoa', 'woo', 'bloah', 'skrrt', 'ayy'
]);

const ASR_POLARITY_NEGATIONS = new Set(['not', 'cannot', 'aint']);

const ASR_CANONICAL_RULES: ReadonlyArray<readonly [RegExp, string]> = [
  // Elisão final -in' (ex.: tossin' -> tossing, sem afetar "in")
  [/\b([a-z]{2,})in'(?![a-z])/g, '$1ing'],
  // Reduções coloquiais
  [/\bgonna\b/g, 'going to'],
  [/\bwanna\b/g, 'want to'],
  [/\bgotta\b/g, 'got to'],
  [/\btryna\b/g, 'trying to'],
  [/\boutta\b/g, 'out of'],
  [/\bkinda\b/g, 'kind of'],
  [/\bsorta\b/g, 'sort of'],
  [/(?:^|[^a-z0-9])'cause\b/g, ' because'],
  // Contrações sujeito + be / will / have (exigindo apóstrofo quando há homógrafo)
  [/\bi'm\b|\bim\b/g, 'i am'],
  [/\byou're\b|\byoure\b/g, 'you are'],
  [/\bwe're\b/g, 'we are'],
  [/\bthey're\b|\btheyre\b/g, 'they are'],
  [/\bi'll\b/g, 'i will'],
  [/\byou'll\b|\byoull\b/g, 'you will'],
  [/\bhe'll\b/g, 'he will'],
  [/\bshe'll\b/g, 'she will'],
  [/\bwe'll\b/g, 'we will'],
  [/\bthey'll\b|\btheyll\b/g, 'they will'],
  [/\bi've\b|\bive\b/g, 'i have'],
  [/\byou've\b|\byouve\b/g, 'you have'],
  [/\bwe've\b|\bweve\b/g, 'we have'],
  [/\bthey've\b|\btheyve\b/g, 'they have'],
  // 's antes de particípio -> has (inclui clock's run -> clock has run)
  [/\b([a-z]{2,})'s\b(?=\s+(?:been|got|gone|done|run|made|seen|had|taken|given|come|grown)\b)/g, '$1 has'],
  // 's -> is em pronomes/expressões comuns (exige apóstrofo para não colapsar its/his)
  [/\b(he|she|it|that|there|here|what|who|time|no one|someone|everyone|everybody)'s\b/g, '$1 is'],
  // 'd antes de particípio -> had; caso contrário -> would (exige apóstrofo: id/shed/wed)
  [/\b(i|you|he|she|we|they)'d\b(?=\s+(?:been|had|done|seen|gone|known|made|found|given)\b)/g, '$1 had'],
  [/\b(i|you|he|she|we|they)'d\b/g, '$1 would'],
  [/\blet's\b/g, 'let us'],
  // Negativas (preservam rigorosamente a polaridade)
  [/\bcan't\b|\bcant\b|\bcan not\b/g, 'cannot'],
  [/\bdon't\b|\bdont\b/g, 'do not'],
  [/\bdoesn't\b|\bdoesnt\b/g, 'does not'],
  [/\bdidn't\b|\bdidnt\b/g, 'did not'],
  [/\bwon't\b|\bwont\b/g, 'will not'],
  [/\bisn't\b|\bisnt\b/g, 'is not'],
  [/\baren't\b|\barent\b/g, 'are not'],
  [/\bwasn't\b|\bwasnt\b/g, 'was not'],
  [/\bweren't\b|\bwerent\b/g, 'were not'],
  [/\bhaven't\b|\bhavent\b/g, 'have not'],
  [/\bhasn't\b|\bhasnt\b/g, 'has not'],
  [/\bhadn't\b|\bhadnt\b/g, 'had not'],
  [/\bcouldn't\b|\bcouldnt\b/g, 'could not'],
  [/\bwouldn't\b|\bwouldnt\b/g, 'would not'],
  [/\bshouldn't\b|\bshouldnt\b/g, 'should not']
];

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
    .map(raw => {
      let token = raw.replace(/[\u2018\u2019\u02BC]/g, "'").replace(/^[^\w']+|[^\w']+$/g, '');
      const lower = token.toLowerCase();
      if (lower !== "'n'") {
        if (token.endsWith("'")) token = token.slice(0, -1);
        if (token.startsWith("'") && !LEADING_APOSTROPHE_CONTRACTIONS.has(token.toLowerCase())) {
          token = token.slice(1);
        }
      }
      return token;
    })
    .filter(Boolean);
}

function normalizeWordsForComparison(text: string): string[] {
  return String(text || '')
    .replace(/[\u2018\u2019\u02BC]/g, "'")
    .toLowerCase()
    .replace(/[^a-z0-9'\s]/g, ' ')
    .split(/\s+/)
    .map(raw => {
      let w = raw;
      if (w !== "'n'") {
        if (w.endsWith("'") && !/^[a-z]{2,}in'$/.test(w)) w = w.slice(0, -1);
        if (w.startsWith("'") && !LEADING_APOSTROPHE_CONTRACTIONS.has(w)) w = w.slice(1);
      }
      if (!w) return '';
      if (AMBIGUOUS_APOSTROPHE_CONTRACTIONS.has(w)) return w;
      return w.replace(/'/g, '');
    })
    .filter(Boolean);
}

function canonicalizeSpokenText(text: string): string {
  let normalized = String(text || '')
    .replace(/[\u2018\u2019\u02BC]/g, "'")
    .toLowerCase()
    .replace(/\b(?:20|1\d|\d)\b/g, m => ASR_NUMBER_WORDS[m] ?? m);
  for (const [pattern, replacement] of ASR_CANONICAL_RULES) {
    normalized = normalized.replace(pattern, replacement);
  }
  return normalized;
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

// Avalia fala via ASR normalizando equivalências literais conhecidas em ambos os lados,
// ignorando onomatopeias não lexicais (com fallback se ficar vazio) e preservando polaridade.
export function evaluateSpokenText(transcript: string, target: string): TextMatchEvaluation {
  const expectedRaw = normalizeWordsForComparison(canonicalizeSpokenText(target));
  const actualRaw = normalizeWordsForComparison(canonicalizeSpokenText(transcript));
  const expectedFiltered = expectedRaw.filter(w => !ASR_NON_LEXICAL_INTERJECTIONS.has(w));
  const useFiltered = expectedFiltered.length > 0;
  const expected = useFiltered ? expectedFiltered : expectedRaw;
  const actual = useFiltered
    ? actualRaw.filter(w => !ASR_NON_LEXICAL_INTERJECTIONS.has(w))
    : actualRaw;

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
  const expectedNegations = expected.filter(w => ASR_POLARITY_NEGATIONS.has(w)).length;
  const actualNegations = actual.filter(w => ASR_POLARITY_NEGATIONS.has(w)).length;
  const polarityMatches = expectedNegations === actualNegations;

  return {
    passed: polarityMatches && accuracy >= 70,
    accuracy,
    matchedWords: matched,
    totalWords: expected.length
  };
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

interface SentenceCandidate {
  key: string;
  text: string;
  wordCount: number;
  charLen: number;
  clean: boolean;
}

interface SentenceDistractorContext {
  deckKeys: ReadonlySet<string>;
  revealedFullBeforeKeys: ReadonlySet<string>;
  revealedMaskedBeforeKeys: ReadonlySet<string>;
}

function pickSentenceDistractors(
  target: ScoredExcerpt,
  excerpts: ScoredExcerpt[],
  allRows: LyricRow[],
  seed: number,
  context?: SentenceDistractorContext
): string[] {
  const targetText = target.row.text.trim();
  const targetKey = normalizeSentenceKey(targetText);
  const targetWords = splitSentenceTokens(targetText).length || target.wordCount;
  const targetLen = targetText.length;

  const deckKeys = context?.deckKeys ?? new Set<string>();
  const revealedFullBeforeKeys = context?.revealedFullBeforeKeys ?? new Set<string>();
  const revealedMaskedBeforeKeys = context?.revealedMaskedBeforeKeys ?? new Set<string>();

  const seenKeys = new Set<string>([targetKey]);
  const allCandidates: SentenceCandidate[] = [];

  const addCandidate = (rawText: string, fallbackWordCount = 0, rowIndex = -1) => {
    const text = (rawText || '').trim();
    const key = normalizeSentenceKey(text);
    if (!text || !key || seenKeys.has(key)) return;
    seenKeys.add(key);
    const wordCount = splitSentenceTokens(text).length || fallbackWordCount;
    const isMetadataHeader = rowIndex >= 0 && rowIndex <= 1 && /\s[-–—]\s/.test(text);
    const clean =
      wordCount >= 4 && !isMetadataHeader && !isPureInterjectionLine(text) && !hasLikelyTypo(text, allRows);
    allCandidates.push({key, text, wordCount, charLen: text.length, clean});
  };

  for (const item of excerpts) addCandidate(item.row.text, item.wordCount, item.rowIndex);
  for (let i = 0; i < allRows.length; i++) addCandidate(allRows[i]?.text || '', 0, i);

  const sortByProximity = (list: SentenceCandidate[], salt: number): SentenceCandidate[] => {
    const shuffled = seededShuffle(list, seed + target.rowIndex + salt);
    return shuffled.sort(
      (a, b) =>
        Math.abs(a.wordCount - targetWords) - Math.abs(b.wordCount - targetWords) ||
        Math.abs(a.charLen - targetLen) - Math.abs(b.charLen - targetLen)
    );
  };

  const cleanCandidates = allCandidates.filter(c => c.clean);

  // Tier 1: linhas inéditas (fora do deck inteiro), wordCount >= 4, sem interjeição pura/typo e |Δ| <= 2
  const tier1 = sortByProximity(
    cleanCandidates.filter(c => !deckKeys.has(c.key) && Math.abs(c.wordCount - targetWords) <= 2),
    11
  );

  // Tier 2: linhas inéditas (fora do deck inteiro), limpas, mesmo com |Δ| > 2
  const tier2 = sortByProximity(
    cleanCandidates.filter(c => !deckKeys.has(c.key) && Math.abs(c.wordCount - targetWords) > 2),
    23
  );

  // Tier 3 (apenas se música curta não tiver 2 inéditas):
  // 3a: linhas do deck ainda NÃO reveladas antes de r2-listening (ex.: r2-speaking, r2-writing)
  const tier3Unrevealed = sortByProximity(
    cleanCandidates.filter(
      c => deckKeys.has(c.key) && !revealedFullBeforeKeys.has(c.key) && !revealedMaskedBeforeKeys.has(c.key)
    ),
    37
  );
  // 3b: linhas mostradas apenas com lacuna antes de r2-listening (ex.: r1-listening, r1-writing, r2-reading)
  const tier3Masked = sortByProximity(
    cleanCandidates.filter(c => revealedMaskedBeforeKeys.has(c.key) && !revealedFullBeforeKeys.has(c.key)),
    47
  );
  // 3c: último caso — linhas já reveladas por inteiro antes de r2-listening (ex.: r1-reading, r1-speaking)
  const tier3Revealed = sortByProximity(
    cleanCandidates.filter(c => revealedFullBeforeKeys.has(c.key)),
    59
  );
  // Último recurso absoluto apenas para faixas mínimas sem 2 candidatas limpas
  const lastResort = sortByProximity(
    allCandidates.filter(c => !c.clean && c.wordCount >= 3),
    71
  );

  const ordered = [...tier1, ...tier2, ...tier3Unrevealed, ...tier3Masked, ...tier3Revealed, ...lastResort];
  const distractors = ordered.slice(0, 2).map(c => c.text);
  return seededShuffle([target.row.text, ...distractors], seed + 31);
}

interface ExcerptMetrics {
  excerpt: ScoredExcerpt;
  key: string;
  tokenCount: number;
  uniqueRatio: number;
  repeatedCount: number;
  rawDuration: number;
  wordsPerSec: number;
}

function measureExcerpt(excerpt: ScoredExcerpt): ExcerptMetrics {
  const tokens = splitSentenceTokens(excerpt.row.text);
  const tokenCount = tokens.length;
  const normTokens = tokens.map(t => normalizeAnswer(t).replace(/'/g, '')).filter(Boolean);
  const uniqueCount = new Set(normTokens).size;
  const uniqueRatio = normTokens.length > 0 ? uniqueCount / normTokens.length : 0;
  const repeatedCount = Math.max(0, normTokens.length - uniqueCount);
  const rawDuration = Math.max(0, excerpt.clip.rawEnd - excerpt.clip.rawStart);
  const wordsPerSec = excerpt.wordCount / Math.max(rawDuration, 0.8);
  return {
    excerpt,
    key: normalizeSentenceKey(excerpt.row.text),
    tokenCount,
    uniqueRatio,
    repeatedCount,
    rawDuration,
    wordsPerSec
  };
}

function slotFitness(m: ExcerptMetrics, kind: LessonExerciseKind): {tier: number; penalty: number} {
  const wc = m.excerpt.wordCount;
  switch (kind) {
    case 'reading-order': {
      if (m.tokenCount >= 4 && m.tokenCount <= 8 && m.uniqueRatio >= 0.7 && m.repeatedCount <= 1) {
        return {tier: 0, penalty: m.repeatedCount * 5 + Math.abs(m.tokenCount - 6)};
      }
      if (m.tokenCount >= 4 && m.tokenCount <= 9 && m.uniqueRatio >= 0.7) {
        return {tier: 1, penalty: m.repeatedCount * 8 + Math.abs(m.tokenCount - 6)};
      }
      if (m.tokenCount <= 9) {
        return {tier: 2, penalty: m.repeatedCount * 12 + Math.abs(m.tokenCount - 6)};
      }
      return {tier: 3, penalty: (m.tokenCount - 9) * 25 + m.repeatedCount * 8};
    }
    case 'writing-dictation': {
      if (wc >= 4 && wc <= 8 && m.rawDuration >= 1.5 && m.wordsPerSec <= 3.8) {
        return {tier: 0, penalty: Math.abs(wc - 6) + Math.max(0, m.wordsPerSec - 2.5)};
      }
      if (wc >= 4 && wc <= 9 && m.rawDuration >= 1.5 && m.wordsPerSec <= 3.8) {
        return {tier: 1, penalty: Math.abs(wc - 6) + Math.max(0, m.wordsPerSec - 2.5)};
      }
      if (wc <= 9) {
        return {
          tier: 2,
          penalty: (m.rawDuration < 1.5 ? 20 : 0) + Math.max(0, m.wordsPerSec - 3.8) * 10 + Math.abs(wc - 6)
        };
      }
      return {
        tier: 3,
        penalty: (wc - 9) * 25 + (m.rawDuration < 1.5 ? 15 : 0) + Math.max(0, m.wordsPerSec - 3.8) * 10
      };
    }
    case 'speaking-repeat':
    case 'speaking-phrase': {
      if (wc >= 4 && wc <= 10) return {tier: 0, penalty: Math.abs(wc - 7)};
      if (wc <= 12) return {tier: 1, penalty: Math.abs(wc - 7)};
      return {tier: 2, penalty: Math.abs(wc - 7) * 5};
    }
    case 'reading-cloze':
    case 'listening-cloze':
    case 'writing-fill': {
      if (wc >= 5 && wc <= 11) return {tier: 0, penalty: Math.abs(wc - 7)};
      if (wc >= 4 && wc <= 12) return {tier: 1, penalty: Math.abs(wc - 7)};
      return {tier: 2, penalty: Math.abs(wc - 7) * 5};
    }
    case 'listening-match': {
      if (wc >= 4 && wc <= 10) return {tier: 0, penalty: Math.abs(wc - 7)};
      if (wc <= 12) return {tier: 1, penalty: Math.abs(wc - 7)};
      return {tier: 2, penalty: Math.abs(wc - 7) * 5};
    }
  }
}

function pickBestCandidate(
  candidates: readonly ExcerptMetrics[],
  kind: LessonExerciseKind,
  seed: number,
  salt: number
): ExcerptMetrics {
  const scored = candidates.map(m => ({m, ...slotFitness(m, kind)}));
  const minTier = Math.min(...scored.map(item => item.tier));
  const bestTier = scored
    .filter(item => item.tier === minTier)
    .sort(
      (a, b) =>
        b.m.excerpt.score - a.m.excerpt.score ||
        a.penalty - b.penalty ||
        a.m.excerpt.rowIndex - b.m.excerpt.rowIndex
    );

  if (seed === 0 || bestTier.length <= 1) {
    // Among top-scoring calibrated entries, prefer lower penalty cleanly
    const ordered = [...bestTier].sort(
      (a, b) =>
        a.penalty - b.penalty ||
        b.m.excerpt.score - a.m.excerpt.score ||
        a.m.excerpt.rowIndex - b.m.excerpt.rowIndex
    );
    return ordered[0].m;
  }

  const windowSize = Math.min(bestTier.length, 6);
  const topWindow = bestTier.slice(0, windowSize);
  return seededShuffle(topWindow, Math.abs(seed) * 31 + salt)[0].m;
}

interface AllocatedSlots {
  r1Reading: ExcerptMetrics;
  r1Listening: ExcerptMetrics;
  r1Speaking: ExcerptMetrics;
  r1Writing: ExcerptMetrics;
  r2Reading?: ExcerptMetrics;
  r2Listening?: ExcerptMetrics;
  r2Speaking?: ExcerptMetrics;
  r2Writing?: ExcerptMetrics;
}

function allocateDeckSlots(metrics: readonly ExcerptMetrics[], rounds: number, seed: number): AllocatedSlots {
  let available = [...metrics];

  const take = (kind: LessonExerciseKind, salt: number): ExcerptMetrics => {
    const pool = available.length ? available : metrics;
    const picked = pickBestCandidate(pool, kind, seed, salt);
    available = available.filter(
      item => item.excerpt.rowIndex !== picked.excerpt.rowIndex && item.key !== picked.key
    );
    return picked;
  };

  if (rounds === 1) {
    const r1Reading = take('reading-order', 11);
    const r1Listening = take('listening-cloze', 23);
    const r1Writing = take('writing-fill', 37);
    const r1Speaking = take('speaking-repeat', 53);
    return {r1Reading, r1Listening, r1Speaking, r1Writing};
  }

  if (metrics.length >= 8) {
    // Ordem de alocação para evitar inanição dos exercícios mais restritos (0 repetição)
    const r2Writing = take('writing-dictation', 11);
    const r1Reading = take('reading-order', 17);
    const r2Listening = take('listening-match', 23);
    const r1Listening = take('listening-cloze', 29);
    const r1Writing = take('writing-fill', 37);
    const r2Reading = take('reading-cloze', 43);
    const r1Speaking = take('speaking-repeat', 53);
    const r2Speaking = take('speaking-phrase', 61);
    return {r1Reading, r1Listening, r1Speaking, r1Writing, r2Reading, r2Listening, r2Speaking, r2Writing};
  }

  // 5 <= N <= 7: alocação anti-spoiler controlada
  // 1. r2-writing (writing-dictation) recebe obrigatoriamente trecho inédito (≤ 9 palavras quando disponível)
  const r2Writing = take('writing-dictation', 11);
  // 2. r1-reading (reading-order) recebe seu trecho dedicado da Rodada 1
  const r1Reading = take('reading-order', 17);
  // 3. Para N >= 6, r2-listening também recebe trecho inédito; para N === 5, reutiliza exclusivamente r1-reading
  const r2Listening = metrics.length >= 6 ? take('listening-match', 23) : r1Reading;
  // 4. Para N === 7, r2-reading também recebe trecho inédito
  let r2Reading: ExcerptMetrics | null = metrics.length >= 7 ? take('reading-cloze', 43) : null;

  // 5. Aloca os 3 trechos restantes da Rodada 1 (todos distintos entre si e de r1-reading/inéditos de R2)
  const r1Listening = take('listening-cloze', 29);
  const r1Writing = take('writing-fill', 37);
  const r1Speaking = take('speaking-repeat', 53);

  const r2UsedKeys = new Set<string>([r2Writing.key, r2Listening.key]);
  if (r2Reading) r2UsedKeys.add(r2Reading.key);

  // 6. r2-speaking (speaking-phrase): prioriza r1-listening ou r1-writing (nunca r1-speaking nem já usado na R2)
  const speakingCandidates = [r1Listening, r1Writing].filter(
    m => !r2UsedKeys.has(m.key) && m.key !== r1Speaking.key
  );
  const r2Speaking = pickBestCandidate(speakingCandidates, 'speaking-phrase', seed, 61);
  r2UsedKeys.add(r2Speaking.key);

  // 7. r2-reading (reading-cloze) para N <= 6: prioriza r1-speaking ou r1-listening (nunca r1-reading nem já usado na R2)
  if (!r2Reading) {
    const readingCandidates = [r1Speaking, r1Listening].filter(
      m => !r2UsedKeys.has(m.key) && m.key !== r1Reading.key
    );
    r2Reading = pickBestCandidate(readingCandidates, 'reading-cloze', seed, 43);
    r2UsedKeys.add(r2Reading.key);
  }

  return {r1Reading, r1Listening, r1Speaking, r1Writing, r2Reading, r2Listening, r2Speaking, r2Writing};
}

function buildClozeWithFallback(
  allocated: ExcerptMetrics,
  unusedPool: ExcerptMetrics[],
  allRows: LyricRow[],
  seed: number,
  mode: 'reading' | 'listening',
  excludedAnswers: ReadonlySet<string>
): {excerpt: ScoredExcerpt; cloze: ClozeChallenge; swappedFromUnusedIndex: number} | null {
  const primary = buildClozeChallenge([allocated.excerpt.row], allRows, seed, {mode, excludedAnswers});
  if (primary && primary.options.length === 4) {
    return {excerpt: allocated.excerpt, cloze: primary, swappedFromUnusedIndex: -1};
  }

  let bestThree: {excerpt: ScoredExcerpt; cloze: ClozeChallenge; swappedFromUnusedIndex: number} | null =
    primary && primary.options.length >= 3
      ? {excerpt: allocated.excerpt, cloze: primary, swappedFromUnusedIndex: -1}
      : null;

  for (let i = 0; i < unusedPool.length; i++) {
    const alt = unusedPool[i];
    const altCloze = buildClozeChallenge([alt.excerpt.row], allRows, seed + alt.excerpt.rowIndex + 1, {
      mode,
      excludedAnswers
    });
    if (!altCloze) continue;
    if (altCloze.options.length === 4) {
      return {excerpt: alt.excerpt, cloze: altCloze, swappedFromUnusedIndex: i};
    }
    if (!bestThree && altCloze.options.length >= 3) {
      bestThree = {excerpt: alt.excerpt, cloze: altCloze, swappedFromUnusedIndex: i};
    }
  }

  return bestThree;
}

function buildReadingOrderExercise(
  id: string,
  round: number,
  rEx: ScoredExcerpt,
  seed: number
): LessonExercise {
  const tokens = splitSentenceTokens(rEx.row.text);
  let shuffled = seededShuffle(tokens, seed + 13 + rEx.rowIndex);
  if (tokens.length > 1 && shuffled.join(' ') === tokens.join(' ')) {
    shuffled = [...tokens.slice(1), tokens[0]];
  }
  return {
    id,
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
  };
}

function collectDistractorContext(
  builtBefore: readonly LessonExercise[],
  remainingSlots: ReadonlyArray<ExcerptMetrics | undefined>
): SentenceDistractorContext {
  const deckKeys = new Set<string>();
  const revealedFullBeforeKeys = new Set<string>();
  const revealedMaskedBeforeKeys = new Set<string>();

  for (const ex of builtBefore) {
    const key = normalizeSentenceKey(ex.originalLine);
    if (!key) continue;
    deckKeys.add(key);
    if (ex.kind === 'listening-cloze' || ex.kind === 'writing-fill' || ex.kind === 'reading-cloze') {
      revealedMaskedBeforeKeys.add(key);
    } else {
      revealedFullBeforeKeys.add(key);
    }
  }
  for (const slot of remainingSlots) {
    if (slot?.key) deckKeys.add(slot.key);
  }
  return {deckKeys, revealedFullBeforeKeys, revealedMaskedBeforeKeys};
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

  const excerpts = selectBestExcerpts(rows, trackDuration, 24);
  if (!excerpts.length) return [];

  // Só cria 2 rodadas (8 exercícios curtos) se houver trechos distintos suficientes (>= 5)
  const rounds = requestedRounds === 2 && excerpts.length >= 5 ? 2 : 1;
  const metrics = excerpts.map(measureExcerpt);
  const slots = allocateDeckSlots(metrics, rounds, seed);

  const initialAllocatedKeys = new Set<string>(
    [
      slots.r1Reading,
      slots.r1Listening,
      slots.r1Speaking,
      slots.r1Writing,
      slots.r2Reading,
      slots.r2Listening,
      slots.r2Speaking,
      slots.r2Writing
    ]
      .filter((s): s is ExcerptMetrics => Boolean(s))
      .map(s => s.key)
  );
  const unusedPool = metrics.filter(m => !initialAllocatedKeys.has(m.key));

  const exercises: LessonExercise[] = [];
  const usedClozeAnswers = new Set<string>();

  // RODADA 1
  // 1. READING (reading-order)
  exercises.push(buildReadingOrderExercise('r1-reading', 1, slots.r1Reading.excerpt, seed));

  // 2. LISTENING (listening-cloze com fallback limpo para listening-match se não houver >= 2 distratores válidos)
  {
    const resolved = buildClozeWithFallback(
      slots.r1Listening,
      unusedPool,
      rows,
      seed + 12,
      'listening',
      usedClozeAnswers
    );
    if (resolved) {
      if (resolved.swappedFromUnusedIndex >= 0) unusedPool.splice(resolved.swappedFromUnusedIndex, 1);
      usedClozeAnswers.add(normalizeAnswer(resolved.cloze.answer));
      const lEx = resolved.excerpt;
      exercises.push({
        id: 'r1-listening',
        round: 1,
        phase: 'listening',
        kind: 'listening-cloze',
        prompt: 'Ouça o trecho e escolha a palavra que você escutou.',
        rowIndex: lEx.rowIndex,
        originalLine: lEx.row.text,
        clip: lEx.clip,
        excerptScore: lEx.score,
        excerptBreakdown: lEx.breakdown,
        maskedLine: resolved.cloze.maskedLine,
        answer: resolved.cloze.answer,
        options: resolved.cloze.options
      });
    } else {
      const lEx = slots.r1Listening.excerpt;
      const distCtx = collectDistractorContext(exercises, [
        slots.r1Listening,
        slots.r1Speaking,
        slots.r1Writing,
        slots.r2Reading,
        slots.r2Listening,
        slots.r2Speaking,
        slots.r2Writing
      ]);
      const matchOptions = pickSentenceDistractors(lEx, excerpts, rows, seed + 12, distCtx);
      exercises.push({
        id: 'r1-listening',
        round: 1,
        phase: 'listening',
        kind: 'listening-match',
        prompt: 'Ouça o trecho com atenção e identifique qual frase foi cantada.',
        rowIndex: lEx.rowIndex,
        originalLine: lEx.row.text,
        clip: lEx.clip,
        excerptScore: lEx.score,
        excerptBreakdown: lEx.breakdown,
        answer: lEx.row.text,
        options: matchOptions
      });
    }
  }

  // 3. SPEAKING (speaking-repeat)
  {
    const sEx = slots.r1Speaking.excerpt;
    exercises.push({
      id: 'r1-speaking',
      round: 1,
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
  }

  // 4. WRITING (writing-fill com fallback limpo para writing-dictation)
  {
    const resolved = buildClozeWithFallback(
      slots.r1Writing,
      unusedPool,
      rows,
      seed + 21,
      'listening',
      usedClozeAnswers
    );
    if (resolved) {
      if (resolved.swappedFromUnusedIndex >= 0) unusedPool.splice(resolved.swappedFromUnusedIndex, 1);
      usedClozeAnswers.add(normalizeAnswer(resolved.cloze.answer));
      const wEx = resolved.excerpt;
      exercises.push({
        id: 'r1-writing',
        round: 1,
        phase: 'writing',
        kind: 'writing-fill',
        prompt: 'Ouça o trecho e escreva a palavra exata que completa a frase.',
        rowIndex: wEx.rowIndex,
        originalLine: wEx.row.text,
        clip: wEx.clip,
        excerptScore: wEx.score,
        excerptBreakdown: wEx.breakdown,
        maskedLine: resolved.cloze.maskedLine,
        answer: resolved.cloze.answer
      });
    } else {
      const wEx = slots.r1Writing.excerpt;
      exercises.push({
        id: 'r1-writing',
        round: 1,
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

  // RODADA 2
  if (rounds === 2 && slots.r2Reading && slots.r2Listening && slots.r2Speaking && slots.r2Writing) {
    // 5. READING (reading-cloze com fallback limpo para reading-order se não houver >= 2 distratores válidos)
    {
      const resolved = buildClozeWithFallback(
        slots.r2Reading,
        unusedPool,
        rows,
        seed + 14,
        'reading',
        usedClozeAnswers
      );
      if (resolved) {
        if (resolved.swappedFromUnusedIndex >= 0) unusedPool.splice(resolved.swappedFromUnusedIndex, 1);
        usedClozeAnswers.add(normalizeAnswer(resolved.cloze.answer));
        const rEx = resolved.excerpt;
        exercises.push({
          id: 'r2-reading',
          round: 2,
          phase: 'reading',
          kind: 'reading-cloze',
          prompt: 'Leia a frase com atenção e escolha a palavra que completa o sentido.',
          rowIndex: rEx.rowIndex,
          originalLine: rEx.row.text,
          clip: rEx.clip,
          excerptScore: rEx.score,
          excerptBreakdown: rEx.breakdown,
          maskedLine: resolved.cloze.maskedLine,
          answer: resolved.cloze.answer,
          options: resolved.cloze.options
        });
      } else {
        exercises.push(buildReadingOrderExercise('r2-reading', 2, slots.r2Reading.excerpt, seed + 14));
      }
    }

    // 6. LISTENING (listening-match com anti-cola em 3 tiers)
    {
      const lEx = slots.r2Listening.excerpt;
      const distCtx = collectDistractorContext(exercises, [
        slots.r2Listening,
        slots.r2Speaking,
        slots.r2Writing
      ]);
      const matchOptions = pickSentenceDistractors(lEx, excerpts, rows, seed + 34, distCtx);
      exercises.push({
        id: 'r2-listening',
        round: 2,
        phase: 'listening',
        kind: 'listening-match',
        prompt: 'Ouça o trecho com atenção e identifique qual frase foi cantada.',
        rowIndex: lEx.rowIndex,
        originalLine: lEx.row.text,
        clip: lEx.clip,
        excerptScore: lEx.score,
        excerptBreakdown: lEx.breakdown,
        answer: lEx.row.text,
        options: matchOptions
      });
    }

    // 7. SPEAKING (speaking-phrase)
    {
      const sEx = slots.r2Speaking.excerpt;
      const phrase = pickHighlightPhrase(sEx.row.text);
      exercises.push({
        id: 'r2-speaking',
        round: 2,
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

    // 8. WRITING (writing-dictation)
    {
      const wEx = slots.r2Writing.excerpt;
      exercises.push({
        id: 'r2-writing',
        round: 2,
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
