import type {
  GuidedLessonAiContent,
  GuidedLessonAnchor,
  GuidedLessonPlan,
  GuidedLessonScaffoldingConfig,
  GuidedLessonStep,
  GuidedTargetCard,
  LessonExercise,
  LyricRow,
  ScaffoldingLevel,
  ScoredExcerpt,
  TransferScenario
} from './types.js';
import {AUDIO_CLIP_PADDING_SEC, computeClipWindow} from './lrc.js';
import {
  evaluateExcerptLine,
  hasLikelyTypo,
  isPureInterjectionLine,
  normalizeSentenceKey,
  selectBestExcerpts
} from './excerptSelector.js';
import {buildClozeChallenge, normalizeAnswer} from './game.js';

const LEADING_APOSTROPHE_CONTRACTIONS = new Set([
  "'cause", "'til", "'till", "'em", "'round", "'bout", "'n'", "'n", "'fore", "'neath", "'tween", "'tis", "'twas"
]);

const KNOWN_PHRASAL_RE =
  /\b(count on|give up|hold on|wake up|find out|let go|come back|turn around|turn up|work out|figure out|look for|run away|break down|pick up|move on|hang on|stay up|show up|fall apart|take care|grow up|calm down|slow down|get over|run out|end up|hang out|give in|carry on)\b/i;

export const FALLBACK_GUIDED_NOTICE_PT =
  'Modo guiado offline ativo: a explicação personalizada por IA está indisponível no momento, então traduções linha a linha e notas semânticas detalhadas ficam pausadas. Você ainda treina os trechos reais da música com apoio gradual, dicas progressivas e sem perder vidas antes da avaliação.';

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

function tokenizeNormalized(text: string): string[] {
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
      return w;
    })
    .filter(Boolean);
}

// Verifica se `chunk` ocorre literalmente como sequência contígua de tokens em `line`.
export function containsLiteralChunk(line: string, chunk: string): boolean {
  const lineTokens = tokenizeNormalized(line);
  const chunkTokens = tokenizeNormalized(chunk);
  if (!lineTokens.length || !chunkTokens.length || chunkTokens.length > lineTokens.length) {
    return false;
  }
  for (let i = 0; i <= lineTokens.length - chunkTokens.length; i++) {
    let matches = true;
    for (let j = 0; j < chunkTokens.length; j++) {
      if (lineTokens[i + j] !== chunkTokens[j]) {
        matches = false;
        break;
      }
    }
    if (matches) return true;
  }
  return false;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function maskChunkInLine(line: string, chunk: string): string | null {
  const parts = chunk
    .trim()
    .replace(/[\u2018\u2019\u02BC]/g, "'")
    .split(/\s+/)
    .filter(Boolean);
  if (!parts.length) return null;
  const patternBody = parts
    .map(part => escapeRegExp(part).replace(/'/g, "['\\u2018\\u2019\\u02BC]"))
    .join('[\\s,.;!?—–-]+');
  const re = new RegExp(`(?<![A-Za-z0-9'])${patternBody}(?![A-Za-z0-9])`, 'i');
  if (!re.test(line)) return null;
  return line.replace(re, '_____');
}

function splitVisualChunks(line: string): string[] {
  const words = line.trim().split(/\s+/).filter(Boolean);
  if (words.length <= 2) return words;
  const blockCount = words.length >= 8 ? 4 : words.length >= 5 ? 3 : 2;
  const baseSize = Math.floor(words.length / blockCount);
  const remainder = words.length % blockCount;
  const blocks: string[] = [];
  let cursor = 0;
  for (let i = 0; i < blockCount; i++) {
    const size = baseSize + (i < remainder ? 1 : 0);
    blocks.push(words.slice(cursor, cursor + size).join(' '));
    cursor += size;
  }
  return blocks.filter(Boolean);
}

function pickAnchorHighlight(text: string): string {
  const phrasal = KNOWN_PHRASAL_RE.exec(text);
  if (phrasal) return phrasal[0];
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length <= 3) return text.trim();
  const contractionIdx = words.findIndex(w => /['\u2018\u2019]/.test(w));
  if (contractionIdx >= 0) {
    const start = Math.max(0, contractionIdx - 1);
    return words.slice(start, Math.min(words.length, start + 3)).join(' ');
  }
  const mid = Math.floor(words.length / 2);
  return words.slice(Math.max(0, mid - 1), Math.min(words.length, mid + 2)).join(' ');
}

// Seleciona 2–4 versos-âncora coesos (mesma estrofe rica ou até 2 estrofes contíguas),
// reaproveitando integralmente a pontuação e filtros de higiene da Onda 1.1.
export function selectGuidedAnchors(
  rows: LyricRow[],
  trackDuration = 0,
  options: {maxAnchors?: number; seed?: number} = {}
): GuidedLessonAnchor[] {
  const safeMax = Number.isFinite(options.maxAnchors) ? Math.floor(options.maxAnchors!) : 4;
  const maxAnchors = Math.max(1, Math.min(4, safeMax));
  const seed = Number.isFinite(options.seed) ? Math.max(0, Math.floor(options.seed!)) : 0;

  const best = selectBestExcerpts(rows, trackDuration, 24);
  if (!best.length) {
    const fallbackRows: GuidedLessonAnchor[] = [];
    const seen = new Set<string>();
    for (let i = 0; i < rows.length && fallbackRows.length < maxAnchors; i++) {
      const text = (rows[i]?.text || '').trim();
      const key = normalizeSentenceKey(text);
      if (!text || !key || seen.has(key)) continue;
      if (text.split(/\s+/).length < 3) continue;
      seen.add(key);
      fallbackRows.push({
        excerptIndex: fallbackRows.length,
        rowIndex: i,
        text,
        clip: computeClipWindow(rows, i, trackDuration, AUDIO_CLIP_PADDING_SEC),
        highlightPhrase: pickAnchorHighlight(text)
      });
    }
    return fallbackRows;
  }

  // Agrupa trechos bem pontuados por estrofe mantendo coerência narrativa
  const byStanza = new Map<number, ScoredExcerpt[]>();
  for (const item of best) {
    const stanza = item.row.stanza ?? -1;
    const list = byStanza.get(stanza) ?? [];
    list.push(item);
    byStanza.set(stanza, list);
  }

  const stanzaIds = [...byStanza.keys()].filter(s => s >= 0).sort((a, b) => a - b);
  interface ClusterCandidate {
    items: ScoredExcerpt[];
    score: number;
    minRowIndex: number;
  }
  const clusters: ClusterCandidate[] = [];

  for (const stanzaId of stanzaIds) {
    const current = byStanza.get(stanzaId) ?? [];
    const next = byStanza.get(stanzaId + 1) ?? [];
    const single = [...current].sort((a, b) => b.score - a.score).slice(0, maxAnchors);
    if (single.length >= Math.min(2, maxAnchors)) {
      const avg = single.reduce((sum, x) => sum + x.score, 0) / single.length;
      clusters.push({
        items: single,
        score: avg + single.length * 12,
        minRowIndex: Math.min(...single.map(x => x.rowIndex))
      });
    }
    if (next.length) {
      const combined = [...current, ...next]
        .sort((a, b) => b.score - a.score)
        .slice(0, maxAnchors);
      if (combined.length > single.length) {
        const avg = combined.reduce((sum, x) => sum + x.score, 0) / combined.length;
        clusters.push({
          items: combined,
          score: avg + combined.length * 10,
          minRowIndex: Math.min(...combined.map(x => x.rowIndex))
        });
      }
    }
  }

  let chosen: ScoredExcerpt[];
  if (clusters.length) {
    const dedupClusters: ClusterCandidate[] = [];
    const seenSigs = new Set<string>();
    for (const c of clusters.sort((a, b) => b.score - a.score || a.minRowIndex - b.minRowIndex)) {
      const sig = c.items
        .map(x => x.rowIndex)
        .sort((a, b) => a - b)
        .join(',');
      if (seenSigs.has(sig)) continue;
      seenSigs.add(sig);
      dedupClusters.push(c);
    }
    const topWindow = dedupClusters.slice(0, Math.min(3, dedupClusters.length));
    chosen = topWindow[seed % topWindow.length].items;
  } else {
    chosen = best.slice(0, maxAnchors);
  }

  // Se o cluster tiver menos que maxAnchors e houver outros trechos limpos, completa sem repetir
  const usedKeys = new Set(chosen.map(c => normalizeSentenceKey(c.row.text)));
  const finalExcerpts = [...chosen];
  for (const item of best) {
    if (finalExcerpts.length >= maxAnchors) break;
    const key = normalizeSentenceKey(item.row.text);
    if (!key || usedKeys.has(key)) continue;
    usedKeys.add(key);
    finalExcerpts.push(item);
  }

  return finalExcerpts
    .sort((a, b) => a.rowIndex - b.rowIndex)
    .slice(0, maxAnchors)
    .map((item, excerptIndex) => ({
      excerptIndex,
      rowIndex: item.rowIndex,
      text: item.row.text.trim(),
      clip: item.clip,
      highlightPhrase: pickAnchorHighlight(item.row.text)
    }));
}

export function getScaffoldingConfig(
  level: ScaffoldingLevel,
  availableTargetCount: number
): GuidedLessonScaffoldingConfig {
  const safeCount = Math.max(1, Math.floor(Number(availableTargetCount) || 1));
  switch (level) {
    case 'beginner':
      return {
        level: 'beginner',
        showLineTranslationsByDefault: true,
        defaultTtsRate: 0.75,
        allowTtsBeforeSungInAssessment: false,
        allowProgressiveHintsInGuided: true,
        allowUnlimitedRetriesInGuided: true,
        maxTargetsFocused: Math.min(2, safeCount),
        fastTrackExposition: false
      };
    case 'independent':
      return {
        level: 'independent',
        showLineTranslationsByDefault: false,
        defaultTtsRate: 1.0,
        allowTtsBeforeSungInAssessment: false,
        allowProgressiveHintsInGuided: true,
        allowUnlimitedRetriesInGuided: true,
        maxTargetsFocused: Math.min(4, safeCount),
        fastTrackExposition: true
      };
    case 'guided':
    default:
      return {
        level: 'guided',
        showLineTranslationsByDefault: false,
        defaultTtsRate: 0.9,
        allowTtsBeforeSungInAssessment: false,
        allowProgressiveHintsInGuided: true,
        allowUnlimitedRetriesInGuided: true,
        maxTargetsFocused: Math.min(3, safeCount),
        fastTrackExposition: false
      };
  }
}

function buildGuidedSteps(
  anchors: readonly GuidedLessonAnchor[],
  focusedTargets: readonly GuidedTargetCard[]
): GuidedLessonStep[] {
  const allIndices = anchors.map(a => a.excerptIndex);
  const focusedIndices = [...new Set(focusedTargets.map(t => t.excerptIndex).filter(i => i >= 0 && i < anchors.length))];
  const targetIndices = focusedIndices.length ? focusedIndices : allIndices;

  return [
    {
      id: 'step-1-objective',
      stepNumber: 1,
      actNumber: 1,
      actLabel: 'Ato 1 · Missão & Escuta',
      kind: 'objective',
      role: 'learning',
      title: 'Objetivo da aula',
      subtitle: 'Entenda o que você vai dominar hoje antes de ouvir a música.',
      anchorIndices: targetIndices
    },
    {
      id: 'step-2-musical-context',
      stepNumber: 2,
      actNumber: 1,
      actLabel: 'Ato 1 · Missão & Escuta',
      kind: 'musical-context',
      role: 'learning',
      title: 'Contextualização musical',
      subtitle: 'Ouça o trecho completo no ritmo real e confirme a ideia geral.',
      anchorIndices: allIndices
    },
    {
      id: 'step-3-content-presentation',
      stepNumber: 3,
      actNumber: 2,
      actLabel: 'Ato 2 · Destravar',
      kind: 'content-presentation',
      role: 'learning',
      title: 'Destravar expressões e sons',
      subtitle: 'Veja cada bloco de sentido, a diferença para o português e a ponte falado → cantado.',
      anchorIndices: targetIndices
    },
    {
      id: 'step-4-worked-examples',
      stepNumber: 4,
      actNumber: 2,
      actLabel: 'Ato 2 · Destravar',
      kind: 'worked-examples',
      role: 'learning',
      title: 'Exemplos resolvidos',
      subtitle: 'Observe a expressão funcionando na música e em situações reais fora dela.',
      anchorIndices: targetIndices
    },
    {
      id: 'step-5-guided-practice',
      stepNumber: 5,
      actNumber: 3,
      actLabel: 'Ato 3 · Treinar → Provar',
      kind: 'guided-practice',
      role: 'learning',
      title: 'Prática guiada (sem perder vidas)',
      subtitle: 'Treine com dicas progressivas e feedback formativo imediato.',
      anchorIndices: targetIndices
    },
    {
      id: 'step-6-independent-practice',
      stepNumber: 6,
      actNumber: 3,
      actLabel: 'Ato 3 · Treinar → Provar',
      kind: 'independent-practice',
      role: 'assessment',
      title: 'Prática independente (valendo nota)',
      subtitle: 'Aplique o que acabou de aprender nos versos trabalhados, agora sem apoio extra.',
      anchorIndices: targetIndices
    },
    {
      id: 'step-7-everyday-transfer',
      stepNumber: 7,
      actNumber: 4,
      actLabel: 'Ato 4 · Usar & Consolidar',
      kind: 'everyday-transfer',
      role: 'assessment',
      title: 'Uso na vida real',
      subtitle: 'Transfira as expressões aprendidas para diálogos fora da música.',
      anchorIndices: targetIndices
    },
    {
      id: 'step-8-learning-summary',
      stepNumber: 8,
      actNumber: 4,
      actLabel: 'Ato 4 · Usar & Consolidar',
      kind: 'learning-summary',
      role: 'learning',
      title: 'Resumo e consolidação',
      subtitle: 'Revise suas conquistas, acertos verificados e próximos passos.',
      anchorIndices: targetIndices
    }
  ];
}

function buildDiagnosticMap(target: GuidedTargetCard): Record<string, string> {
  const map: Record<string, string> = {};
  for (const dist of target.guidedDistractors) {
    const raw = dist.text.trim();
    if (!raw) continue;
    map[raw] = dist.reasonPt;
    map[raw.toLowerCase()] = dist.reasonPt;
  }
  return map;
}

function buildTargetHints(target: GuidedTargetCard, forListening: boolean): string[] {
  const firstLetter = target.chunk.trim().slice(0, 1);
  if (forListening) {
    return [
      `Pista de escuta: ${target.connectedSpeechNote}`,
      `Guia aproximado: ${target.phoneticGuidePt} (começa com "${firstLetter}...")`,
      `No sentido do verso: ${target.meaningPt} — compare com "${target.spokenText}".`
    ];
  }
  return [
    `Sentido esperado: ${target.meaningPt}`,
    `Regra simples: ${target.simpleRulePt} (começa com "${firstLetter}...")`,
    `Atenção ao contraste PT → EN: ${target.contrastPtEn}`
  ];
}

function buildDiagnosticClozeExercise(params: {
  id: string;
  round: number;
  phase: 'reading' | 'listening';
  kind: 'reading-cloze' | 'listening-cloze';
  role: 'learning' | 'assessment';
  anchor: GuidedLessonAnchor;
  target: GuidedTargetCard;
  seed: number;
  allRows: LyricRow[];
  prompt: string;
}): LessonExercise {
  const {id, round, phase, kind, role, anchor, target, seed, allRows, prompt} = params;
  const masked = maskChunkInLine(anchor.text, target.chunk);
  const hintsPt = role === 'learning' ? buildTargetHints(target, phase === 'listening') : undefined;
  const diagnosticReasons = buildDiagnosticMap(target);

  if (masked) {
    const rawOptions = [target.chunk.trim(), ...target.guidedDistractors.map(d => d.text.trim())];
    const uniqueOptions: string[] = [];
    const seen = new Set<string>();
    for (const opt of rawOptions) {
      const key = opt.toLowerCase();
      if (!opt || seen.has(key)) continue;
      seen.add(key);
      uniqueOptions.push(opt);
    }
    const shuffledOptions = seededShuffle(uniqueOptions, seed + anchor.rowIndex * 7 + target.chunk.length);
    return {
      id,
      round,
      phase,
      kind,
      role,
      targetId: target.id,
      prompt,
      rowIndex: anchor.rowIndex,
      originalLine: anchor.text,
      clip: anchor.clip,
      excerptScore: 100,
      excerptBreakdown: [],
      maskedLine: masked,
      answer: target.chunk.trim(),
      options: shuffledOptions,
      ...(hintsPt ? {hintPt: hintsPt[0], hintsPt} : {}),
      diagnosticReasons
    };
  }

  // Fallback seguro via Onda 1.1 se por qualquer razão o chunk não puder ser mascarado literalmente
  const cloze = buildClozeChallenge(
    [{start: anchor.clip.rawStart, text: anchor.text}],
    allRows,
    seed,
    {mode: phase}
  );
  if (cloze) {
    return {
      id,
      round,
      phase,
      kind,
      role,
      targetId: target.id,
      prompt,
      rowIndex: anchor.rowIndex,
      originalLine: anchor.text,
      clip: anchor.clip,
      excerptScore: 100,
      excerptBreakdown: [],
      maskedLine: cloze.maskedLine,
      answer: cloze.answer,
      options: cloze.options,
      ...(hintsPt ? {hintPt: hintsPt[0], hintsPt} : {})
    };
  }

  // Duplo fallback: mascara a 1ª palavra >= 3 letras para nunca expor resposta sem lacuna
  const wordMatch = /[A-Za-z]{3,}(?:['\u2018\u2019][A-Za-z]+)*/.exec(anchor.text);
  const fallbackAnswer = wordMatch ? wordMatch[0] : target.chunk.trim();
  const fallbackMasked =
    wordMatch && wordMatch.index !== undefined
      ? anchor.text.slice(0, wordMatch.index) +
        '_____' +
        anchor.text.slice(wordMatch.index + wordMatch[0].length)
      : '_____';
  const fallbackDist = target.guidedDistractors
    .map(d => d.text.trim())
    .filter(d => d && d.toLowerCase() !== fallbackAnswer.toLowerCase());
  const fallbackOptions = seededShuffle(
    [fallbackAnswer, ...fallbackDist],
    seed + anchor.rowIndex * 11 + fallbackAnswer.length
  );
  return {
    id,
    round,
    phase,
    kind,
    role,
    targetId: target.id,
    prompt,
    rowIndex: anchor.rowIndex,
    originalLine: anchor.text,
    clip: anchor.clip,
    excerptScore: 100,
    excerptBreakdown: [],
    maskedLine: fallbackMasked,
    answer: fallbackAnswer,
    options: fallbackOptions,
    ...(hintsPt ? {hintPt: hintsPt[0], hintsPt} : {})
  };
}

function buildUnusedMatchOptions(
  anchor: GuidedLessonAnchor,
  anchors: readonly GuidedLessonAnchor[],
  allRows: readonly LyricRow[],
  seed: number
): string[] | null {
  const anchorKeys = new Set(anchors.map(a => normalizeSentenceKey(a.text)));
  const targetText = anchor.text.trim();
  const targetWords = targetText.split(/\s+/).filter(Boolean).length;
  const seen = new Set<string>(anchorKeys);
  const candidates: Array<{text: string; wc: number}> = [];

  for (const row of allRows) {
    const text = (row?.text || '').trim();
    const key = normalizeSentenceKey(text);
    if (!text || !key || seen.has(key)) continue;
    const wc = text.split(/\s+/).filter(Boolean).length;
    if (wc < 4 || isPureInterjectionLine(text) || hasLikelyTypo(text, [...allRows])) continue;
    seen.add(key);
    candidates.push({text, wc});
  }

  if (candidates.length < 2) return null;
  const close = seededShuffle(
    candidates.filter(c => Math.abs(c.wc - targetWords) <= 2),
    seed + anchor.rowIndex + 11
  );
  const far = seededShuffle(
    candidates.filter(c => Math.abs(c.wc - targetWords) > 2),
    seed + anchor.rowIndex + 23
  );
  const distractors = [...close, ...far].slice(0, 2).map(c => c.text);
  return seededShuffle([targetText, ...distractors], seed + 31);
}

function pickWritingFillFallback(
  anchor: GuidedLessonAnchor,
  excludedAnswers: ReadonlySet<string>
): {maskedLine: string; answer: string} {
  const matches = [...anchor.text.matchAll(/[A-Za-z]+(?:['\u2018\u2019][A-Za-z]+)*/g)];
  const eligible = matches
    .filter(m => m[0].length >= 4 && !excludedAnswers.has(normalizeAnswer(m[0])))
    .sort((a, b) => b[0].length - a[0].length);
  const picked = eligible[0] ?? matches.sort((a, b) => b[0].length - a[0].length)[0];
  if (!picked || picked.index === undefined) {
    return {maskedLine: '_____', answer: anchor.text.trim()};
  }
  const word = picked[0];
  return {
    maskedLine: anchor.text.slice(0, picked.index) + '_____' + anchor.text.slice(picked.index + word.length),
    answer: normalizeAnswer(word)
  };
}

// Monta o GuidedLessonPlan completo adaptando o MESMO GuidedLessonAiContent aos 3 níveis
// (beginner, guided, independent) sem exigir nova chamada de IA.
export function assembleGuidedLesson(
  anchors: GuidedLessonAnchor[],
  content: GuidedLessonAiContent,
  scaffoldingLevel: ScaffoldingLevel,
  allRows: LyricRow[],
  options: {seed?: number; source?: 'ai' | 'fallback'; fallbackNoticePt?: string} = {}
): GuidedLessonPlan {
  const seed = options.seed ?? 0;
  const source = options.source ?? 'ai';
  const safeAnchors = anchors.length ? anchors : [];
  const scaffolding = getScaffoldingConfig(scaffoldingLevel, content.targets.length);
  const focusedTargets = content.targets.slice(0, scaffolding.maxTargetsFocused);
  const steps = buildGuidedSteps(safeAnchors, focusedTargets);

  const anchorFor = (excerptIndex: number): GuidedLessonAnchor =>
    safeAnchors[excerptIndex] ?? safeAnchors[0];

  // 1. PRÁTICA GUIADA (SEMPRE role: 'learning', sem perda de vidas, com dicas progressivas)
  const guidedExercises: LessonExercise[] = [];

  if (focusedTargets.length && safeAnchors.length) {
    if (scaffoldingLevel === 'beginner') {
      focusedTargets.forEach((target, idx) => {
        const anchor = anchorFor(target.excerptIndex);
        guidedExercises.push(
          buildDiagnosticClozeExercise({
            id: `guided-beg-read-${idx + 1}`,
            round: 1,
            phase: 'reading',
            kind: 'reading-cloze',
            role: 'learning',
            anchor,
            target,
            seed: seed + idx * 17 + 1,
            allRows,
            prompt: 'Complete com a expressão que você acabou de estudar (com dicas disponíveis).'
          })
        );
        guidedExercises.push(
          buildDiagnosticClozeExercise({
            id: `guided-beg-listen-${idx + 1}`,
            round: 1,
            phase: 'listening',
            kind: 'listening-cloze',
            role: 'learning',
            anchor,
            target,
            seed: seed + idx * 19 + 5,
            allRows,
            prompt: 'Ouça o modelo falado/cantado e reconheça a expressão que aparece no verso.'
          })
        );
      });

      // Montagem por blocos de sentido (2..4 chunkBlocks em vez de 8 tokens soltos!)
      const firstTarget = focusedTargets[0];
      const firstAnchor = anchorFor(firstTarget.excerptIndex);
      const rawBlocks =
        firstTarget.visualChunks.length >= 2 && firstTarget.visualChunks.length <= 4
          ? firstTarget.visualChunks.map(b => b.trim()).filter(Boolean)
          : splitVisualChunks(firstAnchor.text);
      let shuffledBlocks = seededShuffle(rawBlocks, seed + 41);
      if (rawBlocks.length > 1 && shuffledBlocks.join(' ') === rawBlocks.join(' ')) {
        shuffledBlocks = [...rawBlocks.slice(1), rawBlocks[0]];
      }
      guidedExercises.push({
        id: 'guided-beg-blocks-1',
        round: 1,
        phase: 'reading',
        kind: 'reading-order',
        role: 'learning',
        targetId: firstTarget.id,
        prompt: 'Junte os blocos de sentido na ordem natural da frase.',
        rowIndex: firstAnchor.rowIndex,
        originalLine: firstAnchor.text,
        clip: firstAnchor.clip,
        excerptScore: 100,
        excerptBreakdown: [],
        answer: rawBlocks.join(' '),
        tokens: shuffledBlocks,
        chunkBlocks: rawBlocks,
        hintPt: `Comece pelo bloco "${rawBlocks[0]}".`,
        hintsPt: [
          `Pense na ideia em PT-BR: ${firstTarget.meaningPt}`,
          `O primeiro bloco da frase é "${rawBlocks[0]}".`,
          `Ordem dos dois primeiros blocos: "${rawBlocks.slice(0, 2).join(' ')}"`
        ]
      });

      // Aquecimento oral curto focado no chunk
      guidedExercises.push({
        id: 'guided-beg-speak-1',
        round: 1,
        phase: 'speaking',
        kind: 'speaking-phrase',
        role: 'learning',
        targetId: firstTarget.id,
        prompt: 'Treine falar a expressão-alvo em voz alta (sem valer nota ainda).',
        rowIndex: firstAnchor.rowIndex,
        originalLine: firstAnchor.text,
        clip: firstAnchor.clip,
        excerptScore: 100,
        excerptBreakdown: [],
        highlightPhrase: firstTarget.chunk,
        answer: firstTarget.chunk,
        hintPt: `Guia aproximado: ${firstTarget.phoneticGuidePt}`,
        hintsPt: buildTargetHints(firstTarget, true)
      });
    } else if (scaffoldingLevel === 'guided') {
      focusedTargets.forEach((target, idx) => {
        const anchor = anchorFor(target.excerptIndex);
        guidedExercises.push(
          buildDiagnosticClozeExercise({
            id: `guided-mid-read-${idx + 1}`,
            round: 1,
            phase: 'reading',
            kind: 'reading-cloze',
            role: 'learning',
            anchor,
            target,
            seed: seed + idx * 17 + 3,
            allRows,
            prompt: 'Escolha o trecho que completa o sentido com naturalidade.'
          })
        );
        guidedExercises.push(
          buildDiagnosticClozeExercise({
            id: `guided-mid-listen-${idx + 1}`,
            round: 1,
            phase: 'listening',
            kind: 'listening-cloze',
            role: 'learning',
            anchor,
            target,
            seed: seed + idx * 23 + 7,
            allRows,
            prompt: 'Compare o inglês falado com o cantado e marque o trecho ouvido.'
          })
        );
      });

      const firstTarget = focusedTargets[0];
      const firstAnchor = anchorFor(firstTarget.excerptIndex);
      guidedExercises.push({
        id: 'guided-mid-speak-1',
        round: 1,
        phase: 'speaking',
        kind: 'speaking-phrase',
        role: 'learning',
        targetId: firstTarget.id,
        prompt: 'Aqueça sua fala repetindo o verso com atenção ao trecho destacado.',
        rowIndex: firstAnchor.rowIndex,
        originalLine: firstAnchor.text,
        clip: firstAnchor.clip,
        excerptScore: 100,
        excerptBreakdown: [],
        highlightPhrase: firstTarget.chunk,
        answer: firstAnchor.text,
        hintPt: firstTarget.spokenVsSungTip,
        hintsPt: buildTargetHints(firstTarget, true)
      });
    } else {
      // independent: aquecimento enxuto (fast-track)
      const firstTarget = focusedTargets[0];
      const firstAnchor = anchorFor(firstTarget.excerptIndex);
      guidedExercises.push(
        buildDiagnosticClozeExercise({
          id: 'guided-ind-listen-1',
          round: 1,
          phase: 'listening',
          kind: 'listening-cloze',
          role: 'learning',
          anchor: firstAnchor,
          target: firstTarget,
          seed: seed + 11,
          allRows,
          prompt: 'Aquecimento rápido: identifique a redução/expressão no trecho cantado.'
        })
      );
      guidedExercises.push({
        id: 'guided-ind-speak-1',
        round: 1,
        phase: 'speaking',
        kind: 'speaking-phrase',
        role: 'learning',
        targetId: firstTarget.id,
        prompt: 'Aquecimento oral: fale o verso no ritmo natural destacando o chunk.',
        rowIndex: firstAnchor.rowIndex,
        originalLine: firstAnchor.text,
        clip: firstAnchor.clip,
        excerptScore: 100,
        excerptBreakdown: [],
        highlightPhrase: firstTarget.chunk,
        answer: firstAnchor.text,
        hintPt: firstTarget.connectedSpeechNote,
        hintsPt: buildTargetHints(firstTarget, true)
      });
    }
  }

  // 2. PRÁTICA INDEPENDENTE (SEMPRE role: 'assessment', valendo precisão/vidas/Rank/desbloqueio)
  const assessmentExercises: LessonExercise[] = [];
  const usedAssessmentAnswers = new Set<string>();
  const usedAssessmentRows = new Set<number>();

  const pickUnusedAnchor = (
    preferred: GuidedLessonAnchor,
    usedRows: ReadonlySet<number>
  ): GuidedLessonAnchor => {
    if (!usedRows.has(preferred.rowIndex)) return preferred;
    return safeAnchors.find(a => !usedRows.has(a.rowIndex)) ?? preferred;
  };

  if (focusedTargets.length && safeAnchors.length) {
    const t0 = focusedTargets[0];
    const t1 = focusedTargets[1] ?? focusedTargets[0];
    const a0 = anchorFor(t0.excerptIndex);
    const a1 = anchorFor(t1.excerptIndex);
    const a2 = safeAnchors[2] ?? a1;
    const a3 = safeAnchors[3] ?? a0;

    if (scaffoldingLevel === 'beginner') {
      // Beginner NUNCA inclui writing-dictation aberto nem listening-match cego!
      // 1. Reading cloze (3 opções, alvo ensinado)
      const readEx = buildDiagnosticClozeExercise({
        id: 'assess-beg-reading',
        round: 2,
        phase: 'reading',
        kind: 'reading-cloze',
        role: 'assessment',
        anchor: a0,
        target: t0,
        seed: seed + 101,
        allRows,
        prompt: 'Sem dicas agora: escolha a expressão correta para completar o verso.'
      });
      usedAssessmentAnswers.add(normalizeAnswer(readEx.answer));
      usedAssessmentRows.add(readEx.rowIndex);
      assessmentExercises.push(readEx);

      // 2. Listening cloze (evita colisão/spoiler quando t1 compartilha a0 e há outra âncora disponível)
      if (focusedTargets.length >= 2 && a1.rowIndex !== a0.rowIndex) {
        const listenEx = buildDiagnosticClozeExercise({
          id: 'assess-beg-listening',
          round: 2,
          phase: 'listening',
          kind: 'listening-cloze',
          role: 'assessment',
          anchor: a1,
          target: t1,
          seed: seed + 107,
          allRows,
          prompt: 'Ouça o trecho cantado e escolha a expressão que você reconheceu.'
        });
        usedAssessmentAnswers.add(normalizeAnswer(listenEx.answer));
        usedAssessmentRows.add(listenEx.rowIndex);
        assessmentExercises.push(listenEx);
      } else {
        const listenAnchor = pickUnusedAnchor(a0, usedAssessmentRows);
        const cloze = buildClozeChallenge(
          [{start: listenAnchor.clip.rawStart, text: listenAnchor.text}],
          allRows,
          seed + 107,
          {mode: 'listening', excludedAnswers: usedAssessmentAnswers}
        );
        if (cloze) {
          usedAssessmentAnswers.add(normalizeAnswer(cloze.answer));
          usedAssessmentRows.add(listenAnchor.rowIndex);
          const threeOpts =
            cloze.options.length > 3
              ? seededShuffle(
                  [cloze.answer, ...cloze.options.filter(o => o !== cloze.answer).slice(0, 2)],
                  seed + 109
                )
              : cloze.options;
          assessmentExercises.push({
            id: 'assess-beg-listening',
            round: 2,
            phase: 'listening',
            kind: 'listening-cloze',
            role: 'assessment',
            targetId: t1.id,
            prompt: 'Ouça o trecho cantado e escolha a palavra que você reconheceu.',
            rowIndex: listenAnchor.rowIndex,
            originalLine: listenAnchor.text,
            clip: listenAnchor.clip,
            excerptScore: 100,
            excerptBreakdown: [],
            maskedLine: cloze.maskedLine,
            answer: cloze.answer,
            options: threeOpts
          });
        } else {
          const fallbackListen = buildDiagnosticClozeExercise({
            id: 'assess-beg-listening',
            round: 2,
            phase: 'listening',
            kind: 'listening-cloze',
            role: 'assessment',
            anchor: a1,
            target: t1,
            seed: seed + 107,
            allRows,
            prompt: 'Ouça o trecho cantado e escolha a expressão que você reconheceu.'
          });
          usedAssessmentAnswers.add(normalizeAnswer(fallbackListen.answer));
          usedAssessmentRows.add(fallbackListen.rowIndex);
          assessmentExercises.push(fallbackListen);
        }
      }

      // 3. Speaking repeat curto (coerência estrita leitura × áudio × ASR)
      const spokenCandidate = t0.spokenText.trim();
      const useSpokenCandidate = Boolean(spokenCandidate && containsLiteralChunk(a0.text, spokenCandidate));
      const speakingText = useSpokenCandidate ? spokenCandidate : a0.text;
      assessmentExercises.push({
        id: 'assess-beg-speaking',
        round: 2,
        phase: 'speaking',
        kind: 'speaking-repeat',
        role: 'assessment',
        targetId: t0.id,
        prompt: 'Fale a frase curta em voz alta para checar o reconhecimento de palavras (ASR).',
        rowIndex: a0.rowIndex,
        originalLine: speakingText,
        clip: a0.clip,
        excerptScore: 100,
        excerptBreakdown: [],
        highlightPhrase: t0.chunk,
        answer: speakingText
      });

      // 4. Writing fill de 1 palavra-chave (prioriza âncora não usada em Reading/Listening)
      const writeAnchor = pickUnusedAnchor(a1, usedAssessmentRows);
      const writeCloze = buildClozeChallenge(
        [{start: writeAnchor.clip.rawStart, text: writeAnchor.text}],
        allRows,
        seed + 113,
        {mode: 'listening', excludedAnswers: usedAssessmentAnswers}
      );
      const fill = writeCloze
        ? {maskedLine: writeCloze.maskedLine, answer: writeCloze.answer}
        : pickWritingFillFallback(writeAnchor, usedAssessmentAnswers);
      usedAssessmentAnswers.add(normalizeAnswer(fill.answer));
      usedAssessmentRows.add(writeAnchor.rowIndex);
      assessmentExercises.push({
        id: 'assess-beg-writing',
        round: 2,
        phase: 'writing',
        kind: 'writing-fill',
        role: 'assessment',
        targetId: t1.id,
        prompt: 'Ouça o verso e digite a palavra-chave que falta.',
        rowIndex: writeAnchor.rowIndex,
        originalLine: writeAnchor.text,
        clip: writeAnchor.clip,
        excerptScore: 100,
        excerptBreakdown: [],
        maskedLine: fill.maskedLine,
        answer: fill.answer,
        hintPt: `Começa com a letra "${fill.answer.slice(0, 1).toUpperCase()}".`
      });
    } else if (scaffoldingLevel === 'guided') {
      // 1. Reading cloze (4 opções via Onda 1.1)
      const rCloze = buildClozeChallenge(
        [{start: a0.clip.rawStart, text: a0.text}],
        allRows,
        seed + 201,
        {mode: 'reading', excludedAnswers: usedAssessmentAnswers}
      );
      if (rCloze) {
        usedAssessmentAnswers.add(normalizeAnswer(rCloze.answer));
        usedAssessmentRows.add(a0.rowIndex);
        assessmentExercises.push({
          id: 'assess-mid-reading',
          round: 2,
          phase: 'reading',
          kind: 'reading-cloze',
          role: 'assessment',
          targetId: t0.id,
          prompt: 'Leia o verso trabalhado e escolha a palavra correta.',
          rowIndex: a0.rowIndex,
          originalLine: a0.text,
          clip: a0.clip,
          excerptScore: 100,
          excerptBreakdown: [],
          maskedLine: rCloze.maskedLine,
          answer: rCloze.answer,
          options: rCloze.options
        });
      } else {
        const diagRead = buildDiagnosticClozeExercise({
          id: 'assess-mid-reading',
          round: 2,
          phase: 'reading',
          kind: 'reading-cloze',
          role: 'assessment',
          anchor: a0,
          target: t0,
          seed: seed + 201,
          allRows,
          prompt: 'Leia o verso trabalhado e escolha a expressão correta.'
        });
        usedAssessmentAnswers.add(normalizeAnswer(diagRead.answer));
        usedAssessmentRows.add(diagRead.rowIndex);
        assessmentExercises.push(diagRead);
      }

      // 2. Listening cloze (4 opções via Onda 1.1, evitando colisão com Reading quando possível)
      const listenAnchor = pickUnusedAnchor(a1, usedAssessmentRows);
      const lCloze = buildClozeChallenge(
        [{start: listenAnchor.clip.rawStart, text: listenAnchor.text}],
        allRows,
        seed + 211,
        {mode: 'listening', excludedAnswers: usedAssessmentAnswers}
      );
      if (lCloze) {
        usedAssessmentAnswers.add(normalizeAnswer(lCloze.answer));
        usedAssessmentRows.add(listenAnchor.rowIndex);
        assessmentExercises.push({
          id: 'assess-mid-listening',
          round: 2,
          phase: 'listening',
          kind: 'listening-cloze',
          role: 'assessment',
          targetId: t1.id,
          prompt: 'Ouça o trecho cantado e escolha a palavra exata.',
          rowIndex: listenAnchor.rowIndex,
          originalLine: listenAnchor.text,
          clip: listenAnchor.clip,
          excerptScore: 100,
          excerptBreakdown: [],
          maskedLine: lCloze.maskedLine,
          answer: lCloze.answer,
          options: lCloze.options
        });
      } else {
        const diagListen = buildDiagnosticClozeExercise({
          id: 'assess-mid-listening',
          round: 2,
          phase: 'listening',
          kind: 'listening-cloze',
          role: 'assessment',
          anchor: listenAnchor,
          target: t1,
          seed: seed + 211,
          allRows,
          prompt: 'Ouça o trecho cantado e escolha a expressão exata.'
        });
        usedAssessmentAnswers.add(normalizeAnswer(diagListen.answer));
        usedAssessmentRows.add(diagListen.rowIndex);
        assessmentExercises.push(diagListen);
      }

      // 3. Speaking phrase
      assessmentExercises.push({
        id: 'assess-mid-speaking',
        round: 2,
        phase: 'speaking',
        kind: 'speaking-phrase',
        role: 'assessment',
        targetId: t0.id,
        prompt: 'Fale o verso completo dando atenção ao trecho destacado.',
        rowIndex: a0.rowIndex,
        originalLine: a0.text,
        clip: a0.clip,
        excerptScore: 100,
        excerptBreakdown: [],
        highlightPhrase: t0.chunk,
        answer: a0.text
      });

      // 4. Writing fill (prioriza âncora não usada em Reading/Listening e palavra distinta)
      const writeAnchor = pickUnusedAnchor(a2, usedAssessmentRows);
      const wCloze = buildClozeChallenge(
        [{start: writeAnchor.clip.rawStart, text: writeAnchor.text}],
        allRows,
        seed + 223,
        {mode: 'listening', excludedAnswers: usedAssessmentAnswers}
      );
      const fill = wCloze
        ? {maskedLine: wCloze.maskedLine, answer: wCloze.answer}
        : pickWritingFillFallback(writeAnchor, usedAssessmentAnswers);
      usedAssessmentAnswers.add(normalizeAnswer(fill.answer));
      usedAssessmentRows.add(writeAnchor.rowIndex);
      assessmentExercises.push({
        id: 'assess-mid-writing',
        round: 2,
        phase: 'writing',
        kind: 'writing-fill',
        role: 'assessment',
        targetId: t1.id,
        prompt: 'Ouça o trecho e escreva a palavra exata que completa o verso.',
        rowIndex: writeAnchor.rowIndex,
        originalLine: writeAnchor.text,
        clip: writeAnchor.clip,
        excerptScore: 100,
        excerptBreakdown: [],
        maskedLine: fill.maskedLine,
        answer: fill.answer
      });
    } else {
      // independent: avaliação plena
      // 1. Reading cloze (4 opções)
      const rCloze = buildClozeChallenge(
        [{start: a0.clip.rawStart, text: a0.text}],
        allRows,
        seed + 301,
        {mode: 'reading', excludedAnswers: usedAssessmentAnswers}
      );
      if (rCloze) {
        usedAssessmentAnswers.add(normalizeAnswer(rCloze.answer));
        usedAssessmentRows.add(a0.rowIndex);
        assessmentExercises.push({
          id: 'assess-ind-reading',
          round: 2,
          phase: 'reading',
          kind: 'reading-cloze',
          role: 'assessment',
          targetId: t0.id,
          prompt: 'Leia o verso e selecione a palavra que completa o sentido.',
          rowIndex: a0.rowIndex,
          originalLine: a0.text,
          clip: a0.clip,
          excerptScore: 100,
          excerptBreakdown: [],
          maskedLine: rCloze.maskedLine,
          answer: rCloze.answer,
          options: rCloze.options
        });
      } else {
        const diagRead = buildDiagnosticClozeExercise({
          id: 'assess-ind-reading',
          round: 2,
          phase: 'reading',
          kind: 'reading-cloze',
          role: 'assessment',
          anchor: a0,
          target: t0,
          seed: seed + 301,
          allRows,
          prompt: 'Leia o verso e selecione a expressão que completa o sentido.'
        });
        usedAssessmentAnswers.add(normalizeAnswer(diagRead.answer));
        usedAssessmentRows.add(diagRead.rowIndex);
        assessmentExercises.push(diagRead);
      }

      // 2. Listening match anti-cola (evita colidir com Reading quando houver outra âncora)
      const listenAnchor = pickUnusedAnchor(a1, usedAssessmentRows);
      const matchOptions = buildUnusedMatchOptions(listenAnchor, safeAnchors, allRows, seed + 311);
      if (matchOptions) {
        usedAssessmentRows.add(listenAnchor.rowIndex);
        assessmentExercises.push({
          id: 'assess-ind-listening',
          round: 2,
          phase: 'listening',
          kind: 'listening-match',
          role: 'assessment',
          targetId: t1.id,
          prompt: 'Ouça o trecho cantado e identifique qual frase foi cantada.',
          rowIndex: listenAnchor.rowIndex,
          originalLine: listenAnchor.text,
          clip: listenAnchor.clip,
          excerptScore: 100,
          excerptBreakdown: [],
          answer: listenAnchor.text,
          options: matchOptions
        });
      } else {
        const lCloze = buildClozeChallenge(
          [{start: listenAnchor.clip.rawStart, text: listenAnchor.text}],
          allRows,
          seed + 311,
          {mode: 'listening', excludedAnswers: usedAssessmentAnswers}
        );
        if (lCloze) {
          usedAssessmentAnswers.add(normalizeAnswer(lCloze.answer));
          usedAssessmentRows.add(listenAnchor.rowIndex);
          assessmentExercises.push({
            id: 'assess-ind-listening',
            round: 2,
            phase: 'listening',
            kind: 'listening-cloze',
            role: 'assessment',
            targetId: t1.id,
            prompt: 'Ouça o trecho cantado e escolha a palavra exata.',
            rowIndex: listenAnchor.rowIndex,
            originalLine: listenAnchor.text,
            clip: listenAnchor.clip,
            excerptScore: 100,
            excerptBreakdown: [],
            maskedLine: lCloze.maskedLine,
            answer: lCloze.answer,
            options: lCloze.options
          });
        } else {
          const diagListen = buildDiagnosticClozeExercise({
            id: 'assess-ind-listening',
            round: 2,
            phase: 'listening',
            kind: 'listening-cloze',
            role: 'assessment',
            anchor: listenAnchor,
            target: t1,
            seed: seed + 311,
            allRows,
            prompt: 'Ouça o trecho cantado e escolha a expressão exata.'
          });
          usedAssessmentAnswers.add(normalizeAnswer(diagListen.answer));
          usedAssessmentRows.add(diagListen.rowIndex);
          assessmentExercises.push(diagListen);
        }
      }

      // 3. Speaking phrase
      assessmentExercises.push({
        id: 'assess-ind-speaking',
        round: 2,
        phase: 'speaking',
        kind: 'speaking-phrase',
        role: 'assessment',
        targetId: t0.id,
        prompt: 'Fale o verso completo no ritmo natural destacando a expressão-alvo.',
        rowIndex: a2.rowIndex,
        originalLine: a2.text,
        clip: a2.clip,
        excerptScore: 100,
        excerptBreakdown: [],
        highlightPhrase: a2.highlightPhrase || t0.chunk,
        answer: a2.text
      });

      // 4. Writing dictation curto (prioriza âncora não usada em Reading/Listening; ≤ 9 pal. e ≤ 3.8 pal/s)
      const unusedForWrite = safeAnchors.filter(a => !usedAssessmentRows.has(a.rowIndex));
      const writeCandidates = [
        ...unusedForWrite,
        ...[a3, a2, a1, a0].filter(a => !unusedForWrite.some(u => u.rowIndex === a.rowIndex))
      ];
      const dictationAnchor =
        writeCandidates.find(a => {
          const wc = a.text.split(/\s+/).filter(Boolean).length;
          const dur = Math.max(0.8, a.clip.rawEnd - a.clip.rawStart);
          return wc >= 4 && wc <= 9 && wc / dur <= 3.8;
        }) ??
        writeCandidates.find(a => {
          const wc = a.text.split(/\s+/).filter(Boolean).length;
          return wc >= 4 && wc <= 9;
        });

      if (dictationAnchor) {
        usedAssessmentRows.add(dictationAnchor.rowIndex);
        assessmentExercises.push({
          id: 'assess-ind-writing',
          round: 2,
          phase: 'writing',
          kind: 'writing-dictation',
          role: 'assessment',
          prompt: 'Ouça o trecho e transcreva a frase completa em inglês.',
          rowIndex: dictationAnchor.rowIndex,
          originalLine: dictationAnchor.text,
          clip: dictationAnchor.clip,
          excerptScore: 100,
          excerptBreakdown: [],
          answer: dictationAnchor.text
        });
      } else {
        const writeAnchor = pickUnusedAnchor(a3, usedAssessmentRows);
        const wCloze = buildClozeChallenge(
          [{start: writeAnchor.clip.rawStart, text: writeAnchor.text}],
          allRows,
          seed + 331,
          {mode: 'listening', excludedAnswers: usedAssessmentAnswers}
        );
        const fill = wCloze
          ? {maskedLine: wCloze.maskedLine, answer: wCloze.answer}
          : pickWritingFillFallback(writeAnchor, usedAssessmentAnswers);
        usedAssessmentRows.add(writeAnchor.rowIndex);
        assessmentExercises.push({
          id: 'assess-ind-writing',
          round: 2,
          phase: 'writing',
          kind: 'writing-fill',
          role: 'assessment',
          prompt: 'Ouça o trecho e escreva a palavra exata que completa o verso.',
          rowIndex: writeAnchor.rowIndex,
          originalLine: writeAnchor.text,
          clip: writeAnchor.clip,
          excerptScore: 100,
          excerptBreakdown: [],
          maskedLine: fill.maskedLine,
          answer: fill.answer
        });
      }
    }
  }

  const normChunkKey = (value: string): string =>
    value
      .replace(/[\u2018\u2019\u02BC]/g, "'")
      .toLowerCase()
      .replace(/\s+/g, ' ')
      .trim();

  const maxScenarios = scaffoldingLevel === 'beginner' ? 1 : 2;
  const focusedChunkKeys = new Set(focusedTargets.map(t => normChunkKey(t.chunk)));
  const matchingScenarios = content.transferScenarios.filter(s =>
    focusedChunkKeys.has(normChunkKey(s.targetChunk))
  );
  const transferScenarios: TransferScenario[] = (
    matchingScenarios.length > 0 ? matchingScenarios : content.transferScenarios
  ).slice(0, maxScenarios);

  return {
    version: 1,
    source,
    ...(source === 'fallback'
      ? {fallbackNoticePt: options.fallbackNoticePt || FALLBACK_GUIDED_NOTICE_PT}
      : {}),
    scaffolding,
    anchors: safeAnchors,
    content,
    focusedTargets,
    steps,
    guidedExercises,
    assessmentExercises,
    transferScenarios
  };
}

// Pista fonética determinística e honesta para o modo offline (sem IA, sem áudio).
// Para padrões conhecidos (contrações, 'cause, -ed, th) devolve uma dica fiel baseada
// nas regras da skill lyricflow-english-pedagogy; caso contrário, é transparente de que
// a pista detalhada só vem com a IA, em vez de ficar vazia ou genérica demais.
function buildFallbackPhoneticGuide(chunk: string): string {
  const c = chunk.trim();
  const lower = c.toLowerCase().replace(/[\u2018\u2019\u02BC]/g, "'");
  const base =
    'Pista detalhada de pronúncia só com a IA; sem áudio, não afirmamos como a gravação soa. ';

  if (/^'?cause$/.test(lower)) {
    return `"${c}" aqui é redução de "because": soa /kəz/ ("câz", nunca "cô"). ` + base;
  }
  if (lower.includes("'")) {
    return `"${c}" é uma contração: duas palavras unidas na fala; pronuncie como um bloco só, sem pausa no apóstrofo. ` + base;
  }
  if (/\bth/.test(lower) || /th\b/.test(lower)) {
    return `"${c}" tem "th" (/θ/ ou /ð/): ponha a ponta da língua entre os dentes, não troque por "t", "d" ou "f". ` + base;
  }
  if (/ed$/.test(lower) && lower.length > 3) {
    return `"${c}" termina em "-ed": quando soa /t/ ou /d/, não acrescente vogal extra ("-âd"). ` + base;
  }
  if (/\b(love|come|enough|some|much|month|money|young|cup|but|up)\b/.test(lower)) {
    return `"${c}" tem a vogal /ʌ/ (como em love/come): aproxime de "â", nunca "ó" nem "u". ` + base;
  }
  return `Ouça "${c}" primeiro no áudio falado pausado (TTS) e depois no trecho cantado. ` + base;
}

function buildHeuristicTarget(
  anchor: GuidedLessonAnchor,
  index: number,
  allRows: LyricRow[],
  seed: number
): GuidedTargetCard {
  const phrasal = KNOWN_PHRASAL_RE.exec(anchor.text);
  const cloze = buildClozeChallenge(
    [{start: anchor.clip.rawStart, text: anchor.text}],
    allRows,
    seed + index * 13,
    {mode: 'listening'}
  );

  let chunk: string;
  let kind: GuidedTargetCard['kind'];
  let distractorTexts: [string, string];

  if (phrasal && containsLiteralChunk(anchor.text, phrasal[0])) {
    chunk = phrasal[0];
    kind = 'phrasal_verb';
    const altPhrasals = ['hold on', 'give up', 'find out', 'move on', 'come back'].filter(
      p => p.toLowerCase() !== chunk.toLowerCase()
    );
    distractorTexts = [altPhrasals[0], altPhrasals[1]];
  } else if (cloze) {
    chunk = cloze.answer;
    kind = chunk.includes("'") ? 'contraction_reduction' : 'grammar_pattern';
    const fallbackWords = ['stay', 'wait', 'move', 'look'].filter(
      w => w.toLowerCase() !== chunk.toLowerCase()
    );
    const others = cloze.options.filter(o => o.toLowerCase() !== chunk.toLowerCase());
    const d0 = others[0] || fallbackWords[0];
    const d1 =
      others[1] || fallbackWords.find(w => w.toLowerCase() !== d0.toLowerCase()) || fallbackWords[1];
    distractorTexts = [d0, d1];
  } else {
    const words = anchor.text.split(/\s+/).filter(Boolean);
    chunk = (words.find(w => w.length >= 4) || words[0] || anchor.text).replace(/^[^A-Za-z']+|[^A-Za-z']+$/g, '');
    kind = chunk.includes("'") ? 'contraction_reduction' : 'grammar_pattern';
    const fallbackWords = ['stay', 'wait', 'move', 'look'].filter(
      w => w.toLowerCase() !== chunk.toLowerCase()
    );
    distractorTexts = [fallbackWords[0], fallbackWords[1]];
  }

  const visualChunks = splitVisualChunks(anchor.text);
  const isContraction = chunk.includes("'");

  // Motivo honesto e específico para cada distrator no modo offline.
  // Sem IA não sabemos o erro semântico exato; o que DÁ para afirmar com certeza é
  // que o distrator não aparece neste verso (o alvo correto sim, literalmente). Para
  // phrasal verbs conhecidos, acrescentamos que é outro phrasal com outro sentido —
  // sem inventar regra universal e sem afirmar nada sobre o áudio.
  const distractorReason = (distractor: string): string => {
    const appearsInVerse = containsLiteralChunk(anchor.text, distractor);
    if (kind === 'phrasal_verb') {
      return appearsInVerse
        ? `"${distractor}" aparece no verso, mas não é o bloco-alvo "${chunk}" que estamos treinando aqui.`
        : `"${distractor}" é outro phrasal verb, com outro sentido, e não aparece neste verso; o bloco estudado é "${chunk}". Ouça o trecho de novo.`;
    }
    return appearsInVerse
      ? `"${distractor}" aparece no verso, mas não completa esta lacuna; o trecho estudado aqui é "${chunk}".`
      : `"${distractor}" não aparece neste verso; a forma que está no trecho é "${chunk}". Ouça de novo o trecho e compare.`;
  };

  return {
    id: `fallback-target-${index + 1}`,
    excerptIndex: anchor.excerptIndex,
    chunk,
    kind,
    meaningPt:
      'Tradução personalizada indisponível no modo offline — observe o papel deste trecho dentro da frase completa.',
    simpleRulePt: isContraction
      ? `A forma "${chunk}" une palavras na fala cotidiana em inglês.`
      : kind === 'phrasal_verb'
        ? `"${chunk}" funciona como um bloco único de sentido (verbo + partícula).`
        : `Observe a posição de "${chunk}" na estrutura da frase em inglês.`,
    contrastPtEn:
      'Compare a ordem dos blocos em inglês com o modo como você expressaria a ideia em português.',
    spokenText: anchor.text,
    visualChunks,
    phoneticGuidePt: buildFallbackPhoneticGuide(chunk),
    connectedSpeechNote:
      'No inglês falado rápido, palavras vizinhas podem se ligar; compare a forma escrita com a escuta guiada.',
    spokenVsSungTip:
      'No canto o ritmo se alonga ou acelera; use o áudio falado primeiro apenas como referência lexical.',
    nivel: 'cotidiano',
    usageNote: 'Classificação detalhada de registro indisponível no modo offline.',
    everydayExamples: [
      {
        en: anchor.text,
        pt: 'Verso original da música (exemplos extras de IA indisponíveis no modo offline).'
      },
      {
        en: `Focus chunk: ${chunk}`,
        pt: 'Trecho-alvo para reconhecimento na escuta e leitura.'
      }
    ],
    guidedDistractors: [
      {
        text: distractorTexts[0],
        errorType: kind === 'phrasal_verb' ? 'l1_interference' : 'phonological',
        reasonPt: distractorReason(distractorTexts[0])
      },
      {
        text: distractorTexts[1],
        errorType: 'grammatical',
        reasonPt: distractorReason(distractorTexts[1])
      }
    ]
  };
}

// Fallback estruturado e transparente quando a IA não está disponível:
// mantém os 4 Atos / 8 Etapas e prática guiada sem perda de vidas, sem inventar traduções falsas.
export function buildFallbackGuidedLesson(
  rows: LyricRow[],
  trackDuration = 0,
  scaffoldingLevel: ScaffoldingLevel = 'guided',
  options: {seed?: number} = {}
): GuidedLessonPlan {
  const seed = options.seed ?? 0;
  const anchors = selectGuidedAnchors(rows, trackDuration, {maxAnchors: 4, seed});
  const targetCount = Math.min(3, Math.max(1, anchors.length));
  const targets: GuidedTargetCard[] = anchors
    .slice(0, targetCount)
    .map((anchor, idx) => buildHeuristicTarget(anchor, idx, rows, seed));

  const firstTarget = targets[0];
  const firstAnchor = anchors[0];
  const maskedTransfer = firstAnchor && firstTarget
    ? maskChunkInLine(firstAnchor.text, firstTarget.chunk) || `_____`
    : '_____';

  const transferScenarios: TransferScenario[] = firstTarget && firstAnchor
    ? [
        {
          excerptIndex: firstAnchor.excerptIndex,
          targetChunk: firstTarget.chunk,
          situationPt:
            'Modo offline: revise o mesmo bloco trabalhado na aula aplicando o reconhecimento da estrutura.',
          contextMessageEn: firstAnchor.text,
          promptPt: 'Selecione o trecho exato que completa a frase estudada:',
          sentenceWithBlank: maskedTransfer,
          answer: firstTarget.chunk,
          distractors: firstTarget.guidedDistractors,
          explanationPt: `No trecho estudado, o bloco esperado é "${firstTarget.chunk}".`
        }
      ]
    : [];

  const avgWordCount = anchors.length
    ? anchors.reduce((sum, a) => sum + evaluateExcerptLine({start: a.clip.rawStart, text: a.text}, a.rowIndex, rows, trackDuration).wordCount, 0) /
      anchors.length
    : 6;

  const content: GuidedLessonAiContent = {
    objective: {
      title: 'Treino guiado de escuta e blocos da música (modo offline)',
      communicativeGoal:
        'Reconhecer os blocos-chave do trecho em leitura, escuta guiada e prática ativa sem perder vidas no treino.',
      cefrEstimate: {
        level: avgWordCount > 9 ? 'B1' : 'A2',
        rationalePt:
          'Estimativa heurística baseada na extensão dos versos selecionados (análise detalhada de IA indisponível no momento).',
        disclaimerPt:
          'Estimativa pedagógica heurística deste trecho (não é certificação oficial CEFR).'
      },
      grammarOrSpeechFocus: targets.map(t => t.chunk).join(' · ') || 'Blocos do verso',
      registerSummary: 'Análise detalhada de registro indisponível no modo offline.',
      nivel: 'cotidiano'
    },
    context: {
      summaryPt:
        'Modo guiado offline: ouça os versos selecionados acompanhando o texto original antes de treinar os blocos-chave.',
      lineTranslationsPt: anchors.map(
        () => 'Tradução automática indisponível no modo offline — foque nos blocos destacados.'
      ),
      globalQuestionPt: 'Qual destas frases aparece literalmente no trecho que você acabou de ouvir?',
      correctOptionPt: firstAnchor?.text || 'Trecho selecionado da música',
      distractorOptionPt: 'Nenhuma das frases exibidas acima aparece na música.'
    },
    targets,
    transferScenarios
  };

  return assembleGuidedLesson(anchors, content, scaffoldingLevel, rows, {
    seed,
    source: 'fallback',
    fallbackNoticePt: FALLBACK_GUIDED_NOTICE_PT
  });
}
