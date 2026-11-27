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
}

export interface UserProfile {
  xp: number;
  streak: number;
  lastStudyDate: string;
  tracks: Record<string, TrackScore>;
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
