import {describe, it, expect} from 'vitest';
import {AUDIO_CLIP_PADDING_SEC, computeClipWindow} from './lrc.js';
import {evaluateExcerptLine, scoreExcerptLine, selectBestExcerpts} from './excerptSelector.js';
import {
  buildLessonDeck,
  evaluateDictation,
  evaluateSpokenText,
  evaluateWordOrder,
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
});
