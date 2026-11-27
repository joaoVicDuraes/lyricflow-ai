export type RegisterLevel = 'cotidiano' | 'informal' | 'nicho';
export type Rank = 'S' | 'A' | 'B' | 'C';

export interface Track {
  uri: string;
  id: string;
  title: string;
  artist: string;
  album: string;
  duration: number;
  cover: string;
}

export interface TrackInput {
  id?: string;
  title: string;
  artist: string;
  album?: string;
  duration?: number;
}

export interface LyricRow {
  start: number;
  text: string;
  stanza?: number | null;
}

export interface LineExplanation {
  numero: number;
  sentido: string;
  dica: string;
}

export interface VerseAnalysis {
  sentido: string;
  escuta: string;
  registro: string;
  nivel: RegisterLevel;
  exemplos: [string, string];
}

export interface StanzaAnalysis extends VerseAnalysis {
  linhas: LineExplanation[];
}

export interface LevelInfo {
  level: number;
  xp: number;
  current: number;
  needed: number;
  pct: number;
}

export interface TrackScore {
  rank: Rank;
  accuracy: number;
  completed: number;
  total: number;
  updatedAt: string;
  title?: string;
  artist?: string;
  cover?: string;
  uri?: string;
  album?: string;
  duration?: number;
}

export interface TrailStageProgress {
  rank: Rank;
  accuracy: number;
  stars: number;
  completedAt: string;
}

export interface TrailStage {
  id: string;
  order: number;
  title: string;
  artist: string;
  focus: string;
  levelLabel: string;
  minAccuracy: number;
  searchQuery: string;
}

export interface Trail {
  id: string;
  name: string;
  subtitle: string;
  badge: string;
  lockedPro?: boolean;
  stages: TrailStage[];
}

export interface UserProfile {
  xp: number;
  streak: number;
  lastStudyDate: string;
  tracks: Record<string, TrackScore>;
  trailProgress: Record<string, TrailStageProgress>;
}

export interface GameSession {
  totalStanzas: number;
  lives: number;
  maxLives: number;
  xp: number;
  combo: number;
  bestCombo: number;
  correct: number;
  wrong: number;
  completedStanzas: Set<number>;
  registerDone: Set<number>;
  practiceMode: boolean;
}

export interface AnswerResult {
  gained: number;
  combo: number;
  lives: number;
  outOfLives: boolean;
}

export interface LessonGrade {
  accuracy: number;
  completion: number;
  rank: Rank;
  xp: number;
  bestCombo: number;
  correct: number;
  wrong: number;
  completed: number;
  total: number;
  attempts: number;
}

export interface ClozeChallenge {
  row: LyricRow;
  originalLine: string;
  maskedLine: string;
  answer: string;
  options: string[];
}

export type LessonPhase = 'reading' | 'listening' | 'speaking' | 'writing';

export type LessonExerciseKind =
  | 'reading-order'
  | 'reading-cloze'
  | 'listening-cloze'
  | 'listening-match'
  | 'speaking-repeat'
  | 'speaking-phrase'
  | 'writing-fill'
  | 'writing-dictation';

export interface AudioClipWindow {
  start: number;
  end: number;
  rawStart: number;
  rawEnd: number;
  paddingSec: number;
}

export interface ScoreFactor {
  label: string;
  delta: number;
}

export interface ScoredExcerpt {
  rowIndex: number;
  row: LyricRow;
  score: number;
  wordCount: number;
  occurrences: number;
  breakdown: ScoreFactor[];
  clip: AudioClipWindow;
}

export interface LessonExercise {
  id: string;
  round: number;
  phase: LessonPhase;
  kind: LessonExerciseKind;
  prompt: string;
  rowIndex: number;
  originalLine: string;
  clip: AudioClipWindow;
  excerptScore: number;
  excerptBreakdown: ScoreFactor[];
  maskedLine?: string;
  answer: string;
  options?: string[];
  tokens?: string[];
  highlightPhrase?: string;
}

export interface TextMatchEvaluation {
  passed: boolean;
  accuracy: number;
  matchedWords: number;
  totalWords: number;
}
