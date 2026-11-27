import {test} from 'node:test';
import assert from 'node:assert/strict';
import {
  levelFromXp, defaultProfile, recordXp, recordTrackScore,
  createSession, applyAnswer, restoreLives, computeGrade,
  buildClozeChallenge, checkTypedAnswer, loadProfile, saveProfile
} from './dist/game.js';

test('calcula nível, XP e ofensiva diária (streak) corretamente', () => {
  assert.deepEqual(levelFromXp(0), {level:1, xp:0, current:0, needed:100, pct:0});
  assert.deepEqual(levelFromXp(245), {level:3, xp:245, current:45, needed:100, pct:45});

  const day1 = new Date(2026, 10, 25);
  const day2 = new Date(2026, 10, 26);
  const day5 = new Date(2026, 10, 29);

  let p = defaultProfile();
  p = recordXp(p, 30, day1);
  assert.equal(p.streak, 1);
  assert.equal(p.xp, 30);

  // Mesmo dia mantém streak
  p = recordXp(p, 20, day1);
  assert.equal(p.streak, 1);
  assert.equal(p.xp, 50);

  // Dia seguinte incrementa streak
  p = recordXp(p, 40, day2);
  assert.equal(p.streak, 2);
  assert.equal(p.xp, 90);

  // Quebra de dias reinicia streak em 1
  p = recordXp(p, 15, day5);
  assert.equal(p.streak, 1);
  assert.equal(p.xp, 105);

  // Persistência em storage
  const store = new Map();
  const mockStorage = {getItem:k => store.get(k) ?? null, setItem:(k,v) => store.set(k,v)};
  p = recordTrackScore(p, 'track-1', {rank:'A', accuracy:90, completed:4, total:4});
  saveProfile(p, mockStorage);
  const loaded = loadProfile(mockStorage);
  assert.equal(loaded.xp, 105);
  assert.equal(loaded.tracks['track-1'].rank, 'A');
});

test('gerencia vidas, combo, modo treino e nota final (S/A/B/C)', () => {
  const s = createSession(2);
  const r1 = applyAnswer(s, true, {baseXp:20, stanzaId:0, kind:'cloze'});
  assert.equal(r1.gained, 20);
  assert.equal(r1.combo, 1);

  const r2 = applyAnswer(s, true, {baseXp:20, stanzaId:1, kind:'cloze'});
  assert.equal(r2.gained, 25); // +5 de bônus de combo
  assert.equal(r2.combo, 2);
  assert.equal(computeGrade(s).rank, 'S');
  assert.equal(computeGrade(s).completion, 100);

  // 3 erros seguidos esgotam as vidas
  assert.equal(applyAnswer(s, false).outOfLives, false);
  assert.equal(applyAnswer(s, false).outOfLives, false);
  const r5 = applyAnswer(s, false);
  assert.equal(r5.lives, 0);
  assert.equal(r5.outOfLives, true);

  // Modo treino não perde vidas e dá metade do XP
  restoreLives(s, {practiceMode:true});
  assert.equal(applyAnswer(s, false).outOfLives, false);
  assert.equal(applyAnswer(s, true, {baseXp:20}).gained, 10);

  // Recarregar vidas sai do modo treino com 3 vidas
  restoreLives(s, {practiceMode:false});
  assert.equal(s.lives, 3);
  assert.equal(s.practiceMode, false);
});

test('gera desafio Complete o verso com 4 opções únicas e aceita digitação normalizada', () => {
  const rows = [
    {start:1, text:"I don't wanna waste another midnight", stanza:0},
    {start:5, text:'Waiting for the morning sunlight', stanza:0},
    {start:10, text:'Running through the quiet shadows', stanza:1}
  ];
  const ch = buildClozeChallenge(rows.slice(0, 2), rows, 0);
  assert.ok(ch);
  assert.ok(ch.maskedLine.includes('_____'));
  assert.equal(ch.options.length, 4);
  assert.equal(new Set(ch.options).size, 4);
  assert.ok(ch.options.includes(ch.answer));
  assert.equal(checkTypedAnswer('  ' + ch.answer.toUpperCase() + '! ', ch.answer), true);
  assert.equal(checkTypedAnswer('don’t', "don't"), true);
  assert.equal(checkTypedAnswer('wrongword', ch.answer), false);
});
