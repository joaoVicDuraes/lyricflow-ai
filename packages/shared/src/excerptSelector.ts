import type {LyricRow, ScoredExcerpt, ScoreFactor} from './types.js';
import {AUDIO_CLIP_PADDING_SEC, computeClipWindow} from './lrc.js';

const INTERJECTION_WORDS = new Set([
  'oh','ooh','oooh','ooooh','ah','aah','aaah','uh','uhh','eh','mm','mmm','hmm','hm',
  'yeah','yea','yeh','yo','ayy','ay','ey','hey','woah','whoa','woo','whoo','la','na',
  'da','ba','doo','shh','ha','haha','hahaha','nah','skrrt','brr','yah','uhhuh','mmhmm',
  'yuh','aye','ow','oww','yeehaw','tralala','boom'
]);

const HYPHEN_INTERJECTION_RE = /\b(na|la|da|ba|oh|ooh|ah|uh|mm|hm|doo|hey|woah|whoa|ha|ya|eh)(?:-\1)+\b/i;

const GENERIC_PATTERNS = [
  /^\(?intro\)?$/i,
  /^\(?outro\)?$/i,
  /^\(?chorus\)?$/i,
  /^\(?verse\s*\d*\)?$/i,
  /\b(check it out|turn it up|one,?\s*two|mic check|dj\b|remix|prod\.?\s*by|put your hands up|make some noise)\b/i,
  /^(yeah|oh|ooh|hey|la|na|da|uh|ah|woah|whoa|ayy)(\s*[,!-]?\s*(yeah|oh|ooh|hey|la|na|da|uh|ah|woah|whoa|ayy))+[!?.]*$/i
];

// Palavras no início que indicam forte dependência do verso anterior
const LEADING_CONTINUATION_RE =
  /^(and|but|or|nor|so|yet|because|'cause|cause|cos|cuz|than|though|although|unless|until|till|whereas|that|which|whom|whose)\b/i;

const LEADING_PREP_RE =
  /^(in|on|at|to|for|with|from|into|onto|about|around|through|over|under|between|without|beneath|behind|before|after|by|of)\b/i;

// Finais truncados que dependem do verso seguinte para fazer sentido
const TRAILING_INCOMPLETE_RE =
  /\b(and|but|or|so|to|for|with|of|in|on|at|the|a|an|my|your|our|their|his|her|that|which|who|if|when|while|because|'cause|cause|than|into|from|will|would|could|should|can|gonna|wanna|gotta|must|might)[,\s-]*$/i;

// Contrações catafóricas no fim do verso ("when it's", "that's", "I'm") preservando negativas elípticas ("I don't", "you can't")
const TRAILING_CATAPHORIC_CONTRACTION_RE = /\b[a-z]+['\u2018\u2019](?:s|re|ve|ll|d|m)[,\s.…-]*$/i;

const EXPLICIT_TYPO_WORDS = new Set(['andd', 'youu']);

const DOUBLE_FINAL_CONSONANT_WHITELIST = new Set([
  'add', 'odd', 'egg', 'ebb', 'err', 'inn', 'butt', 'mutt', 'putt', 'mitt', 'watt',
  'fizz', 'jazz', 'buzz', 'fuzz', 'muff', 'puff', 'cuff', 'stuff', 'cliff', 'stiff',
  'sniff', 'off', 'staff', 'bluff', 'fluff', 'whiff', 'scuff', 'sheriff', 'boycott',
  'app', 'matt', 'scott', 'todd', 'ann', 'lynn', 'finn', 'glenn',
  'pitt', 'brett', 'purr', 'burr', 'whirr'
]);

const ARCHAIC_PRONOUNS_RE = /\b(thou|thy|thine|unto)\b/i;

const EXPLICIT_LANGUAGE_RE =
  /\b(fuck(?:er|ers|ed|ing|in'?|s)?|motherfuck(?:er|ers|ed|ing|in'?|s)?|shit(?:s|ty|ted|ting|head)?|bullshit|bitch(?:es|ing|in'?|y)?|asshole(?:s)?|bastard(?:s)?|cunt(?:s)?|dick(?:s|head)?|puss(?:y|ies)|slut(?:s)?|whore(?:s)?|cock(?:s|sucker)?|nigga(?:s)?|nigger(?:s)?)\b/i;

const CONVERSATIONAL_SUBJECTS = new Set([
  'i','you','we','they','he','she','it','im','youre','were','theyre','hes','shes','its',
  'ive','youve','weve','theyve','ill','youll','well','id','youd','thats','theres','heres',
  'whats','whos','lets','someone','everyone','nobody','nothing','everything','this','that',
  'there','people','friends','things'
]);

const HIGH_FREQ_VERBS = new Set([
  'am','is','are','was','were','be','been','being','have','has','had','do','does','did',
  'dont','doesnt','didnt','can','cant','cannot','could','couldnt','wont','would','wouldnt',
  'should','shouldnt','must','might','may','will','need','needs','needed','want','wants',
  'wanted','wanna','gonna','gotta','know','knows','knew','think','thinks','thought','feel',
  'feels','felt','tell','tells','told','ask','asks','asked','call','calls','called','stay',
  'stays','stayed','leave','leaves','left','wait','waits','waited','find','finds','found',
  'keep','keeps','kept','make','makes','made','take','takes','took','give','gives','gave',
  'get','gets','got','go','goes','went','going','come','comes','came','see','sees','saw',
  'hear','hears','heard','try','tries','tried','believe','believes','remember','remembers',
  'forget','forgets','forgot','promise','mean','means','meant','seem','seems','look','looks',
  'looked','work','works','worked','live','lives','lived','talk','talks','talked','say','says',
  'said','help','helps','helped','hold','holds','held','turn','turns','turned','move','moves',
  'walk','walks','walked','run','runs','ran','start','starts','started','stop','stops','stopped',
  'change','changes','changed','love','loves','loved','miss','misses','missed','wish','hope',
  'hopes','let','lets','put','puts','bring','brings','brought','listen','learn','show','shows',
  'watch','play','wake','woke','sleep','slept','fall','fell','break','broke','speak','spoke',
  'stand','stood','sit','sat','spend','spent','lose','lost','win','won','choose','chose',
  'im','youre','were','theyre','hes','shes','its','thats','theres','ive','youve','weve',
  'ill','youll','well','id','youd','aint','isnt','arent','wasnt','werent','havent','hasnt'
]);

const HIGH_FREQ_EVERYDAY_WORDS = new Set([
  'time','people','day','way','thing','things','world','life','hand','place','work','home',
  'friend','friends','night','morning','better','never','always','maybe','together','alone',
  'everything','nothing','someone','everyone','anymore','tonight','tomorrow','yesterday',
  'real','true','right','wrong','hard','easy','close','far','long','little','much','more',
  'still','back','again','here','there','now','ever','enough','ready','sorry','care','matter',
  'mind','heart','truth','reason','chance','feeling','story','moment','dream','money','family'
]);

const PHRASAL_PATTERNS = [
  /\b(give up|hold on|wake up|find out|let go|come back|turn around|work out|figure out|look for|run away|count on|break down|pick up|move on|hang on|stay up|show up|fall apart|take care|grow up|calm down|slow down|get over|run out|end up|hang out|give in|carry on)\b/i
];

const EVERYDAY_CONSTRUCTIONS = [
  /\b(i need to|i want to|i have to|i don't know|i didn't know|i can't believe|you can|do you|did you|can you|could you|would you|let me|tell me|make sure|used to|going to|try to|trying to|no matter|even if|every time|as long as|right now|all the time|in the end)\b/i
];

const LEADING_APOSTROPHE_CONTRACTIONS = new Set([
  "'cause", "'til", "'till", "'em", "'round", "'bout", "'n'", "'n", "'fore", "'neath", "'tween", "'tis", "'twas"
]);

function tokenize(text: string): string[] {
  const regex = /(?:['\u2018\u2019][A-Za-z]+(?:['\u2018\u2019][A-Za-z]+)*['\u2018\u2019]?|[A-Za-z]+(?:['\u2018\u2019][A-Za-z]+)*)/g;
  const tokens: string[] = [];
  let m: RegExpExecArray | null;
  while ((m = regex.exec(text)) !== null) {
    let word = m[0].replace(/[\u2018\u2019]/g, "'");
    const lower = word.toLowerCase();
    if (lower !== "'n'") {
      if (word.endsWith("'")) {
        word = word.slice(0, -1);
      }
      if (word.startsWith("'") && !LEADING_APOSTROPHE_CONTRACTIONS.has(word.toLowerCase())) {
        word = word.slice(1);
      }
    }
    if (word) tokens.push(word);
  }
  return tokens;
}

function normWord(word: string): string {
  return word.toLowerCase().replace(/[^a-z0-9]/g, '');
}

export function normalizeSentenceKey(text: string): string {
  return tokenize(text)
    .map(w => w.toLowerCase())
    .join(' ');
}

export function countSentenceOccurrences(rows: LyricRow[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const row of rows) {
    if (!row?.text?.trim()) continue;
    const key = normalizeSentenceKey(row.text);
    if (!key) continue;
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  return counts;
}

export function hasLikelyTypo(text: string, rows: LyricRow[] = []): boolean {
  const words = tokenize(text);
  if (!words.length) return false;
  const normalized = words.map(normWord);
  const songHasArchaic = rows.some(r => ARCHAIC_PRONOUNS_RE.test(r?.text || ''));
  for (const w of normalized) {
    if (!w) continue;
    if (EXPLICIT_TYPO_WORDS.has(w)) return true;
    if (w === 'thee' && !songHasArchaic) return true;
    if (INTERJECTION_WORDS.has(w)) continue;
    if (/([a-z])\1\1+/.test(w)) return true;
    if (/(aa|ii|uu)$/.test(w)) return true;
    if (/([bcdfghjkmnpqrtvwxy])\1$/.test(w) && !DOUBLE_FINAL_CONSONANT_WHITELIST.has(w)) return true;
  }
  return false;
}

export function isPureInterjectionLine(text: string): boolean {
  const trimmed = (text || '').trim();
  if (!trimmed) return true;
  if (GENERIC_PATTERNS.some(re => re.test(trimmed))) return true;
  const words = tokenize(trimmed);
  if (!words.length) return true;
  const normalized = words.map(normWord);
  const interjectionCount = normalized.filter(w => INTERJECTION_WORDS.has(w)).length;
  if (interjectionCount === words.length) return true;
  if (HYPHEN_INTERJECTION_RE.test(trimmed) && interjectionCount / words.length >= 0.5) return true;
  return false;
}

export interface ExcerptEvaluation {
  score: number;
  wordCount: number;
  occurrences: number;
  breakdown: ScoreFactor[];
  containsExplicit?: boolean;
}

// Avalia a utilidade pedagógica de um verso isolado e retorna pontuação + breakdown detalhado para debug.
export function evaluateExcerptLine(
  row: LyricRow,
  rowIndex: number,
  rows: LyricRow[],
  trackDuration = 0,
  sentenceCounts?: Map<string, number>
): ExcerptEvaluation {
  const breakdown: ScoreFactor[] = [];
  const add = (label: string, delta: number) => {
    if (delta !== 0) breakdown.push({label, delta});
  };

  const text = (row.text || '').trim();
  const words = tokenize(text);
  const wordCount = words.length;
  const key = normalizeSentenceKey(text);
  const counts = sentenceCounts ?? countSentenceOccurrences(rows);
  const occurrences = key ? counts.get(key) || 1 : 1;

  if (!text) {
    add('verso vazio', -100);
    return {score: -100, wordCount: 0, occurrences: 0, breakdown, containsExplicit: false};
  }

  // 1. Falas genéricas / tags / introduções
  if (GENERIC_PATTERNS.some(re => re.test(text))) {
    add('fala genérica/intro', -85);
  }

  // 1b. Typos evidentes de transcrição da LRCLIB (sem alterar o texto original)
  if (hasLikelyTypo(text, rows)) {
    add('possível erro de transcrição (typo)', -65);
  }

  // 2. Comprimento (penaliza fortemente versos muito curtos ou longos demais)
  if (wordCount <= 2) add('muito curto (≤2 palavras)', -85);
  else if (wordCount === 3) add('curto demais (3 palavras)', -60);
  else if (wordCount === 4) add('verso curto (4 palavras)', -12);
  else if (wordCount >= 5 && wordCount <= 10) add('tamanho ideal (5–10 palavras)', 30);
  else if (wordCount <= 12) add('bom tamanho (11–12 palavras)', 14);
  else add('longo demais (>12 palavras)', -35);

  const normalized = words.map(normWord);

  // 3. Interjeições (oh, yeah, na-na, la-la, whoa, etc.)
  if (HYPHEN_INTERJECTION_RE.test(text)) {
    add('interjeição repetida (na-na/la-la)', -55);
  }
  const interjectionCount = normalized.filter(w => INTERJECTION_WORDS.has(w)).length;
  if (interjectionCount > 0) {
    const ratio = wordCount > 0 ? interjectionCount / wordCount : 1;
    if (ratio >= 0.3) {
      add(`excesso de interjeições (${interjectionCount})`, -75);
    } else {
      add(`interjeições (${interjectionCount})`, -interjectionCount * 20);
    }
  }

  // 4. Diversidade interna (evita "baby baby baby")
  const unique = new Set(normalized);
  const diversity = wordCount > 0 ? unique.size / wordCount : 0;
  if (wordCount >= 4 && diversity < 0.6) {
    add('palavras repetidas no verso', -45);
  } else if (wordCount >= 5 && diversity >= 0.8) {
    add('alta diversidade lexical', 14);
  }

  // 5. Repetições do refrão ao longo da música
  if (occurrences >= 4) add(`refrão muito repetido (${occurrences}x)`, -36);
  else if (occurrences === 3) add('refrão repetido (3x)', -20);
  else if (occurrences === 1 && wordCount >= 5) add('verso único (não repetitivo)', 8);

  // 6. Presença de verbo e completude da frase (penaliza fortemente versos sem verbo)
  const hasSubject = normalized.some(w => CONVERSATIONAL_SUBJECTS.has(w));
  const hasVerb =
    normalized.some(w => HIGH_FREQ_VERBS.has(w)) ||
    words.some(w => /'(m|re|ve|ll|d|t|s)$/i.test(w)) ||
    normalized.some(w => w.length >= 5 && /(ing|ed)$/.test(w));

  if (!hasVerb) {
    add('sem verbo', -50);
  } else if (hasSubject) {
    add('frase completa (sujeito + verbo)', 34);
  } else {
    add('possui verbo (imperativo/elíptico)', 12);
  }

  // 7. Dependência do verso anterior ou final incompleto
  let incompletePenalty = 0;
  if (LEADING_CONTINUATION_RE.test(text)) {
    add('começa com conectivo (depende do anterior)', -32);
    incompletePenalty++;
  } else if (LEADING_PREP_RE.test(text) && !(hasSubject && hasVerb)) {
    add('fragmento preposicional (depende do anterior)', -34);
    incompletePenalty++;
  }
  if (TRAILING_INCOMPLETE_RE.test(text) || TRAILING_CATAPHORIC_CONTRACTION_RE.test(text)) {
    add('final truncado (depende do próximo)', -36);
    incompletePenalty++;
  } else if (/[,—–-]\s*$/.test(text)) {
    add('termina em vírgula/travessão', -14);
  }
  if (hasSubject && hasVerb && incompletePenalty === 0 && wordCount >= 5) {
    add('autônoma (faz sentido sozinha)', 14);
  }

  // 8. Vocabulário de alta frequência e construções úteis do dia a dia
  if (text.includes('?') || /^(do|did|can|could|would|will|why|what|where|when|how)\b/i.test(text)) {
    add('pergunta / diálogo real', 16);
  }
  const contractions = words.filter(w => w.includes("'")).length;
  if (contractions > 0) {
    add(`contrações naturais (${contractions})`, Math.min(contractions * 9, 18));
  }
  if (PHRASAL_PATTERNS.some(re => re.test(text))) {
    add('phrasal verb útil', 20);
  }
  if (EVERYDAY_CONSTRUCTIONS.some(re => re.test(text))) {
    add('construção cotidiana de alta frequência', 18);
  }
  const everydayHits = normalized.filter(w => HIGH_FREQ_EVERYDAY_WORDS.has(w)).length;
  if (everydayHits > 0) {
    add(`vocabulário frequente (${everydayHits})`, Math.min(everydayHits * 6, 18));
  }

  // 9. Penaliza introduções no início absoluto da música
  if (rowIndex <= 1 && wordCount <= 5) {
    add('início da música (possível intro)', -18);
  }

  // 10. Qualidade da janela de áudio
  const clip = computeClipWindow(rows, rowIndex, trackDuration, AUDIO_CLIP_PADDING_SEC);
  const rawDuration = clip.rawEnd - clip.rawStart;
  if (rawDuration >= 1.5 && rawDuration <= 8.5) add('duração ideal de áudio', 10);
  else if (rawDuration < 0.8) add('trecho de áudio curto demais', -20);

  // 11. Linguagem explícita (classificação independente de CEFR; leve preferência por versos limpos)
  const containsExplicit = EXPLICIT_LANGUAGE_RE.test(text);
  if (containsExplicit) {
    add('linguagem explícita (preferir verso limpo)', -20);
  }

  const score = breakdown.reduce((sum, item) => sum + item.delta, 0);
  return {score, wordCount, occurrences, breakdown, containsExplicit};
}

export function scoreExcerptLine(
  row: LyricRow,
  rowIndex: number,
  rows: LyricRow[],
  trackDuration = 0
): number {
  return evaluateExcerptLine(row, rowIndex, rows, trackDuration).score;
}

// Seleciona os melhores trechos pedagógicos distintos da música, evitando intros,
// repetições de refrão, interjeições, versos sem verbo e fragmentos dependentes.
export function selectBestExcerpts(
  rows: LyricRow[],
  trackDuration = 0,
  maxCount = 8
): ScoredExcerpt[] {
  const sentenceCounts = countSentenceOccurrences(rows);
  const bestBySentence = new Map<string, ScoredExcerpt>();

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    if (!row?.text?.trim()) continue;
    const key = normalizeSentenceKey(row.text);
    if (!key) continue;

    const evaluated = evaluateExcerptLine(row, i, rows, trackDuration, sentenceCounts);
    if (evaluated.wordCount < 3) continue;

    const candidate: ScoredExcerpt = {
      rowIndex: i,
      row,
      score: evaluated.score,
      wordCount: evaluated.wordCount,
      occurrences: evaluated.occurrences,
      breakdown: evaluated.breakdown,
      clip: computeClipWindow(rows, i, trackDuration, AUDIO_CLIP_PADDING_SEC),
      containsExplicit: evaluated.containsExplicit
    };
    const existing = bestBySentence.get(key);
    if (!existing || candidate.score > existing.score) {
      bestBySentence.set(key, candidate);
    }
  }

  const all = [...bestBySentence.values()].sort((a, b) => b.score - a.score || a.rowIndex - b.rowIndex);
  const highQuality = all.filter(item => item.score >= 30);
  const pool = highQuality.length >= Math.min(4, all.length) ? highQuality : all;

  // Diversifica estrofes para cobrir diferentes partes da música
  const picked: ScoredExcerpt[] = [];
  const stanzaUsage = new Map<number, number>();
  for (const item of pool) {
    if (picked.length >= maxCount) break;
    const stanza = item.row.stanza ?? -1;
    const used = stanzaUsage.get(stanza) || 0;
    if (used >= 2 && pool.length > maxCount) continue;
    picked.push(item);
    stanzaUsage.set(stanza, used + 1);
  }
  for (const item of pool) {
    if (picked.length >= maxCount) break;
    if (!picked.includes(item)) picked.push(item);
  }

  return picked;
}
