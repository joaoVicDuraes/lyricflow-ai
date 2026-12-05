import {describe, it, expect} from 'vitest';
import {
  applyAnswer,
  computeGrade,
  createSession,
  defaultProfile,
  loadProfile,
  MAX_CHUNK_HISTORY_ENTRIES,
  recordChunkPerformance,
  saveProfile,
  setPreferredScaffolding
} from './game.js';
import {
  assembleGuidedLesson,
  buildFallbackGuidedLesson,
  containsLiteralChunk,
  FALLBACK_GUIDED_NOTICE_PT,
  getScaffoldingConfig,
  selectGuidedAnchors
} from './guidedLesson.js';
import {normalizeSentenceKey} from './excerptSelector.js';
import type {GuidedLessonAiContent, LyricRow} from './types.js';

const countOnMeSong: LyricRow[] = [
  {start: 0.0, text: 'Oh yeah na-na-na', stanza: 0},
  {start: 2.0, text: 'Youu andd me typo line', stanza: 0},
  {start: 5.0, text: 'If you ever find yourself stuck in the middle', stanza: 1},
  {start: 9.5, text: 'I will sail the world to find you', stanza: 1},
  {start: 14.0, text: 'You can count on me like one two three', stanza: 2},
  {start: 18.5, text: "I'll be there whenever you need a friend", stanza: 2},
  {start: 23.0, text: 'We find out what we are made of', stanza: 2},
  {start: 27.5, text: 'When we are called to help our friends', stanza: 2},
  {start: 32.0, text: 'You will always have my shoulder when you cry', stanza: 3},
  {start: 36.5, text: "I'll never let go and never say goodbye", stanza: 3},
  {start: 41.0, text: 'I know I can count on you today', stanza: 4},
  {start: 45.5, text: 'That is what good friends are supposed to do', stanza: 4}
];

function makeSampleAiContent(): GuidedLessonAiContent {
  return {
    objective: {
      title: 'Promessas de apoio com phrasal verbs e futuro',
      communicativeGoal: 'Entender e usar expressões cotidianas para oferecer apoio a amigos e colegas.',
      cefrEstimate: {
        level: 'A2',
        rationalePt: 'Vocabulário de alta frequência e estruturas diretas de oferta de ajuda.',
        disclaimerPt: 'Estimativa pedagógica baseada neste trecho (não é certificação oficial CEFR).'
      },
      grammarOrSpeechFocus: 'count on, I\'ll be there, find out, called to',
      registerSummary: 'Inglês cotidiano natural e acolhedor, seguro em conversas com amigos e trabalho.',
      nivel: 'cotidiano'
    },
    context: {
      summaryPt: 'O eu lírico garante ao amigo que estará sempre presente nos momentos difíceis.',
      lineTranslationsPt: [
        'Você pode contar comigo, como um, dois, três.',
        'Eu vou estar lá sempre que você precisar de um amigo.',
        'A gente descobre do que é feito.',
        'Quando somos chamados para ajudar nossos amigos.'
      ],
      globalQuestionPt: 'Qual é a mensagem central deste trecho?',
      correctOptionPt: 'Prometer apoio confiável a um amigo quando ele precisar.',
      distractorOptionPt: 'Reclamar de uma viagem que deu errado.'
    },
    targets: [
      {
        id: 't1',
        excerptIndex: 0,
        chunk: 'count on',
        kind: 'phrasal_verb',
        meaningPt: 'contar com (confiar em alguém)',
        simpleRulePt: 'Use "count on + pessoa" sem trocar "on" por "with".',
        contrastPtEn: 'Em PT-BR dizemos "contar com", mas em inglês o par fixo é "count on" (nunca "count with").',
        spokenText: 'You can count on me.',
        visualChunks: ['You can', 'count on me', 'like one two three'],
        phoneticGuidePt: 'cáunt ón → na fala rápida, o T de "count" se liga ao O de "on" (cáun-tón).',
        connectedSpeechNote: 'Na fala rápida é comum ligar o /t/ final de "count" à vogal inicial de "on".',
        spokenVsSungTip: 'Na música a sílaba "count" pode soar mais alongada no ritmo.',
        nivel: 'cotidiano',
        usageNote: 'Funciona tanto com amigos quanto em contexto profissional.',
        everydayExamples: [
          {en: 'You can count on me for the presentation.', pt: 'Você pode contar comigo para a apresentação.'},
          {en: 'I know I can count on my team.', pt: 'Sei que posso contar com a minha equipe.'}
        ],
        guidedDistractors: [
          {
            text: 'count with',
            errorType: 'l1_interference',
            reasonPt: 'Armadilha do português ("contar com"): em inglês o phrasal verb é "count on".'
          },
          {
            text: 'count in',
            errorType: 'grammatical',
            reasonPt: '"Count in" significa incluir alguém em um plano, não confiar/contar com apoio.'
          }
        ]
      },
      {
        id: 't2',
        excerptIndex: 1,
        chunk: "I'll be",
        kind: 'contraction_reduction',
        meaningPt: 'eu vou estar / estarei',
        simpleRulePt: '"I\'ll" contrai "I will" para promessas imediatas de apoio.',
        contrastPtEn: 'No dia a dia falado, nativos quase sempre contraem "I will" para "I\'ll".',
        spokenText: "I'll be there when you need help.",
        visualChunks: ["I'll be there", 'whenever you need', 'a friend'],
        phoneticGuidePt: 'áil bí (com L suave no final de "I\'ll").',
        connectedSpeechNote: 'Na fala rápida "I\'ll" pode reduzir para algo próximo de "al" antes de "be".',
        spokenVsSungTip: 'No canto, "I\'ll be" costuma soar unido em um único pulso.',
        nivel: 'cotidiano',
        usageNote: 'Seguro em praticamente qualquer conversa cotidiana.',
        everydayExamples: [
          {en: "I'll be at the station at seven.", pt: 'Eu vou estar na estação às sete.'},
          {en: "I'll be right back.", pt: 'Já volto.'}
        ],
        guidedDistractors: [
          {
            text: "I'm be",
            errorType: 'grammatical',
            reasonPt: '"I\'m" já contém o verbo "am"; não combinamos "I\'m" com "be" base.'
          },
          {
            text: "I've be",
            errorType: 'grammatical',
            reasonPt: 'Depois de "I\'ve" usamos particípio ("been"), não o verbo base "be".'
          }
        ]
      },
      {
        id: 't3',
        excerptIndex: 2,
        chunk: 'find out',
        kind: 'phrasal_verb',
        meaningPt: 'descobrir (obter uma informação)',
        simpleRulePt: 'Use "find out" para descobrir algo novo ou revelar uma verdade.',
        contrastPtEn: 'Diferente de apenas "find" (achar um objeto), "find out" significa descobrir uma informação.',
        spokenText: 'We will find out soon.',
        visualChunks: ['We find out', 'what we are', 'made of'],
        phoneticGuidePt: 'fáin-dáut (o D de "find" liga-se ao som de "out").',
        connectedSpeechNote: 'Linking consonante + vogal entre o /d/ final de "find" e o /aʊ/ de "out".',
        spokenVsSungTip: 'Foque no bloco inteiro "find out" em vez de traduzir palavra por palavra.',
        nivel: 'cotidiano',
        usageNote: 'Muito comum em trabalho, estudos e conversas.',
        everydayExamples: [
          {en: 'Let me find out what happened.', pt: 'Deixa eu descobrir o que aconteceu.'},
          {en: 'We need to find out the schedule.', pt: 'Precisamos descobrir o horário.'}
        ],
        guidedDistractors: [
          {
            text: 'find in',
            errorType: 'grammatical',
            reasonPt: '"Find in" não tem o sentido de descobrir informação; o bloco natural é "find out".'
          },
          {
            text: 'look out',
            errorType: 'phonological',
            reasonPt: '"Look out" significa "cuidado!", não "descobrir".'
          }
        ]
      },
      {
        id: 't4',
        excerptIndex: 3,
        chunk: 'called to',
        kind: 'grammar_pattern',
        meaningPt: 'chamados para (voz passiva)',
        simpleRulePt: 'Estrutura "be + particípio + to" indica ser convidado/chamado para uma ação.',
        contrastPtEn: 'No inglês, a terminação "-ed" em "called" soa /d/ sem vogal extra ("cóld", não "cóled").',
        spokenText: 'We are called to help.',
        visualChunks: ['When we are', 'called to help', 'our friends'],
        phoneticGuidePt: 'cóld tû (sem adicionar "i" no final de "called").',
        connectedSpeechNote: 'O "to" átono pode reduzir para /tə/ na fala rápida.',
        spokenVsSungTip: 'Atenção ao /d/ suave de "called" antes do /t/ de "to".',
        nivel: 'cotidiano',
        usageNote: 'Comum em conversas e contextos formais.',
        everydayExamples: [
          {en: 'She was called to lead the project.', pt: 'Ela foi chamada para liderar o projeto.'},
          {en: 'We were called to help early.', pt: 'Fomos chamados para ajudar cedo.'}
        ],
        guidedDistractors: [
          {
            text: 'calling to',
            errorType: 'grammatical',
            reasonPt: '"Are calling" indica voz ativa (ligando para), não ser chamado.'
          },
          {
            text: 'call to',
            errorType: 'grammatical',
            reasonPt: 'Depois de "are" na voz passiva precisamos do particípio "called".'
          }
        ]
      }
    ],
    transferScenarios: [
      {
        excerptIndex: 0,
        targetChunk: 'count on',
        situationPt: 'Um colega está preocupado com o prazo de um projeto e você quer oferecer apoio.',
        contextMessageEn: 'Thanks for offering to help with the report today.',
        promptPt: 'Complete sua resposta usando a expressão que você acabou de praticar:',
        sentenceWithBlank: 'No problem, you can _____ me anytime.',
        answer: 'count on',
        distractors: [
          {
            text: 'count with',
            errorType: 'l1_interference',
            reasonPt: 'Em inglês não traduzimos "contar com" como "count with"; use "count on".'
          },
          {
            text: 'count up',
            errorType: 'grammatical',
            reasonPt: '"Count up" significa somar quantidades, não apoiar alguém.'
          }
        ],
        explanationPt: '"You can count on me anytime" é a forma natural de dizer "pode contar comigo a qualquer hora".'
      },
      {
        excerptIndex: 2,
        targetChunk: 'find out',
        situationPt: 'Você ainda não sabe o horário da reunião e vai checar para avisar seu time.',
        contextMessageEn: 'Do you know when the meeting starts?',
        promptPt: 'Complete a resposta natural:',
        sentenceWithBlank: 'Not yet, I will _____ and text you.',
        answer: 'find out',
        distractors: [
          {
            text: 'find in',
            errorType: 'grammatical',
            reasonPt: 'Para descobrir uma informação, usamos "find out".'
          },
          {
            text: 'give up',
            errorType: 'grammatical',
            reasonPt: '"Give up" significa desistir, o oposto do que a situação pede.'
          }
        ],
        explanationPt: '"Find out" expressa perfeitamente "descobrir/verificar" uma informação.'
      }
    ]
  };
}

describe('Onda 2A — Separação estrita learning vs assessment e perfil retrocompatível', () => {
  it('applyAnswer em role: learning nunca perde vida, não altera combo/accuracy/Rank S e concede +5 XP idempotentes', () => {
    const session = createSession(4);
    session.learningTotalSteps = 4;
    session.scaffoldingLevel = 'beginner';

    // Erros e tentativas repetidas na prática guiada (role: 'learning') nunca punem
    const wrongLearning = applyAnswer(session, false, {
      role: 'learning',
      learningStepId: 'guided-beg-read-1'
    });
    expect(wrongLearning).toEqual({gained: 0, combo: 0, lives: 3, outOfLives: false});
    expect(session.wrong).toBe(0);
    expect(session.lives).toBe(3);
    expect(session.combo).toBe(0);
    expect(session.selfReported).toBe(0);

    // 1º acerto na etapa guiada concede +5 XP idempotentes
    const firstOk = applyAnswer(session, true, {
      role: 'learning',
      learningStepId: 'guided-beg-read-1'
    });
    expect(firstOk).toEqual({gained: 5, combo: 0, lives: 3, outOfLives: false});
    expect(session.xp).toBe(5);
    expect(session.correct).toBe(0);
    expect(session.completedStanzas.size).toBe(0);

    // Repetição da mesma etapa guiada dá 0 XP (idempotente!)
    const repeatOk = applyAnswer(session, true, {
      role: 'learning',
      learningStepId: 'guided-beg-read-1'
    });
    expect(repeatOk.gained).toBe(0);
    expect(session.xp).toBe(5);

    // Agora o aluno acerta todos os 4 exercícios avaliativos (role: 'assessment') -> Rank S preservado!
    for (let i = 0; i < 4; i++) {
      applyAnswer(session, true, {role: 'assessment', stanzaId: i, baseXp: 20});
    }
    const grade = computeGrade(session);
    expect(grade.accuracy).toBe(100);
    expect(grade.rank).toBe('S');
    expect(grade.verifiedCorrect).toBe(4);
    expect(grade.verifiedWrong).toBe(0);
    expect(grade.selfReportedCount).toBe(0);
    expect(grade.learningCompleted).toBe(1);
    expect(grade.learningTotal).toBe(4);
  });

  it('learningStepsDone é string[] e sobrevive a JSON (localStorage), preservando idempotência pós-reidratação', () => {
    const session = createSession(4);
    applyAnswer(session, true, {role: 'learning', learningStepId: 'guided-beg-read-1'});
    applyAnswer(session, true, {role: 'learning', learningStepId: 'guided-beg-read-2'});
    expect(Array.isArray(session.learningStepsDone)).toBe(true);
    expect(session.learningStepsDone).toEqual(['guided-beg-read-1', 'guided-beg-read-2']);

    // Round-trip JSON como ocorre ao persistir/reidratar a sessão (um Set viraria {})
    const rehydrated = JSON.parse(JSON.stringify(session)) as typeof session;
    expect(rehydrated.learningStepsDone).toEqual(['guided-beg-read-1', 'guided-beg-read-2']);

    // Repetir uma etapa já concluída após reidratar continua idempotente (0 XP)
    const xpBefore = rehydrated.xp;
    const repeat = applyAnswer(rehydrated, true, {role: 'learning', learningStepId: 'guided-beg-read-1'});
    expect(repeat.gained).toBe(0);
    expect(rehydrated.xp).toBe(xpBefore);
    expect(rehydrated.learningStepsDone).toHaveLength(2);
  });

  it('preserva retrocompatibilidade de lyricflow.profile.v1, salva preferredScaffolding e aplica cap de 120 chaves em chunkHistory', () => {
    // defaultProfile() permanece estritamente igual ao contrato v1
    expect(defaultProfile()).toEqual({
      xp: 0,
      streak: 0,
      lastStudyDate: '',
      tracks: {},
      trailProgress: {}
    });

    const store = new Map<string, string>();
    const storage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, v);
      }
    };

    let profile = setPreferredScaffolding(defaultProfile(), 'beginner');
    expect(profile.preferredScaffolding).toBe('beginner');

    // Insere 130 chunks com timestamps crescentes e verifica cap estrito de 120 mais recentes
    const baseTime = new Date('2026-11-28T10:00:00.000Z').getTime();
    for (let i = 0; i < 130; i++) {
      profile = recordChunkPerformance(
        profile,
        `chunk-${String(i).padStart(3, '0')}`,
        i % 2 === 0,
        'beginner',
        new Date(baseTime + i * 1000)
      );
    }

    expect(MAX_CHUNK_HISTORY_ENTRIES).toBe(120);
    const keys = Object.keys(profile.chunkHistory!);
    expect(keys).toHaveLength(120);
    // Os 10 mais antigos (000..009) foram removidos; os mais recentes (010..129) foram preservados
    expect(profile.chunkHistory!['chunk-000']).toBeUndefined();
    expect(profile.chunkHistory!['chunk-009']).toBeUndefined();
    expect(profile.chunkHistory!['chunk-010']).toBeDefined();
    expect(profile.chunkHistory!['chunk-129']).toMatchObject({
      chunk: 'chunk-129',
      attempts: 1,
      correct: 0,
      lastScaffolding: 'beginner'
    });

    // Atualiza chunk existente incrementando attempts e correct
    profile = recordChunkPerformance(profile, 'chunk-129', true, 'guided', new Date(baseTime + 200_000));
    expect(profile.chunkHistory!['chunk-129']).toMatchObject({
      attempts: 2,
      correct: 1,
      lastScaffolding: 'guided'
    });

    saveProfile(profile, storage);
    const reloaded = loadProfile(storage);
    expect(reloaded.preferredScaffolding).toBe('beginner');
    expect(Object.keys(reloaded.chunkHistory!)).toHaveLength(120);
  });
});

describe('Onda 2A — Seleção de âncoras, scaffolding adaptativo e fallback transparente', () => {
  it('selectGuidedAnchors seleciona 2–4 versos coesos sem intros/typos e containsLiteralChunk valida ancoragem literal', () => {
    const anchors = selectGuidedAnchors(countOnMeSong, 52, {maxAnchors: 4, seed: 0});
    expect(anchors.length).toBeGreaterThanOrEqual(2);
    expect(anchors.length).toBeLessThanOrEqual(4);
    for (const anchor of anchors) {
      expect(anchor.text).not.toContain('na-na-na');
      expect(anchor.text).not.toContain('Youu');
      expect(anchor.clip.rawEnd - anchor.clip.rawStart).toBeLessThanOrEqual(10);
      expect(anchor.clip.paddingSec).toBe(1);
    }
    // Ordem cronológica preservada
    for (let i = 1; i < anchors.length; i++) {
      expect(anchors[i].rowIndex).toBeGreaterThan(anchors[i - 1].rowIndex);
    }

    // Validação literal de chunk
    expect(containsLiteralChunk('You can count on me like one two three', 'count on')).toBe(true);
    expect(containsLiteralChunk("I'll be there whenever you need a friend", "I'll be")).toBe(true);
    expect(containsLiteralChunk("I'll be there tonight", 'on')).toBe(false);
    expect(containsLiteralChunk('You can count on me', 'give up')).toBe(false);
  });

  it('adapta o MESMO GuidedLessonAiContent para beginner, guided e independent sem chamar a IA novamente', () => {
    const stanzaAnchors = countOnMeSong.slice(4, 8).map((row, idx) => ({
      excerptIndex: idx,
      rowIndex: idx + 4,
      text: row.text,
      clip: {start: row.start - 1, end: row.start + 5.5, rawStart: row.start, rawEnd: row.start + 4.5, paddingSec: 1},
      highlightPhrase: undefined
    }));
    const aiContent = makeSampleAiContent();

    const beg = assembleGuidedLesson(stanzaAnchors, aiContent, 'beginner', countOnMeSong, {seed: 0});
    const mid = assembleGuidedLesson(stanzaAnchors, aiContent, 'guided', countOnMeSong, {seed: 0});
    const ind = assembleGuidedLesson(stanzaAnchors, aiContent, 'independent', countOnMeSong, {seed: 0});

    // Todos têm 8 etapas distribuídas nos 4 Atos interativos
    for (const plan of [beg, mid, ind]) {
      expect(plan.version).toBe(1);
      expect(plan.source).toBe('ai');
      expect(plan.steps).toHaveLength(8);
      expect(new Set(plan.steps.map(s => s.actNumber))).toEqual(new Set([1, 2, 3, 4]));
      expect(plan.guidedExercises.every(ex => ex.role === 'learning')).toBe(true);
      expect(plan.assessmentExercises.every(ex => ex.role === 'assessment')).toBe(true);
      expect(plan.scaffolding.allowTtsBeforeSungInAssessment).toBe(false);
    }

    // Beginner: 1-2 alvos, 0.75x, tradução ligada, chunkBlocks, SEM writing-dictation nem listening-match
    expect(beg.scaffolding).toEqual(getScaffoldingConfig('beginner', 4));
    expect(beg.scaffolding.defaultTtsRate).toBe(0.75);
    expect(beg.scaffolding.showLineTranslationsByDefault).toBe(true);
    expect(beg.scaffolding.fastTrackExposition).toBe(false);
    expect(beg.focusedTargets).toHaveLength(2);
    expect(beg.transferScenarios).toHaveLength(1);
    expect(beg.guidedExercises.some(ex => ex.kind === 'reading-order' && (ex.chunkBlocks?.length ?? 0) >= 2)).toBe(true);
    expect(beg.guidedExercises.some(ex => (ex.hintsPt?.length ?? 0) === 3 && Object.keys(ex.diagnosticReasons || {}).length >= 2)).toBe(true);
    expect(beg.assessmentExercises.some(ex => ex.kind === 'writing-dictation')).toBe(false);
    expect(beg.assessmentExercises.some(ex => ex.kind === 'listening-match')).toBe(false);
    const begWrite = beg.assessmentExercises.find(ex => ex.kind === 'writing-fill')!;
    expect(begWrite.hintPt).toContain('Começa com a letra');
    const begListen = beg.assessmentExercises.find(ex => ex.kind === 'listening-cloze')!;
    expect(begWrite.answer.toLowerCase()).not.toBe(begListen.answer.toLowerCase());

    // Guided: até 3 alvos, 0.9x, tradução oculta por padrão, 2 transferScenarios, Listening ≠ Writing
    expect(mid.scaffolding.defaultTtsRate).toBe(0.9);
    expect(mid.scaffolding.showLineTranslationsByDefault).toBe(false);
    expect(mid.focusedTargets).toHaveLength(3);
    expect(mid.transferScenarios).toHaveLength(2);
    const midListen = mid.assessmentExercises.find(ex => ex.kind === 'listening-cloze')!;
    const midWrite = mid.assessmentExercises.find(ex => ex.kind === 'writing-fill')!;
    expect(midWrite.answer.toLowerCase()).not.toBe(midListen.answer.toLowerCase());

    // Independent: até 4 alvos, 1.0x, fastTrackExposition, listening-match anti-cola + writing-dictation curto
    expect(ind.scaffolding.defaultTtsRate).toBe(1.0);
    expect(ind.scaffolding.fastTrackExposition).toBe(true);
    expect(ind.focusedTargets).toHaveLength(4);
    expect(ind.guidedExercises.length).toBeLessThan(beg.guidedExercises.length);
    const indMatch = ind.assessmentExercises.find(ex => ex.kind === 'listening-match')!;
    expect(indMatch).toBeDefined();
    expect(indMatch.options).toHaveLength(3);
    const anchorKeys = new Set(stanzaAnchors.map(a => normalizeSentenceKey(a.text)));
    for (const dist of indMatch.options!.filter(o => o !== indMatch.answer)) {
      expect(anchorKeys.has(normalizeSentenceKey(dist))).toBe(false);
    }
    const indDict = ind.assessmentExercises.find(ex => ex.kind === 'writing-dictation')!;
    expect(indDict).toBeDefined();
    expect(indDict.answer.split(/\s+/).length).toBeLessThanOrEqual(9);
  });

  it('buildFallbackGuidedLesson é transparente, preserva 4 Atos / 8 Etapas e prática guiada sem punição nos 3 níveis', () => {
    for (const level of ['beginner', 'guided', 'independent'] as const) {
      const fallback = buildFallbackGuidedLesson(countOnMeSong, 52, level, {seed: 0});
      expect(fallback.source).toBe('fallback');
      expect(fallback.fallbackNoticePt).toBe(FALLBACK_GUIDED_NOTICE_PT);
      expect(fallback.steps).toHaveLength(8);
      expect(fallback.anchors.length).toBeGreaterThanOrEqual(2);
      expect(fallback.focusedTargets.length).toBeGreaterThanOrEqual(1);
      expect(fallback.guidedExercises.length).toBeGreaterThanOrEqual(2);
      expect(fallback.guidedExercises.every(ex => ex.role === 'learning')).toBe(true);
      expect(fallback.assessmentExercises.length).toBeGreaterThanOrEqual(4);
      expect(fallback.assessmentExercises.every(ex => ex.role === 'assessment')).toBe(true);
      // Todos os alvos heurísticos existem literalmente em seus versos-âncora
      for (const t of fallback.content.targets) {
        expect(containsLiteralChunk(fallback.anchors[t.excerptIndex].text, t.chunk)).toBe(true);
      }
      if (level === 'beginner') {
        expect(fallback.assessmentExercises.some(ex => ex.kind === 'writing-dictation')).toBe(false);
        expect(fallback.assessmentExercises.some(ex => ex.kind === 'listening-match')).toBe(false);
      }
    }
  });

  it('fallback ENSINA ANTES DE TESTAR: etapas de ensino (significado/exemplo resolvido/prática guiada) precedem toda avaliação, sem quiz adivinhatório', () => {
    const learningStepKinds = new Set([
      'objective',
      'musical-context',
      'content-presentation',
      'worked-examples',
      'guided-practice'
    ]);
    for (const level of ['beginner', 'guided', 'independent'] as const) {
      const fallback = buildFallbackGuidedLesson(countOnMeSong, 52, level, {seed: 0});

      // 1. O índice da primeira etapa de avaliação vem DEPOIS de toda etapa de ensino.
      const firstAssessmentStep = fallback.steps.findIndex(s => s.role === 'assessment');
      expect(firstAssessmentStep).toBeGreaterThan(0);
      expect(firstAssessmentStep).toBeGreaterThan(fallback.steps.findIndex(s => s.role === 'learning'));

      // 2. Antes da primeira etapa de avaliação há apresentação de conteúdo E exemplos resolvidos
      //    (o aluno vê significado/bloco explicado antes de qualquer item que vale nota).
      const stepsBeforeAssessment = fallback.steps.slice(0, firstAssessmentStep);
      expect(stepsBeforeAssessment.some(s => s.kind === 'content-presentation')).toBe(true);
      expect(stepsBeforeAssessment.some(s => s.kind === 'worked-examples')).toBe(true);
      expect(stepsBeforeAssessment.every(s => learningStepKinds.has(s.kind))).toBe(true);

      // 3. Há prática guiada (sem valer nota) antes da prática independente (valendo nota).
      const guidedIdx = fallback.steps.findIndex(s => s.kind === 'guided-practice');
      const assessIdx = fallback.steps.findIndex(s => s.kind === 'independent-practice');
      expect(guidedIdx).toBeGreaterThanOrEqual(0);
      expect(guidedIdx).toBeLessThan(assessIdx);

      // 4. NÃO é quiz adivinhatório: cada alvo traz apoio de significado + regra simples,
      //    e a prática guiada expõe dicas progressivas (3 dicas) antes da avaliação.
      for (const t of fallback.content.targets) {
        expect(t.meaningPt.trim().length).toBeGreaterThan(0);
        expect(t.simpleRulePt.trim().length).toBeGreaterThan(0);
      }
      expect(fallback.guidedExercises.some(ex => (ex.hintsPt?.length ?? 0) >= 1)).toBe(true);

      // 5. A estimativa CEFR é declarada como estimativa, nunca certificação.
      expect(fallback.content.objective.cefrEstimate.disclaimerPt.toLowerCase()).toContain('não é certificação');
    }
  });

  it('refinamento 2: aula de 1 único alvo (iniciante absoluto) monta plano válido que ensina antes de avaliar', () => {
    // Conteúdo de IA com apenas 1 alvo (trecho curto/simples).
    const oneAnchor = [
      {
        excerptIndex: 0,
        rowIndex: 4,
        text: 'You can count on me like one two three',
        clip: {start: 13, end: 19.5, rawStart: 14, rawEnd: 18.5, paddingSec: 1},
        highlightPhrase: 'count on'
      }
    ];
    const full = makeSampleAiContent();
    const singleTargetContent: GuidedLessonAiContent = {
      ...full,
      context: {...full.context, lineTranslationsPt: [full.context.lineTranslationsPt[0]]},
      targets: [full.targets[0]],
      transferScenarios: [full.transferScenarios[0]]
    };

    for (const level of ['beginner', 'guided', 'independent'] as const) {
      const plan = assembleGuidedLesson(oneAnchor, singleTargetContent, level, countOnMeSong, {seed: 0});
      expect(plan.focusedTargets).toHaveLength(1);
      expect(plan.scaffolding.maxTargetsFocused).toBe(1);
      expect(plan.steps).toHaveLength(8);
      expect(plan.guidedExercises.length).toBeGreaterThanOrEqual(1);
      expect(plan.guidedExercises.every(ex => ex.role === 'learning')).toBe(true);
      expect(plan.assessmentExercises.length).toBeGreaterThanOrEqual(1);
      expect(plan.assessmentExercises.every(ex => ex.role === 'assessment')).toBe(true);
      // Ensina antes de testar mesmo com 1 alvo.
      const firstAssessmentStep = plan.steps.findIndex(s => s.role === 'assessment');
      const stepsBeforeAssessment = plan.steps.slice(0, firstAssessmentStep);
      expect(stepsBeforeAssessment.some(s => s.kind === 'content-presentation')).toBe(true);
    }

    // Fallback com apenas 1 âncora limpa também produz exatamente 1 alvo.
    const singleRow: LyricRow[] = [{start: 14.0, text: 'You can count on me like one two three', stanza: 0}];
    const fb = buildFallbackGuidedLesson(singleRow, 20, 'beginner', {seed: 0});
    expect(fb.content.targets).toHaveLength(1);
    expect(fb.focusedTargets).toHaveLength(1);
    expect(fb.guidedExercises.every(ex => ex.role === 'learning')).toBe(true);
    expect(fb.assessmentExercises.every(ex => ex.role === 'assessment')).toBe(true);
  });

  it('ressalva 3: distratores do fallback têm reasonPt específico e honesto (não circular, sem regra universal, sem claim de áudio)', () => {
    for (const level of ['beginner', 'guided', 'independent'] as const) {
      const fallback = buildFallbackGuidedLesson(countOnMeSong, 52, level, {seed: 0});
      for (const target of fallback.content.targets) {
        const anchorText = fallback.anchors[target.excerptIndex].text;
        expect(target.guidedDistractors).toHaveLength(2);
        for (const dist of target.guidedDistractors) {
          const reason = dist.reasonPt;
          // Não vazio e não puramente circular: cita o alvo correto e o próprio distrator.
          expect(reason.trim().length).toBeGreaterThan(20);
          expect(reason).toContain(`"${dist.text}"`);
          expect(reason).toContain(`"${target.chunk}"`);
          // Honesto: o distrator realmente não aparece literalmente no verso (ou o texto admite que aparece).
          const appears = containsLiteralChunk(anchorText, dist.text);
          if (!appears) {
            expect(reason).toMatch(/não aparece neste verso/);
          }
          // Sem regra universal ("nunca existe", "sempre em inglês") e sem claim sobre o áudio da gravação.
          expect(reason.toLowerCase()).not.toMatch(/nunca existe|sempre em inglês|toda vez em inglês/);
          expect(reason.toLowerCase()).not.toMatch(/a entonação|o cantor|a melodia|o ritmo da gravação/);
        }
      }
    }
  });

  it('ressalva 4: phoneticGuidePt do fallback nunca é vazio e é honesto (pista determinística ou aviso transparente de IA)', () => {
    // Trecho com contração ("I'll"), 'cause, -ed e /ʌ/ para exercitar as pistas determinísticas.
    const phoneticSong: LyricRow[] = [
      {start: 0.0, text: "I'll never let you down 'cause I love you", stanza: 0},
      {start: 4.0, text: 'We walked and talked about the things we need', stanza: 0},
      {start: 8.0, text: 'You can count on me like one two three', stanza: 1},
      {start: 12.0, text: 'I think this matters more than you know', stanza: 1}
    ];
    for (const level of ['beginner', 'guided', 'independent'] as const) {
      const fallback = buildFallbackGuidedLesson(phoneticSong, 40, level, {seed: 0});
      for (const target of fallback.content.targets) {
        const guide = target.phoneticGuidePt;
        expect(guide.trim().length).toBeGreaterThan(0);
        // Sempre transparente sobre não ter áudio OU sempre uma pista concreta (começa citando o chunk).
        const honest =
          /sem áudio/i.test(guide) || /só com a IA/i.test(guide) || guide.includes(`"${target.chunk}"`);
        expect(honest).toBe(true);
        // Nunca afirma como a gravação soa.
        expect(guide.toLowerCase()).not.toMatch(/o cantor|a entonação sobe|a melodia/);
      }
    }

    // Pista determinística fiel: 'cause reduz para /kəz/ "câz", nunca "cô" (sem phrasal verb concorrente).
    const causeSong: LyricRow[] = [
      {start: 0.0, text: "We drove far 'cause it rains", stanza: 0},
      {start: 4.0, text: 'I stay home when it rains today', stanza: 0}
    ];
    const causeFallback = buildFallbackGuidedLesson(causeSong, 20, 'guided', {seed: 0});
    const causeTarget = causeFallback.content.targets.find(t => /cause/i.test(t.chunk));
    expect(causeTarget).toBeDefined();
    expect(causeTarget!.phoneticGuidePt).toMatch(/\/kəz\//);
    expect(causeTarget!.phoneticGuidePt).toMatch(/câz/);
    expect(causeTarget!.phoneticGuidePt).toMatch(/nunca\s+"cô"/);
  });

  it('correções cirúrgicas 2A: filtra transferScenarios por focusedTargets, alinha Speaking iniciante, evita colisão/spoiler e protege edge cases', () => {
    const stanzaAnchors = countOnMeSong.slice(4, 8).map((row, idx) => ({
      excerptIndex: idx,
      rowIndex: idx + 4,
      text: row.text,
      clip: {start: row.start - 1, end: row.start + 5.5, rawStart: row.start, rawEnd: row.start + 4.5, paddingSec: 1},
      highlightPhrase: undefined
    }));

    // Fix 2: transferScenarios filtrado por focusedTargets (beginner só foca t1 e t2 -> nunca recebe cenário de t3 "find out")
    const reorderedTransferContent = makeSampleAiContent();
    reorderedTransferContent.transferScenarios = [
      reorderedTransferContent.transferScenarios[1], // find out (t3 — fora de focusedTargets no beginner!)
      reorderedTransferContent.transferScenarios[0] // count on (t1 — dentro de focusedTargets no beginner!)
    ];
    const begFiltered = assembleGuidedLesson(stanzaAnchors, reorderedTransferContent, 'beginner', countOnMeSong, {
      seed: 0
    });
    expect(begFiltered.transferScenarios).toHaveLength(1);
    expect(begFiltered.transferScenarios[0].targetChunk).toBe('count on');

    // Fallback de transferScenarios quando nenhum cenário bate com focusedTargets
    const noMatchTransferContent = makeSampleAiContent();
    noMatchTransferContent.transferScenarios = [noMatchTransferContent.transferScenarios[1]]; // só find out
    const begFallbackTransfer = assembleGuidedLesson(stanzaAnchors, noMatchTransferContent, 'beginner', countOnMeSong, {
      seed: 0
    });
    expect(begFallbackTransfer.transferScenarios).toHaveLength(1);
    expect(begFallbackTransfer.transferScenarios[0].targetChunk).toBe('find out');

    // Fix 3: assess-beg-speaking mantém originalLine === answer e highlightPhrase === t0.chunk
    // Caso A: spokenText ("You can count on me.") está contido literalmente em a0.text -> usa spokenText
    const begSpeakA = begFiltered.assessmentExercises.find(e => e.id === 'assess-beg-speaking')!;
    expect(begSpeakA.originalLine).toBe('You can count on me.');
    expect(begSpeakA.answer).toBe('You can count on me.');
    expect(begSpeakA.highlightPhrase).toBe('count on');

    // Caso B: spokenText diverge do verso cantado -> alinha ambos em a0.text
    const divergingSpokenContent = makeSampleAiContent();
    divergingSpokenContent.targets[0] = {
      ...divergingSpokenContent.targets[0],
      spokenText: 'I can always rely on your support.'
    };
    const begDiverging = assembleGuidedLesson(stanzaAnchors, divergingSpokenContent, 'beginner', countOnMeSong, {
      seed: 0
    });
    const begSpeakB = begDiverging.assessmentExercises.find(e => e.id === 'assess-beg-speaking')!;
    expect(begSpeakB.originalLine).toBe(stanzaAnchors[0].text);
    expect(begSpeakB.answer).toBe(stanzaAnchors[0].text);
    expect(begSpeakB.highlightPhrase).toBe('count on');

    // Fix 4: quando t0 e t1 compartilham o mesmo excerptIndex (a0), Listening e Writing usam âncoras distintas sem spoiler
    const collidingContent = makeSampleAiContent();
    collidingContent.targets[1] = {
      ...collidingContent.targets[1],
      excerptIndex: 0,
      chunk: 'one two'
    };
    const begNoSpoiler = assembleGuidedLesson(stanzaAnchors, collidingContent, 'beginner', countOnMeSong, {seed: 0});
    const begRead = begNoSpoiler.assessmentExercises.find(e => e.id === 'assess-beg-reading')!;
    const begListen = begNoSpoiler.assessmentExercises.find(e => e.id === 'assess-beg-listening')!;
    const begWrite = begNoSpoiler.assessmentExercises.find(e => e.id === 'assess-beg-writing')!;
    expect(begListen.rowIndex).not.toBe(begRead.rowIndex);
    expect(begWrite.rowIndex).not.toBe(begRead.rowIndex);
    expect(begWrite.rowIndex).not.toBe(begListen.rowIndex);

    // Fix 4 também para guided e independent (writing evita âncoras de reading/listening quando disponíveis)
    const midNoSpoiler = assembleGuidedLesson(stanzaAnchors, collidingContent, 'guided', countOnMeSong, {seed: 0});
    const midRead = midNoSpoiler.assessmentExercises.find(e => e.id === 'assess-mid-reading')!;
    const midListen = midNoSpoiler.assessmentExercises.find(e => e.id === 'assess-mid-listening')!;
    const midWrite = midNoSpoiler.assessmentExercises.find(e => e.id === 'assess-mid-writing')!;
    expect(midListen.rowIndex).not.toBe(midRead.rowIndex);
    expect(midWrite.rowIndex).not.toBe(midRead.rowIndex);
    expect(midWrite.rowIndex).not.toBe(midListen.rowIndex);

    const indNoSpoiler = assembleGuidedLesson(stanzaAnchors, collidingContent, 'independent', countOnMeSong, {seed: 0});
    const indRead = indNoSpoiler.assessmentExercises.find(e => e.id === 'assess-ind-reading')!;
    const indListen = indNoSpoiler.assessmentExercises.find(e => e.id === 'assess-ind-listening')!;
    const indWrite = indNoSpoiler.assessmentExercises.find(e => e.id === 'assess-ind-writing')!;
    expect(indListen.rowIndex).not.toBe(indRead.rowIndex);
    expect(indWrite.rowIndex).not.toBe(indRead.rowIndex);
    expect(indWrite.rowIndex).not.toBe(indListen.rowIndex);

    // Fix 6: selectGuidedAnchors tolera seed NaN; recordChunkPerformance normaliza apóstrofos curvos;
    // buildDiagnosticClozeExercise nunca expõe resposta sem '_____'; buildHeuristicTarget nunca duplica distrator com chunk
    expect(selectGuidedAnchors(countOnMeSong, 52, {seed: Number.NaN, maxAnchors: Number.NaN}).length).toBeGreaterThanOrEqual(2);

    let p = recordChunkPerformance(defaultProfile(), 'I\u2019ll be', true, 'beginner', new Date('2026-12-01T10:00:00Z'));
    p = recordChunkPerformance(p, "I'll be", false, 'guided', new Date('2026-12-01T11:00:00Z'));
    expect(Object.keys(p.chunkHistory!)).toEqual(["i'll be"]);
    expect(p.chunkHistory!["i'll be"]).toMatchObject({attempts: 2, correct: 1, lastScaffolding: 'guided'});

    // Duplo fallback em buildDiagnosticClozeExercise mascara palavra >= 3 letras em vez de devolver verso sem lacuna
    const unmatchableContent = makeSampleAiContent();
    unmatchableContent.targets = [
      {
        ...unmatchableContent.targets[0],
        excerptIndex: 0,
        chunk: 'nonexistent chunk'
      }
    ];
    const semiModalAnchor = [
      {
        excerptIndex: 0,
        rowIndex: 0,
        text: 'I gonna wanna you',
        clip: {start: 0, end: 5, rawStart: 0, rawEnd: 4, paddingSec: 1}
      }
    ];
    const doubleFallbackPlan = assembleGuidedLesson(
      semiModalAnchor,
      unmatchableContent,
      'beginner',
      [{start: 0, text: 'I gonna wanna you', stanza: 0}],
      {seed: 0}
    );
    const maskedRead = doubleFallbackPlan.guidedExercises.find(e => e.kind === 'reading-cloze')!;
    expect(maskedRead.maskedLine).toContain('_____');
    expect(maskedRead.maskedLine).not.toBe('I gonna wanna you');
    expect(maskedRead.options).toContain(maskedRead.answer);

    // Fallback com palavra "stay" nunca coloca "stay" como distrator de si mesma
    const staySong: LyricRow[] = [{start: 0, text: 'Stay here now', stanza: 0}];
    const stayFb = buildFallbackGuidedLesson(staySong, 10, 'beginner', {seed: 0});
    for (const t of stayFb.content.targets) {
      for (const d of t.guidedDistractors) {
        expect(d.text.toLowerCase()).not.toBe(t.chunk.toLowerCase());
      }
    }
  });
});
