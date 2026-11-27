export const PROFILE_KEY = 'lyricflow.profile.v1';
export const MAX_LIVES = 3;
export const XP_PER_LEVEL = 100;

const STOPWORDS = new Set([
  'a','an','the','to','of','in','on','at','by','for','is','am','are','was','were','be',
  'it','its','he','she','we','us','me','my','you','your','they','them','our','his','her',
  'and','or','but','if','so','as','do','no','oh','ah','ooh','yeah','la','na','da','uh'
]);

const FALLBACK_POOL = [
  'night','heart','dream','light','world','voice','never','always','inside','around',
  'better','before','gonna','wanna','gotta','feel','know','stay','away','home',
  'mind','time','love','hold','fall','fire','rain','eyes','hands','alone','again',
  'still','wait','back','down','high','deep','cold','warm','song','call','save'
];

export function todayKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return y + '-' + m + '-' + d;
}

export function yesterdayKey(date = new Date()) {
  const prev = new Date(date.getFullYear(), date.getMonth(), date.getDate() - 1);
  return todayKey(prev);
}

export function levelFromXp(xp = 0) {
  const safe = Math.max(0, Math.floor(Number(xp) || 0));
  const level = Math.floor(safe / XP_PER_LEVEL) + 1;
  const current = safe % XP_PER_LEVEL;
  return {level, xp: safe, current, needed: XP_PER_LEVEL, pct: Math.round((current / XP_PER_LEVEL) * 100)};
}

export function defaultProfile() {
  return {xp: 0, streak: 0, lastStudyDate: '', tracks: {}};
}

export function loadProfile(storage = globalThis.localStorage) {
  try {
    const raw = storage?.getItem?.(PROFILE_KEY);
    if (!raw) return defaultProfile();
    const parsed = JSON.parse(raw);
    return {
      xp: Math.max(0, Math.floor(Number(parsed?.xp) || 0)),
      streak: Math.max(0, Math.floor(Number(parsed?.streak) || 0)),
      lastStudyDate: typeof parsed?.lastStudyDate === 'string' ? parsed.lastStudyDate : '',
      tracks: parsed?.tracks && typeof parsed.tracks === 'object' ? parsed.tracks : {}
    };
  } catch {
    return defaultProfile();
  }
}

export function saveProfile(profile, storage = globalThis.localStorage) {
  try { storage?.setItem?.(PROFILE_KEY, JSON.stringify(profile)); } catch {}
}

export function recordXp(profile, amount, date = new Date()) {
  const gain = Math.max(0, Math.floor(Number(amount) || 0));
  const next = {...profile, tracks: {...(profile.tracks || {})}};
  if (!gain) return next;
  next.xp += gain;
  const today = todayKey(date);
  if (next.lastStudyDate !== today) {
    next.streak = next.lastStudyDate === yesterdayKey(date) ? next.streak + 1 : 1;
    next.lastStudyDate = today;
  } else if (next.streak === 0) {
    next.streak = 1;
  }
  return next;
}

const RANK_ORDER = {C: 1, B: 2, A: 3, S: 4};

export function recordTrackScore(profile, trackId, grade) {
  if (!trackId || !grade) return profile;
  const tracks = {...(profile.tracks || {})};
  const prev = tracks[trackId];
  const betterRank = !prev || (RANK_ORDER[grade.rank] || 0) > (RANK_ORDER[prev.rank] || 0);
  const betterAcc = !prev || grade.accuracy > (prev.accuracy || 0);
  tracks[trackId] = {
    rank: betterRank ? grade.rank : prev.rank,
    accuracy: betterAcc ? grade.accuracy : prev.accuracy,
    completed: Math.max(grade.completed || 0, prev?.completed || 0),
    total: grade.total || prev?.total || 0,
    updatedAt: todayKey()
  };
  return {...profile, tracks};
}

export function createSession(totalStanzas = 0) {
  return {
    totalStanzas: Math.max(0, Number(totalStanzas) || 0),
    lives: MAX_LIVES,
    maxLives: MAX_LIVES,
    xp: 0,
    combo: 0,
    bestCombo: 0,
    correct: 0,
    wrong: 0,
    completedStanzas: new Set(),
    registerDone: new Set(),
    practiceMode: false
  };
}

export function applyAnswer(session, isCorrect, {baseXp = 20, stanzaId = null, kind = 'cloze'} = {}) {
  if (isCorrect) {
    session.correct++;
    session.combo++;
    if (session.combo > session.bestCombo) session.bestCombo = session.combo;
    const bonus = Math.min((session.combo - 1) * 5, 25);
    const gained = session.practiceMode ? Math.max(5, Math.round(baseXp / 2)) : baseXp + bonus;
    session.xp += gained;
    if (stanzaId != null) {
      if (kind === 'register') session.registerDone.add(stanzaId);
      else session.completedStanzas.add(stanzaId);
    }
    return {gained, combo: session.combo, lives: session.lives, outOfLives: false};
  }
  session.wrong++;
  session.combo = 0;
  if (!session.practiceMode && session.lives > 0) session.lives--;
  return {gained: 0, combo: 0, lives: session.lives, outOfLives: !session.practiceMode && session.lives === 0};
}

export function restoreLives(session, {practiceMode = false} = {}) {
  session.combo = 0;
  if (practiceMode) {
    session.practiceMode = true;
  } else {
    session.practiceMode = false;
    session.lives = session.maxLives;
  }
  return session;
}

export function computeGrade(session) {
  const attempts = session.correct + session.wrong;
  const accuracy = attempts ? Math.round((session.correct / attempts) * 100) : 0;
  const completed = session.completedStanzas.size;
  const total = session.totalStanzas;
  const completion = total ? Math.round((completed / total) * 100) : 0;
  let rank = 'C';
  if (attempts > 0) {
    if (accuracy >= 95 && session.wrong === 0) rank = 'S';
    else if (accuracy >= 85) rank = 'A';
    else if (accuracy >= 70) rank = 'B';
  }
  return {
    accuracy, completion, rank,
    xp: session.xp, bestCombo: session.bestCombo,
    correct: session.correct, wrong: session.wrong,
    completed, total, attempts
  };
}

export function normalizeAnswer(value) {
  return String(value || '')
    .replace(/[\u2018\u2019\u02BC]/g, "'")
    .toLowerCase()
    .replace(/^[^a-z0-9']+|[^a-z0-9']+$/g, '')
    .trim();
}

export function checkTypedAnswer(input, answer) {
  const a = normalizeAnswer(input);
  const b = normalizeAnswer(answer);
  return Boolean(a && b && a === b);
}

function extractWords(text) {
  const matches = [];
  const regex = /[A-Za-z]+(?:['\u2019][A-Za-z]+)*/g;
  let m;
  while ((m = regex.exec(text)) !== null) {
    matches.push({word: m[0], start: m.index, end: m.index + m[0].length});
  }
  return matches;
}

function seededShuffle(list, seed) {
  const arr = [...list];
  let state = (seed * 1664525 + 1013904223) >>> 0;
  for (let i = arr.length - 1; i > 0; i--) {
    state = (state * 1664525 + 1013904223) >>> 0;
    const j = state % (i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

// Gera um desafio "Complete o verso" determinístico para a estrofe atual.
export function buildClozeChallenge(stanzaRows, allRows = [], seed = 0) {
  const candidates = stanzaRows
    .map(row => ({row, words: extractWords(row.text || '')}))
    .filter(item => item.words.length > 0);
  if (!candidates.length) return null;

  const pickedLine = candidates[Math.abs(seed) % candidates.length];
  const preferred = pickedLine.words.filter(w => {
    const clean = normalizeAnswer(w.word);
    return clean.length >= 4 && !STOPWORDS.has(clean);
  });
  const pool = preferred.length ? preferred : pickedLine.words;
  // Escolhe palavra com boa extensão (ou alterna conforme seed).
  const ranked = [...pool].sort((a, b) => b.word.length - a.word.length);
  const target = ranked[Math.abs(seed) % Math.min(ranked.length, 3)];
  const answer = target.word;
  const answerNorm = normalizeAnswer(answer);
  const maskedLine = pickedLine.row.text.slice(0, target.start) + '_____' + pickedLine.row.text.slice(target.end);

  // Coleta distratores da própria música primeiro (mesmo vocabulário/estilo), depois do pool padrão.
  const songWords = [];
  const seen = new Set([answerNorm]);
  for (const row of allRows) {
    for (const item of extractWords(row?.text || '')) {
      const clean = normalizeAnswer(item.word);
      if (clean.length < 3 || STOPWORDS.has(clean) || seen.has(clean)) continue;
      seen.add(clean);
      songWords.push(item.word.toLowerCase());
    }
  }
  // Ordena distratores priorizando tamanho próximo ao da resposta.
  songWords.sort((a, b) => Math.abs(a.length - answer.length) - Math.abs(b.length - answer.length));
  const distractors = [];
  for (const word of songWords) {
    if (distractors.length >= 3) break;
    distractors.push(word);
  }
  const fallback = seededShuffle(FALLBACK_POOL, seed + answer.length);
  for (const word of fallback) {
    if (distractors.length >= 3) break;
    const clean = normalizeAnswer(word);
    if (!seen.has(clean)) { seen.add(clean); distractors.push(word); }
  }

  const displayAnswer = answer.toLowerCase();
  const options = seededShuffle([displayAnswer, ...distractors.slice(0, 3)], seed + answer.length * 7 + pickedLine.row.text.length);

  return {
    row: pickedLine.row,
    originalLine: pickedLine.row.text,
    maskedLine,
    answer: displayAnswer,
    options
  };
}
