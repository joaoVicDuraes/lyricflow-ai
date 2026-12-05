import type {
  ActivityRole,
  AnswerResult,
  AnswerVerification,
  BilingualExample,
  ChunkMasteryRecord,
  ClozeChallenge,
  GameSession,
  LessonGrade,
  LevelInfo,
  LyricRow,
  Rank,
  ScaffoldingLevel,
  Track,
  TrailStage,
  TrailStageProgress,
  UserProfile
} from './types.js';

export const PROFILE_KEY = 'lyricflow.profile.v1';
export const MAX_LIVES = 3;
export const XP_PER_LEVEL = 100;
export const MAX_CHUNK_HISTORY_ENTRIES = 120;

export type WordMorphBucket =
  | 'subj_be_re'
  | 'subj_will'
  | 'subj_have'
  | 'subj_would_had'
  | 'subj_is_has'
  | 'aux_neg'
  | 'conj_cause'
  | 'possessive_s'
  | 'modal_base'
  | 'aux_be_fin'
  | 'participle_past'
  | 'participle_pres'
  | 'ed'
  | 'ly'
  | 'verb_3s'
  | 'plural_s'
  | 'prep_particle'
  | 'adv_closed'
  | 'verb'
  | 'adj'
  | 'noun';

export interface ClozeChallengeOptions {
  mode?: 'reading' | 'listening';
  excludedAnswers?: ReadonlySet<string>;
}

export interface TypedFillEvaluation {
  correct: boolean;
  missingApostropheHint: boolean;
}

const STOPWORDS = new Set([
  'a','an','the','to','of','in','on','at','by','for','is','am','are','was','were','be',
  'it','its','he','she','we','us','me','my','you','your','they','them','our','his','her','their',
  'this','that','these','those','what','when','where','which','while','then','than',
  'and','or','but','if','so','as','do','no','oh','ah','ooh','yeah','la','na','da','uh'
]);

const LEADING_APOSTROPHE_CONTRACTIONS = new Set([
  "'cause", "'til", "'till", "'em", "'round", "'bout", "'n'", "'n", "'fore", "'neath", "'tween", "'tis", "'twas"
]);

const UNAMBIGUOUS_CONTRACTIONS = new Set([
  "don't", "can't", "won't", "didn't", "doesn't", "couldn't", "wouldn't", "shouldn't",
  "isn't", "aren't", "wasn't", "weren't", "haven't", "hasn't", "hadn't",
  "i'm", "i've", "you're", "you've", "you'll", "you'd", "we've",
  "they're", "they've", "they'll", "they'd",
  "that's", "there's", "what's", "who's", "let's", "ain't", "'cause"
]);

const IRREGULAR_SHORT_VERBS = new Set([
  'saw', 'met', 'had', 'did', 'got', 'ran', 'sat', 'let', 'put', 'cut', 'hit', 'won',
  'run', 'say', 'see', 'get', 'try', 'cry', 'fly', 'lie', 'die', 'pay', 'buy', 'ask', 'use', 'end', 'can'
]);

const PHRASAL_PARTICLES = new Set(['off', 'out', 'away', 'back', 'down', 'over', 'up', 'on']);

const PHRASAL_BASE_VERBS = new Set([
  'give', 'hold', 'wake', 'find', 'let', 'come', 'turn', 'work', 'figure', 'look', 'run',
  'count', 'break', 'pick', 'move', 'hang', 'stay', 'show', 'fall', 'grow', 'calm', 'slow',
  'get', 'end', 'carry', 'take', 'put', 'set', 'go', 'walk', 'back', 'shut', 'fade', 'reach',
  'gave', 'held', 'woke', 'found', 'came', 'broke', 'ran', 'fell', 'grew', 'got', 'took', 'went'
]);

// Sub-buckets sintáticos fechados de contrações
const SUBJ_BE_RE = new Set(["i'm", "you're", "we're", "they're"]);
const SUBJ_WILL = new Set(["i'll", "you'll", "he'll", "she'll", "we'll", "they'll", "it'll", "that'll", "there'll"]);
const SUBJ_HAVE = new Set(["i've", "you've", "we've", "they've"]);
const SUBJ_WOULD_HAD = new Set(["i'd", "you'd", "he'd", "she'd", "we'd", "they'd", "it'd", "that'd"]);
const SUBJ_IS_HAS = new Set([
  "he's", "she's", "it's", "that's", "there's", "here's", "what's", "who's", "where's", "when's", "how's"
]);
const AUX_NEG = new Set([
  "can't", "won't", "don't", "doesn't", "didn't", "couldn't", "wouldn't", "shouldn't",
  "isn't", "aren't", "wasn't", "weren't", "haven't", "hasn't", "hadn't", "ain't", 'cannot'
]);
const CONJ_CAUSE = new Set([
  "'cause", "'til", "'till", "let's", 'unless', 'though', 'although', 'while', 'since', 'because'
]);

const SEMI_MODALS = new Set(['gonna', 'wanna', 'gotta']);

const MODAL_BASE = new Set(['can', 'could', 'will', 'would', 'should', 'might', 'must', 'may', 'shall']);
const AUX_BE_FIN = new Set(['am', 'is', 'are', 'was', 'were']);

const PARTICIPLE_PAST = new Set([
  'been', 'seen', 'done', 'gone', 'born', 'known', 'made', 'found', 'told', 'said', 'heard',
  'given', 'taken', 'broken', 'chosen', 'spoken', 'written', 'forgotten', 'fallen', 'left',
  'lost', 'kept', 'held', 'felt', 'met', 'built', 'paid', 'sent', 'spent', 'grown', 'shown'
]);

// Particípios que NÃO são passado simples (evita "I been" / "I gone")
const PURE_PARTICIPLE_ONLY = new Set([
  'been', 'seen', 'done', 'gone', 'born', 'known', 'given', 'taken', 'broken', 'chosen',
  'spoken', 'written', 'forgotten', 'fallen', 'grown', 'shown'
]);

const PARTICIPLE_PRES = new Set([
  'being', 'having', 'doing', 'going', 'coming', 'running', 'waiting', 'trying', 'living',
  'feeling', 'thinking', 'looking', 'working', 'calling', 'falling', 'holding', 'knowing',
  'loving', 'missing', 'playing', 'saying', 'sleeping', 'staying', 'talking', 'walking',
  'watching', 'wearing', 'winning', 'wishing', 'fighting', 'hiding', 'drowning', 'choking',
  'joking', 'gaping'
]);

const VERB_3S = new Set([
  'comes', 'goes', 'makes', 'takes', 'gives', 'knows', 'feels', 'looks', 'flies', 'lasts',
  'hurts', 'compares', 'opens', 'keeps', 'wants', 'needs', 'seems', 'means', 'calls', 'falls',
  'holds', 'runs', 'stays', 'lives', 'loves', 'misses', 'says', 'sees', 'hears', 'tells',
  'asks', 'shows', 'turns', 'moves', 'works', 'starts', 'stops', 'gets', 'lets', 'puts',
  'plays', 'waits', 'breaks', 'speaks', 'stands', 'sits', 'loses', 'wins', 'brings', 'leaves',
  'finds', 'thinks', 'has', 'does', 'kills', 'drowns', 'burns', 'fades', 'shines', 'grows',
  'cries', 'dies', 'tries', 'lies', 'hides', 'sings', 'rings', 'beats', 'hits', 'sends',
  'spends', 'builds', 'pays', 'reads', 'writes', 'wears', 'cares', 'matters', 'begins',
  'finishes', 'changes', 'helps', 'walks', 'talks', 'watches', 'listens', 'learns', 'wakes',
  'sleeps', 'saves', 'wastes', 'reaches', 'steals', 'hopes', 'wishes', 'promises', 'believes',
  'remembers', 'forgets', 'chases', 'follows', 'carries', 'touches', 'kisses', 'passes',
  'crosses', 'counts', 'chokes', 'jokes', 'drops', 'hates', 'owns'
]);

const ADV_CLOSED = new Set([
  'never', 'always', 'ever', 'maybe', 'still', 'just', 'even', 'already', 'almost', 'again',
  'anymore', 'tonight', 'tomorrow', 'yesterday', 'here', 'there', 'now', 'away', 'soon', 'too',
  'also', 'only', 'really', 'very', 'much', 'more', 'less', 'enough', 'together', 'alone',
  'somewhere', 'anywhere', 'everywhere', 'nowhere', 'inside', 'outside', 'around', 'ahead',
  'aside', 'apart', 'forever', 'instead', 'well', 'better', 'best', 'once', 'twice', 'yet',
  'right', 'sometimes', 'whenever', 'however'
]);

const ADJ_WORDS = new Set([
  'blue', 'red', 'cold', 'warm', 'dark', 'bright', 'heavy', 'weak', 'strong', 'quiet',
  'loud', 'empty', 'full', 'high', 'deep', 'long', 'short', 'old', 'new', 'young', 'good',
  'bad', 'true', 'real', 'wrong', 'hard', 'easy', 'close', 'far', 'little', 'big', 'small',
  'happy', 'sad', 'mad', 'shy', 'calm', 'ready', 'sorry', 'sweaty', 'broke', 'dope', 'blinded',
  'bittersweet', 'uninvited', 'married', 'settled', 'clear', 'free', 'safe', 'late', 'early',
  'fast', 'slow', 'sweet', 'soft', 'wild', 'lost', 'stuck', 'tired', 'fine', 'okay', 'whole',
  'single', 'own', 'same', 'next', 'last', 'first', 'other', 'such',
  'alive', 'awake', 'asleep', 'afraid', 'scared', 'silent', 'lonely', 'friendly', 'lovely',
  'nervous', 'serious', 'famous', 'jealous', 'precious', 'obvious', 'dangerous', 'gorgeous',
  'crazy', 'golden', 'silver', 'black', 'white', 'green', 'dead', 'sure', 'glad', 'nice',
  'cool', 'hot', 'dry', 'wet', 'rich', 'poor', 'tall', 'wide', 'clean', 'dirty', 'cheap',
  'fresh', 'strange', 'weird', 'proud', 'rough', 'tough', 'quick', 'sharp', 'blind', 'numb',
  'drunk', 'pure', 'fair', 'bare', 'dear', 'sick', 'ill', 'wise'
]);

const NOT_ED = new Set([
  'bed', 'red', 'need', 'seed', 'feed', 'hundred', 'speed', 'bleed', 'breed', 'weed', 'deed',
  'reed', 'greed', 'creed', 'shed', 'sled', 'fled', 'bred', 'fed', 'led', 'wed', 'naked',
  'wicked', 'sacred'
]);

const NOT_ING = new Set([
  'thing', 'nothing', 'something', 'everything', 'anything', 'morning', 'evening', 'king',
  'ring', 'sing', 'bring', 'wing', 'spring', 'string', 'swing', 'sting', 'cling', 'fling',
  'sling', 'ceiling', 'darling', 'wedding', 'building'
]);

const NOT_LY = new Set([
  'only', 'family', 'lonely', 'friendly', 'early', 'holy', 'july', 'fly', 'sky', 'reply',
  'apply', 'supply', 'rely', 'ally', 'ugly', 'silly', 'belly', 'jelly', 'lily', 'lovely',
  'lively', 'daily', 'deadly', 'costly', 'likely', 'chilly'
]);

const NOT_PLURAL_S = new Set([
  'always', 'this', 'his', 'miss', 'glass', 'grass', 'class', 'pass', 'kiss', 'dress',
  'less', 'yes', 'us', 'was', 'has', 'across', 'guess', 'mess', 'bless', 'stress', 'press',
  'cross', 'loss', 'boss', 'toss', 'moss', 'focus', 'bus', 'plus', 'thus', 'gas', 'chaos',
  'canvas', 'atlas', 'bonus', 'minus', 'virus', 'status', 'serious', 'nervous', 'famous',
  'jealous', 'curious', 'precious', 'previous', 'obvious', 'dangerous', 'generous',
  'mysterious', 'various', 'gorgeous', 'perhaps', 'towards', 'besides', 'downstairs',
  'upstairs', 'afterwards', 'sometimes', 'nowadays', 'news', 'series', 'species', 'means',
  'thanks'
]);

const PREP_PARTICLE = new Set([
  'about', 'above', 'across', 'after', 'against', 'along', 'among', 'back', 'before', 'behind',
  'below', 'beneath', 'beside', 'between', 'beyond', 'down', 'during', 'from', 'into', 'near',
  'off', 'on', 'onto', 'out', 'over', 'past', 'through', 'toward', 'towards', 'under', 'until',
  'up', 'upon', 'with', 'within', 'without', "'round", "'bout"
]);

const IRREGULAR_PAST_SIMPLE = new Set([
  'knew', 'took', 'gave', 'got', 'went', 'came', 'saw', 'forgot', 'meant', 'ran', 'brought',
  'sang', 'rang', 'woke', 'slept', 'fell', 'broke', 'spoke', 'stood', 'sat', 'won', 'chose',
  'thought', 'stole', 'flew', 'rode', 'drove', 'shone', 'began', 'threw', 'caught', 'taught',
  'bought', 'fought', 'grew', 'drew', 'blew', 'lent', 'bent', 'drank', 'ate', 'became',
  'wrote', 'wore', 'tore', 'swore', 'laid', 'sold', 'shook', 'shot', 'sank', 'slid', 'struck',
  'swam', 'swung', 'understood', 'forgave', 'froze', 'rose', 'did', 'had'
]);

const COMMON_BASE_VERBS = new Set([
  'be', 'have', 'do', 'know', 'feel', 'stay', 'leave', 'wait', 'find', 'keep', 'make', 'take',
  'give', 'get', 'go', 'come', 'see', 'hear', 'try', 'believe', 'remember', 'forget', 'promise',
  'mean', 'seem', 'look', 'work', 'live', 'talk', 'say', 'help', 'hold', 'turn', 'move', 'walk',
  'run', 'start', 'stop', 'change', 'love', 'miss', 'wish', 'hope', 'let', 'put', 'bring',
  'sing', 'ring', 'listen', 'learn', 'show', 'watch', 'play', 'wake', 'sleep', 'fall', 'break',
  'speak', 'stand', 'sit', 'spend', 'lose', 'win', 'choose', 'tell', 'ask', 'call', 'save',
  'waste', 'need', 'want', 'think', 'meet', 'reach', 'steal', 'beat', 'hit', 'fly', 'cry',
  'die', 'lie', 'hide', 'ride', 'drive', 'shine', 'smile', 'burn', 'fade', 'heal', 'breathe',
  'chase', 'carry', 'follow', 'touch', 'kiss', 'bless', 'guess', 'pass', 'cross', 'count',
  'figure', 'begin', 'finish', 'throw', 'catch', 'teach', 'buy', 'fight', 'grow', 'draw',
  'blow', 'send', 'lend', 'bend', 'build', 'dream', 'dance', 'drink', 'eat', 'become', 'write',
  'read', 'wear', 'tear', 'swear', 'pay', 'lay', 'sell', 'shake', 'shoot', 'shut', 'sink',
  'slide', 'stick', 'strike', 'swim', 'swing', 'understand', 'forgive', 'freeze', 'rise',
  'reply', 'apply', 'supply', 'rely', 'use', 'end', 'lift', 'fill', 'slip', 'set', 'thank',
  'remain', 'sail', 'beg', 'judge', 'drown', 'kill', 'pray', 'snap', 'choke', 'joke', 'gape',
  'drop', 'open', 'hate', 'hurt', 'compare', 'care', 'matter'
]);

const FALLBACK_POOL_BY_BUCKET: Record<WordMorphBucket, readonly string[]> = {
  subj_be_re: ["i'm", "you're", "we're", "they're"],
  subj_will: ["i'll", "you'll", "he'll", "she'll", "we'll", "they'll"],
  subj_have: ["i've", "you've", "we've", "they've"],
  subj_would_had: ["i'd", "you'd", "he'd", "she'd", "we'd", "they'd"],
  subj_is_has: ["he's", "she's", "it's", "that's", "there's", "here's", "what's", "who's"],
  aux_neg: [
    "can't", "won't", "don't", "didn't", "couldn't", "wouldn't", "shouldn't", "doesn't",
    "isn't", "aren't", "wasn't", "weren't", "haven't", "hasn't", "hadn't"
  ],
  conj_cause: ["'cause", "'til", 'unless', 'though', 'while', 'since', 'before', 'when'],
  possessive_s: [
    "mom's", "dad's", "friend's", "city's", "world's", "time's", "heart's", "night's",
    "life's", "clock's"
  ],
  modal_base: ['can', 'could', 'will', 'would', 'should', 'might', 'must', 'may'],
  aux_be_fin: ['am', 'is', 'are', 'was', 'were'],
  participle_past: [
    'been', 'seen', 'done', 'gone', 'known', 'made', 'found', 'told', 'said', 'heard', 'given',
    'taken', 'broken', 'spoken', 'left', 'lost', 'kept', 'held', 'felt', 'grown', 'shown'
  ],
  participle_pres: [
    'waiting', 'running', 'falling', 'holding', 'calling', 'leaving', 'watching', 'fading',
    'walking', 'moving', 'turning', 'dreaming', 'chasing', 'breathing', 'living', 'feeling',
    'thinking', 'looking', 'staying', 'talking'
  ],
  ed: [
    'waited', 'called', 'turned', 'walked', 'stayed', 'played', 'faded', 'looked', 'moved',
    'tried', 'missed', 'saved', 'changed', 'promised', 'hoped', 'lived', 'loved', 'learned'
  ],
  ly: [
    'slowly', 'softly', 'quietly', 'suddenly', 'deeply', 'brightly', 'gently', 'clearly',
    'barely', 'truly', 'simply', 'briefly', 'finally', 'calmly'
  ],
  verb_3s: [
    'comes', 'goes', 'makes', 'takes', 'gives', 'knows', 'feels', 'looks', 'keeps', 'wants',
    'needs', 'seems', 'calls', 'falls', 'holds', 'runs', 'stays', 'lives', 'loves', 'turns',
    'moves', 'works', 'waits', 'finds', 'thinks'
  ],
  plural_s: [
    'lights', 'dreams', 'shadows', 'hands', 'friends', 'nights', 'voices', 'places',
    'moments', 'stories', 'secrets', 'promises', 'memories', 'stars', 'things', 'days',
    'eyes', 'words'
  ],
  prep_particle: [
    'before', 'without', 'through', 'between', 'behind', 'beyond', 'across', 'under', 'over',
    'down', 'after', 'into', 'from', 'with'
  ],
  adv_closed: [
    'never', 'always', 'still', 'again', 'tonight', 'here', 'there', 'now', 'away', 'soon',
    'alone', 'together', 'forever', 'inside', 'outside', 'around', 'back', 'home', 'already',
    'almost', 'anymore', 'maybe'
  ],
  verb: [
    'feel', 'know', 'stay', 'leave', 'wait', 'find', 'keep', 'hold', 'fall', 'save', 'call',
    'move', 'turn', 'wake', 'fade', 'break', 'remember', 'believe', 'live', 'come', 'give',
    'take', 'make', 'tell'
  ],
  adj: [
    'cold', 'warm', 'dark', 'bright', 'quiet', 'empty', 'high', 'deep', 'long', 'short',
    'strong', 'weak', 'real', 'true', 'wrong', 'hard', 'easy', 'calm', 'ready', 'clear',
    'free', 'safe', 'sweet', 'soft', 'wild'
  ],
  noun: [
    'night', 'heart', 'dream', 'world', 'voice', 'home', 'mind', 'time', 'fire', 'rain',
    'song', 'moment', 'chance', 'truth', 'reason', 'story', 'memory', 'city', 'place',
    'friend', 'shadow', 'day', 'life', 'way'
  ]
};

const READING_AMBIGUOUS_GROUPS: readonly (readonly string[])[] = [
  // Pares de polaridade e modalidade igualmente plausíveis sem áudio
  ['can', "can't", 'cannot'],
  ['will', "won't"],
  ['do', "don't"],
  ['did', "didn't"],
  ['does', "doesn't"],
  ['is', "isn't"],
  ['are', "aren't"],
  ['was', "wasn't"],
  ['were', "weren't"],
  ['have', "haven't"],
  ['has', "hasn't"],
  ['had', "hadn't"],
  ['could', "couldn't"],
  ['would', "wouldn't"],
  ['should', "shouldn't"],
  ['can', 'could'],
  ['will', 'would'],
  ['may', 'might'],
  ["won't", "can't", 'cannot'],
  ["don't", "didn't"],
  // Quase-sinônimos e estruturas próximas
  ['want', 'need'],
  ['wanted', 'needed'],
  ['wants', 'needs'],
  ['love', 'like'],
  ['loved', 'liked'],
  ['loves', 'likes'],
  ['called', 'supposed'],
  ['till', 'until', "'til", "'till"],
  ["'cause", 'because'],
  ['gonna', 'wanna'],
  ['maybe', 'perhaps'],
  ['start', 'begin'],
  ['started', 'began'],
  ['starting', 'beginning'],
  ['end', 'finish'],
  ['ended', 'finished'],
  ['big', 'large', 'huge'],
  ['small', 'little', 'tiny'],
  ['happy', 'glad', 'joyful'],
  ['sad', 'unhappy'],
  ['fast', 'quick', 'rapid'],
  ['hard', 'difficult', 'tough'],
  ['speak', 'talk'],
  ['speaking', 'talking'],
  ['spoke', 'talked'],
  ['look', 'see', 'watch'],
  ['hear', 'listen'],
  ['stay', 'remain'],
  ['afraid', 'scared'],
  ['quiet', 'silent'],
  ['close', 'near'],
  ['right', 'correct', 'write'],
  // Homófonos
  ['there', 'their', "they're"],
  ['your', "you're"],
  ['its', "it's"],
  ['to', 'too', 'two'],
  ['here', 'hear'],
  ['know', 'no'],
  ['where', 'were'],
  ['wait', 'weight'],
  ['break', 'brake'],
  ['peace', 'piece'],
  ['night', 'knight'],
  ['sea', 'see'],
  ['sun', 'son'],
  ['way', 'weigh'],
  ['weak', 'week'],
  ['hour', 'our'],
  ['bare', 'bear'],
  ['die', 'dye'],
  ['fair', 'fare'],
  ['heal', 'heel'],
  ['hole', 'whole'],
  ['made', 'maid'],
  ['mail', 'male'],
  ['meet', 'meat'],
  ['plain', 'plane'],
  ['rain', 'reign'],
  ['road', 'rode'],
  ['sail', 'sale'],
  ['scene', 'seen'],
  ['steal', 'steel'],
  ['tail', 'tale'],
  ['wear', 'where']
];

// Em listening, bloqueia apenas variantes ortográficas/foneticamente idênticas ou homófonos indistinguíveis no áudio
const LISTENING_BLOCKED_GROUPS: readonly (readonly string[])[] = [
  ['yea', 'yeah'],
  ["'til", "'till", 'til', 'till'],
  ['gray', 'grey'],
  ['okay', 'ok'],
  ['here', 'hear'],
  ['there', 'their', "they're"],
  ['your', "you're"],
  ['its', "it's"],
  ['to', 'too', 'two'],
  ['know', 'no'],
  ['wait', 'weight'],
  ['break', 'brake'],
  ['peace', 'piece'],
  ['night', 'knight'],
  ['sea', 'see'],
  ['sun', 'son'],
  ['way', 'weigh'],
  ['weak', 'week'],
  ['hour', 'our'],
  ['bare', 'bear'],
  ['die', 'dye'],
  ['fair', 'fare'],
  ['heal', 'heel'],
  ['hole', 'whole'],
  ['made', 'maid'],
  ['mail', 'male'],
  ['meet', 'meat'],
  ['plain', 'plane'],
  ['rain', 'reign'],
  ['road', 'rode'],
  ['sail', 'sale'],
  ['scene', 'seen'],
  ['steal', 'steel'],
  ['tail', 'tale'],
  ['right', 'write']
];

const LISTENING_CONFUSABLE_GROUPS: readonly (readonly string[])[] = [
  // Contractions & negatives (passarão sempre por isSyntacticallyCompatible)
  ['can', "can't"],
  ['will', "won't"],
  ['could', "couldn't"],
  ['would', "wouldn't"],
  ["don't", "didn't", "won't", "doesn't"],
  ["won't", "couldn't", "wouldn't", "shouldn't"],
  ["you're", "we're", "they're"],
  ["i'll", "you'll", "we'll", "they'll", "i'd"],
  ["i've", "you've", "we've", "they've", "i'd"],
  ["he's", "she's", "it's", "that's"],
  ["ain't", "isn't", "aren't"],
  ["couldn't", "wouldn't", "shouldn't"],
  ['called', 'supposed'],
  // Minimal pairs /iː/-/ɪ/
  ['leave', 'live', 'lift'],
  ['feel', 'fill', 'fell'],
  ['sleep', 'slip', 'slipped'],
  ['reach', 'rich', 'real'],
  ['seat', 'sit', 'set'],
  ['heat', 'hit', 'hat'],
  ['beat', 'bit', 'bet'],
  ['deep', 'dip', 'keep'],
  ['feet', 'fit', 'felt'],
  ['cheap', 'chip', 'keep'],
  ['steal', 'still'],
  // /θ/-/t/ and dental fricatives
  ['thought', 'taught', 'caught', 'brought'],
  ['through', 'true', 'threw', 'truth'],
  ['three', 'tree', 'free'],
  ['think', 'sink', 'thing', 'thank'],
  ['nothing', 'knowing', 'loving'],
  ['together', 'forever', 'weather'],
  // Common PT-BR listening confusables
  ['know', 'now', 'new'],
  ['where', 'were', 'wear', "we're"],
  ['right', 'night', 'light', 'bright', 'sight', 'fight'],
  ['hear', 'near', 'fear'],
  ['heart', 'hard', 'part', 'start'],
  ['walked', 'walk', 'work', 'woke'],
  ['world', 'word', 'work', 'would'],
  ['wait', 'wake', 'way'],
  ['stay', 'say', 'day', 'way', 'play'],
  ['away', 'awake', 'always', 'alone'],
  ['rain', 'pain', 'train', 'remain', 'chain'],
  ['hold', 'old', 'cold', 'gold', 'told'],
  ['fall', 'call', 'all', 'wall', 'small'],
  ['time', 'mind', 'fine', 'line', 'shine', 'find'],
  ['friend', 'end', 'send', 'bend', 'spend'],
  ['friends', 'ends', 'sends', 'hands'],
  ['tonight', 'bright', 'light', 'midnight'],
  ['midnight', 'sunlight', 'tonight', 'daylight'],
  ['never', 'ever', 'better', 'forever'],
  ['alone', 'along', 'home', 'hold'],
  ['remember', 'forever', 'together', 'whenever'],
  ['waiting', 'waking', 'fading', 'chasing'],
  ['running', 'coming', 'loving', 'nothing'],
  ['dancing', 'chasing', 'fading', 'waiting'],
  ['shadows', 'windows', 'echoes', 'follows'],
  ['count', 'found', 'sound', 'around', 'ground'],
  ['figure', 'bigger', 'trigger', 'finger'],
  ['someone', 'something', 'somehow', 'sometimes'],
  ['better', 'never', 'letter', 'matter'],
  ['used', 'lose', 'choose', 'moved'],
  ['need', 'mean', 'keep', 'feel'],
  ['been', 'seen', 'done', 'gone']
];

function buildGroupLookup(groups: readonly (readonly string[])[]): Map<string, Set<string>> {
  const map = new Map<string, Set<string>>();
  for (const group of groups) {
    for (const word of group) {
      let set = map.get(word);
      if (!set) {
        set = new Set<string>();
        map.set(word, set);
      }
      for (const peer of group) {
        if (peer !== word) set.add(peer);
      }
    }
  }
  return map;
}

const READING_AMBIGUOUS_MAP = buildGroupLookup(READING_AMBIGUOUS_GROUPS);
const LISTENING_BLOCKED_MAP = buildGroupLookup(LISTENING_BLOCKED_GROUPS);
const LISTENING_CONFUSABLE_MAP = buildGroupLookup(LISTENING_CONFUSABLE_GROUPS);

export function normalizeBilingualExample(item: BilingualExample | string): BilingualExample {
  if (item && typeof item === 'object') {
    return {
      en: typeof item.en === 'string' ? item.en.trim() : '',
      pt: typeof item.pt === 'string' ? item.pt.trim() : ''
    };
  }
  const trimmed = typeof item === 'string' ? item.trim() : '';
  if (!trimmed) return {en: '', pt: ''};
  const match = /\s*[—–]\s*|\s+-\s+/.exec(trimmed);
  if (!match) return {en: trimmed, pt: ''};
  return {
    en: trimmed.slice(0, match.index).trim(),
    pt: trimmed.slice(match.index + match[0].length).trim()
  };
}

export function classifyWordBucket(rawWord: string): WordMorphBucket {
  const w = normalizeAnswer(rawWord);
  if (!w) return 'noun';
  if (SUBJ_BE_RE.has(w)) return 'subj_be_re';
  if (SUBJ_WILL.has(w)) return 'subj_will';
  if (SUBJ_HAVE.has(w)) return 'subj_have';
  if (SUBJ_WOULD_HAD.has(w)) return 'subj_would_had';
  if (SUBJ_IS_HAS.has(w)) return 'subj_is_has';
  if (AUX_NEG.has(w)) return 'aux_neg';
  if (CONJ_CAUSE.has(w)) return 'conj_cause';
  if (/^[a-z]{2,}in'$/.test(w)) return 'participle_pres';
  if (PREP_PARTICLE.has(w)) return 'prep_particle';
  if (/^[a-z]{2,}'s$/.test(w)) return 'possessive_s';
  if (MODAL_BASE.has(w) || SEMI_MODALS.has(w)) return 'modal_base';
  if (AUX_BE_FIN.has(w)) return 'aux_be_fin';
  if (PARTICIPLE_PAST.has(w)) return 'participle_past';
  if (PARTICIPLE_PRES.has(w)) return 'participle_pres';
  if (ADV_CLOSED.has(w)) return 'adv_closed';
  if (ADJ_WORDS.has(w)) return 'adj';
  if (VERB_3S.has(w)) return 'verb_3s';
  if (IRREGULAR_PAST_SIMPLE.has(w)) return 'ed';
  if (w.length >= 5 && w.endsWith('ing') && !NOT_ING.has(w)) return 'participle_pres';
  if (w.length >= 4 && w.endsWith('ed') && !NOT_ED.has(w)) return 'ed';
  if (w.length >= 4 && w.endsWith('ly') && !NOT_LY.has(w)) return 'ly';
  if (COMMON_BASE_VERBS.has(w)) return 'verb';
  if (
    w.length >= 4 &&
    w.endsWith('s') &&
    !w.endsWith('ss') &&
    !w.endsWith('us') &&
    !w.endsWith('is') &&
    !w.endsWith('ous') &&
    !NOT_PLURAL_S.has(w)
  ) {
    return 'plural_s';
  }
  return 'noun';
}

const POSSESSIVE_DETERMINERS = new Set(['my', 'your', 'our', 'their', 'his', 'her', 'its']);
const HAVE_PREV = new Set(['have', 'has', 'had', "i've", "you've", "we've", "they've", "haven't", "hasn't", "hadn't"]);
const MODAL_AUX_PREV = new Set([
  'will', "won't", 'can', "can't", 'cannot', 'could', "couldn't", 'would', "wouldn't",
  'should', "shouldn't", 'must', 'might', 'may', 'shall', 'do', "don't", 'does', "doesn't",
  'did', "didn't", "i'll", "you'll", "he'll", "she'll", "we'll", "they'll", "let's",
  'gonna', 'wanna', 'gotta'
]);
const DIRECT_SUBJECTS = new Set(['i', 'you', 'we', 'they', 'he', 'she']);
const NON_3P_SUBJECTS = new Set(['i', 'you', 'we', 'they']);
const SINGULAR_3P_SUBJECTS = new Set(['he', 'she', 'it', 'that', 'this', 'someone', 'everyone', 'nobody', 'nothing']);
const DETERMINERS = new Set([
  'this', 'that', 'a', 'an', 'the', 'my', 'your', 'our', 'their', 'his', 'her', 'no',
  'every', 'some', 'any', 'another', 'each', 'more'
]);
const BEFORE_BEEN_CONTRACTIONS = new Set([
  "i've", "you've", "we've", "they've", "i'd", "you'd", "he'd", "she'd", "we'd", "they'd",
  "he's", "she's", "it's", "that's", "there's", "here's", "what's", "who's"
]);
const BEFORE_BEEN_AUX = new Set(['have', 'has', 'had', "haven't", "hasn't", "hadn't"]);
const SUBJ_BEFORE_BE = new Set([
  "i'll", "you'll", "he'll", "she'll", "we'll", "they'll",
  "i'd", "you'd", "he'd", "she'd", "we'd", "they'd"
]);
const MODAL_BEFORE_BE = new Set([
  'will', 'would', 'could', 'should', 'can', 'might', 'must', 'may', 'shall',
  "won't", "can't", "couldn't", "wouldn't", "shouldn't", 'cannot'
]);
const BE_LOCATIVE_ADVERBS = new Set([
  'there', 'here', 'back', 'around', 'home', 'near', 'away', 'inside', 'outside',
  'alone', 'together', 'forever'
]);
const SUBJ_BE_IS_BEFORE_PRED = new Set([
  "i'm", "you're", "we're", "they're", "he's", "she's", "it's", "that's"
]);
const AUX_NEG_BASE_VERB = new Set([
  "can't", "won't", "don't", "doesn't", "didn't", "couldn't", "wouldn't", "shouldn't", 'cannot'
]);
const AUX_NEG_BE = new Set(["isn't", "aren't", "wasn't", "weren't", "ain't"]);
const AUX_NEG_HAVE = new Set(["haven't", "hasn't", "hadn't"]);
const CONJ_CAUSE_COMPAT = new Set([
  "'cause", "'til", "'till", 'unless', 'though', 'while', 'since', 'before', 'after', 'when'
]);

export function isSyntacticallyCompatible(
  prevToken: string | undefined,
  nextToken: string | undefined,
  candidate: string,
  answer: string,
  mode: 'reading' | 'listening' = 'reading'
): boolean {
  const prev = prevToken ? normalizeAnswer(prevToken) : '';
  const next = nextToken ? normalizeAnswer(nextToken) : '';
  const cand = normalizeAnswer(candidate);
  const ans = normalizeAnswer(answer);
  if (!cand || !ans || cand === ans) return false;

  const ansBucket = classifyWordBucket(ans);
  const candBucket = classifyWordBucket(cand);

  // Nunca misturar possessivos 's com contrações pronominais ou outras classes
  if ((ansBucket === 'possessive_s') !== (candBucket === 'possessive_s')) return false;

  // Semi-modais (gonna/wanna/gotta) nunca vazam para outras classes
  if (SEMI_MODALS.has(cand) || SEMI_MODALS.has(ans)) {
    return SEMI_MODALS.has(cand) && SEMI_MODALS.has(ans);
  }

  // Determinantes possessivos (their, your, its...) nunca competem com não-determinantes
  if (POSSESSIVE_DETERMINERS.has(cand) || POSSESSIVE_DETERMINERS.has(ans)) {
    return POSSESSIVE_DETERMINERS.has(cand) && POSSESSIVE_DETERMINERS.has(ans);
  }

  // let's não entra como distrator genérico
  if (cand === "let's" && ans !== "let's") return false;
  if (ans === "let's") {
    return Boolean(next && classifyWordBucket(next) === 'verb' && SUBJ_BEFORE_BE.has(cand));
  }

  // Concordância sujeito-auxiliar/verbo quando há sujeito pronominal imediato
  if (NON_3P_SUBJECTS.has(prev)) {
    if (cand === "doesn't" || cand === "isn't" || cand === "hasn't" || cand === 'is' || cand === 'has' || cand === 'does' || candBucket === 'verb_3s') {
      return false;
    }
    if (prev !== 'i' && (cand === 'am' || cand === 'was' || cand === "wasn't")) return false;
    if (prev === 'i' && (cand === 'are' || cand === "aren't" || cand === 'were' || cand === "weren't")) return false;
  } else if (SINGULAR_3P_SUBJECTS.has(prev)) {
    if (cand === "don't" || cand === "aren't" || cand === "weren't" || cand === "haven't" || cand === 'am' || cand === 'are' || cand === 'were' || cand === 'have' || cand === 'do') {
      return false;
    }
  }

  // 1. Antes de "been" (_____ been)
  if (next === 'been') {
    if (BEFORE_BEEN_CONTRACTIONS.has(ans)) return BEFORE_BEEN_CONTRACTIONS.has(cand);
    if (BEFORE_BEEN_AUX.has(ans)) return BEFORE_BEEN_AUX.has(cand);
    if (ansBucket === 'adv_closed' || ansBucket === 'ly') {
      return candBucket === 'adv_closed' || candBucket === 'ly';
    }
    return false;
  }

  // 2. Antes de "be" (_____ be)
  if (next === 'be') {
    if (SUBJ_BEFORE_BE.has(ans)) return SUBJ_BEFORE_BE.has(cand);
    if (MODAL_BEFORE_BE.has(ans)) {
      if (mode === 'reading' && candBucket !== ansBucket) return false;
      return MODAL_BEFORE_BE.has(cand);
    }
    if (ansBucket === 'adv_closed' || ansBucket === 'ly') {
      return candBucket === 'adv_closed' || candBucket === 'ly';
    }
  }

  // 3. Após have/has/had/i've/you've/we've/they've (I've _____)
  if (HAVE_PREV.has(prev)) {
    if (ansBucket === 'participle_past' || ansBucket === 'ed') {
      return candBucket === 'participle_past' || candBucket === 'ed';
    }
    if (ansBucket === 'adv_closed' || ansBucket === 'ly') {
      return candBucket === 'adv_closed' || candBucket === 'ly';
    }
  }

  // 4. Após "be" (I'll be _____) ou auxiliar finito de "be" (am/is/are/was/were _____)
  if (prev === 'be') {
    if (BE_LOCATIVE_ADVERBS.has(ans)) return BE_LOCATIVE_ADVERBS.has(cand);
    if (ansBucket === 'adj') return candBucket === 'adj';
    if (ansBucket === 'participle_pres') return candBucket === 'participle_pres';
    if (ansBucket === 'participle_past' || ansBucket === 'ed') {
      if (IRREGULAR_PAST_SIMPLE.has(cand)) return false;
      return candBucket === 'participle_past' || candBucket === 'ed';
    }
  }
  if (AUX_BE_FIN.has(prev) && (ansBucket === 'participle_past' || ansBucket === 'ed')) {
    if (IRREGULAR_PAST_SIMPLE.has(cand)) return false;
    return candBucket === 'participle_past' || candBucket === 'ed';
  }

  // 5. Após modal/auxiliar/to (e "not" antes de verbo base)
  if (MODAL_AUX_PREV.has(prev)) {
    if (ansBucket === 'adv_closed' || ansBucket === 'ly') {
      return candBucket === 'adv_closed' || candBucket === 'ly';
    }
    if (ansBucket === 'verb') {
      return candBucket === 'verb';
    }
  }
  if (prev === 'to') {
    if (ansBucket === 'verb') return candBucket === 'verb';
    if (ansBucket === 'noun') return candBucket === 'noun';
    if (ansBucket === 'plural_s') return candBucket === 'plural_s';
    if (ansBucket === 'adj') return candBucket === 'adj';
  }
  if (prev === 'not' && ansBucket === 'verb') {
    return candBucket === 'verb';
  }

  // 6. Antes de adjetivo ou particípio (when _____ gone)
  const nextBucket = next ? classifyWordBucket(next) : null;
  if (next && (nextBucket === 'adj' || nextBucket === 'participle_past' || nextBucket === 'participle_pres' || nextBucket === 'ed')) {
    if (ansBucket === 'subj_be_re' || ansBucket === 'subj_is_has') {
      if (SUBJ_BE_IS_BEFORE_PRED.has(ans)) return SUBJ_BE_IS_BEFORE_PRED.has(cand);
      return candBucket === 'subj_is_has';
    }
  }

  // 7. Antes de verbo base (I _____ go on)
  if (next && nextBucket === 'verb') {
    if (ansBucket === 'aux_neg') {
      if (mode === 'listening' && candBucket === 'modal_base') return true;
      return AUX_NEG_BASE_VERB.has(cand);
    }
    if (ansBucket === 'modal_base') {
      if (mode === 'listening' && AUX_NEG_BASE_VERB.has(cand)) return true;
      return candBucket === 'modal_base';
    }
  }

  // 8. Após sujeito direto (I/you/we/they/he/she + _____)
  if (DIRECT_SUBJECTS.has(prev)) {
    if (ansBucket === 'verb') return candBucket === 'verb';
    if (ansBucket === 'verb_3s') return candBucket === 'verb_3s';
    if (ansBucket === 'ed') return candBucket === 'ed';
    if (ansBucket === 'participle_past') {
      if (PURE_PARTICIPLE_ONLY.has(cand)) return false;
      return candBucket === 'participle_past' || candBucket === 'ed';
    }
    if (ansBucket === 'modal_base') {
      return candBucket === 'modal_base' || (mode === 'listening' && AUX_NEG_BASE_VERB.has(cand));
    }
    if (ansBucket === 'aux_neg') {
      if (AUX_NEG_BE.has(ans)) return AUX_NEG_BE.has(cand);
      if (AUX_NEG_HAVE.has(ans)) return AUX_NEG_HAVE.has(cand);
      if (mode === 'listening' && candBucket === 'modal_base') return true;
      return AUX_NEG_BASE_VERB.has(cand);
    }
  }

  // 9. Após determinante (This _____ is, the _____ flies, No more _____)
  if (DETERMINERS.has(prev)) {
    if (ansBucket === 'noun') return candBucket === 'noun';
    if (ansBucket === 'plural_s') return candBucket === 'plural_s';
    if (ansBucket === 'adj') return candBucket === 'adj';
    if (ansBucket === 'participle_pres') return candBucket === 'participle_pres';
  }

  // 10. Compatibilidade fechada por sub-bucket para os demais contextos
  if (ansBucket === 'conj_cause') {
    return CONJ_CAUSE_COMPAT.has(cand);
  }
  if (ansBucket === 'aux_neg') {
    if (AUX_NEG_BE.has(ans)) return AUX_NEG_BE.has(cand);
    if (AUX_NEG_HAVE.has(ans)) return AUX_NEG_HAVE.has(cand);
    if (mode === 'listening' && candBucket === 'modal_base') return true;
    return AUX_NEG_BASE_VERB.has(cand);
  }
  if (ansBucket === 'modal_base' && mode === 'listening' && AUX_NEG_BASE_VERB.has(cand)) {
    return true;
  }
  return candBucket === ansBucket;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export function todayKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function yesterdayKey(date = new Date()): string {
  const prev = new Date(date.getFullYear(), date.getMonth(), date.getDate() - 1);
  return todayKey(prev);
}

export function levelFromXp(xp = 0): LevelInfo {
  const safe = Math.max(0, Math.floor(Number(xp) || 0));
  const level = Math.floor(safe / XP_PER_LEVEL) + 1;
  const current = safe % XP_PER_LEVEL;
  return {level, xp: safe, current, needed: XP_PER_LEVEL, pct: Math.round((current / XP_PER_LEVEL) * 100)};
}

const SCAFFOLDING_LEVELS: readonly ScaffoldingLevel[] = ['beginner', 'guided', 'independent'];

function isScaffoldingLevel(value: unknown): value is ScaffoldingLevel {
  return typeof value === 'string' && (SCAFFOLDING_LEVELS as readonly string[]).includes(value);
}

function sanitizeChunkHistory(raw: unknown): Record<string, ChunkMasteryRecord> | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const entries = Object.entries(raw as Record<string, unknown>);
  const out: Record<string, ChunkMasteryRecord> = {};
  let validCount = 0;
  for (const [key, value] of entries) {
    if (!key.trim() || !value || typeof value !== 'object') continue;
    const rec = value as Partial<ChunkMasteryRecord>;
    if (typeof rec.chunk !== 'string' || !rec.chunk.trim()) continue;
    const attempts = Math.max(0, Math.floor(Number(rec.attempts) || 0));
    const correct = Math.min(attempts, Math.max(0, Math.floor(Number(rec.correct) || 0)));
    const lastScaffolding: ScaffoldingLevel = isScaffoldingLevel(rec.lastScaffolding) ? rec.lastScaffolding : 'guided';
    const lastSeenAt = typeof rec.lastSeenAt === 'string' && rec.lastSeenAt ? rec.lastSeenAt : '';
    out[key] = {
      chunk: rec.chunk.trim(),
      attempts,
      correct,
      lastScaffolding,
      lastSeenAt
    };
    validCount++;
  }
  return validCount > 0 ? out : undefined;
}

export function defaultProfile(): UserProfile {
  return {xp: 0, streak: 0, lastStudyDate: '', tracks: {}, trailProgress: {}};
}

export function loadProfile(storage: StorageLike | undefined = globalThis.localStorage): UserProfile {
  try {
    const raw = storage?.getItem?.(PROFILE_KEY);
    if (!raw) return defaultProfile();
    const parsed = JSON.parse(raw) as Partial<UserProfile>;
    const profile: UserProfile = {
      xp: Math.max(0, Math.floor(Number(parsed?.xp) || 0)),
      streak: Math.max(0, Math.floor(Number(parsed?.streak) || 0)),
      lastStudyDate: typeof parsed?.lastStudyDate === 'string' ? parsed.lastStudyDate : '',
      tracks: parsed?.tracks && typeof parsed.tracks === 'object' ? parsed.tracks : {},
      trailProgress: parsed?.trailProgress && typeof parsed.trailProgress === 'object' ? parsed.trailProgress : {}
    };
    if (isScaffoldingLevel(parsed?.preferredScaffolding)) {
      profile.preferredScaffolding = parsed.preferredScaffolding;
    }
    const chunkHistory = sanitizeChunkHistory(parsed?.chunkHistory);
    if (chunkHistory) {
      profile.chunkHistory = chunkHistory;
    }
    return profile;
  } catch {
    return defaultProfile();
  }
}

export function setPreferredScaffolding(profile: UserProfile, level: ScaffoldingLevel): UserProfile {
  if (!isScaffoldingLevel(level)) return profile;
  return {
    ...profile,
    tracks: {...(profile.tracks || {})},
    trailProgress: {...(profile.trailProgress || {})},
    ...(profile.chunkHistory ? {chunkHistory: {...profile.chunkHistory}} : {}),
    preferredScaffolding: level
  };
}

export function recordChunkPerformance(
  profile: UserProfile,
  chunk: string,
  isCorrect: boolean,
  scaffolding: ScaffoldingLevel,
  date = new Date()
): UserProfile {
  const cleaned = String(chunk || '').trim();
  const key = cleaned
    .replace(/[\u2018\u2019\u02BC]/g, "'")
    .toLowerCase()
    .replace(/\s+/g, ' ');
  if (!key) return profile;

  const prevHistory = profile.chunkHistory ? {...profile.chunkHistory} : {};
  const prev = prevHistory[key];
  const seenAt = date.toISOString();
  prevHistory[key] = {
    chunk: cleaned,
    attempts: (prev?.attempts ?? 0) + 1,
    correct: (prev?.correct ?? 0) + (isCorrect ? 1 : 0),
    lastScaffolding: isScaffoldingLevel(scaffolding) ? scaffolding : 'guided',
    lastSeenAt: seenAt
  };

  const keys = Object.keys(prevHistory);
  let nextHistory = prevHistory;
  if (keys.length > MAX_CHUNK_HISTORY_ENTRIES) {
    const sorted = Object.entries(prevHistory).sort((a, b) => {
      if (a[0] === key) return -1;
      if (b[0] === key) return 1;
      return b[1].lastSeenAt.localeCompare(a[1].lastSeenAt);
    });
    nextHistory = Object.fromEntries(sorted.slice(0, MAX_CHUNK_HISTORY_ENTRIES));
  }

  return {
    ...profile,
    tracks: {...(profile.tracks || {})},
    trailProgress: {...(profile.trailProgress || {})},
    chunkHistory: nextHistory
  };
}

export function saveProfile(profile: UserProfile, storage: StorageLike | undefined = globalThis.localStorage): void {
  try {
    storage?.setItem?.(PROFILE_KEY, JSON.stringify(profile));
  } catch {
    // ignore quota/private-mode errors
  }
}

export function recordXp(profile: UserProfile, amount: number, date = new Date()): UserProfile {
  const gain = Math.max(0, Math.floor(Number(amount) || 0));
  const next: UserProfile = {
    ...profile,
    tracks: {...(profile.tracks || {})},
    trailProgress: {...(profile.trailProgress || {})}
  };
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

const RANK_ORDER: Record<Rank, number> = {C: 1, B: 2, A: 3, S: 4};

export function starsFromRank(rank: Rank): number {
  if (rank === 'S' || rank === 'A') return 3;
  if (rank === 'B') return 2;
  return 1;
}

export function isStageUnlocked(
  stages: TrailStage[],
  index: number,
  trailProgress: Record<string, TrailStageProgress>
): boolean {
  if (index <= 0) return true;
  const prev = stages[index - 1];
  if (!prev) return false;
  const done = trailProgress[prev.id];
  return Boolean(done && done.accuracy >= prev.minAccuracy);
}

function isLessonCompleted(grade: Pick<LessonGrade, 'completed' | 'total'>): boolean {
  const total = Number(grade.total);
  const completed = Number(grade.completed);
  return Number.isFinite(total) && Number.isFinite(completed) && total > 0 && completed >= total;
}

export function recordTrailStage(
  profile: UserProfile,
  stageId: string,
  grade: Pick<LessonGrade, 'rank' | 'accuracy' | 'completed' | 'total'> & {verifiedAttempts?: number}
): UserProfile {
  if (!stageId || !grade || !isLessonCompleted(grade)) return profile;
  if (grade.verifiedAttempts !== undefined && grade.verifiedAttempts <= 0) return profile;
  const trailProgress = {...(profile.trailProgress || {})};
  const prev = trailProgress[stageId];
  const betterRank = !prev || (RANK_ORDER[grade.rank] || 0) > (RANK_ORDER[prev.rank] || 0);
  const betterAcc = !prev || grade.accuracy > (prev.accuracy || 0);
  const rank = betterRank ? grade.rank : prev.rank;
  trailProgress[stageId] = {
    rank,
    accuracy: betterAcc ? grade.accuracy : prev.accuracy,
    stars: Math.max(starsFromRank(rank), prev?.stars || 0),
    completedAt: todayKey()
  };
  return {...profile, trailProgress};
}

export function recordTrackScore(
  profile: UserProfile,
  trackId: string,
  grade: Pick<LessonGrade, 'rank' | 'accuracy' | 'completed' | 'total'>,
  meta?: Partial<Pick<Track, 'title' | 'artist' | 'cover' | 'uri' | 'album' | 'duration'>>
): UserProfile {
  if (!trackId || !grade || !isLessonCompleted(grade)) return profile;
  const tracks = {...(profile.tracks || {})};
  const prev = tracks[trackId];
  const betterRank = !prev || (RANK_ORDER[grade.rank] || 0) > (RANK_ORDER[prev.rank] || 0);
  const betterAcc = !prev || grade.accuracy > (prev.accuracy || 0);
  tracks[trackId] = {
    rank: betterRank ? grade.rank : prev.rank,
    accuracy: betterAcc ? grade.accuracy : prev.accuracy,
    completed: Math.max(grade.completed || 0, prev?.completed || 0),
    total: grade.total || prev?.total || 0,
    updatedAt: todayKey(),
    title: meta?.title ?? prev?.title,
    artist: meta?.artist ?? prev?.artist,
    cover: meta?.cover ?? prev?.cover,
    uri: meta?.uri ?? prev?.uri,
    album: meta?.album ?? prev?.album,
    duration: meta?.duration ?? prev?.duration
  };
  return {...profile, tracks};
}

export function createSession(totalStanzas = 0): GameSession {
  return {
    totalStanzas: Math.max(0, Number(totalStanzas) || 0),
    lives: MAX_LIVES,
    maxLives: MAX_LIVES,
    xp: 0,
    combo: 0,
    bestCombo: 0,
    correct: 0,
    wrong: 0,
    selfReported: 0,
    completedStanzas: new Set<number>(),
    registerDone: new Set<number>(),
    practiceMode: false
  };
}

export function applyAnswer(
  session: GameSession,
  isCorrect: boolean,
  options: {
    baseXp?: number;
    stanzaId?: number | null;
    kind?: 'cloze' | 'register';
    verification?: AnswerVerification;
    role?: ActivityRole;
    learningStepId?: string;
  } = {}
): AnswerResult {
  const {
    baseXp = 20,
    stanzaId = null,
    kind = 'cloze',
    verification = 'verified',
    role = 'assessment',
    learningStepId
  } = options;

  if (role === 'learning') {
    session.learningStepsDone ??= [];
    let gained = 0;
    if (isCorrect && learningStepId && !session.learningStepsDone.includes(learningStepId)) {
      session.learningStepsDone.push(learningStepId);
      gained = 5;
      session.xp += gained;
    }
    return {gained, combo: session.combo, lives: session.lives, outOfLives: false};
  }

  if (stanzaId != null) {
    if (kind === 'register') session.registerDone.add(stanzaId);
    else session.completedStanzas.add(stanzaId);
  }
  if (verification === 'self-reported') {
    session.selfReported = (session.selfReported ?? 0) + 1;
    const gained = 5;
    session.xp += gained;
    return {gained, combo: session.combo, lives: session.lives, outOfLives: false};
  }
  if (isCorrect) {
    session.correct++;
    session.combo++;
    if (session.combo > session.bestCombo) session.bestCombo = session.combo;
    const bonus = Math.min((session.combo - 1) * 5, 25);
    const gained = session.practiceMode ? Math.max(5, Math.round(baseXp / 2)) : baseXp + bonus;
    session.xp += gained;
    return {gained, combo: session.combo, lives: session.lives, outOfLives: false};
  }
  session.wrong++;
  session.combo = 0;
  if (!session.practiceMode && session.lives > 0) session.lives--;
  return {gained: 0, combo: 0, lives: session.lives, outOfLives: !session.practiceMode && session.lives === 0};
}

export function restoreLives(session: GameSession, options: {practiceMode?: boolean} = {}): GameSession {
  const {practiceMode = false} = options;
  session.combo = 0;
  if (practiceMode) {
    session.practiceMode = true;
  } else {
    session.practiceMode = false;
    session.lives = session.maxLives;
  }
  return session;
}

export function computeGrade(session: GameSession): LessonGrade {
  const verifiedCorrect = session.correct;
  const verifiedWrong = session.wrong;
  const verifiedAttempts = verifiedCorrect + verifiedWrong;
  const selfReportedCount = session.selfReported ?? 0;
  const attempts = verifiedAttempts;
  const accuracy = verifiedAttempts > 0 ? Math.round((verifiedCorrect / verifiedAttempts) * 100) : 0;
  const completed = session.completedStanzas.size;
  const total = session.totalStanzas;
  const completion = total ? Math.round((completed / total) * 100) : 0;
  let rank: Rank = 'C';
  if (verifiedAttempts > 0) {
    if (accuracy >= 95 && verifiedWrong === 0 && selfReportedCount === 0) rank = 'S';
    else if (accuracy >= 85) rank = 'A';
    else if (accuracy >= 70) rank = 'B';
  }
  const grade: LessonGrade = {
    accuracy,
    completion,
    rank,
    xp: session.xp,
    bestCombo: session.bestCombo,
    correct: verifiedCorrect,
    wrong: verifiedWrong,
    verifiedAttempts,
    verifiedCorrect,
    verifiedWrong,
    selfReportedCount,
    completed,
    total,
    attempts
  };
  if (session.learningTotalSteps !== undefined || session.learningStepsDone !== undefined) {
    grade.learningCompleted = session.learningStepsDone?.length ?? 0;
    grade.learningTotal = session.learningTotalSteps ?? session.learningStepsDone?.length ?? 0;
  }
  return grade;
}

export function normalizeAnswer(value: string): string {
  return String(value || '')
    .replace(/[\u2018\u2019\u02BC]/g, "'")
    .toLowerCase()
    .replace(/^[^a-z0-9']+|[^a-z0-9']+$/g, '')
    .trim();
}

export function evaluateTypedFill(input: string, answer: string): TypedFillEvaluation {
  const a = normalizeAnswer(input);
  const b = normalizeAnswer(answer);
  if (!a || !b) return {correct: false, missingApostropheHint: false};
  if (a === b) return {correct: true, missingApostropheHint: false};
  if (UNAMBIGUOUS_CONTRACTIONS.has(b) && !a.includes("'") && a === b.replace(/'/g, '')) {
    return {correct: true, missingApostropheHint: true};
  }
  if (/^[a-z]{2,}in'$/.test(b) && a === b.slice(0, -1)) {
    return {correct: true, missingApostropheHint: true};
  }
  if (/^[a-z]{2,}in'$/.test(a) && b === a.slice(0, -1)) {
    return {correct: true, missingApostropheHint: false};
  }
  return {correct: false, missingApostropheHint: false};
}

export function checkTypedAnswer(input: string, answer: string): boolean {
  return evaluateTypedFill(input, answer).correct;
}

interface ExtractedWord {
  word: string;
  start: number;
  end: number;
}

function extractWords(text: string): ExtractedWord[] {
  const matches: ExtractedWord[] = [];
  const regex = /(?:['\u2018\u2019][A-Za-z]+(?:['\u2018\u2019][A-Za-z]+)*['\u2018\u2019]?|[A-Za-z]+(?:['\u2018\u2019][A-Za-z]+)*)/g;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(text)) !== null) {
    let word = m[0];
    let start = m.index;
    let end = m.index + word.length;
    let norm = word.replace(/[\u2018\u2019\u02BC]/g, "'").toLowerCase();
    if (norm !== "'n'") {
      if (/['\u2018\u2019]$/.test(word) && !/^[a-z]{2,}in['\u2018\u2019]$/i.test(word)) {
        word = word.slice(0, -1);
        end -= 1;
        norm = norm.slice(0, -1);
      }
      if (/^['\u2018\u2019]/.test(word) && !LEADING_APOSTROPHE_CONTRACTIONS.has(norm)) {
        word = word.slice(1);
        start += 1;
      }
    }
    if (word.length > 0) {
      matches.push({word, start, end});
    }
  }
  return matches;
}

function seededShuffle<T>(list: readonly T[], seed: number): T[] {
  const arr = [...list];
  let state = (seed * 1664525 + 1013904223) >>> 0;
  for (let i = arr.length - 1; i > 0; i--) {
    state = (state * 1664525 + 1013904223) >>> 0;
    const j = state % (i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function consonantSkeleton(word: string): string {
  return word
    .toLowerCase()
    .replace(/[^a-z]/g, '')
    .replace(/[aeiouy]/g, '')
    .replace(/(.)\1+/g, '$1');
}

function editDistance(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (!m) return n;
  if (!n) return m;
  let prev = Array.from({length: n + 1}, (_, i) => i);
  let curr = new Array<number>(n + 1).fill(0);
  for (let i = 1; i <= m; i++) {
    curr[0] = i;
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    [prev, curr] = [curr, prev];
  }
  return prev[n];
}

function phonologicalSimilarity(
  answer: string,
  candidate: string,
  answerBucket: WordMorphBucket
): number {
  let score = 0;
  const aClean = answer.replace(/'/g, '');
  const cClean = candidate.replace(/'/g, '');

  if (classifyWordBucket(candidate) === answerBucket) score += 4;

  // Rhyme / ending match
  if (aClean.length >= 3 && cClean.length >= 3 && aClean.slice(-3) === cClean.slice(-3)) score += 5;
  else if (aClean.length >= 2 && cClean.length >= 2 && aClean.slice(-2) === cClean.slice(-2)) score += 3;
  else if (aClean.slice(-1) === cClean.slice(-1)) score += 1;

  // Onset match
  if (aClean.length >= 2 && cClean.length >= 2 && aClean.slice(0, 2) === cClean.slice(0, 2)) score += 2.5;
  else if (aClean[0] === cClean[0]) score += 1;

  // Consonant skeleton similarity
  const skA = consonantSkeleton(aClean);
  const skC = consonantSkeleton(cClean);
  if (skA && skC) {
    if (skA === skC) score += 5;
    else {
      const dist = editDistance(skA, skC);
      const maxLen = Math.max(skA.length, skC.length);
      score += Math.max(0, (1 - dist / maxLen) * 4);
    }
  }

  // Length closeness
  score += Math.max(0, 3 - Math.abs(aClean.length - cClean.length));
  return score;
}

function isEligibleTarget(
  item: ExtractedWord,
  index: number,
  words: readonly ExtractedWord[]
): boolean {
  const clean = normalizeAnswer(item.word);
  if (!clean) return false;
  if (clean.includes("'") && clean.length >= 3) return true;
  if (clean.length >= 4 && !STOPWORDS.has(clean)) return true;
  if (IRREGULAR_SHORT_VERBS.has(clean) && !STOPWORDS.has(clean)) return true;
  if (PHRASAL_PARTICLES.has(clean) && index > 0) {
    const prev = normalizeAnswer(words[index - 1].word);
    if (PHRASAL_BASE_VERBS.has(prev)) return true;
  }
  return false;
}

function getCompatibleFallbackWords(
  answerBucket: WordMorphBucket,
  prevToken: string | undefined,
  nextToken: string | undefined,
  mode: 'reading' | 'listening'
): string[] {
  const prev = prevToken ? normalizeAnswer(prevToken) : '';
  const next = nextToken ? normalizeAnswer(nextToken) : '';
  const buckets = new Set<WordMorphBucket>([answerBucket]);

  if (next === 'been') {
    if (answerBucket === 'subj_have' || answerBucket === 'subj_would_had' || answerBucket === 'subj_is_has') {
      buckets.add('subj_have');
      buckets.add('subj_would_had');
      buckets.add('subj_is_has');
    }
  }
  if (next === 'be') {
    if (answerBucket === 'subj_will' || answerBucket === 'subj_would_had') {
      buckets.add('subj_will');
      buckets.add('subj_would_had');
    }
    if (mode === 'listening' && (answerBucket === 'modal_base' || answerBucket === 'aux_neg')) {
      buckets.add('modal_base');
      buckets.add('aux_neg');
    }
  }
  if (HAVE_PREV.has(prev) && (answerBucket === 'participle_past' || answerBucket === 'ed')) {
    buckets.add('participle_past');
    buckets.add('ed');
  }
  if (DIRECT_SUBJECTS.has(prev) && answerBucket === 'participle_past') {
    buckets.add('ed');
  }
  if (answerBucket === 'subj_be_re' || answerBucket === 'subj_is_has') {
    const nextBucket = next ? classifyWordBucket(next) : null;
    if (nextBucket === 'adj' || nextBucket === 'participle_past' || nextBucket === 'participle_pres' || nextBucket === 'ed') {
      buckets.add('subj_be_re');
      buckets.add('subj_is_has');
    }
  }
  if (mode === 'listening' && (answerBucket === 'aux_neg' || answerBucket === 'modal_base')) {
    buckets.add('modal_base');
    buckets.add('aux_neg');
  }

  const out: string[] = [];
  const seen = new Set<string>();
  for (const b of buckets) {
    for (const w of FALLBACK_POOL_BY_BUCKET[b]) {
      if (!seen.has(w)) {
        seen.add(w);
        out.push(w);
      }
    }
  }
  return out;
}

export function buildClozeChallenge(
  stanzaRows: LyricRow[],
  allRows: LyricRow[] = [],
  seed = 0,
  options: ClozeChallengeOptions = {}
): ClozeChallenge | null {
  const mode = options.mode ?? 'reading';
  const excludedAnswers = options.excludedAnswers;

  const candidates = stanzaRows
    .map(row => ({row, words: extractWords(row.text || '')}))
    .filter(item => item.words.length > 0);
  if (!candidates.length) return null;

  const songWords: string[] = [];
  const songSeen = new Set<string>();
  for (const row of allRows) {
    for (const item of extractWords(row?.text || '')) {
      const clean = normalizeAnswer(item.word);
      if (!clean || songSeen.has(clean)) continue;
      const isContraction = clean.includes("'") && clean.length >= 3;
      if (!isContraction && (clean.length < 3 || STOPWORDS.has(clean))) continue;
      songSeen.add(clean);
      songWords.push(clean);
    }
  }

  const buildForTarget = (
    line: {row: LyricRow; words: ExtractedWord[]},
    targetIndex: number
  ): ClozeChallenge | null => {
    const target = line.words[targetIndex];
    const answer = target.word;
    const answerNorm = normalizeAnswer(answer);
    if (!answerNorm) return null;
    const answerBucket = classifyWordBucket(answerNorm);
    const prevToken = targetIndex > 0 ? line.words[targetIndex - 1].word : undefined;
    const nextToken = targetIndex + 1 < line.words.length ? line.words[targetIndex + 1].word : undefined;

    const maskedLine = line.row.text.slice(0, target.start) + '_____' + line.row.text.slice(target.end);
    const distractors: string[] = [];
    const used = new Set<string>([answerNorm]);
    const blocked = mode === 'reading' ? READING_AMBIGUOUS_MAP.get(answerNorm) : LISTENING_BLOCKED_MAP.get(answerNorm);

    const tryAdd = (word: string): boolean => {
      const clean = normalizeAnswer(word);
      if (!clean || used.has(clean)) return false;
      if (blocked?.has(clean)) return false;
      if (!isSyntacticallyCompatible(prevToken, nextToken, clean, answerNorm, mode)) return false;
      used.add(clean);
      distractors.push(clean);
      return true;
    };

    const compatibleFallbacks = getCompatibleFallbackWords(answerBucket, prevToken, nextToken, mode);

    if (mode === 'listening') {
      const directConfusables = LISTENING_CONFUSABLE_MAP.get(answerNorm);
      if (directConfusables?.size) {
        const orderedDirect = seededShuffle([...directConfusables], seed + answerNorm.length * 3);
        for (const word of orderedDirect) {
          if (distractors.length >= 3) break;
          tryAdd(word);
        }
      }

      if (distractors.length < 3) {
        const candidatePool = new Set<string>([...songWords, ...compatibleFallbacks]);
        const scored = [...candidatePool]
          .filter(w => !used.has(w) && !blocked?.has(w) && isSyntacticallyCompatible(prevToken, nextToken, w, answerNorm, mode))
          .map(word => ({
            word,
            sim: phonologicalSimilarity(answerNorm, word, answerBucket)
          }))
          .sort(
            (a, b) =>
              b.sim - a.sim ||
              Math.abs(a.word.length - answerNorm.length) - Math.abs(b.word.length - answerNorm.length) ||
              a.word.localeCompare(b.word)
          );

        for (const item of scored) {
          if (distractors.length >= 3) break;
          tryAdd(item.word);
        }
      }
    } else {
      // Reading mode: apenas palavras da mesma classe/compatíveis sintaticamente (nunca outra classe)
      const compatibleSong = songWords
        .filter(w => !used.has(w) && !blocked?.has(w) && isSyntacticallyCompatible(prevToken, nextToken, w, answerNorm, mode))
        .sort(
          (a, b) =>
            Number(classifyWordBucket(b) === answerBucket) - Number(classifyWordBucket(a) === answerBucket) ||
            Math.abs(a.length - answerNorm.length) - Math.abs(b.length - answerNorm.length) ||
            a.localeCompare(b)
        );

      for (const word of compatibleSong) {
        if (distractors.length >= 3) break;
        tryAdd(word);
      }

      const primaryFallback = seededShuffle(FALLBACK_POOL_BY_BUCKET[answerBucket], seed + answerNorm.length);
      for (const word of primaryFallback) {
        if (distractors.length >= 3) break;
        tryAdd(word);
      }

      if (distractors.length < 3) {
        const extraFallback = seededShuffle(compatibleFallbacks, seed + answerNorm.length * 5);
        for (const word of extraFallback) {
          if (distractors.length >= 3) break;
          tryAdd(word);
        }
      }
    }

    if (distractors.length < 2) return null;

    const optionsList = seededShuffle(
      [answerNorm, ...distractors.slice(0, 3)],
      seed + answer.length * 7 + line.row.text.length
    );

    return {
      row: line.row,
      originalLine: line.row.text,
      maskedLine,
      answer: answerNorm,
      options: optionsList
    };
  };

  const rankEntries = (entries: Array<{word: ExtractedWord; idx: number}>) => {
    const sorted = [...entries].sort((a, b) => {
      const aNorm = normalizeAnswer(a.word.word);
      const bNorm = normalizeAnswer(b.word.word);
      const aWeight = a.word.word.length + (mode === 'listening' && LISTENING_CONFUSABLE_MAP.has(aNorm) ? 2 : 0);
      const bWeight = b.word.word.length + (mode === 'listening' && LISTENING_CONFUSABLE_MAP.has(bNorm) ? 2 : 0);
      return bWeight - aWeight || a.word.start - b.word.start;
    });
    const topCount = Math.min(sorted.length, 3);
    const offset = topCount > 0 ? Math.abs(seed) % topCount : 0;
    return [...sorted.slice(offset, topCount), ...sorted.slice(0, offset), ...sorted.slice(topCount)];
  };

  const lineStart = Math.abs(seed) % candidates.length;
  const orderedLines = [...candidates.slice(lineStart), ...candidates.slice(0, lineStart)];

  let bestTwoDistractor: ClozeChallenge | null = null;

  for (const pickedLine of orderedLines) {
    const indexed = pickedLine.words.map((word, idx) => ({word, idx}));
    const preferred = indexed.filter(e => isEligibleTarget(e.word, e.idx, pickedLine.words));
    const preferredFresh = excludedAnswers?.size
      ? preferred.filter(e => !excludedAnswers.has(normalizeAnswer(e.word.word)))
      : preferred;
    const preferredExcluded = excludedAnswers?.size
      ? preferred.filter(e => excludedAnswers.has(normalizeAnswer(e.word.word)))
      : [];

    // 1. Tenta todos os alvos elegíveis inéditos buscando 3 distratores válidos
    let lineTwoFresh: ClozeChallenge | null = null;
    for (const entry of rankEntries(preferredFresh)) {
      const ch = buildForTarget(pickedLine, entry.idx);
      if (!ch) continue;
      if (ch.options.length === 4) return ch;
      if (!lineTwoFresh && ch.options.length === 3) lineTwoFresh = ch;
    }
    if (lineTwoFresh) {
      if (!bestTwoDistractor) bestTwoDistractor = lineTwoFresh;
      continue;
    }

    // 2. Se nenhum elegível inédito serviu, tenta elegíveis excluídos (nunca stopwords)
    for (const entry of rankEntries(preferredExcluded)) {
      const ch = buildForTarget(pickedLine, entry.idx);
      if (!ch) continue;
      if (ch.options.length === 4) return ch;
      if (!bestTwoDistractor && ch.options.length === 3) bestTwoDistractor = ch;
    }
  }

  return bestTwoDistractor;
}
