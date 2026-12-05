import {describe, it, expect} from 'vitest';
import {buildApp} from './app.js';
import {HttpError, type LessonService} from './services/lesson.service.js';

const mockPlanResponse = {
  anchors: [
    {
      excerptIndex: 0,
      rowIndex: 0,
      text: 'You can count on me like one two three',
      clip: {start: 0, end: 5, rawStart: 0, rawEnd: 4, paddingSec: 1}
    }
  ],
  content: {
    objective: {
      title: 'Apoio com count on',
      communicativeGoal: 'Usar count on no dia a dia.',
      cefrEstimate: {
        level: 'A2' as const,
        rationalePt: 'Vocabulário frequente.',
        disclaimerPt: 'Estimativa pedagógica baseada neste trecho (não é certificação oficial CEFR).'
      },
      grammarOrSpeechFocus: 'count on',
      registerSummary: 'Cotidiano.',
      nivel: 'cotidiano' as const
    },
    context: {
      summaryPt: 'Promessa de apoio.',
      lineTranslationsPt: ['Você pode contar comigo, como um, dois, três.'],
      globalQuestionPt: 'Qual é a ideia?',
      correctOptionPt: 'Oferecer apoio.',
      distractorOptionPt: 'Desistir de ajudar.'
    },
    targets: [
      {
        id: 't1',
        excerptIndex: 0,
        chunk: 'count on',
        kind: 'phrasal_verb' as const,
        meaningPt: 'contar com',
        simpleRulePt: 'Use count on + pessoa.',
        contrastPtEn: 'Nunca count with.',
        spokenText: 'You can count on me.',
        visualChunks: ['You can', 'count on me'],
        phoneticGuidePt: 'cáun-tón',
        connectedSpeechNote: 'Linking C+V.',
        spokenVsSungTip: 'Ouça devagar primeiro.',
        nivel: 'cotidiano' as const,
        usageNote: 'Cotidiano.',
        everydayExamples: [
          {en: 'Count on me.', pt: 'Conte comigo.'},
          {en: 'I count on you.', pt: 'Eu conto com você.'}
        ] as [{en: string; pt: string}, {en: string; pt: string}],
        guidedDistractors: [
          {text: 'count with', errorType: 'l1_interference' as const, reasonPt: 'Interferência do PT.'},
          {text: 'count in', errorType: 'grammatical' as const, reasonPt: 'Outro sentido.'}
        ] as [
          {text: string; errorType: 'l1_interference'; reasonPt: string},
          {text: string; errorType: 'grammatical'; reasonPt: string}
        ]
      }
    ],
    transferScenarios: [
      {
        excerptIndex: 0,
        targetChunk: 'count on',
        situationPt: 'Ajuda no trabalho.',
        contextMessageEn: 'Can you help me?',
        promptPt: 'Complete:',
        sentenceWithBlank: 'You can _____ me.',
        answer: 'count on',
        distractors: [
          {text: 'count with', errorType: 'l1_interference' as const, reasonPt: 'Interferência do PT.'},
          {text: 'count up', errorType: 'grammatical' as const, reasonPt: 'Significa somar.'}
        ] as [
          {text: string; errorType: 'l1_interference'; reasonPt: string},
          {text: string; errorType: 'grammatical'; reasonPt: string}
        ],
        explanationPt: 'Count on = contar com.'
      }
    ]
  }
};

const mockService: LessonService = {
  async getRows() {
    return [{start: 1, text: 'Hello world', stanza: 0}];
  },
  async analyze() {
    return {
      sentido: 'Saudação.',
      escuta: 'Som direto.',
      registro: 'Cotidiano.',
      nivel: 'cotidiano',
      exemplos: [
        {en: 'Hello!', pt: 'Olá!'},
        {en: 'World', pt: 'Mundo'}
      ]
    };
  },
  async generateLessonPlan() {
    return mockPlanResponse;
  }
};

describe('Fastify API routes', () => {
  it('responde /api/health e bloqueia POST sem origem 127.0.0.1 com 403 anti-CSRF', async () => {
    const app = buildApp({lessonService: mockService});
    try {
      const health = await app.inject({method: 'GET', url: '/api/health'});
      expect(health.statusCode).toBe(200);
      expect(health.headers['cache-control']).toBe('no-store');
      expect(health.json()).toEqual({status: 'ok', service: 'lyricflow-api'});

      for (const headers of [
        {host: '127.0.0.1:4174', origin: 'https://evil.example'},
        {host: '127.0.0.1:4174'},
        {host: 'localhost:4174', origin: 'http://127.0.0.1:4173'}
      ]) {
        const blocked = await app.inject({
          method: 'POST',
          url: '/api/lyrics',
          headers,
          payload: {track: {title: 'Test', artist: 'Artist'}}
        });
        expect(blocked.statusCode).toBe(403);
        expect(blocked.headers['cache-control']).toBe('no-store');
      }
    } finally {
      await app.close();
    }
  });

  it('valida payload com Zod (400), rejeita body > 64KB (413) e retorna letras/análise para origem local', async () => {
    const app = buildApp({lessonService: mockService});
    try {
      const invalidLyrics = await app.inject({
        method: 'POST',
        url: '/api/lyrics',
        headers: {host: '127.0.0.1:4174', origin: 'http://127.0.0.1:4173'},
        payload: {track: {title: '', artist: ''}}
      });
      expect(invalidLyrics.statusCode).toBe(400);

      const invalidAnalysis = await app.inject({
        method: 'POST',
        url: '/api/analysis',
        headers: {host: '127.0.0.1:4174', origin: 'http://127.0.0.1:4173'},
        payload: {track: {title: 'Song', artist: 'Artist'}, index: -1}
      });
      expect(invalidAnalysis.statusCode).toBe(400);

      const tooManyVerses = await app.inject({
        method: 'POST',
        url: '/api/analysis',
        headers: {host: '127.0.0.1:4174', origin: 'http://127.0.0.1:4173'},
        payload: {
          track: {title: 'Song', artist: 'Artist'},
          index: 0,
          byStanza: true,
          verses: Array.from({length: 13}, (_, i) => `Line ${i}`)
        }
      });
      expect(tooManyVerses.statusCode).toBe(400);

      const oversized = await app.inject({
        method: 'POST',
        url: '/api/lyrics',
        headers: {
          host: '127.0.0.1:4174',
          origin: 'http://127.0.0.1:4173',
          'content-type': 'application/json'
        },
        payload: JSON.stringify({track: {title: 'A'.repeat(70000), artist: 'Artist'}})
      });
      expect(oversized.statusCode).toBe(413);
      expect(oversized.headers['cache-control']).toBe('no-store');

      const ok = await app.inject({
        method: 'POST',
        url: '/api/lyrics',
        headers: {host: '127.0.0.1:4174', origin: 'http://127.0.0.1:4173'},
        payload: {track: {title: 'Song', artist: 'Artist'}}
      });
      expect(ok.statusCode).toBe(200);
      expect(ok.headers['cache-control']).toBe('no-store');
      expect(ok.json()).toEqual([{start: 1, text: 'Hello world', stanza: 0}]);

      const analysis = await app.inject({
        method: 'POST',
        url: '/api/analysis',
        headers: {host: '127.0.0.1:4174', origin: 'http://127.0.0.1:4173'},
        payload: {track: {title: 'Song', artist: 'Artist'}, index: 0, byStanza: false, target: 'Hello world'}
      });
      expect(analysis.statusCode).toBe(200);
      expect(analysis.json().nivel).toBe('cotidiano');
    } finally {
      await app.close();
    }
  });

  it('propaga HttpError 429, 502 e 503 do serviço com Cache-Control no-store', async () => {
    for (const [status, message] of [
      [429, 'Limite do Gemini atingido.'],
      [502, 'O Gemini retornou uma explicação incompleta.'],
      [503, 'A letra desta música está indisponível na LRCLIB.']
    ] as const) {
      const failingService: LessonService = {
        async getRows() {
          throw new HttpError(status, message);
        },
        async analyze() {
          throw new HttpError(status, message);
        },
        async generateLessonPlan() {
          throw new HttpError(status, message);
        }
      };
      const app = buildApp({lessonService: failingService});
      try {
        const res = await app.inject({
          method: 'POST',
          url: '/api/analysis',
          headers: {host: '127.0.0.1:4174', origin: 'http://127.0.0.1:4173'},
          payload: {track: {title: 'Song', artist: 'Artist'}, index: 0}
        });
        expect(res.statusCode).toBe(status);
        expect(res.headers['cache-control']).toBe('no-store');
        expect(res.json()).toEqual({error: message});
      } finally {
        await app.close();
      }
    }
  });

  it('redireciona localhost para 127.0.0.1 em GET fora da API', async () => {
    const app = buildApp({lessonService: mockService});
    try {
      const res = await app.inject({
        method: 'GET',
        url: '/?code=abc',
        headers: {host: 'localhost:4173'}
      });
      expect(res.statusCode).toBe(302);
      expect(res.headers.location).toBe('http://127.0.0.1:4173/?code=abc');
    } finally {
      await app.close();
    }
  });

  it('protege POST /api/lesson-plan com anti-CSRF (403), valida payload Zod (400) e retorna plano com Cache-Control no-store', async () => {
    const app = buildApp({lessonService: mockService});
    try {
      // Anti-CSRF 403
      const blocked = await app.inject({
        method: 'POST',
        url: '/api/lesson-plan',
        headers: {host: '127.0.0.1:4174', origin: 'https://evil.example'},
        payload: {track: {title: 'Count on Me', artist: 'Bruno Mars'}}
      });
      expect(blocked.statusCode).toBe(403);
      expect(blocked.headers['cache-control']).toBe('no-store');

      // Validação Zod 400 (anchors vazio, > 4 anchors, clip inválido end < start, seed negativo)
      for (const badPayload of [
        {track: {title: '', artist: 'Artist'}},
        {track: {title: 'Song', artist: 'Artist'}, anchors: []},
        {
          track: {title: 'Song', artist: 'Artist'},
          anchors: Array.from({length: 5}, (_, i) => ({rowIndex: i, text: `Line ${i}`}))
        },
        {
          track: {title: 'Song', artist: 'Artist'},
          anchors: [
            {
              rowIndex: 0,
              text: 'You can count on me',
              clip: {start: 10, end: 5, rawStart: 11, rawEnd: 6, paddingSec: 1}
            }
          ]
        },
        {track: {title: 'Song', artist: 'Artist'}, seed: -1}
      ]) {
        const invalid = await app.inject({
          method: 'POST',
          url: '/api/lesson-plan',
          headers: {host: '127.0.0.1:4174', origin: 'http://127.0.0.1:4173'},
          payload: badPayload
        });
        expect(invalid.statusCode).toBe(400);
        expect(invalid.headers['cache-control']).toBe('no-store');
      }

      // Sucesso 200 (incluindo clip real e highlightPhrase)
      const ok = await app.inject({
        method: 'POST',
        url: '/api/lesson-plan',
        headers: {host: '127.0.0.1:4174', origin: 'http://127.0.0.1:4173'},
        payload: {
          track: {title: 'Count on Me', artist: 'Bruno Mars'},
          anchors: [
            {
              rowIndex: 0,
              text: 'You can count on me like one two three',
              clip: {start: 13, end: 19.5, rawStart: 14, rawEnd: 18.5, paddingSec: 1},
              highlightPhrase: 'count on'
            }
          ],
          seed: 0
        }
      });
      expect(ok.statusCode).toBe(200);
      expect(ok.headers['cache-control']).toBe('no-store');
      expect(ok.json()).toEqual(mockPlanResponse);
    } finally {
      await app.close();
    }
  });
});
