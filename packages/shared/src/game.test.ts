import {describe, it, expect} from 'vitest';
import {
  levelFromXp,
  defaultProfile,
  recordXp,
  recordTrackScore,
  createSession,
  applyAnswer,
  restoreLives,
  computeGrade,
  buildClozeChallenge,
  checkTypedAnswer,
  evaluateTypedFill,
  classifyWordBucket,
  isSyntacticallyCompatible,
  normalizeBilingualExample,
  loadProfile,
  saveProfile,
  isStageUnlocked,
  recordTrailStage,
  starsFromRank
} from './game.js';

describe('Gamification engine', () => {
  it('calcula nível, XP e ofensiva diária (streak) corretamente', () => {
    expect(levelFromXp(0)).toEqual({level: 1, xp: 0, current: 0, needed: 100, pct: 0});
    expect(levelFromXp(245)).toEqual({level: 3, xp: 245, current: 45, needed: 100, pct: 45});

    const day1 = new Date(2026, 10, 25);
    const day2 = new Date(2026, 10, 26);
    const day5 = new Date(2026, 10, 29);

    let p = defaultProfile();
    p = recordXp(p, 30, day1);
    expect(p.streak).toBe(1);
    expect(p.xp).toBe(30);

    p = recordXp(p, 20, day1);
    expect(p.streak).toBe(1);
    expect(p.xp).toBe(50);

    p = recordXp(p, 40, day2);
    expect(p.streak).toBe(2);
    expect(p.xp).toBe(90);

    p = recordXp(p, 15, day5);
    expect(p.streak).toBe(1);
    expect(p.xp).toBe(105);

    const store = new Map<string, string>();
    const mockStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => { store.set(k, v); }
    };
    p = recordTrackScore(p, 'track-1', {rank: 'A', accuracy: 90, completed: 4, total: 4});
    saveProfile(p, mockStorage);
    const loaded = loadProfile(mockStorage);
    expect(loaded.xp).toBe(105);
    expect(loaded.tracks['track-1'].rank).toBe('A');
  });

  it('gerencia vidas, combo, modo treino e nota final (S/A/B/C)', () => {
    const s = createSession(2);
    const r1 = applyAnswer(s, true, {baseXp: 20, stanzaId: 0, kind: 'cloze'});
    expect(r1.gained).toBe(20);
    expect(r1.combo).toBe(1);

    const r2 = applyAnswer(s, true, {baseXp: 20, stanzaId: 1, kind: 'cloze'});
    expect(r2.gained).toBe(25);
    expect(r2.combo).toBe(2);
    expect(computeGrade(s).rank).toBe('S');
    expect(computeGrade(s).completion).toBe(100);

    expect(applyAnswer(s, false).outOfLives).toBe(false);
    expect(applyAnswer(s, false).outOfLives).toBe(false);
    const r5 = applyAnswer(s, false);
    expect(r5.lives).toBe(0);
    expect(r5.outOfLives).toBe(true);

    restoreLives(s, {practiceMode: true});
    expect(applyAnswer(s, false).outOfLives).toBe(false);
    expect(applyAnswer(s, true, {baseXp: 20}).gained).toBe(10);

    restoreLives(s, {practiceMode: false});
    expect(s.lives).toBe(3);
    expect(s.practiceMode).toBe(false);
  });

  it('gera desafio Complete o verso com 4 opções únicas e aceita digitação normalizada', () => {
    const rows = [
      {start: 1, text: "I don't wanna waste another midnight", stanza: 0},
      {start: 5, text: 'Waiting for the morning sunlight', stanza: 0},
      {start: 10, text: 'Running through the quiet shadows', stanza: 1}
    ];
    const ch = buildClozeChallenge(rows.slice(0, 2), rows, 0);
    expect(ch).not.toBeNull();
    expect(ch!.maskedLine).toContain('_____');
    expect(ch!.options).toHaveLength(4);
    expect(new Set(ch!.options).size).toBe(4);
    expect(ch!.options).toContain(ch!.answer);
    expect(checkTypedAnswer('  ' + ch!.answer.toUpperCase() + '! ', ch!.answer)).toBe(true);
    expect(checkTypedAnswer('don\u2019t', "don't")).toBe(true);
    expect(checkTypedAnswer('wrongword', ch!.answer)).toBe(false);
  });

  it('controla desbloqueio progressivo e estrelas da Trilha de Desafios', () => {
    const stages = [
      {id: 's1', order: 1, title: 'Song 1', artist: 'A', focus: 'F1', levelLabel: 'A2', minAccuracy: 70, searchQuery: 'q1'},
      {id: 's2', order: 2, title: 'Song 2', artist: 'B', focus: 'F2', levelLabel: 'B1', minAccuracy: 70, searchQuery: 'q2'}
    ];
    let p = defaultProfile();
    expect(isStageUnlocked(stages, 0, p.trailProgress)).toBe(true);
    expect(isStageUnlocked(stages, 1, p.trailProgress)).toBe(false);

    // 60% não desbloqueia a fase 2
    p = recordTrailStage(p, 's1', {rank: 'C', accuracy: 60, completed: 8, total: 8});
    expect(isStageUnlocked(stages, 1, p.trailProgress)).toBe(false);
    expect(starsFromRank('C')).toBe(1);

    // 88% (Rank A) desbloqueia a fase 2 com 3 estrelas
    p = recordTrailStage(p, 's1', {rank: 'A', accuracy: 88, completed: 8, total: 8});
    expect(isStageUnlocked(stages, 1, p.trailProgress)).toBe(true);
    expect(p.trailProgress.s1.stars).toBe(3);
  });

  it('não grava Rank S/estrelas nem desbloqueia fase da trilha antes de concluir todos os exercícios', () => {
    const stages = [
      {id: 's1', order: 1, title: 'Song 1', artist: 'A', focus: 'F1', levelLabel: 'A2', minAccuracy: 70, searchQuery: 'q1'},
      {id: 's2', order: 2, title: 'Song 2', artist: 'B', focus: 'F2', levelLabel: 'B1', minAccuracy: 70, searchQuery: 'q2'}
    ];
    let p = defaultProfile();

    // Lição incompleta (1 de 8 com 100% / Rank S) não deve gravar nota nem desbloquear fase 2
    p = recordTrailStage(p, 's1', {rank: 'S', accuracy: 100, completed: 1, total: 8});
    expect(p.trailProgress.s1).toBeUndefined();
    expect(isStageUnlocked(stages, 1, p.trailProgress)).toBe(false);

    p = recordTrackScore(p, 'track-1', {rank: 'S', accuracy: 100, completed: 1, total: 8});
    expect(p.tracks['track-1']).toBeUndefined();

    // Total inválido (<= 0) também não deve gravar conclusão
    p = recordTrailStage(p, 's1', {rank: 'S', accuracy: 100, completed: 0, total: 0});
    expect(p.trailProgress.s1).toBeUndefined();
    p = recordTrackScore(p, 'track-1', {rank: 'S', accuracy: 100, completed: 0, total: 0});
    expect(p.tracks['track-1']).toBeUndefined();

    // Ao concluir com Rank B (75%), grava definitivamente; nova tentativa incompleta (1/8, 100%) não sobrescreve
    p = recordTrackScore(p, 'track-1', {rank: 'B', accuracy: 75, completed: 8, total: 8});
    p = recordTrailStage(p, 's1', {rank: 'B', accuracy: 75, completed: 8, total: 8});
    expect(p.tracks['track-1'].rank).toBe('B');
    expect(p.tracks['track-1'].accuracy).toBe(75);
    expect(p.trailProgress.s1.stars).toBe(2);
    expect(isStageUnlocked(stages, 1, p.trailProgress)).toBe(true);

    p = recordTrackScore(p, 'track-1', {rank: 'S', accuracy: 100, completed: 1, total: 8});
    p = recordTrailStage(p, 's1', {rank: 'S', accuracy: 100, completed: 1, total: 8});
    expect(p.tracks['track-1'].rank).toBe('B');
    expect(p.tracks['track-1'].accuracy).toBe(75);
    expect(p.trailProgress.s1.rank).toBe('B');
    expect(p.trailProgress.s1.stars).toBe(2);
  });

  it('conclui lição completa mesmo com 1 erro (7/8 = 88% Rank A) e desbloqueia a próxima fase', () => {
    const stages = [
      {id: 's1', order: 1, title: 'Song 1', artist: 'A', focus: 'F1', levelLabel: 'A2', minAccuracy: 70, searchQuery: 'q1'},
      {id: 's2', order: 2, title: 'Song 2', artist: 'B', focus: 'F2', levelLabel: 'B1', minAccuracy: 70, searchQuery: 'q2'}
    ];
    let p = defaultProfile();
    const s = createSession(8);

    // 1ª resposta certa (1/8): não grava nem desbloqueia
    applyAnswer(s, true, {baseXp: 20, stanzaId: 0, kind: 'cloze'});
    const earlyGrade = computeGrade(s);
    expect(earlyGrade.completed).toBe(1);
    p = recordTrackScore(p, 'track-1', earlyGrade);
    p = recordTrailStage(p, 's1', earlyGrade);
    expect(p.tracks['track-1']).toBeUndefined();
    expect(isStageUnlocked(stages, 1, p.trailProgress)).toBe(false);

    // 1 erro + 6 acertos nos demais exercícios (8/8 respondidos, 88% Rank A)
    applyAnswer(s, false, {baseXp: 20, stanzaId: 1, kind: 'cloze'});
    for (let i = 2; i < 8; i++) {
      applyAnswer(s, true, {baseXp: 20, stanzaId: i, kind: 'cloze'});
    }
    const finalGrade = computeGrade(s);
    expect(finalGrade.completed).toBe(8);
    expect(finalGrade.total).toBe(8);
    expect(finalGrade.accuracy).toBe(88);
    expect(finalGrade.rank).toBe('A');

    p = recordTrackScore(p, 'track-1', finalGrade);
    p = recordTrailStage(p, 's1', finalGrade);
    expect(p.tracks['track-1'].rank).toBe('A');
    expect(p.tracks['track-1'].accuracy).toBe(88);
    expect(p.trailProgress.s1.rank).toBe('A');
    expect(p.trailProgress.s1.stars).toBe(3);
    expect(isStageUnlocked(stages, 1, p.trailProgress)).toBe(true);
  });

  it('normaliza exemplos bilíngues em formato objeto {en, pt} e strings legadas com travessão ou hífen', () => {
    expect(normalizeBilingualExample({en: '  Come along. ', pt: ' Venha junto. '})).toEqual({
      en: 'Come along.',
      pt: 'Venha junto.'
    });
    expect(normalizeBilingualExample('Come along. — Venha junto.')).toEqual({
      en: 'Come along.',
      pt: 'Venha junto.'
    });
    expect(normalizeBilingualExample('Check-in starts now – O check-in começa agora')).toEqual({
      en: 'Check-in starts now',
      pt: 'O check-in começa agora'
    });
    expect(normalizeBilingualExample('Part-time work - Trabalho de meio período')).toEqual({
      en: 'Part-time work',
      pt: 'Trabalho de meio período'
    });
    expect(normalizeBilingualExample('Just an English phrase')).toEqual({
      en: 'Just an English phrase',
      pt: ''
    });
    expect(normalizeBilingualExample('')).toEqual({en: '', pt: ''});
    expect(normalizeBilingualExample({en: 123 as unknown as string, pt: null as unknown as string})).toEqual({
      en: '',
      pt: ''
    });
  });

  it('carrega perfil legado localStorage (lyricflow.profile.v1) sem campos novos e lida com JSON corrompido', () => {
    const store = new Map<string, string>();
    const mockStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => { store.set(k, v); }
    };

    // Perfil legado v1 anterior à Trilha (sem trailProgress)
    store.set(
      'lyricflow.profile.v1',
      JSON.stringify({
        xp: 185.9,
        streak: 4,
        tracks: {
          'legacy-track': {rank: 'B', accuracy: 78, completed: 4, total: 4}
        }
      })
    );
    let legacyLoaded = loadProfile(mockStorage);
    expect(legacyLoaded).toEqual({
      xp: 185,
      streak: 4,
      lastStudyDate: '',
      tracks: {
        'legacy-track': {rank: 'B', accuracy: 78, completed: 4, total: 4}
      },
      trailProgress: {}
    });

    // Perfil legado pode evoluir normalmente com recordTrailStage e recordXp
    legacyLoaded = recordTrailStage(legacyLoaded, 'core-1', {rank: 'A', accuracy: 90, completed: 8, total: 8, verifiedAttempts: 6});
    legacyLoaded = recordXp(legacyLoaded, 25, new Date(2026, 10, 27));
    expect(legacyLoaded.xp).toBe(210);
    expect(legacyLoaded.trailProgress['core-1'].rank).toBe('A');
    expect(legacyLoaded.trailProgress['core-1'].stars).toBe(3);

    // Valores negativos/inválidos e JSON corrompido caem em defaults seguros
    store.set('lyricflow.profile.v1', JSON.stringify({xp: -50, streak: 'abc', lastStudyDate: 42}));
    expect(loadProfile(mockStorage)).toEqual(defaultProfile());

    store.set('lyricflow.profile.v1', '{invalid-json');
    expect(loadProfile(mockStorage)).toEqual(defaultProfile());
  });

  it('separa exercícios autodeclarados (self-reported) de avaliados (verified), limita Rank S e impede desbloqueio sem verificados', () => {
    const stages = [
      {id: 's1', order: 1, title: 'Song 1', artist: 'A', focus: 'F1', levelLabel: 'A2', minAccuracy: 70, searchQuery: 'q1'},
      {id: 's2', order: 2, title: 'Song 2', artist: 'B', focus: 'F2', levelLabel: 'B1', minAccuracy: 70, searchQuery: 'q2'}
    ];

    // Cenário 1: 0 verificados + 8 autodeclarados -> accuracy 0%, Rank C, +5 XP fixos (40 XP), sem combo/vidas alteradas, bloqueado
    const sOnlySelf = createSession(8);
    for (let i = 0; i < 8; i++) {
      const res = applyAnswer(sOnlySelf, true, {stanzaId: i, verification: 'self-reported', baseXp: 30});
      expect(res).toEqual({gained: 5, combo: 0, lives: 3, outOfLives: false});
    }
    const gradeOnlySelf = computeGrade(sOnlySelf);
    expect(gradeOnlySelf.xp).toBe(40);
    expect(gradeOnlySelf.verifiedAttempts).toBe(0);
    expect(gradeOnlySelf.verifiedCorrect).toBe(0);
    expect(gradeOnlySelf.verifiedWrong).toBe(0);
    expect(gradeOnlySelf.selfReportedCount).toBe(8);
    expect(gradeOnlySelf.accuracy).toBe(0);
    expect(gradeOnlySelf.rank).toBe('C');
    expect(gradeOnlySelf.completed).toBe(8);
    expect(gradeOnlySelf.total).toBe(8);

    let p = defaultProfile();
    p = recordTrailStage(p, 's1', gradeOnlySelf);
    expect(p.trailProgress.s1).toBeUndefined();
    expect(isStageUnlocked(stages, 1, p.trailProgress)).toBe(false);

    // Mesmo se accuracy=100 fosse injetado erroneamente com verifiedAttempts=0, não desbloqueia
    p = recordTrailStage(p, 's1', {rank: 'S', accuracy: 100, completed: 8, total: 8, verifiedAttempts: 0});
    expect(p.trailProgress.s1).toBeUndefined();
    expect(isStageUnlocked(stages, 1, p.trailProgress)).toBe(false);

    // Cenário 2: 4/6 verificados + 2 autodeclarados -> 67% accuracy, Rank C, bloqueado (minAccuracy 70)
    const sFourOfSix = createSession(8);
    for (let i = 0; i < 4; i++) {
      applyAnswer(sFourOfSix, true, {stanzaId: i, baseXp: 20, verification: 'verified'});
    }
    for (let i = 4; i < 6; i++) {
      applyAnswer(sFourOfSix, false, {stanzaId: i, baseXp: 20, verification: 'verified'});
    }
    for (let i = 6; i < 8; i++) {
      applyAnswer(sFourOfSix, true, {stanzaId: i, verification: 'self-reported'});
    }
    const gradeFourOfSix = computeGrade(sFourOfSix);
    expect(gradeFourOfSix.verifiedAttempts).toBe(6);
    expect(gradeFourOfSix.verifiedCorrect).toBe(4);
    expect(gradeFourOfSix.verifiedWrong).toBe(2);
    expect(gradeFourOfSix.selfReportedCount).toBe(2);
    expect(gradeFourOfSix.accuracy).toBe(67);
    expect(gradeFourOfSix.rank).toBe('C');
    let pFourOfSix = recordTrailStage(defaultProfile(), 's1', gradeFourOfSix);
    expect(pFourOfSix.trailProgress.s1.accuracy).toBe(67);
    expect(isStageUnlocked(stages, 1, pFourOfSix.trailProgress)).toBe(false);

    // Cenário 3: 5/6 verificados + 2 autodeclarados -> 83% accuracy, Rank B, desbloqueado
    const sFiveOfSix = createSession(8);
    for (let i = 0; i < 5; i++) {
      applyAnswer(sFiveOfSix, true, {stanzaId: i, baseXp: 20, verification: 'verified'});
    }
    applyAnswer(sFiveOfSix, false, {stanzaId: 5, baseXp: 20, verification: 'verified'});
    for (let i = 6; i < 8; i++) {
      applyAnswer(sFiveOfSix, true, {stanzaId: i, verification: 'self-reported'});
    }
    const gradeFiveOfSix = computeGrade(sFiveOfSix);
    expect(gradeFiveOfSix.verifiedAttempts).toBe(6);
    expect(gradeFiveOfSix.verifiedCorrect).toBe(5);
    expect(gradeFiveOfSix.verifiedWrong).toBe(1);
    expect(gradeFiveOfSix.selfReportedCount).toBe(2);
    expect(gradeFiveOfSix.accuracy).toBe(83);
    expect(gradeFiveOfSix.rank).toBe('B');
    const pFiveOfSix = recordTrailStage(defaultProfile(), 's1', gradeFiveOfSix);
    expect(pFiveOfSix.trailProgress.s1.accuracy).toBe(83);
    expect(pFiveOfSix.trailProgress.s1.rank).toBe('B');
    expect(isStageUnlocked(stages, 1, pFiveOfSix.trailProgress)).toBe(true);

    // Cenário 4: 6/6 verificados certos + 2 autodeclarados -> 100% accuracy verificada, teto Rank A (não S) e desbloqueado
    const sMixed = createSession(8);
    for (let i = 0; i < 6; i++) {
      applyAnswer(sMixed, true, {stanzaId: i, baseXp: 20, verification: 'verified'});
    }
    const prevCombo = sMixed.combo;
    const prevBestCombo = sMixed.bestCombo;
    const selfRes1 = applyAnswer(sMixed, false, {stanzaId: 6, verification: 'self-reported'});
    const selfRes2 = applyAnswer(sMixed, true, {stanzaId: 7, verification: 'self-reported'});
    expect(selfRes1).toEqual({gained: 5, combo: prevCombo, lives: 3, outOfLives: false});
    expect(selfRes2).toEqual({gained: 5, combo: prevCombo, lives: 3, outOfLives: false});
    expect(sMixed.bestCombo).toBe(prevBestCombo);

    const mixedGrade = computeGrade(sMixed);
    expect(mixedGrade.verifiedAttempts).toBe(6);
    expect(mixedGrade.verifiedCorrect).toBe(6);
    expect(mixedGrade.verifiedWrong).toBe(0);
    expect(mixedGrade.selfReportedCount).toBe(2);
    expect(mixedGrade.accuracy).toBe(100);
    expect(mixedGrade.rank).toBe('A'); // Teto A quando há autodeclarado!
    expect(mixedGrade.completed).toBe(8);
    const pMixed = recordTrailStage(defaultProfile(), 's1', mixedGrade);
    expect(pMixed.trailProgress.s1.rank).toBe('A');
    expect(isStageUnlocked(stages, 1, pMixed.trailProgress)).toBe(true);

    // Cenário 5: registerDone também funciona com self-reported
    applyAnswer(sMixed, true, {stanzaId: 0, kind: 'register', verification: 'self-reported'});
    expect(sMixed.registerDone.has(0)).toBe(true);
    expect(sMixed.selfReported).toBe(3);

    // Cenário 6: modo treino ainda concede +5 XP fixos para self-reported
    restoreLives(sMixed, {practiceMode: true});
    expect(applyAnswer(sMixed, true, {verification: 'self-reported'}).gained).toBe(5);
  });

  it('classifica sub-buckets sintáticos e morfológicos respeitando exceções anti-falso-positivo', () => {
    // Anti-falso-positivo -ed
    for (const w of ['bed', 'red', 'need', 'seed', 'feed', 'hundred']) {
      expect(classifyWordBucket(w)).not.toBe('ed');
    }
    expect(classifyWordBucket('called')).toBe('ed');
    expect(classifyWordBucket('walked')).toBe('ed');

    // Anti-falso-positivo -ing
    for (const w of ['thing', 'nothing', 'something', 'everything', 'morning', 'evening', 'king', 'ring', 'sing', 'bring', 'wing', 'spring', 'string']) {
      expect(classifyWordBucket(w)).not.toBe('participle_pres');
    }
    expect(classifyWordBucket('waiting')).toBe('participle_pres');
    expect(classifyWordBucket('running')).toBe('participle_pres');
    expect(classifyWordBucket("tossin'")).toBe('participle_pres');

    // Anti-falso-positivo -ly
    for (const w of ['only', 'family', 'lonely', 'friendly', 'early', 'holy', 'july', 'fly', 'sky', 'reply']) {
      expect(classifyWordBucket(w)).not.toBe('ly');
    }
    expect(classifyWordBucket('slowly')).toBe('ly');
    expect(classifyWordBucket('quietly')).toBe('ly');

    // Anti-falso-positivo -s + separação verb_3s vs plural_s
    for (const w of ['always', 'this', 'his', 'miss', 'glass', 'grass', 'class', 'pass', 'kiss', 'dress', 'less', 'yes', 'us', 'was', 'has', 'across', 'guess', 'mess', 'bless']) {
      expect(classifyWordBucket(w)).not.toBe('plural_s');
    }
    for (const w of ['comes', 'goes', 'flies', 'lasts', 'hurts', 'compares', 'opens', 'knows', 'feels']) {
      expect(classifyWordBucket(w)).toBe('verb_3s');
    }
    expect(classifyWordBucket('shadows')).toBe('plural_s');
    expect(classifyWordBucket('friends')).toBe('plural_s');

    // Sub-buckets fechados de contrações (sem misturar possessivos com pronomes!)
    expect(classifyWordBucket("i'm")).toBe('subj_be_re');
    expect(classifyWordBucket("you're")).toBe('subj_be_re');
    expect(classifyWordBucket("i'll")).toBe('subj_will');
    expect(classifyWordBucket("i've")).toBe('subj_have');
    expect(classifyWordBucket("i'd")).toBe('subj_would_had');
    expect(classifyWordBucket("that's")).toBe('subj_is_has');
    expect(classifyWordBucket("don't")).toBe('aux_neg');
    expect(classifyWordBucket("'cause")).toBe('conj_cause');
    expect(classifyWordBucket("mom's")).toBe('possessive_s');
    expect(classifyWordBucket("city's")).toBe('possessive_s');
    expect(classifyWordBucket("clock's")).toBe('possessive_s');
    expect(classifyWordBucket("time's")).toBe('possessive_s');

    // Modais, auxiliares, particípios, advérbios fechados, adjetivos e substantivos separados
    expect(classifyWordBucket('can')).toBe('modal_base');
    expect(classifyWordBucket('would')).toBe('modal_base');
    expect(classifyWordBucket('were')).toBe('aux_be_fin');
    expect(classifyWordBucket('been')).toBe('participle_past');
    expect(classifyWordBucket('born')).toBe('participle_past');
    expect(classifyWordBucket('never')).toBe('adv_closed');
    expect(classifyWordBucket('best')).toBe('adv_closed');
    expect(classifyWordBucket('blue')).toBe('adj');
    expect(classifyWordBucket('tired')).toBe('adj');
    expect(classifyWordBucket('blinded')).toBe('adj');
    expect(classifyWordBucket('time')).toBe('noun');
  });

  it('captura apóstrofos iniciais em contrações líricas sem gerar \x27_____ e preserva aspas simples comuns', () => {
    const lyricContractions = [
      {start: 1, text: "'Cause I'm here", stanza: 0},
      {start: 4, text: "Wait 'til dark", stanza: 0},
      {start: 8, text: "Tell 'em now", stanza: 0},
      {start: 12, text: "Turn 'round slow", stanza: 0},
      {start: 16, text: "Talk 'bout love", stanza: 0}
    ];
    for (const row of lyricContractions) {
      for (let seed = 0; seed < 3; seed++) {
        const ch = buildClozeChallenge([row], lyricContractions, seed);
        expect(ch).not.toBeNull();
        expect(ch!.maskedLine).not.toContain("'_____");
      }
    }

    const causeChallenge = buildClozeChallenge([{start: 1, text: "'Cause you know", stanza: 0}], lyricContractions, 0);
    expect(causeChallenge!.answer).toBe("'cause");
    expect(causeChallenge!.maskedLine).toBe('_____ you know');

    // Aspas simples em palavra comum preservam as aspas ao redor da lacuna
    const quotedChallenge = buildClozeChallenge(
      [{start: 1, text: "She said 'midnight' now", stanza: 0}],
      lyricContractions,
      0
    );
    expect(quotedChallenge!.answer).toBe('midnight');
    expect(quotedChallenge!.maskedLine).toBe("She said '_____' now");
  });

  it('gera distratores morfológicos em reading (filtrando sinônimos) e confusíveis PT-BR em listening com excludedAnswers', () => {
    const songRows = [
      {start: 1, text: 'We are waiting for the morning light', stanza: 0},
      {start: 5, text: 'She is running through the quiet shadows', stanza: 0},
      {start: 9, text: 'They start to begin every big large day', stanza: 1},
      {start: 13, text: "I can't leave you alone tonight", stanza: 1}
    ];

    // Reading mode: alvo 'waiting' (-ing) recebe distratores do mesmo bucket 'participle_pres'
    const readingIng = buildClozeChallenge([songRows[0]], songRows, 0, {mode: 'reading'});
    expect(readingIng).not.toBeNull();
    expect(classifyWordBucket(readingIng!.answer)).toBe('participle_pres');
    for (const opt of readingIng!.options) {
      expect(classifyWordBucket(opt)).toBe('participle_pres');
    }

    // Reading mode: filtra sinônimo intercambiável (start/begin)
    const startRow = [{start: 1, text: 'We start right now', stanza: 0}];
    const synSong = [
      {start: 1, text: 'We start right now', stanza: 0},
      {start: 4, text: 'We begin every journey', stanza: 0}
    ];
    const readingSyn = buildClozeChallenge(startRow, synSong, 0, {mode: 'reading'});
    expect(readingSyn!.answer).toBe('start');
    expect(readingSyn!.options).not.toContain('begin');

    // Listening mode: prioriza confusíveis fonológicos PT-BR
    const leaveChallenge = buildClozeChallenge(
      [{start: 1, text: 'Please do not leave me', stanza: 0}],
      songRows,
      0,
      {mode: 'listening'}
    );
    expect(leaveChallenge!.answer).toBe('leave');
    expect(leaveChallenge!.options).toContain('live');

    const cantChallenge = buildClozeChallenge(
      [{start: 1, text: "I can't go on", stanza: 0}],
      songRows,
      0,
      {mode: 'listening'}
    );
    expect(cantChallenge!.answer).toBe("can't");
    expect(cantChallenge!.options).toContain('can');

    // excludedAnswers evita repetir alvo já usado no deck
    const first = buildClozeChallenge([songRows[0]], songRows, 0, {mode: 'reading'});
    const second = buildClozeChallenge([songRows[0]], songRows, 0, {
      mode: 'reading',
      excludedAnswers: new Set([first!.answer])
    });
    expect(second).not.toBeNull();
    expect(second!.answer).not.toBe(first!.answer);
  });

  it('evaluateTypedFill aceita omissão de apóstrofo só em contrações não ambíguas e rejeita pares ambíguos', () => {
    // Contrações não ambíguas: aceitas com aviso missingApostropheHint: true
    for (const [typed, target] of [
      ['dont', "don't"],
      ['cant', "can't"],
      ['wont', "won't"],
      ['didnt', "didn't"],
      ['im', "i'm"],
      ['youre', "you're"],
      ['theyre', "they're"],
      ['thats', "that's"],
      ['aint', "ain't"],
      ['cause', "'cause"],
      ['youd', "you'd"],
      ['theyd', "they'd"],
      ['weve', "we've"],
      ['tossin', "tossin'"]
    ]) {
      expect(evaluateTypedFill(typed, target)).toEqual({correct: true, missingApostropheHint: true});
      expect(checkTypedAnswer(typed, target)).toBe(true);
    }

    // Com apóstrofo correto: sem hint
    expect(evaluateTypedFill("don't", "don't")).toEqual({correct: true, missingApostropheHint: false});
    expect(evaluateTypedFill('don\u2019t', "don't")).toEqual({correct: true, missingApostropheHint: false});
    expect(evaluateTypedFill("tossin'", "tossin'")).toEqual({correct: true, missingApostropheHint: false});

    // Pares ambíguos: NUNCA aceitar sem apóstrofo (inclui she'd vs shed)!
    for (const [typed, target] of [
      ['its', "it's"],
      ['were', "we're"],
      ['well', "we'll"],
      ['ill', "i'll"],
      ['hell', "he'll"],
      ['shell', "she'll"],
      ['his', "he's"],
      ['hes', "he's"],
      ['shes', "she's"],
      ['shed', "she'd"],
      ['id', "i'd"]
    ]) {
      expect(evaluateTypedFill(typed, target)).toEqual({correct: false, missingApostropheHint: false});
      expect(checkTypedAnswer(typed, target)).toBe(false);
    }
  });

  it('isSyntacticallyCompatible bloqueia distratores agramaticais em bigramas reais de Count on Me, Someone Like You, Blinding Lights e Lose Yourself', () => {
    // 1. Após I've / have: só particípio passado ou -ed (nunca can/between/even)
    expect(isSyntacticallyCompatible("i've", 'on', 'seen', 'been', 'listening')).toBe(true);
    expect(isSyntacticallyCompatible("i've", 'on', 'done', 'been', 'listening')).toBe(true);
    expect(isSyntacticallyCompatible("i've", 'on', 'can', 'been', 'listening')).toBe(false);
    expect(isSyntacticallyCompatible("i've", 'on', 'between', 'been', 'listening')).toBe(false);
    expect(isSyntacticallyCompatible("i've", 'on', 'even', 'been', 'listening')).toBe(false);

    // 2. Antes de been: só subj_have / subj_would_had / subj_is_has (nunca i'm / i'll)
    expect(isSyntacticallyCompatible(undefined, 'been', "you've", "i've", 'reading')).toBe(true);
    expect(isSyntacticallyCompatible(undefined, 'been', "i'd", "i've", 'listening')).toBe(true);
    expect(isSyntacticallyCompatible(undefined, 'been', "i'm", "i've", 'listening')).toBe(false);
    expect(isSyntacticallyCompatible(undefined, 'been', "i'll", "i've", 'listening')).toBe(false);

    // 3. Antes de be: só subj_will / subj_would_had / modal / aux_neg compatível (nunca that's / you're / 'cause)
    expect(isSyntacticallyCompatible(undefined, 'be', "you'll", "i'll", 'listening')).toBe(true);
    expect(isSyntacticallyCompatible(undefined, 'be', "that's", "i'll", 'listening')).toBe(false);
    expect(isSyntacticallyCompatible(undefined, 'be', "you're", "i'll", 'listening')).toBe(false);
    expect(isSyntacticallyCompatible(undefined, 'be', "'cause", "i'll", 'listening')).toBe(false);

    // 4. Após be: locativos/advérbios (bloqueia their e they're)
    expect(isSyntacticallyCompatible('be', undefined, 'here', 'there', 'listening')).toBe(true);
    expect(isSyntacticallyCompatible('be', undefined, 'back', 'there', 'listening')).toBe(true);
    expect(isSyntacticallyCompatible('be', undefined, 'their', 'there', 'listening')).toBe(false);
    expect(isSyntacticallyCompatible('be', undefined, "they're", 'there', 'listening')).toBe(false);

    // 5. Antes de adjetivo/particípio (when _____ gone): só subj_be_re / subj_is_has (bloqueia city's, can't, 'cause)
    expect(isSyntacticallyCompatible('when', 'gone', "we're", "you're", 'listening')).toBe(true);
    expect(isSyntacticallyCompatible('when', 'gone', "he's", "you're", 'listening')).toBe(true);
    expect(isSyntacticallyCompatible('when', 'gone', "city's", "you're", 'listening')).toBe(false);
    expect(isSyntacticallyCompatible('when', 'gone', "can't", "you're", 'listening')).toBe(false);
    expect(isSyntacticallyCompatible('when', 'gone', "'cause", "you're", 'listening')).toBe(false);

    // 6. Após sujeito direto ("what you _____ rage"): só verbos (bloqueia wall, all)
    expect(isSyntacticallyCompatible('you', 'rage', 'fall', 'call', 'listening')).toBe(true);
    expect(isSyntacticallyCompatible('you', 'rage', 'wall', 'call', 'listening')).toBe(false);
    expect(isSyntacticallyCompatible('you', 'rage', 'all', 'call', 'listening')).toBe(false);

    // 7. Após modal/to ("to blow", "will sail"): só verbo base (bloqueia been, being, can, mom's, walked, wall)
    for (const bad of ['been', 'being', 'can', "mom's", 'walked', 'wall', 'all']) {
      expect(isSyntacticallyCompatible('to', undefined, bad, 'blow', 'listening')).toBe(false);
      expect(isSyntacticallyCompatible('will', 'the', bad, 'sail', 'listening')).toBe(false);
    }
    expect(isSyntacticallyCompatible('to', undefined, 'stay', 'blow', 'listening')).toBe(true);

    // 8. Após determinante ("This _____ is", "the _____ flies", "No more _____"): só substantivo/plural compatível
    for (const bad of ['would', 'never', 'born', 'comes', 'blue', 'best']) {
      expect(isSyntacticallyCompatible('this', 'is', bad, 'time', 'listening')).toBe(false);
      expect(isSyntacticallyCompatible('the', 'flies', bad, 'time', 'reading')).toBe(false);
      expect(isSyntacticallyCompatible('more', undefined, bad, 'time', 'reading')).toBe(false);
    }
    expect(isSyntacticallyCompatible('this', 'is', 'night', 'time', 'reading')).toBe(true);
    expect(isSyntacticallyCompatible('the', 'flies', 'world', 'time', 'listening')).toBe(true);
    expect(isSyntacticallyCompatible('more', undefined, 'friends', 'dollars', 'reading')).toBe(true);
    expect(isSyntacticallyCompatible('more', undefined, 'time', 'dollars', 'reading')).toBe(false);

    // 9. Após auxiliar negativo ("He won't _____ it"): só verbo base
    expect(isSyntacticallyCompatible("won't", 'it', 'make', 'believe', 'reading')).toBe(true);
    for (const bad of ['made', 'been', 'doing', 'friends', 'can']) {
      expect(isSyntacticallyCompatible("won't", 'it', bad, 'believe', 'listening')).toBe(false);
    }

    // 10. Passiva/predicativa ("When we are _____ to help"): respeita bucket e filtro reading vs listening
    expect(isSyntacticallyCompatible('are', 'to', 'waited', 'called', 'reading')).toBe(true);
    for (const bad of ['waiting', 'friends', 'help', 'can']) {
      expect(isSyntacticallyCompatible('are', 'to', bad, 'called', 'listening')).toBe(false);
    }

    // 11. Possessivo 's nunca mistura com contrações pronominais
    expect(isSyntacticallyCompatible(undefined, 'spaghetti', "dad's", "mom's", 'listening')).toBe(true);
    expect(isSyntacticallyCompatible(undefined, 'spaghetti', "he's", "mom's", 'listening')).toBe(false);
    expect(isSyntacticallyCompatible(undefined, 'spaghetti', "that's", "mom's", 'reading')).toBe(false);
  });

  it('diferencia reading-cloze de listening-cloze, evita padding agramatical e retorna null se < 2 distratores válidos', () => {
    const realLines = [
      {start: 1, text: "I've been on my own for long enough", stanza: 0},
      {start: 5, text: "I'll be there whenever you need a friend", stanza: 0},
      {start: 9, text: "I can't see clearly when you're gone", stanza: 1},
      {start: 13, text: 'This time is what you call rage', stanza: 1},
      {start: 17, text: "There's vomit on his sweater already, mom's spaghetti", stanza: 2},
      {start: 21, text: 'When we are called to help our friends', stanza: 2},
      {start: 25, text: "He won't believe it today", stanza: 3}
    ];

    // Reading: bloqueia pares de polaridade/modalidade e quase-sinônimos (can/can't, called/supposed, want/need)
    const canReading = buildClozeChallenge([{start: 1, text: 'I can stay', stanza: 0}], realLines, 0, {
      mode: 'reading',
      excludedAnswers: new Set(['stay'])
    });
    expect(canReading).not.toBeNull();
    expect(canReading!.answer).toBe('can');
    expect(canReading!.options).not.toContain("can't");
    expect(canReading!.options).not.toContain('could');

    const wontVerbReading = buildClozeChallenge(
      [{start: 25, text: "He won't believe it", stanza: 3}],
      realLines,
      0,
      {mode: 'reading'}
    );
    expect(wontVerbReading).not.toBeNull();
    expect(wontVerbReading!.answer).toBe('believe');
    for (const opt of wontVerbReading!.options) {
      expect(classifyWordBucket(opt)).toBe('verb');
    }

    const calledReading = buildClozeChallenge(
      [{start: 1, text: 'We are called now', stanza: 0}],
      [{start: 1, text: 'We are supposed to stay', stanza: 0}],
      0,
      {mode: 'reading'}
    );
    expect(calledReading!.answer).toBe('called');
    expect(calledReading!.options).not.toContain('supposed');

    // Listening: libera pares que o áudio desambigua (called/supposed, can/can't) mantendo compatibilidade sintática
    const calledListening = buildClozeChallenge(
      [{start: 1, text: 'We are called now', stanza: 0}],
      [{start: 1, text: 'We are supposed to stay', stanza: 0}],
      0,
      {mode: 'listening'}
    );
    expect(calledListening!.answer).toBe('called');
    expect(calledListening!.options).toContain('supposed');

    // Partículas on/up, aux_neg por sub-tipo após sujeito direto e complementos nominais após do/did
    expect(classifyWordBucket('on')).toBe('prep_particle');
    expect(classifyWordBucket('up')).toBe('prep_particle');
    expect(isSyntacticallyCompatible('he', 'ready', "doesn't", "isn't", 'reading')).toBe(false);
    expect(isSyntacticallyCompatible('he', 'ready', "wasn't", "isn't", 'reading')).toBe(true);
    expect(isSyntacticallyCompatible('i', 'seen', "don't", "haven't", 'reading')).toBe(false);
    expect(isSyntacticallyCompatible('do', 'right', 'feel', 'things', 'reading')).toBe(false);
    expect(isSyntacticallyCompatible('do', 'right', 'dreams', 'things', 'reading')).toBe(true);
    expect(isSyntacticallyCompatible('when', 'are', 'friend', 'their', 'reading')).toBe(false);

    // Múltiplas seeds (0..5) em versos reais: todos os distratores passam por isSyntacticallyCompatible
    for (const row of realLines) {
      for (const mode of ['reading', 'listening'] as const) {
        for (const seed of [0, 1, 2, 3, 4, 5]) {
          const ch = buildClozeChallenge([row], realLines, seed, {mode});
          expect(ch).not.toBeNull();
          expect(ch!.options.length).toBeGreaterThanOrEqual(3);
          expect(ch!.options).toContain(ch!.answer);
          expect(new Set(ch!.options).size).toBe(ch!.options.length);
        }
      }
    }

    // Versos curtos sem nenhum alvo capaz de formar >= 2 distratores sintaticamente válidos retornam null (nunca preenche com outra classe!)
    const impossibleReading = buildClozeChallenge(
      [{start: 1, text: 'gonna', stanza: 0}],
      realLines,
      0,
      {mode: 'reading'}
    );
    expect(impossibleReading).toBeNull();

    const impossibleShortSemiModal = buildClozeChallenge(
      [{start: 1, text: 'You gonna wanna', stanza: 0}],
      [{start: 1, text: 'I gotta go', stanza: 0}],
      0,
      {mode: 'reading'}
    );
    expect(impossibleShortSemiModal).toBeNull();

    const impossibleStopwordsOnly = buildClozeChallenge(
      [{start: 1, text: 'To be or not to be', stanza: 0}],
      realLines,
      0,
      {mode: 'listening'}
    );
    expect(impossibleStopwordsOnly).toBeNull();
  });
});
