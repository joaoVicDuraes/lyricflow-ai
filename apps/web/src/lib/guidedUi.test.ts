import {describe, expect, it} from 'vitest';
import type {GuidedLessonAnchor, GuidedTargetCard, StanzaContextCheck, TransferScenario} from '@lyricflow/shared';
import {
  buildContextCheckOptions,
  buildTransferOptions,
  fillTransferSentence,
  isStepInAct3,
  resolveAnchorsWithRealClips,
  seededShuffle,
  splitLineByTargets
} from './guidedUi.js';

const MOCK_TARGET: GuidedTargetCard = {
  id: 't-1',
  excerptIndex: 0,
  chunk: 'count on me',
  kind: 'phrasal_verb',
  meaningPt: 'contar comigo',
  simpleRulePt: 'verbo + preposição com sentido próprio',
  contrastPtEn: 'Em inglês usa "on", não "with".',
  spokenText: 'You can count on me',
  visualChunks: ['You can', 'count on me'],
  phoneticGuidePt: 'caun-tón-mi',
  connectedSpeechNote: 't de count liga no o de on',
  spokenVsSungTip: 'No canto fica fluido em um bloco só.',
  nivel: 'cotidiano',
  usageNote: 'Seguro em qualquer situação.',
  everydayExamples: [
    {en: 'You can count on me anytime.', pt: 'Você pode contar comigo a qualquer hora.'},
    {en: 'I know I can count on you.', pt: 'Eu sei que posso contar com você.'}
  ],
  guidedDistractors: [
    {text: 'count with me', errorType: 'l1_interference', reasonPt: 'Em inglês não se usa "with" aqui.'},
    {text: 'count in me', errorType: 'grammatical', reasonPt: 'A preposição certa é "on".'}
  ]
};

describe('guidedUi helpers', () => {
  it('seededShuffle é determinístico para o mesmo seed e não muta o array original', () => {
    const source = ['a', 'b', 'c', 'd'];
    const first = seededShuffle(source, 42);
    const second = seededShuffle(source, 42);
    expect(first).toEqual(second);
    expect(source).toEqual(['a', 'b', 'c', 'd']);
    expect([...first].sort()).toEqual(['a', 'b', 'c', 'd']);
  });

  it('buildContextCheckOptions e buildTransferOptions preservam exatamente 1 opção correta com motivos nos distratores', () => {
    const context: StanzaContextCheck = {
      summaryPt: 'Promessa de apoio a um amigo.',
      lineTranslationsPt: ['Você pode contar comigo'],
      globalQuestionPt: 'Qual é a ideia central do trecho?',
      correctOptionPt: 'Oferecer apoio incondicional a um amigo.',
      distractorOptionPt: 'Pedir dinheiro emprestado.'
    };
    const ctxOpts = buildContextCheckOptions(context, 7);
    expect(ctxOpts).toHaveLength(2);
    expect(ctxOpts.filter(o => o.isCorrect)).toHaveLength(1);
    expect(ctxOpts).toEqual(buildContextCheckOptions(context, 7));

    const scenario: TransferScenario = {
      excerptIndex: 0,
      targetChunk: 'count on me',
      situationPt: 'Seu amigo precisa de ajuda para se mudar.',
      contextMessageEn: 'I have so many boxes to carry tomorrow.',
      promptPt: 'Complete a resposta natural:',
      sentenceWithBlank: 'Don’t worry, you can _____ tomorrow.',
      answer: 'count on me',
      distractors: MOCK_TARGET.guidedDistractors,
      explanationPt: '"Count on me" significa que a pessoa pode confiar no seu apoio.'
    };
    const transferOpts = buildTransferOptions(scenario, 3);
    expect(transferOpts).toHaveLength(3);
    expect(transferOpts.filter(o => o.isCorrect)).toHaveLength(1);
    expect(transferOpts.filter(o => !o.isCorrect).every(o => Boolean(o.reasonPt))).toBe(true);
    expect(fillTransferSentence(scenario.sentenceWithBlank, scenario.answer)).toBe(
      'Don’t worry, you can count on me tomorrow.'
    );
  });

  it('splitLineByTargets destaca chunks literais sem sobreposição e respeita apóstrofos', () => {
    const segments = splitLineByTargets('You can count on me like one, two, three', [MOCK_TARGET]);
    expect(segments.map(s => [s.text, Boolean(s.target)])).toEqual([
      ['You can ', false],
      ['count on me', true],
      [' like one, two, three', false]
    ]);
  });

  it('resolveAnchorsWithRealClips preserva timestamps reais quando resposta traz placeholder', () => {
    const local: GuidedLessonAnchor[] = [
      {
        excerptIndex: 0,
        rowIndex: 4,
        text: 'You can count on me',
        clip: {start: 23, end: 29, rawStart: 24, rawEnd: 28, paddingSec: 1},
        highlightPhrase: 'count on me'
      }
    ];
    const responseWithPlaceholder: GuidedLessonAnchor[] = [
      {
        excerptIndex: 0,
        rowIndex: 4,
        text: 'You can count on me',
        clip: {start: 0, end: 5, rawStart: 0, rawEnd: 4, paddingSec: 1}
      }
    ];
    const resolved = resolveAnchorsWithRealClips(responseWithPlaceholder, local);
    expect(resolved[0].clip).toEqual(local[0].clip);
    expect(resolved[0].highlightPhrase).toBe('count on me');
    expect(isStepInAct3(5)).toBe(true);
    expect(isStepInAct3(6)).toBe(true);
    expect(isStepInAct3(4)).toBe(false);
  });
});
