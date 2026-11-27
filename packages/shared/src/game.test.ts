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
  saveProfile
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
});
