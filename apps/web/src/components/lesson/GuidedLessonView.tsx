import {useEffect, useRef} from 'react';
import {BookOpen, CheckCircle2, Compass, RotateCcw, Trophy, WifiOff} from 'lucide-react';
import type {
  AudioClipWindow,
  GameSession,
  GuidedLessonPlan,
  GuidedLessonStep,
  LessonExercise,
  ScaffoldingLevel
} from '@lyricflow/shared';
import type {UseSpeechSynthesisReturn} from '../../hooks/useSpeechSynthesis.js';
import type {SupportSuggestion} from '../../hooks/useSupportLevel.js';
import type {ExerciseResult, SubmitAnswerOptions} from '../PracticePanel.js';
import {GuidedLessonHeader} from './GuidedLessonHeader.js';
import {Act1Opening} from './Act1Opening.js';
import {Act2UnlockCards} from './Act2UnlockCards.js';
import {Act3PracticeFlow} from './Act3PracticeFlow.js';
import {Act4TransferAndSummary} from './Act4TransferAndSummary.js';

interface GuidedLessonViewProps {
  loading: boolean;
  plan: GuidedLessonPlan | null;
  currentStepNumber: GuidedLessonStep['stepNumber'];
  completedSteps: ReadonlySet<number>;
  completedLearningIds: ReadonlySet<string>;
  level: ScaffoldingLevel;
  suggestion: SupportSuggestion | null;
  tts: UseSpeechSynthesisReturn;
  session: GameSession;
  playerReady: boolean;
  spotifyPlaying: boolean;
  seed: number;
  retryingAi: boolean;
  assessmentIndex: number;
  assessmentResults: Map<string, ExerciseResult>;
  onSelectStep: (stepNumber: GuidedLessonStep['stepNumber']) => void;
  onChangeLevel: (nextLevel: ScaffoldingLevel) => void;
  onJumpToAssessment: () => void;
  onUseOfflineNow: () => void;
  onOpenFreeXray: () => void;
  onRetryAi: () => void;
  onPlayClip: (clip: AudioClipWindow) => void;
  onStopAllAudio: () => void;
  onCompleteLearningStep: (learningStepId: string, stepNumberToMark?: number) => void;
  onGuidedOutcome: (params: {
    exercise: LessonExercise;
    targetChunk?: string;
    correct: boolean;
    usedHint: boolean;
    markDone: boolean;
  }) => void;
  onAcceptSuggestion: () => void;
  onDismissSuggestion: () => void;
  onSubmitAssessmentAnswer: (
    exercise: LessonExercise,
    isCorrect: boolean,
    chosen: string,
    options?: SubmitAnswerOptions
  ) => void;
  onNextAssessmentExercise: () => void;
  onInspectRow: (rowIndex: number) => void;
  onRestoreLives: (practiceMode: boolean) => void;
  onNewRound: () => void;
  onCompleteTransferScenario: (scenarioId: string, targetChunk: string, correctFirstTry: boolean) => void;
  onOpenSummary: () => void;
}

export function GuidedLessonView({
  loading,
  plan,
  currentStepNumber,
  completedSteps,
  completedLearningIds,
  level,
  suggestion,
  tts,
  session,
  playerReady,
  spotifyPlaying,
  seed,
  retryingAi,
  assessmentIndex,
  assessmentResults,
  onSelectStep,
  onChangeLevel,
  onJumpToAssessment,
  onUseOfflineNow,
  onOpenFreeXray,
  onRetryAi,
  onPlayClip,
  onStopAllAudio,
  onCompleteLearningStep,
  onGuidedOutcome,
  onAcceptSuggestion,
  onDismissSuggestion,
  onSubmitAssessmentAnswer,
  onNextAssessmentExercise,
  onInspectRow,
  onRestoreLives,
  onNewRound,
  onCompleteTransferScenario,
  onOpenSummary
}: GuidedLessonViewProps) {
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    scrollContainerRef.current?.scrollTo({top: 0});
  }, [currentStepNumber, level]);

  if (loading || !plan) {
    return (
      <div className="max-w-2xl mx-auto w-full py-2 space-y-4">
        <section
          role="status"
          aria-live="polite"
          className="bg-white border border-slate-200/90 rounded-3xl p-5 sm:p-6 shadow-sm space-y-4"
        >
          <div className="flex items-center gap-2.5 text-brand-ocean">
            <Compass className="h-5 w-5 motion-safe:animate-pulse" aria-hidden="true" />
            <span className="text-sm font-extrabold">Montando sua aula guiada em 4 Atos…</span>
          </div>

          <p lang="pt-BR" className="text-xs sm:text-sm text-brand-slate leading-relaxed">
            A IA está selecionando os melhores versos da música, preparando explicações em português claro, dicas de
            pronúncia e exemplos do dia a dia.
          </p>

          <div className="space-y-2.5" aria-hidden="true">
            <div className="h-5 w-2/3 rounded-xl bg-slate-200 motion-safe:animate-pulse" />
            <div className="h-4 w-full rounded-xl bg-slate-100 motion-safe:animate-pulse" />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
              <div className="h-20 rounded-2xl bg-slate-100 motion-safe:animate-pulse" />
              <div className="h-20 rounded-2xl bg-slate-100 motion-safe:animate-pulse" />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onUseOfflineNow}
              className="min-h-11 inline-flex items-center gap-1.5 px-4 rounded-xl bg-brand-royal hover:bg-brand-ocean text-white text-xs sm:text-sm font-bold cursor-pointer transition-colors"
            >
              <WifiOff className="h-4 w-4" aria-hidden="true" />
              <span>Usar modo offline agora</span>
            </button>
            <button
              type="button"
              onClick={onOpenFreeXray}
              className="min-h-11 inline-flex items-center gap-1.5 px-4 rounded-xl border border-slate-200 hover:border-brand-deep-teal text-brand-navy text-xs sm:text-sm font-bold cursor-pointer transition-colors"
            >
              <BookOpen className="h-4 w-4 text-brand-deep-teal" aria-hidden="true" />
              <span>Abrir Raio-X Livre</span>
            </button>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="h-full min-h-0 flex flex-col gap-2.5">
      <GuidedLessonHeader
        plan={plan}
        currentStepNumber={currentStepNumber}
        completedSteps={completedSteps}
        level={level}
        onSelectStep={step => {
          onStopAllAudio();
          if (step === 8) {
            onSelectStep(8);
            onOpenSummary();
            return;
          }
          onSelectStep(step);
        }}
        onChangeLevel={onChangeLevel}
        onJumpToAssessment={() => {
          onStopAllAudio();
          onJumpToAssessment();
        }}
        onRetryAi={onRetryAi}
        retryingAi={retryingAi}
      />

      <div ref={scrollContainerRef} className="flex-1 min-h-0 overflow-auto py-0.5 pr-0.5">
        {(currentStepNumber === 1 || currentStepNumber === 2) && (
          <Act1Opening
            plan={plan}
            stepNumber={currentStepNumber}
            tts={tts}
            playerReady={playerReady}
            spotifyPlaying={spotifyPlaying}
            onPlayClip={onPlayClip}
            contextCompleted={completedLearningIds.has('step-2-context')}
            onCompleteContextCheck={() => onCompleteLearningStep('step-2-context', 2)}
            onGoToStep={next => {
              onStopAllAudio();
              if (next === 2) onCompleteLearningStep('step-1-objective', 1);
              if (next === 3) onCompleteLearningStep('step-2-context', 2);
              onSelectStep(next);
            }}
            seed={seed}
          />
        )}

        {(currentStepNumber === 3 || currentStepNumber === 4) && (
          <Act2UnlockCards
            plan={plan}
            stepNumber={currentStepNumber}
            tts={tts}
            playerReady={playerReady}
            spotifyPlaying={spotifyPlaying}
            onPlayClip={onPlayClip}
            onMarkStepDone={stepId => {
              onCompleteLearningStep(stepId, stepId === 'step-3-content' ? 3 : 4);
            }}
            onGoToStep={next => {
              onStopAllAudio();
              onSelectStep(next);
            }}
          />
        )}

        {(currentStepNumber === 5 || currentStepNumber === 6) && (
          <Act3PracticeFlow
            plan={plan}
            stepNumber={currentStepNumber}
            tts={tts}
            session={session}
            playerReady={playerReady}
            spotifyPlaying={spotifyPlaying}
            onPlayClip={onPlayClip}
            onStopAllAudio={onStopAllAudio}
            guidedCompletedIds={completedLearningIds}
            suggestion={suggestion}
            onAcceptSuggestion={onAcceptSuggestion}
            onDismissSuggestion={onDismissSuggestion}
            onGuidedOutcome={onGuidedOutcome}
            onEnterAssessment={() => {
              onStopAllAudio();
              onSelectStep(6);
            }}
            assessmentIndex={assessmentIndex}
            assessmentResults={assessmentResults}
            onSubmitAssessmentAnswer={onSubmitAssessmentAnswer}
            onNextAssessmentExercise={onNextAssessmentExercise}
            onInspectRow={onInspectRow}
            onRestoreLives={onRestoreLives}
            onNewRound={onNewRound}
            onFinishAssessmentToAct4={() => {
              onStopAllAudio();
              onSelectStep(7);
            }}
          />
        )}

        {currentStepNumber === 7 && (
          <Act4TransferAndSummary
            plan={plan}
            tts={tts}
            completedIds={completedLearningIds}
            onCompleteScenario={onCompleteTransferScenario}
            onOpenSummary={() => {
              onStopAllAudio();
              onSelectStep(8);
              onOpenSummary();
            }}
            onBackToAssessment={() => {
              onStopAllAudio();
              onSelectStep(6);
            }}
            seed={seed}
          />
        )}

        {currentStepNumber === 8 && (
          <div className="max-w-2xl mx-auto w-full pb-3">
            <section className="bg-white border border-slate-200/90 rounded-3xl p-6 text-center shadow-sm space-y-4">
              <div className="h-14 w-14 mx-auto rounded-2xl bg-brand-mint/25 text-brand-deep-teal grid place-items-center">
                <CheckCircle2 className="h-7 w-7" aria-hidden="true" />
              </div>
              <div className="space-y-1">
                <h2 className="text-xl font-extrabold text-brand-navy">Resumo e Portfólio da Aula</h2>
                <p lang="pt-BR" className="text-sm text-brand-slate">
                  Revise as expressões que você trabalhou hoje, consulte seu placar verificado ou comece uma nova rodada.
                </p>
              </div>
              <div className="flex flex-wrap justify-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={onOpenSummary}
                  className="min-h-11 inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-brand-royal hover:bg-brand-ocean text-white text-sm font-bold cursor-pointer transition-colors"
                >
                  <Trophy className="h-4 w-4" aria-hidden="true" />
                  <span>Abrir Resumo &amp; Portfólio</span>
                </button>
                <button
                  type="button"
                  onClick={onNewRound}
                  className="min-h-11 inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-200 hover:border-brand-royal text-brand-navy text-xs sm:text-sm font-bold cursor-pointer transition-colors"
                >
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  <span>Nova aula com outros trechos</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenFreeXray}
                  className="min-h-11 inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-200 hover:border-brand-deep-teal text-brand-deep-teal text-xs sm:text-sm font-bold cursor-pointer transition-colors"
                >
                  <BookOpen className="h-4 w-4" aria-hidden="true" />
                  <span>Explorar no Raio-X Livre</span>
                </button>
              </div>
            </section>
          </div>
        )}
      </div>
    </div>
  );
}
