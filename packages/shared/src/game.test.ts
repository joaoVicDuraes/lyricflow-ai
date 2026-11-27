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
});
