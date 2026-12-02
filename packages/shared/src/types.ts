export type RegisterLevel = 'cotidiano' | 'informal' | 'nicho';
export type Rank = 'S' | 'A' | 'B' | 'C';
export type ScaffoldingLevel = 'beginner' | 'guided' | 'independent';
export type ActivityRole = 'learning' | 'assessment';
export type CefrEstimateLevel = 'A1' | 'A2' | 'B1' | 'B2' | 'C1';
export type GuidedActNumber = 1 | 2 | 3 | 4;

export interface BilingualExample {
  en: string;
  pt: string;
}

export type AnswerVerification = 'verified' | 'self-reported';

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
  exemplos: [BilingualExample, BilingualExample];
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
  recommendedScaffolding?: ScaffoldingLevel;
}

export interface Trail {
  id: string;
  name: string;
  subtitle: string;
  badge: string;
  lockedPro?: boolean;
  stages: TrailStage[];
}

export interface ChunkMasteryRecord {
  chunk: string;
  attempts: number;
  correct: number;
  lastScaffolding: ScaffoldingLevel;
  lastSeenAt: string;
}

export interface UserProfile {
  xp: number;
  streak: number;
  lastStudyDate: string;
  tracks: Record<string, TrackScore>;
  trailProgress: Record<string, TrailStageProgress>;
  preferredScaffolding?: ScaffoldingLevel;
  chunkHistory?: Record<string, ChunkMasteryRecord>;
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
  selfReported: number;
  completedStanzas: Set<number>;
  registerDone: Set<number>;
  practiceMode: boolean;
  learningStepsDone?: Set<string>;
  learningTotalSteps?: number;
  scaffoldingLevel?: ScaffoldingLevel;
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
  verifiedAttempts: number;
  verifiedCorrect: number;
  verifiedWrong: number;
  selfReportedCount: number;
  completed: number;
  total: number;
  attempts: number;
  learningCompleted?: number;
  learningTotal?: number;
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
  containsExplicit?: boolean;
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
  role?: ActivityRole;
  targetId?: string;
  hintPt?: string;
  hintsPt?: string[];
  diagnosticReasons?: Record<string, string>;
  chunkBlocks?: string[];
}

export interface TextMatchEvaluation {
  passed: boolean;
  accuracy: number;
  matchedWords: number;
  totalWords: number;
}

export interface GuidedDiagnosticDistractor {
  text: string;
  errorType: 'l1_interference' | 'phonological' | 'grammatical';
  reasonPt: string;
}

export interface CefrEstimate {
  level: CefrEstimateLevel;
  rationalePt: string;
  disclaimerPt: string;
}

export interface LessonObjective {
  title: string;
  communicativeGoal: string;
  cefrEstimate: CefrEstimate;
  grammarOrSpeechFocus: string;
  registerSummary: string;
  nivel: RegisterLevel;
}

export interface StanzaContextCheck {
  summaryPt: string;
  lineTranslationsPt: string[];
  globalQuestionPt: string;
  correctOptionPt: string;
  distractorOptionPt: string;
}

export interface GuidedTargetCard {
  id: string;
  excerptIndex: number;
  chunk: string;
  kind: 'phrasal_verb' | 'grammar_pattern' | 'idiom' | 'contraction_reduction';
  meaningPt: string;
  simpleRulePt: string;
  contrastPtEn: string;
  spokenText: string;
  visualChunks: string[];
  phoneticGuidePt: string;
  connectedSpeechNote: string;
  spokenVsSungTip: string;
  nivel: RegisterLevel;
  usageNote: string;
  everydayExamples: [BilingualExample, BilingualExample];
  guidedDistractors: [GuidedDiagnosticDistractor, GuidedDiagnosticDistractor];
}

export interface TransferScenario {
  excerptIndex: number;
  targetChunk: string;
  situationPt: string;
  contextMessageEn: string;
  promptPt: string;
  sentenceWithBlank: string;
  answer: string;
  distractors: [GuidedDiagnosticDistractor, GuidedDiagnosticDistractor];
  explanationPt: string;
}

export interface GuidedLessonAiContent {
  objective: LessonObjective;
  context: StanzaContextCheck;
  targets: GuidedTargetCard[];
  transferScenarios: TransferScenario[];
}

export type GuidedLessonStepKind =
  | 'objective'
  | 'musical-context'
  | 'content-presentation'
  | 'worked-examples'
  | 'guided-practice'
  | 'independent-practice'
  | 'everyday-transfer'
  | 'learning-summary';

export interface GuidedLessonAnchor {
  excerptIndex: number;
  rowIndex: number;
  text: string;
  clip: AudioClipWindow;
  highlightPhrase?: string;
}

export interface GuidedLessonStep {
  id: string;
  stepNumber: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
  actNumber: GuidedActNumber;
  actLabel: string;
  kind: GuidedLessonStepKind;
  role: ActivityRole;
  title: string;
  subtitle: string;
  anchorIndices: number[];
}

export interface GuidedLessonScaffoldingConfig {
  level: ScaffoldingLevel;
  showLineTranslationsByDefault: boolean;
  defaultTtsRate: 0.75 | 0.9 | 1.0;
  allowTtsBeforeSungInAssessment: boolean;
  allowProgressiveHintsInGuided: boolean;
  allowUnlimitedRetriesInGuided: boolean;
  maxTargetsFocused: number;
  fastTrackExposition: boolean;
}

export interface GuidedLessonPlan {
  version: 1;
  source: 'ai' | 'fallback';
  fallbackNoticePt?: string;
  scaffolding: GuidedLessonScaffoldingConfig;
  anchors: GuidedLessonAnchor[];
  content: GuidedLessonAiContent;
  focusedTargets: GuidedTargetCard[];
  steps: GuidedLessonStep[];
  guidedExercises: LessonExercise[];
  assessmentExercises: LessonExercise[];
  transferScenarios: TransferScenario[];
}

export interface GuidedLessonPlanResponse {
  anchors: GuidedLessonAnchor[];
  content: GuidedLessonAiContent;
}
