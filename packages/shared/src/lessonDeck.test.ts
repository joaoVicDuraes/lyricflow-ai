import {describe, it, expect} from 'vitest';
import {AUDIO_CLIP_PADDING_SEC, computeClipWindow} from './lrc.js';
import {evaluateExcerptLine, normalizeSentenceKey, scoreExcerptLine, selectBestExcerpts} from './excerptSelector.js';
import {
  buildLessonDeck,
  evaluateDictation,
  evaluateSpokenText,
  evaluateWordOrder,
  PHASE_META,
  PHASE_ORDER
} from './lessonDeck.js';
import type {LyricRow} from './types.js';

const sampleSong: LyricRow[] = [
  {start: 0.0, text: 'Yeah, uh, check it out', stanza: 0},
  {start: 2.5, text: 'Oh yeah na-na-na la-la', stanza: 0},
  {start: 5.5, text: 'Stay here', stanza: 0},
  {start: 7.5, text: 'Cold neon lights in the dark city', stanza: 1},
  {start: 11.0, text: 'And then into the dark without a sound', stanza: 1},
  {start: 14.5, text: 'Because of everything we saw', stanza: 1},
  {start: 18.0, text: 'I really want to go to', stanza: 1},
  // Refrão repetido 4 vezes
  {start: 22.0, text: 'We are dancing in the rain tonight', stanza: 2},
  {start: 26.0, text: 'We are dancing in the rain tonight', stanza: 2},
  {start: 30.0, text: 'We are dancing in the rain tonight', stanza: 3},
  {start: 34.0, text: 'We are dancing in the rain tonight', stanza: 3},
  // Frases completas, alta frequência e construções úteis do dia a dia
  {start: 38.0, text: 'You can count on me like one two three', stanza: 4},
  {start: 42.5, text: "I'll be there when you need someone to talk", stanza: 4},
  {start: 47.0, text: "I don't wanna let you go tonight", stanza: 5},
  {start: 51.2, text: 'Do you remember how we used to feel?', stanza: 5},
  {start: 56.0, text: 'We can figure out a better way to stay', stanza: 6},
  {start: 60.5, text: 'I never want to give up on my friends', stanza: 6}
];

describe('Folga de áudio (±1s) — casos de borda', () => {
  it('primeiro verso em 0.0s e 0.4s nunca produz tempo negativo e soma +1s no fim', () => {
    expect(AUDIO_CLIP_PADDING_SEC).toBe(1);

    const atZero = computeClipWindow(sampleSong, 0, 70);
    expect(atZero.rawStart).toBe(0);
    expect(atZero.start).toBe(0);
    expect(atZero.end).toBe(3.5); // nextStart 2.5 + 1.0

    const nearZeroRows: LyricRow[] = [
      {start: 0.4, text: 'First sung line', stanza: 0},
      {start: 4.2, text: 'Second sung line', stanza: 0}
    ];
    const nearZero = computeClipWindow(nearZeroRows, 0, 30);
    expect(nearZero.start).toBe(0); // max(0, 0.4 - 1)
    expect(nearZero.end).toBe(5.2); // 4.2 + 1
  });

  it('último verso respeita trackDuration como teto e usa fallback quando duração não existe', () => {
    const lastIdx = sampleSong.length - 1;

    // Último verso termina exatamente no fim da faixa sem ultrapassar trackDuration
    const clampedLast = computeClipWindow(sampleSong, lastIdx, 63);
    expect(clampedLast.start).toBe(59.5); // 60.5 - 1
    expect(clampedLast.end).toBe(63); // min(63, 63 + 1)

    // Sem trackDuration (0): assume 4s de duração base + 1s de folga
    const noDurationLast = computeClipWindow(sampleSong, lastIdx, 0);
    expect(noDurationLast.start).toBe(59.5);
    expect(noDurationLast.rawEnd).toBe(64.5);
    expect(noDurationLast.end).toBe(65.5);
  });

  it('verso no meio adiciona exatamente 1s antes e 1s depois e ignora timestamps duplicados', () => {
    const dupRows: LyricRow[] = [
      {start: 10.0, text: 'Line A', stanza: 0},
      {start: 10.0, text: 'Line B same timestamp', stanza: 0},
      {start: 14.5, text: 'Line C', stanza: 0}
    ];
    const clip = computeClipWindow(dupRows, 0, 40);
    expect(clip.start).toBe(9.0);
    expect(clip.rawEnd).toBe(14.5);
    expect(clip.end).toBe(15.5);
  });
});

describe('Algoritmo de seleção de trechos e modo debug', () => {
  it('penaliza fortemente versos curtos, interjeições (oh/yeah/na-na), versos sem verbo e fragmentos incompletos', () => {
    const intro = evaluateExcerptLine(sampleSong[0], 0, sampleSong, 70);
    const interjection = evaluateExcerptLine(sampleSong[1], 1, sampleSong, 70);
    const tooShort = evaluateExcerptLine(sampleSong[2], 2, sampleSong, 70);
    const noVerb = evaluateExcerptLine(sampleSong[3], 3, sampleSong, 70);
    const leadingConn = evaluateExcerptLine(sampleSong[4], 4, sampleSong, 70);
    const becauseFrag = evaluateExcerptLine(sampleSong[5], 5, sampleSong, 70);
    const trailingCut = evaluateExcerptLine(sampleSong[6], 6, sampleSong, 70);

    expect(intro.score).toBeLessThan(0);
    expect(interjection.score).toBeLessThan(-50);
    expect(interjection.breakdown.some(b => b.label.includes('interjeição') || b.label.includes('interjeições'))).toBe(true);

    expect(tooShort.score).toBeLessThan(-50);
    expect(tooShort.breakdown.some(b => b.label.includes('muito curto'))).toBe(true);

    expect(noVerb.breakdown.some(b => b.label === 'sem verbo' && b.delta <= -40)).toBe(true);
    expect(leadingConn.breakdown.some(b => b.label.includes('conectivo') && b.delta < 0)).toBe(true);
    expect(becauseFrag.breakdown.some(b => b.label.includes('conectivo') && b.delta < 0)).toBe(true);
    expect(trailingCut.breakdown.some(b => b.label.includes('final truncado') && b.delta < 0)).toBe(true);
  });

  it('penaliza repetições do refrão (4x) em comparação a frases completas únicas de alta frequência', () => {
    const chorusEval = evaluateExcerptLine(sampleSong[7], 7, sampleSong, 70);
    const dialogueEval = evaluateExcerptLine(sampleSong[14], 14, sampleSong, 70); // "Do you remember how we used to feel?"

    expect(chorusEval.occurrences).toBe(4);
    expect(chorusEval.breakdown.some(b => b.label.includes('refrão muito repetido') && b.delta <= -30)).toBe(true);
    expect(dialogueEval.occurrences).toBe(1);
    expect(dialogueEval.score).toBeGreaterThan(chorusEval.score + 40);
  });

  it('prioriza frases completas, vocabulário frequente e construções úteis na seleção final', () => {
    const picked = selectBestExcerpts(sampleSong, 70, 6);
    const texts = picked.map(p => p.row.text);

    expect(texts).not.toContain('Yeah, uh, check it out');
    expect(texts).not.toContain('Oh yeah na-na-na la-la');
    expect(texts).not.toContain('Stay here');
    expect(texts).not.toContain('Cold neon lights in the dark city');
    expect(texts).not.toContain('And then into the dark without a sound');
    expect(texts).not.toContain('I really want to go to');

    expect(texts).toContain('Do you remember how we used to feel?');
    expect(texts).toContain('We can figure out a better way to stay');
    expect(texts).toContain("I don't wanna let you go tonight");

    // Breakdown de debug sempre presente e coerente com o score
    for (const item of picked) {
      const sum = item.breakdown.reduce((acc, factor) => acc + factor.delta, 0);
      expect(sum).toBe(item.score);
      expect(scoreExcerptLine(item.row, item.rowIndex, sampleSong, 70)).toBe(item.score);
    }
  });
});

describe('Lição curta intercalada em 4 fases (Reading → Listening → Speaking → Writing)', () => {
  it('mantém a ordem exata das 4 fases, tipos variados e expõe score/breakdown de debug em cada exercício', () => {
    const deck = buildLessonDeck(sampleSong, 70, {rounds: 2, seed: 0});
    expect(deck).toHaveLength(8);
    expect(deck.slice(0, 4).map(e => e.phase)).toEqual([...PHASE_ORDER]);
    expect(deck.slice(4, 8).map(e => e.phase)).toEqual([...PHASE_ORDER]);

    expect(deck[0].kind).toBe('reading-order');
    expect(deck[1].kind).toBe('listening-cloze');
    expect(deck[2].kind).toBe('speaking-repeat');
    expect(deck[3].kind).toBe('writing-fill');
    expect(deck[4].kind).toBe('reading-cloze');
    expect(deck[5].kind).toBe('listening-match');
    expect(deck[6].kind).toBe('speaking-phrase');
    expect(deck[7].kind).toBe('writing-dictation');

    for (const ex of deck) {
      expect(ex.clip.paddingSec).toBe(1);
      expect(ex.clip.start).toBeLessThanOrEqual(ex.clip.rawStart);
      expect(ex.clip.end).toBeGreaterThanOrEqual(ex.clip.rawEnd);
      expect(ex.excerptScore).toBeGreaterThan(50);
      expect(ex.excerptBreakdown.length).toBeGreaterThan(0);
    }
  });

  it('avalia fala (Speaking) e ditado curto (Writing) com tolerância a pontuação e contrações', () => {
    const spokenOk = evaluateSpokenText('i dont wanna let you go tonight', "I don't wanna let you go tonight!");
    expect(spokenOk.passed).toBe(true);
    expect(spokenOk.accuracy).toBe(100);

    const spokenBad = evaluateSpokenText('hello world', "I don't wanna let you go tonight");
    expect(spokenBad.passed).toBe(false);

    const dictOk = evaluateDictation('Do you remember how we used to feel', 'Do you remember how we used to feel?');
    expect(dictOk.passed).toBe(true);
  });

  it('evaluateWordOrder exige correspondência posicional estrita ignorando apenas pontuação e caixa', () => {
    const exact = evaluateWordOrder('i dont wanna let you go tonight', "I don't wanna let you go tonight!");
    expect(exact).toEqual({passed: true, accuracy: 100, matchedWords: 7, totalWords: 7});

    const swapped = evaluateWordOrder(
      'Do remember you how we used to feel',
      'Do you remember how we used to feel?'
    );
    expect(swapped.passed).toBe(false);
    expect(swapped.matchedWords).toBe(6);
    expect(swapped.totalWords).toBe(8);
    expect(swapped.accuracy).toBe(75);

    const reversed = evaluateWordOrder(
      'feel to used we how remember you do',
      'Do you remember how we used to feel?'
    );
    expect(reversed.passed).toBe(false);
    expect(reversed.matchedWords).toBe(0);
    expect(reversed.totalWords).toBe(8);
    expect(reversed.accuracy).toBe(0);

    const missing = evaluateWordOrder('Do you remember how', 'Do you remember how we used to feel');
    expect(missing).toEqual({passed: false, accuracy: 50, matchedWords: 4, totalWords: 8});

    const extra = evaluateWordOrder(
      'Do you remember how we used to feel now',
      'Do you remember how we used to feel'
    );
    expect(extra.passed).toBe(false);
    expect(extra.matchedWords).toBe(8);
    expect(extra.totalWords).toBe(8);
    expect(extra.accuracy).toBe(89);

    expect(evaluateWordOrder('', 'Do you remember')).toEqual({
      passed: false,
      accuracy: 0,
      matchedWords: 0,
      totalWords: 3
    });
    expect(evaluateWordOrder('anything', '')).toEqual({
      passed: false,
      accuracy: 0,
      matchedWords: 0,
      totalWords: 0
    });
  });

  it('evaluateDictation reprova frases com palavras embaralhadas ou excesso de ruído e tolera pequena omissão em ordem', () => {
    const reversed = evaluateDictation(
      'feel to used we how remember you do',
      'Do you remember how we used to feel?'
    );
    expect(reversed.passed).toBe(false);
    expect(reversed.accuracy).toBeLessThan(80);

    const scrambled = evaluateDictation(
      'tonight go you let wanna dont i',
      "I don't wanna let you go tonight"
    );
    expect(scrambled.passed).toBe(false);
    expect(scrambled.accuracy).toBeLessThan(80);

    const wordSoup = evaluateDictation(
      'one two three four five six Do you remember how we used to feel',
      'Do you remember how we used to feel?'
    );
    expect(wordSoup.passed).toBe(false);

    const minorOmission = evaluateDictation(
      'Do you remember how used to feel',
      'Do you remember how we used to feel?'
    );
    expect(minorOmission.passed).toBe(true);
    expect(minorOmission.accuracy).toBe(88);
  });

  it('descreve a fase Speaking com honestidade sobre ASR e normaliza equivalências literais só na fala', () => {
    expect(PHASE_META.speaking.description).toContain('ASR');
    expect(PHASE_META.speaking.description.toLowerCase()).not.toContain('pronúncia');

    // Equivalências ASR em ambos os sentidos
    const pairs: Array<[string, string]> = [
      ['I am going to tell you tonight', "I'm gonna tell you tonight"],
      ['You are going to make it home', "You're gonna make it home"],
      ['We are not going to leave', "We're not gonna leave"],
      ['They are ready to go now', "They're ready to go now"],
      ['I do not want to wait anymore', "I don't wanna wait anymore"],
      ['I did not have to leave early', "I didn't have to leave early"],
      ['I cannot believe you got to stay', "I can't believe you gotta stay"],
      ['I will not give up because I care', "I won't give up 'cause I care"]
    ];
    for (const [expanded, contracted] of pairs) {
      expect(evaluateSpokenText(expanded, contracted)).toMatchObject({passed: true, accuracy: 100});
      expect(evaluateSpokenText(contracted, expanded)).toMatchObject({passed: true, accuracy: 100});
    }

    // evaluateWordOrder NÃO aplica expansão ASR (mantém precisão estrita)
    expect(evaluateWordOrder('I am going to stay', "I'm gonna stay").passed).toBe(false);
  });
});

// Fixtures representativos de múltiplos níveis (A2 → C1) + 2 fixtures sintéticos de borda
const countOnMeFixture: LyricRow[] = [
  {start: 2.0, text: 'If you ever find yourself stuck in the middle', stanza: 0},
  {start: 6.5, text: 'I will sail the world to find you', stanza: 0},
  {start: 11.0, text: 'You can count on me like one two three', stanza: 1},
  {start: 15.5, text: "I'll be there whenever you need a friend", stanza: 1},
  {start: 20.0, text: 'We find out what we are made of', stanza: 2},
  {start: 24.5, text: 'When we are called to help our friends', stanza: 2},
  {start: 29.0, text: 'You will always have my shoulder when you cry', stanza: 3},
  {start: 34.0, text: "I'll never let go and never say goodbye", stanza: 3},
  {start: 39.0, text: 'I know I can count on you today', stanza: 4},
  {start: 44.0, text: 'That is what good friends are supposed to do', stanza: 4}
];

const someoneLikeYouFixture: LyricRow[] = [
  {start: 3.0, text: 'I heard that your dreams came true today', stanza: 0},
  {start: 8.0, text: 'Guess she gave you things I could not give', stanza: 0},
  {start: 13.0, text: 'Why are you so shy when we talk?', stanza: 1},
  {start: 18.0, text: 'I hate to turn up out of the blue', stanza: 1},
  {start: 23.0, text: 'I hoped you would see my face again', stanza: 2},
  {start: 28.0, text: 'Never mind I will find someone like you', stanza: 2},
  {start: 33.0, text: 'I wish nothing but the best for you', stanza: 3},
  {start: 38.0, text: "Don't forget me I beg you right now", stanza: 3},
  {start: 43.0, text: 'Sometimes it lasts in love and sometimes hurts', stanza: 4}
];

const blindingLightsFixture: LyricRow[] = [
  {start: 4.0, text: 'I have been on my own for long enough', stanza: 0},
  {start: 8.2, text: 'Maybe you can show me how to love', stanza: 0},
  {start: 12.5, text: 'I am going through withdrawals every single night', stanza: 1},
  {start: 17.0, text: 'You do not even have to do too much', stanza: 1},
  {start: 21.5, text: 'I look around and the city is cold', stanza: 2},
  {start: 26.0, text: 'No one is around to judge me now', stanza: 2},
  {start: 30.5, text: 'I cannot see clearly when you are gone', stanza: 3},
  {start: 35.0, text: 'I am blinded by the bright city lights', stanza: 3},
  {start: 39.5, text: 'I cannot sleep until I feel your touch', stanza: 4}
];

const countingStarsFixture: LyricRow[] = [
  {start: 2.0, text: 'Lately I have been losing sleep every single night', stanza: 0},
  {start: 6.8, text: 'Dreaming about the things that we could be', stanza: 0},
  {start: 11.5, text: 'I have been praying hard for a better day', stanza: 1},
  {start: 16.0, text: 'No more counting dollars we will count stars', stanza: 1},
  {start: 20.5, text: 'I see this life like a swinging vine', stanza: 2},
  {start: 25.0, text: 'Feel something so right doing the wrong thing', stanza: 2},
  {start: 29.8, text: 'Everything that kills me makes me feel alive', stanza: 3},
  {start: 34.5, text: 'Take that money and watch it burn away', stanza: 3},
  {start: 39.0, text: 'Old man told me how to hold on', stanza: 4},
  {start: 44.0, text: 'Everything that drowns me makes me wanna fly', stanza: 4}
];

const loseYourselfFixture: LyricRow[] = [
  {start: 2.0, text: 'His palms are sweaty and his knees are weak and arms are heavy', stanza: 0},
  {start: 5.5, text: 'He is nervous but on the surface he looks calm and ready', stanza: 0},
  {start: 9.0, text: 'You better lose yourself in the music', stanza: 1},
  {start: 13.0, text: 'You own it you better never let go', stanza: 1},
  {start: 17.0, text: 'You only get one shot right now', stanza: 2},
  {start: 21.0, text: 'Do not miss your chance to blow', stanza: 2},
  {start: 25.0, text: 'This opportunity comes once in a lifetime', stanza: 3},
  {start: 29.5, text: 'He keeps on forgetting what he wrote down', stanza: 3},
  {start: 34.0, text: 'The whole crowd goes so loud tonight', stanza: 4},
  {start: 38.5, text: 'Time is up over back to reality', stanza: 4}
];

const syntheticFiveExcerptsFixture: LyricRow[] = [
  {start: 0.0, text: 'Oh yeah na-na-na la-la', stanza: 0},
  {start: 2.0, text: 'Woah hey yeah oh', stanza: 0},
  {start: 5.0, text: 'We can find a way home tonight', stanza: 1},
  {start: 9.5, text: 'Do you remember how we used to talk?', stanza: 1},
  {start: 14.0, text: "I don't wanna let you go away", stanza: 2},
  {start: 18.5, text: 'You can count on me every day', stanza: 2},
  {start: 23.0, text: 'I promise I will stay right here', stanza: 3}
];

const syntheticContractionsFixture: LyricRow[] = [
  {start: 2.0, text: "'Cause I don't wanna wait 'til dawn", stanza: 0},
  {start: 6.5, text: "Tell 'em we won't leave 'em behind", stanza: 0},
  {start: 11.0, text: "I'm coming 'round 'bout midnight tonight", stanza: 1},
  {start: 15.5, text: "You're gonna see we can't give up", stanza: 1},
  {start: 20.0, text: "They're calling 'cause we're still awake", stanza: 2},
  {start: 24.5, text: "It's never late 'til you walk away", stanza: 2},
  {start: 29.0, text: "I'll hold on 'cause I've learned enough", stanza: 3},
  {start: 33.5, text: "We'll figure out what's left to say", stanza: 3}
];

function assertDeckInvariants(deck: ReturnType<typeof buildLessonDeck>) {
  expect(deck).toHaveLength(8);
  const r1 = deck.slice(0, 4);
  const r2 = deck.slice(4, 8);

  // Sem repetições dentro da mesma rodada
  const r1Keys = r1.map(e => normalizeSentenceKey(e.originalLine));
  const r2Keys = r2.map(e => normalizeSentenceKey(e.originalLine));
  expect(new Set(r1Keys).size).toBe(4);
  expect(new Set(r2Keys).size).toBe(4);

  // Sem repetições na mesma fase entre rodadas
  for (let i = 0; i < 4; i++) {
    expect(r1[i].rowIndex).not.toBe(r2[i].rowIndex);
    expect(r1Keys[i]).not.toBe(r2Keys[i]);
  }

  // Calibração: reading-order <= 9 tokens e writing-dictation <= 9 palavras
  const readingOrder = deck.find(e => e.kind === 'reading-order')!;
  const dictation = deck.find(e => e.kind === 'writing-dictation')!;
  expect(readingOrder.tokens!.length).toBeLessThanOrEqual(9);
  expect(dictation.originalLine.trim().split(/\s+/).length).toBeLessThanOrEqual(9);

  // listening-match com 3 opções únicas contendo a resposta (Tier 1/2/3 sem opções vazias)
  const match = deck.find(e => e.kind === 'listening-match')!;
  expect(match.options).toHaveLength(3);
  expect(new Set(match.options).size).toBe(3);
  expect(match.options).toContain(match.answer);

  // Nenhum cloze com options: [] ou menos de 3 opções válidas
  for (const ex of deck) {
    if (ex.kind === 'listening-cloze' || ex.kind === 'reading-cloze') {
      expect(ex.options).toBeDefined();
      expect(ex.options!.length).toBeGreaterThanOrEqual(3);
      expect(ex.options).toContain(ex.answer);
      expect(new Set(ex.options).size).toBe(ex.options!.length);
    }
  }

  // Clozes do deck não repetem a mesma palavra-alvo (inclusive se um verso for reutilizado em N=5/6)
  const clozeAnswers = deck
    .filter(e => e.kind === 'listening-cloze' || e.kind === 'writing-fill' || e.kind === 'reading-cloze')
    .map(e => e.answer.toLowerCase());
  expect(new Set(clozeAnswers).size).toBe(clozeAnswers.length);

  // Nenhum cloze com artefato '_____
  for (const ex of deck) {
    if (ex.maskedLine) {
      expect(ex.maskedLine).toContain('_____');
      expect(ex.maskedLine).not.toContain("'_____");
    }
  }
}

describe('Integridade anti-spoiler, calibração e diversidade em múltiplos repertórios', () => {
  it('garante zero repetição, calibração e distratores equilibrados nas 5 músicas da trilha (A2 → B2) com seeds 0..5', () => {
    const fixtures: Array<[string, LyricRow[], number]> = [
      ['Count on Me [A2]', countOnMeFixture, 50],
      ['Someone Like You [A2+]', someoneLikeYouFixture, 50],
      ['Blinding Lights [B1]', blindingLightsFixture, 46],
      ['Counting Stars [B1+]', countingStarsFixture, 50],
      ['Lose Yourself [B2]', loseYourselfFixture, 45]
    ];

    for (const [, rows, duration] of fixtures) {
      expect(selectBestExcerpts(rows, duration, 24).length).toBeGreaterThanOrEqual(8);

      for (const seed of [0, 1, 2, 3, 4, 5]) {
        const deck = buildLessonDeck(rows, duration, {rounds: 2, seed});
        assertDeckInvariants(deck);

        // N >= 8: 8 trechos completamente distintos (zero repetição no deck inteiro)
        const allKeys = deck.map(e => normalizeSentenceKey(e.originalLine));
        expect(new Set(allKeys).size).toBe(8);
        expect(new Set(deck.map(e => e.rowIndex)).size).toBe(8);
      }

      // Nova rodada (seed 0 vs seed 1) varia a seleção determinísticamente
      const deck0 = buildLessonDeck(rows, duration, {rounds: 2, seed: 0});
      const deck1 = buildLessonDeck(rows, duration, {rounds: 2, seed: 1});
      expect(deck0.map(e => e.rowIndex)).not.toEqual(deck1.map(e => e.rowIndex));
    }
  });

  it('fixture sintético com exatamente 5 trechos + interjeições respeita todas as regras anti-spoiler com seeds 0..5', () => {
    const picked = selectBestExcerpts(syntheticFiveExcerptsFixture, 30, 24);
    expect(picked).toHaveLength(5);

    for (const seed of [0, 1, 2, 3, 4, 5]) {
      const deck = buildLessonDeck(syntheticFiveExcerptsFixture, 30, {rounds: 2, seed});
      assertDeckInvariants(deck);

      const r1 = deck.slice(0, 4);
      const r1Keys = new Set(r1.map(e => normalizeSentenceKey(e.originalLine)));
      const r1Reading = deck.find(e => e.id === 'r1-reading')!;
      const r1Listening = deck.find(e => e.id === 'r1-listening')!;
      const r1Speaking = deck.find(e => e.id === 'r1-speaking')!;
      const r1Writing = deck.find(e => e.id === 'r1-writing')!;

      const r2Reading = deck.find(e => e.id === 'r2-reading')!;
      const r2Listening = deck.find(e => e.id === 'r2-listening')!;
      const r2Speaking = deck.find(e => e.id === 'r2-speaking')!;
      const r2Writing = deck.find(e => e.id === 'r2-writing')!;

      // r2-writing (writing-dictation) recebe obrigatoriamente trecho inédito (não usado na R1)
      expect(r1Keys.has(normalizeSentenceKey(r2Writing.originalLine))).toBe(false);

      // Para N === 5, r2-listening reutiliza EXCLUSIVAMENTE r1-reading
      expect(r2Listening.rowIndex).toBe(r1Reading.rowIndex);
      expect(r2Listening.rowIndex).not.toBe(r1Listening.rowIndex);
      expect(r2Listening.rowIndex).not.toBe(r1Speaking.rowIndex);
      expect(r2Listening.rowIndex).not.toBe(r1Writing.rowIndex);

      // r2-speaking prioriza r1-listening ou r1-writing (nunca r1-speaking)
      expect([r1Listening.rowIndex, r1Writing.rowIndex]).toContain(r2Speaking.rowIndex);

      // r2-reading prioriza r1-speaking ou r1-listening (nunca r1-reading)
      expect([r1Speaking.rowIndex, r1Listening.rowIndex]).toContain(r2Reading.rowIndex);
    }
  });

  it('respeita regras anti-spoiler progressivas para N = 6 e N = 7 trechos válidos com seeds 0..5', () => {
    const sixExcerptsFixture: LyricRow[] = [
      ...syntheticFiveExcerptsFixture,
      {start: 27.5, text: 'We can figure out a better plan', stanza: 3}
    ];
    expect(selectBestExcerpts(sixExcerptsFixture, 35, 24)).toHaveLength(6);
    for (const seed of [0, 1, 2, 3, 4, 5]) {
      const deck6 = buildLessonDeck(sixExcerptsFixture, 35, {rounds: 2, seed});
      assertDeckInvariants(deck6);
      const r1Keys6 = new Set(deck6.slice(0, 4).map(e => normalizeSentenceKey(e.originalLine)));
      // Para N = 6: r2-writing e r2-listening são ambos inéditos
      expect(r1Keys6.has(normalizeSentenceKey(deck6.find(e => e.id === 'r2-writing')!.originalLine))).toBe(false);
      expect(r1Keys6.has(normalizeSentenceKey(deck6.find(e => e.id === 'r2-listening')!.originalLine))).toBe(false);
    }

    const sevenExcerptsFixture: LyricRow[] = [
      ...sixExcerptsFixture,
      {start: 32.0, text: 'Never let the quiet shadows fade away', stanza: 4}
    ];
    expect(selectBestExcerpts(sevenExcerptsFixture, 40, 24)).toHaveLength(7);
    for (const seed of [0, 1, 2, 3, 4, 5]) {
      const deck7 = buildLessonDeck(sevenExcerptsFixture, 40, {rounds: 2, seed});
      assertDeckInvariants(deck7);
      const r1Keys7 = new Set(deck7.slice(0, 4).map(e => normalizeSentenceKey(e.originalLine)));
      // Para N = 7: r2-writing, r2-listening e r2-reading são todos inéditos
      expect(r1Keys7.has(normalizeSentenceKey(deck7.find(e => e.id === 'r2-writing')!.originalLine))).toBe(false);
      expect(r1Keys7.has(normalizeSentenceKey(deck7.find(e => e.id === 'r2-listening')!.originalLine))).toBe(false);
      expect(r1Keys7.has(normalizeSentenceKey(deck7.find(e => e.id === 'r2-reading')!.originalLine))).toBe(false);
    }
  });

  it('evita escolher verso rápido (> 3.8 pal/s) para writing-dictation quando há alternativa mais pausada', () => {
    const tempoMixedRows: LyricRow[] = [
      // Verso muito rápido: 8 palavras em 1.6s => 5.0 pal/s (> 3.8), com alta pontuação lexical
      {start: 2.0, text: "I don't wanna give up on my friends", stanza: 0},
      // Versos pausados: 6-7 palavras em 4.0s => 1.5-1.75 pal/s (<= 3.8)
      {start: 3.6, text: 'You can count on me today', stanza: 0},
      {start: 7.6, text: 'We can find a better way home', stanza: 1},
      {start: 11.6, text: 'Do you remember how we used to talk?', stanza: 1},
      {start: 15.8, text: 'I promise I will stay right here', stanza: 2},
      {start: 20.0, text: 'Maybe you can show me how to love', stanza: 2},
      {start: 24.2, text: 'Never mind I will find someone like you', stanza: 3},
      {start: 28.5, text: 'We can figure out a plan tonight', stanza: 3}
    ];

    for (const seed of [0, 1, 2, 3, 4, 5]) {
      const deck = buildLessonDeck(tempoMixedRows, 34, {rounds: 2, seed});
      assertDeckInvariants(deck);
      const dictation = deck.find(e => e.kind === 'writing-dictation')!;
      const wc = dictation.originalLine.trim().split(/\s+/).length;
      const rawDuration = Math.max(0, dictation.clip.rawEnd - dictation.clip.rawStart);
      const wordsPerSec = wc / Math.max(rawDuration, 0.8);
      expect(wordsPerSec).toBeLessThanOrEqual(3.8);
      expect(dictation.rowIndex).not.toBe(0);
    }
  });

  it('fixture sintético rico em contrações e apóstrofos iniciais nunca produz \x27_____ e diversifica alvos', () => {
    for (const seed of [0, 1, 2, 3, 4, 5]) {
      const deck = buildLessonDeck(syntheticContractionsFixture, 40, {rounds: 2, seed});
      assertDeckInvariants(deck);

      // Zero repetição entre os 8 exercícios
      expect(new Set(deck.map(e => e.rowIndex)).size).toBe(8);
    }
  });

  it('previne cola visual em listening-match priorizando Tiers 1 → 2 → 3 e filtrando interjeições/typos', () => {
    // Tier 1: música com linhas inéditas (fora do deck) de tamanho próximo (|Δ| <= 2)
    const richSong: LyricRow[] = [
      ...countOnMeFixture,
      {start: 49.0, text: 'We will stand together through the dark', stanza: 5},
      {start: 54.0, text: 'Never leave a good friend all alone', stanza: 5},
      {start: 59.0, text: 'Oh yeah na-na-na la-la', stanza: 5},
      {start: 63.0, text: 'Youu andd me forever in the night', stanza: 5}
    ];
    for (const seed of [0, 1, 2, 3, 4, 5]) {
      const deck = buildLessonDeck(richSong, 70, {rounds: 2, seed});
      const deckKeys = new Set(deck.map(e => normalizeSentenceKey(e.originalLine)));
      const match = deck.find(e => e.id === 'r2-listening')!;
      const distractors = match.options!.filter(opt => opt !== match.answer);
      expect(distractors).toHaveLength(2);
      const targetWc = match.answer.trim().split(/\s+/).length;
      for (const dist of distractors) {
        // Tier 1: fora do deck inteiro, sem interjeição pura/typo e extensão próxima
        expect(deckKeys.has(normalizeSentenceKey(dist))).toBe(false);
        expect(dist).not.toContain('na-na-na');
        expect(dist).not.toContain('Youu');
        expect(Math.abs(dist.trim().split(/\s+/).length - targetWc)).toBeLessThanOrEqual(2);
      }
    }

    // Tier 2: quando as únicas linhas inéditas têm |Δ| > 2, ainda prefere inéditas a vazar linhas do deck
    const tier2PoolSong: LyricRow[] = [
      {start: 2.0, text: 'We will stay home tonight', stanza: 0},
      {start: 6.0, text: 'You can call me back', stanza: 0},
      {start: 10.0, text: 'They will wait right here', stanza: 1},
      {start: 14.0, text: 'I can feel fine today', stanza: 1},
      {start: 18.0, text: 'She will walk slow now', stanza: 2},
      {start: 22.0, text: 'He can run fast today', stanza: 2},
      {start: 26.0, text: 'We will sing loud tonight', stanza: 3},
      {start: 30.0, text: 'You can look calm today', stanza: 3},
      // Únicas 2 linhas inéditas fora do deck: 13 palavras (|Δ| = 8 > 2)
      {start: 34.0, text: 'Whenever the cold winter rain falls down we remember every single quiet promise', stanza: 4},
      {start: 39.0, text: 'Nobody really knows how much precious time we still have left together tonight', stanza: 4}
    ];
    for (const seed of [0, 1, 2, 3, 4, 5]) {
      const tier2Deck = buildLessonDeck(tier2PoolSong, 45, {rounds: 2, seed});
      const tier2DeckKeys = new Set(tier2Deck.map(e => normalizeSentenceKey(e.originalLine)));
      const tier2Match = tier2Deck.find(e => e.id === 'r2-listening')!;
      const tier2Dists = tier2Match.options!.filter(o => o !== tier2Match.answer);
      expect(tier2Dists).toHaveLength(2);
      for (const dist of tier2Dists) {
        expect(tier2DeckKeys.has(normalizeSentenceKey(dist))).toBe(false);
        expect(dist.trim().split(/\s+/).length).toBeGreaterThanOrEqual(13);
      }
    }

    // Tier 3 (música curta com exatamente 5 trechos válidos): prefere não reveladas/com lacuna antes de reveladas por inteiro
    for (const seed of [0, 1, 2, 3, 4, 5]) {
      const shortDeck = buildLessonDeck(syntheticFiveExcerptsFixture, 30, {rounds: 2, seed});
      const shortMatch = shortDeck.find(e => e.id === 'r2-listening')!;
      const r1ReadingLine = shortDeck.find(e => e.id === 'r1-reading')!.originalLine;
      const r1SpeakingLine = shortDeck.find(e => e.id === 'r1-speaking')!.originalLine;
      const shortDistractors = shortMatch.options!.filter(o => o !== shortMatch.answer);
      expect(shortDistractors).toHaveLength(2);
      // Como há r2-writing (3a) + r1-listening/r1-writing (3b), nenhum distrator precisa vazar 3c (revelada por inteiro)
      const fullRevealedCount = shortDistractors.filter(d => d === r1ReadingLine || d === r1SpeakingLine).length;
      expect(fullRevealedCount).toBe(0);
    }

    // Tier 3 com pool mínimo (3 linhas impossíveis de cloze -> r1-listening cai em listening-match e evita r1-reading já revelada quando há alternativa)
    const tinyPoolSong: LyricRow[] = [
      {start: 2.0, text: 'I gonna wanna you', stanza: 0},
      {start: 6.0, text: 'We gonna wanna me', stanza: 0},
      {start: 10.0, text: 'You gonna wanna us', stanza: 1}
    ];
    const tinyDeck = buildLessonDeck(tinyPoolSong, 16, {rounds: 1, seed: 0});
    expect(tinyDeck).toHaveLength(4);
    const tinyMatch = tinyDeck.find(e => e.id === 'r1-listening')!;
    expect(tinyMatch.kind).toBe('listening-match');
    expect(tinyMatch.options).toHaveLength(3);
    expect(new Set(tinyMatch.options).size).toBe(3);

    // Cabeçalho de metadados "Title - Artist" na linha 0 nunca entra como distrator em listening-match
    const withMetadataHeader: LyricRow[] = [
      {start: 0.5, text: 'Count on Me - Bruno Mars', stanza: 0},
      ...tier2PoolSong
    ];
    for (const seed of [0, 1, 2]) {
      const metaDeck = buildLessonDeck(withMetadataHeader, 45, {rounds: 2, seed});
      const metaMatch = metaDeck.find(e => e.id === 'r2-listening')!;
      expect(metaMatch.options).not.toContain('Count on Me - Bruno Mars');
    }
  });

  it('evaluateSpokenText normaliza numerais 0–20, contrações/elisões e onomatopeias, mas preserva rigorosamente polaridade', () => {
    // Positivos: numerais 0–20
    expect(evaluateSpokenText('You can count on me like 1 2 3', 'You can count on me like one two three')).toMatchObject({
      passed: true,
      accuracy: 100
    });
    expect(evaluateSpokenText('zero to twenty steps', '0 to 20 steps')).toMatchObject({
      passed: true,
      accuracy: 100
    });
    expect(evaluateSpokenText('10 11 15 19', 'ten eleven fifteen nineteen')).toMatchObject({
      passed: true,
      accuracy: 100
    });

    // Positivos: contrações expandidas e elisões
    const positivePairs: Array<[string, string]> = [
      ['I will be there tonight', "I'll be there tonight"],
      ['You have been waiting here', "You've been waiting here"],
      ['He has been gone for days', "He's been gone for days"],
      ['He is cold on the surface', "He's cold on the surface"],
      ['The clock has run out and time is up', "The clock's run out and time's up"],
      ['I had been losing sleep', "I'd been losing sleep"],
      ['I would stay here with you', "I'd stay here with you"],
      ['Let us find a better way', "Let's find a better way"],
      ['She is not ready yet', "She isn't ready yet"],
      ['I could not sleep at all', "I couldn't sleep at all"],
      ['I would not leave you behind', "I wouldn't leave you behind"],
      ['I am trying to get out of here', "I'm tryna get outta here"],
      ['It is kind of cold and sort of dark', "It's kinda cold and sorta dark"],
      ['Tossing and turning all night long', "Tossin' and turnin' all night long"]
    ];
    for (const [spoken, target] of positivePairs) {
      expect(evaluateSpokenText(spoken, target)).toMatchObject({passed: true, accuracy: 100});
      expect(evaluateSpokenText(target, spoken)).toMatchObject({passed: true, accuracy: 100});
    }

    // Positivos: onomatopeias não lexicais ignoradas na fala (com fallback se linha for só onomatopeia)
    expect(evaluateSpokenText("I'm blinded by the lights", "Ooh, I'm blinded by the lights")).toMatchObject({
      passed: true,
      accuracy: 100
    });
    expect(evaluateSpokenText('Snap back to reality', 'Snap back to reality, bloah!')).toMatchObject({
      passed: true,
      accuracy: 100
    });
    expect(evaluateSpokenText('ooh ooh', 'Ooh ooh')).toMatchObject({passed: true, accuracy: 100});
    expect(evaluateSpokenText('Ooh-ooh-ooh', 'Ooh-ooh-ooh')).toEqual({
      passed: true,
      accuracy: 100,
      matchedWords: 3,
      totalWords: 3
    });
    expect(evaluateSpokenText('', 'Ooh-ooh-ooh')).toEqual({
      passed: false,
      accuracy: 0,
      matchedWords: 0,
      totalWords: 3
    });
    expect(evaluateSpokenText('Ooh-ooh-ooh', '...')).toEqual({
      passed: false,
      accuracy: 0,
      matchedWords: 0,
      totalWords: 0
    });
    expect(evaluateSpokenText('ooh ooh', 'Snap back to reality')).toMatchObject({passed: false, accuracy: 0});

    // Negativos: polaridade/negação SEMPRE preservada (inclusive em frases longas!)
    const polarityPairs: Array<[string, string]> = [
      ['You can count on me like one two three', "You can't count on me like one two three"],
      ['I will never give up on my friends', "I won't never give up on my friends"],
      ['I will stay with you tonight', "I won't stay with you tonight"],
      ['I do know how you feel right now', "I don't know how you feel right now"],
      ['I did remember what you told me', "I didn't remember what you told me"],
      ['He is ready to go home tonight', "He isn't ready to go home tonight"],
      ['I have seen the lights tonight', "I haven't seen the lights tonight"],
      ['She was waiting in the rain', "She wasn't waiting in the rain"],
      ['I could sleep until the morning', "I couldn't sleep until the morning"],
      ['I would leave you all alone', "I wouldn't leave you all alone"]
    ];
    for (const [aff, neg] of polarityPairs) {
      expect(evaluateSpokenText(aff, neg).passed).toBe(false);
      expect(evaluateSpokenText(neg, aff).passed).toBe(false);
    }

    // Negativos: homógrafos sem apóstrofo não colapsam no ASR
    expect(evaluateSpokenText('were here', "we're here").passed).toBe(false);
    expect(evaluateSpokenText('well go home', "we'll go home").passed).toBe(false);
    expect(evaluateSpokenText('ill stay', "i'll stay").passed).toBe(false);
    expect(evaluateSpokenText('its cold', "it's cold").passed).toBe(false);
  });

  it('preserva contrações ambíguas em evaluateDictation e evaluateWordOrder (it\x27s≠its, we\x27re≠were, we\x27ll≠well, i\x27ll≠ill)', () => {
    const ambiguousPairs: Array<[string, string]> = [
      ['Its cold now', "It's cold now"],
      ['Were here now', "We're here now"],
      ['Well go home', "We'll go home"],
      ['Ill be there', "I'll be there"],
      ['Hell find you', "He'll find you"],
      ['Shell stay here', "She'll stay here"],
      ['His right here', "He's right here"],
      ['Id stay home', "I'd stay home"]
    ];
    for (const [wrong, target] of ambiguousPairs) {
      expect(evaluateWordOrder(wrong, target).passed).toBe(false);
      expect(evaluateDictation(wrong, target).passed).toBe(false);
      expect(evaluateWordOrder(target, target).passed).toBe(true);
      expect(evaluateDictation(target, target).passed).toBe(true);
    }
  });

  it('penaliza typos (andd/youu/thee), finais truncados com contração (when it\x27s) e classifica containsExplicit independente de CEFR', () => {
    const rows: LyricRow[] = [
      {start: 2, text: 'I will always stay with you tonight', stanza: 0},
      {start: 6, text: 'Youu andd me can stay here tonight', stanza: 0},
      {start: 10, text: 'I call out to thee right now', stanza: 0},
      {start: 14, text: "I can't see clearly when it's", stanza: 1},
      {start: 18, text: "You think I will leave but I don't", stanza: 1},
      {start: 22, text: 'We can figure out this fucking problem now', stanza: 2},
      {start: 26, text: 'We can figure out this classic problem now', stanza: 2},
      {start: 30, text: 'Add an egg and turn it off with jazz', stanza: 2}
    ];

    const cleanEval = evaluateExcerptLine(rows[0], 0, rows, 40);
    const typoEval = evaluateExcerptLine(rows[1], 1, rows, 40);
    const theeEval = evaluateExcerptLine(rows[2], 2, rows, 40);
    const truncContractionEval = evaluateExcerptLine(rows[3], 3, rows, 40);
    const ellipticalNegEval = evaluateExcerptLine(rows[4], 4, rows, 40);
    const explicitEval = evaluateExcerptLine(rows[5], 5, rows, 40);
    const classicEval = evaluateExcerptLine(rows[6], 6, rows, 40);
    const whitelistEval = evaluateExcerptLine(rows[7], 7, rows, 40);

    // Typos penalizados fortemente (-65) sem alterar row.text
    expect(rows[1].text).toBe('Youu andd me can stay here tonight');
    expect(typoEval.breakdown.some(b => b.label.includes('typo') && b.delta === -65)).toBe(true);
    expect(typoEval.score).toBeLessThan(cleanEval.score - 50);

    // "thee" sem contexto arcaico (thou/thy/thine/unto) penalizado como typo; com "thou" na música, permitido
    expect(theeEval.breakdown.some(b => b.label.includes('typo') && b.delta === -65)).toBe(true);
    const archaicSong: LyricRow[] = [
      {start: 2, text: 'I call out to thee right now', stanza: 0},
      {start: 6, text: 'Where art thou in the night', stanza: 0}
    ];
    expect(evaluateExcerptLine(archaicSong[0], 0, archaicSong, 20).breakdown.some(b => b.label.includes('typo'))).toBe(false);

    // Whitelist (add, egg, off, jazz) nunca cai em falso positivo de typo
    expect(whitelistEval.breakdown.some(b => b.label.includes('typo'))).toBe(false);

    // Final truncado com contração catafórica ("when it's", "Wait until we're") penalizado; negativa elíptica ("I don't") preservada
    expect(truncContractionEval.breakdown.some(b => b.label.includes('final truncado') && b.delta === -36)).toBe(true);
    const wereTruncEval = evaluateExcerptLine({start: 14, text: "Wait until we're", stanza: 1}, 0, rows, 40);
    expect(wereTruncEval.breakdown.some(b => b.label.includes('final truncado') && b.delta === -36)).toBe(true);
    expect(ellipticalNegEval.breakdown.some(b => b.label.includes('final truncado'))).toBe(false);

    // Linguagem explícita sinalizada em containsExplicit com penalização leve (-20), sem falso positivo em "classic"
    expect(explicitEval.containsExplicit).toBe(true);
    expect(explicitEval.breakdown.some(b => b.label.includes('explícita') && b.delta === -20)).toBe(true);
    expect(classicEval.containsExplicit).toBe(false);
    expect(classicEval.score).toBeGreaterThan(explicitEval.score);

    const selected = selectBestExcerpts(rows, 40, 8);
    const explicitSelected = selected.find(s => s.rowIndex === 5);
    const cleanSelected = selected.find(s => s.rowIndex === 6);
    expect(cleanSelected?.containsExplicit).toBe(false);
    if (explicitSelected) expect(explicitSelected.containsExplicit).toBe(true);
  });

  it('aplica fallback pedagógico limpo (reading-cloze → reading-order, listening-cloze → listening-match) sem gerar options: []', () => {
    const semiModalOnlySong: LyricRow[] = [
      {start: 2, text: 'I gonna wanna you', stanza: 0},
      {start: 6, text: 'We gonna wanna me', stanza: 0},
      {start: 10, text: 'You gonna wanna us', stanza: 1},
      {start: 14, text: 'They gonna wanna him', stanza: 1},
      {start: 18, text: 'He gonna wanna her', stanza: 2}
    ];
    const deck = buildLessonDeck(semiModalOnlySong, 24, {rounds: 2, seed: 0});
    expect(deck).toHaveLength(8);
    for (const ex of deck) {
      if (ex.kind === 'reading-cloze' || ex.kind === 'listening-cloze') {
        expect(ex.options!.length).toBeGreaterThanOrEqual(3);
      }
      if (ex.options) {
        expect(ex.options.length).toBeGreaterThan(0);
      }
      expect(ex.answer.length).toBeGreaterThan(0);
    }
    const r1Listening = deck.find(e => e.id === 'r1-listening')!;
    expect(r1Listening.kind).toBe('listening-match');
    expect(r1Listening.options).toHaveLength(3);

    const r1Writing = deck.find(e => e.id === 'r1-writing')!;
    expect(r1Writing.kind).toBe('writing-dictation');
    expect(r1Writing.options).toBeUndefined();

    const r2Reading = deck.find(e => e.id === 'r2-reading')!;
    expect(r2Reading.kind).toBe('reading-order');
    expect(r2Reading.tokens!.length).toBeGreaterThanOrEqual(3);
    expect(r2Reading.options).toBeUndefined();
  });
});
