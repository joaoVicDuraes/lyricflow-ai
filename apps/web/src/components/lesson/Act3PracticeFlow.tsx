import {useEffect, useState, type FormEvent} from 'react';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Compass,
  Heart,
  HelpCircle,
  Info,
  Mic,
  MicOff,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Trophy
} from 'lucide-react';
import {
  checkTypedAnswer,
  evaluateSpokenText,
  evaluateTypedFill,
  evaluateWordOrder,
  PHASE_META,
  type AudioClipWindow,
  type GameSession,
  type GuidedLessonPlan,
  type LessonExercise
} from '@lyricflow/shared';
import {useSpeechRecognition} from '../../hooks/useSpeechRecognition.js';
import type {UseSpeechSynthesisReturn} from '../../hooks/useSpeechSynthesis.js';
import {SCAFFOLDING_LABELS, type SupportSuggestion} from '../../hooks/useSupportLevel.js';
import {PracticePanel, type ExerciseResult, type SubmitAnswerOptions} from '../PracticePanel.js';
import {DualAudioBridge} from './DualAudioBridge.js';

interface Act3PracticeFlowProps {
  plan: GuidedLessonPlan;
  stepNumber: 5 | 6;
  tts: UseSpeechSynthesisReturn;
  session: GameSession;
  playerReady: boolean;
  spotifyPlaying: boolean;
  onPlayClip: (clip: AudioClipWindow) => void;
  onStopAllAudio: () => void;
  // Etapa 5 (Prática Guiada · learning)
  guidedCompletedIds: ReadonlySet<string>;
  suggestion: SupportSuggestion | null;
  onAcceptSuggestion: () => void;
  onDismissSuggestion: () => void;
  onGuidedOutcome: (params: {
    exercise: LessonExercise;
    targetChunk?: string;
    correct: boolean;
    usedHint: boolean;
    markDone: boolean;
  }) => void;
  onEnterAssessment: () => void;
  // Etapa 6 (Prática Independente · assessment)
  assessmentIndex: number;
  assessmentResults: Map<string, ExerciseResult>;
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
  onFinishAssessmentToAct4: () => void;
}

interface GuidedAttemptFeedback {
  correct: boolean;
  chosen: string;
  message: string;
  selfReported?: boolean;
}

function MaskedGuidedSentence({maskedLine}: {maskedLine: string}) {
  const parts = maskedLine.split('_____');
  if (parts.length < 2) return <span>{maskedLine}</span>;
  return (
    <>
      {parts[0]}
      <span className="inline-block align-baseline mx-1 px-3 py-0.5 rounded-xl border-2 border-brand-aqua bg-brand-aqua text-brand-navy font-extrabold tracking-widest">
        ? ? ?
      </span>
      {parts.slice(1).join('_____')}
    </>
  );
}

function HighlightedGuidedSentence({sentence, phrase}: {sentence: string; phrase?: string}) {
  if (!phrase) return <span>{sentence}</span>;
  const idx = sentence.toLowerCase().indexOf(phrase.toLowerCase());
  if (idx < 0) return <span>{sentence}</span>;
  return (
    <>
      {sentence.slice(0, idx)}
      <span className="px-2 py-0.5 rounded-lg bg-brand-aqua text-brand-navy border border-brand-aqua font-extrabold">
        {sentence.slice(idx, idx + phrase.length)}
      </span>
      {sentence.slice(idx + phrase.length)}
    </>
  );
}

export function Act3PracticeFlow({
  plan,
  stepNumber,
  tts,
  session,
  playerReady,
  spotifyPlaying,
  onPlayClip,
  onStopAllAudio,
  guidedCompletedIds,
  suggestion,
  onAcceptSuggestion,
  onDismissSuggestion,
  onGuidedOutcome,
  onEnterAssessment,
  assessmentIndex,
  assessmentResults,
  onSubmitAssessmentAnswer,
  onNextAssessmentExercise,
  onInspectRow,
  onRestoreLives,
  onNewRound,
  onFinishAssessmentToAct4
}: Act3PracticeFlowProps) {
  const guidedExercises = plan.guidedExercises;
  const [guidedIndex, setGuidedIndex] = useState(0);
  const [showTransitionCard, setShowTransitionCard] = useState(false);

  // Estado local do exercício guiado atual
  const [hintStep, setHintStep] = useState(0);
  const [typed, setTyped] = useState('');
  const [pickedTokenIndices, setPickedTokenIndices] = useState<number[]>([]);
  const [attempt, setAttempt] = useState<GuidedAttemptFeedback | null>(null);

  // Reset quando o plano/nível muda
  useEffect(() => {
    setGuidedIndex(0);
    setShowTransitionCard(false);
    setHintStep(0);
    setTyped('');
    setPickedTokenIndices([]);
    setAttempt(null);
  }, [plan.scaffolding.level, guidedExercises]);

  const safeGuidedIndex = Math.min(guidedIndex, Math.max(0, guidedExercises.length - 1));
  const currentGuided = guidedExercises[safeGuidedIndex];
  const currentTarget = currentGuided?.targetId
    ? plan.focusedTargets.find(t => t.id === currentGuided.targetId) ??
      plan.content.targets.find(t => t.id === currentGuided.targetId)
    : undefined;

  useEffect(() => {
    setHintStep(0);
    setTyped('');
    setPickedTokenIndices([]);
    setAttempt(null);
  }, [currentGuided?.id]);

  const speech = useSpeechRecognition({
    resetKey: stepNumber === 5 ? (currentGuided?.id ?? null) : null,
    onBeforeStart: onStopAllAudio,
    onFinalResult: spoken => {
      if (stepNumber !== 5 || !currentGuided || attempt?.correct) return;
      const evalRes = evaluateSpokenText(spoken, currentGuided.answer);
      const usedHint = hintStep > 0;
      if (evalRes.passed) {
        setAttempt({
          correct: true,
          chosen: spoken,
          message: `Você disse: "${spoken}" (${evalRes.accuracy}% de correspondência) · +5 XP de treino!`
        });
        onGuidedOutcome({
          exercise: currentGuided,
          targetChunk: currentTarget?.chunk,
          correct: true,
          usedHint,
          markDone: true
        });
      } else {
        setAttempt({
          correct: false,
          chosen: spoken,
          message: `Captado "${spoken}" (${evalRes.accuracy}%). Ouça o modelo falado devagar (0.75×) e tente de novo — sem perder vidas.`
        });
        onGuidedOutcome({
          exercise: currentGuided,
          targetChunk: currentTarget?.chunk,
          correct: false,
          usedHint,
          markDone: false
        });
      }
    }
  });

  // Etapa 6: Prática Independente (role: 'assessment') reutilizando PracticePanel intacto
  if (stepNumber === 6) {
    return (
      <div className="space-y-3">
        <div className="max-w-2xl mx-auto w-full flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-2xl bg-brand-navy text-white border border-brand-ocean/60 shadow-2xs">
          <span className="inline-flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-amber-300">
            <Trophy className="h-4 w-4" aria-hidden="true" />
            Desafio avaliativo · Conta para precisão e desbloqueio da fase
          </span>
          <span className="text-xs font-bold text-white/95">3 vidas ativas · Sem pistas extras</span>
        </div>

        <PracticePanel
          deck={plan.assessmentExercises}
          currentIndex={assessmentIndex}
          results={assessmentResults}
          session={session}
          playerReady={playerReady}
          playing={spotifyPlaying}
          onPlayClip={onPlayClip}
          onPauseAudio={onStopAllAudio}
          onSubmitAnswer={onSubmitAssessmentAnswer}
          onNextExercise={onNextAssessmentExercise}
          onInspectRow={onInspectRow}
          onRestoreLives={onRestoreLives}
          onOpenSummary={onFinishAssessmentToAct4}
          onNewRound={onNewRound}
          finishLabel="Ir para Uso na Vida Real →"
        />
      </div>
    );
  }

  // Etapa 5: Cartão de transição entre Treino Guiado e Desafio Avaliativo
  if (showTransitionCard || guidedExercises.length === 0) {
    return (
      <div className="max-w-2xl mx-auto w-full pb-3">
        <section className="bg-white border-2 border-brand-deep-teal/40 rounded-3xl p-6 sm:p-8 text-center shadow-md space-y-5">
          <div className="h-14 w-14 mx-auto rounded-2xl bg-brand-mint/25 text-brand-deep-teal grid place-items-center">
            <ShieldCheck className="h-7 w-7" aria-hidden="true" />
          </div>

          <div className="space-y-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-brand-azure/10 border border-brand-azure/30 text-brand-ocean text-xs font-extrabold uppercase tracking-wider">
              Treino guiado concluído
            </span>
            <h2 className="text-2xl font-extrabold text-brand-navy">
              Pronto para o Desafio Avaliativo?
            </h2>
            <p lang="pt-BR" className="text-sm text-brand-slate max-w-md mx-auto leading-relaxed">
              Você treinou sem pressão. Agora vamos aplicar o que acabou de aprender nos versos trabalhados —{' '}
              <strong className="text-brand-navy">com 3 vidas ativas e valendo precisão verificada para a fase</strong>.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-left max-w-lg mx-auto">
            <div className="rounded-2xl bg-canvas border border-slate-200 p-3">
              <span className="inline-flex items-center gap-1 text-xs font-extrabold text-rose-700">
                <Heart className="h-3.5 w-3.5 fill-current" aria-hidden="true" />3 vidas
              </span>
              <p className="text-xs text-brand-slate mt-0.5">Cada erro consome 1 vida (com opção de recarregar).</p>
            </div>
            <div className="rounded-2xl bg-canvas border border-slate-200 p-3">
              <span className="inline-flex items-center gap-1 text-xs font-extrabold text-brand-ocean">
                <Trophy className="h-3.5 w-3.5" aria-hidden="true" />
                {plan.assessmentExercises.length} desafios
              </span>
              <p className="text-xs text-brand-slate mt-0.5">Leitura, escuta, fala e escrita nos versos ensinados.</p>
            </div>
            <div className="rounded-2xl bg-canvas border border-slate-200 p-3">
              <span className="inline-flex items-center gap-1 text-xs font-extrabold text-brand-deep-teal">
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                Nota verificada
              </span>
              <p className="text-xs text-brand-slate mt-0.5">Define seu Rank e desbloqueia a próxima fase.</p>
            </div>
          </div>

          <div className="flex flex-wrap justify-center gap-2.5 pt-1">
            {guidedExercises.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setShowTransitionCard(false);
                  setGuidedIndex(0);
                }}
                className="min-h-11 px-4 py-2.5 rounded-xl border border-slate-200 hover:border-brand-royal text-brand-navy text-xs sm:text-sm font-bold cursor-pointer transition-colors"
              >
                Revisar treino guiado
              </button>
            )}
            <button
              type="button"
              onClick={onEnterAssessment}
              className="min-h-11 inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-brand-royal hover:bg-brand-ocean text-white text-sm font-bold border-b-4 border-brand-ocean cursor-pointer active:translate-y-0.5 transition-all"
            >
              <span>Iniciar Desafio Avaliativo</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </section>
      </div>
    );
  }

  // Etapa 5: Prática Guiada (role: 'learning')
  const hints = currentGuided.hintsPt?.length
    ? currentGuided.hintsPt
    : currentGuided.hintPt
      ? [currentGuided.hintPt]
      : [];
  const isSolved = Boolean(attempt?.correct) || guidedCompletedIds.has(currentGuided.id);
  const isLastGuided = safeGuidedIndex >= guidedExercises.length - 1;
  const orderTokens = currentGuided.tokens ?? currentGuided.chunkBlocks ?? [];

  const lookupDiagnosticReason = (chosen: string): string => {
    const map = currentGuided.diagnosticReasons;
    if (map) {
      const direct = map[chosen] || map[chosen.trim()] || map[chosen.trim().toLowerCase()];
      if (direct) return direct;
    }
    return 'Essa opção não encaixa aqui. Use uma pista ou ouça novamente o trecho — sem perder vidas!';
  };

  const handleGuidedOptionPick = (opt: string) => {
    if (attempt?.correct) return;
    const ok = checkTypedAnswer(opt, currentGuided.answer);
    const usedHint = hintStep > 0;
    if (ok) {
      setAttempt({
        correct: true,
        chosen: opt,
        message: 'Acertou! +5 XP de treino guiado.'
      });
      onGuidedOutcome({
        exercise: currentGuided,
        targetChunk: currentTarget?.chunk,
        correct: true,
        usedHint,
        markDone: true
      });
    } else {
      setAttempt({
        correct: false,
        chosen: opt,
        message: lookupDiagnosticReason(opt)
      });
      onGuidedOutcome({
        exercise: currentGuided,
        targetChunk: currentTarget?.chunk,
        correct: false,
        usedHint,
        markDone: false
      });
    }
  };

  const handleGuidedOrderCheck = () => {
    if (!orderTokens.length || attempt?.correct) return;
    const built = pickedTokenIndices.map(i => orderTokens[i]).join(' ');
    const evalRes = evaluateWordOrder(built, currentGuided.answer);
    const usedHint = hintStep > 0;
    if (evalRes.passed) {
      setAttempt({
        correct: true,
        chosen: built,
        message: 'Ordem natural perfeita! +5 XP de treino guiado.'
      });
      onGuidedOutcome({
        exercise: currentGuided,
        targetChunk: currentTarget?.chunk,
        correct: true,
        usedHint,
        markDone: true
      });
    } else {
      setAttempt({
        correct: false,
        chosen: built,
        message: 'A ordem dos blocos ficou diferente da frase. Ouça o áudio falado ou abra uma pista e tente de novo!'
      });
      onGuidedOutcome({
        exercise: currentGuided,
        targetChunk: currentTarget?.chunk,
        correct: false,
        usedHint,
        markDone: false
      });
    }
  };

  const handleGuidedWriteSubmit = (event: FormEvent) => {
    event.preventDefault();
    const cleaned = typed.trim();
    if (!cleaned || attempt?.correct) return;
    const evalRes = evaluateTypedFill(cleaned, currentGuided.answer);
    const usedHint = hintStep > 0;
    if (evalRes.correct) {
      const extra = evalRes.missingApostropheHint ? ` Atenção ao apóstrofo em "${currentGuided.answer}".` : '';
      setAttempt({
        correct: true,
        chosen: cleaned,
        message: `Muito bem! +5 XP de treino guiado.${extra}`
      });
      onGuidedOutcome({
        exercise: currentGuided,
        targetChunk: currentTarget?.chunk,
        correct: true,
        usedHint,
        markDone: true
      });
    } else {
      setAttempt({
        correct: false,
        chosen: cleaned,
        message: 'Ainda não bateu com a forma do trecho. Use uma pista ou ouça falado em 0.75× e tente novamente.'
      });
      onGuidedOutcome({
        exercise: currentGuided,
        targetChunk: currentTarget?.chunk,
        correct: false,
        usedHint,
        markDone: false
      });
    }
  };

  const handleRetry = () => {
    setAttempt(null);
    setTyped('');
    setPickedTokenIndices([]);
  };

  const handleAdvanceGuided = () => {
    if (isLastGuided) {
      setShowTransitionCard(true);
    } else {
      setGuidedIndex(i => Math.min(guidedExercises.length - 1, i + 1));
    }
  };

  const spokenTarget =
    currentGuided.kind === 'speaking-repeat' || currentGuided.kind === 'speaking-phrase'
      ? currentGuided.answer
      : currentTarget?.spokenText || currentGuided.originalLine;

  return (
    <div className="max-w-2xl mx-auto w-full pb-3 space-y-3">
      {/* Banner dispensável de fading progressivo */}
      {suggestion && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 rounded-2xl bg-brand-royal/10 border border-brand-royal/30 text-brand-navy text-xs sm:text-sm font-semibold"
        >
          <div className="flex items-start gap-2 min-w-0 flex-1">
            <Sparkles className="h-4 w-4 text-brand-royal flex-none mt-0.5" aria-hidden="true" />
            <span lang="pt-BR">{suggestion.reasonPt}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onAcceptSuggestion}
              className="min-h-11 sm:min-h-9 px-3 rounded-xl bg-brand-royal hover:bg-brand-ocean text-white text-xs font-bold cursor-pointer transition-colors"
            >
              Ativar {SCAFFOLDING_LABELS[suggestion.targetLevel]}
            </button>
            <button
              type="button"
              onClick={onDismissSuggestion}
              className="min-h-11 sm:min-h-9 px-3 rounded-xl bg-white border border-slate-200 hover:border-brand-navy text-brand-navy text-xs font-bold cursor-pointer transition-colors"
            >
              Manter {SCAFFOLDING_LABELS[suggestion.fromLevel]}
            </button>
          </div>
        </div>
      )}

      {/* Card principal de Prática Guiada (sem vidas) */}
      <section className="bg-white border border-slate-200/90 border-t-4 border-t-brand-deep-teal rounded-3xl shadow-md shadow-brand-navy/5 overflow-hidden">
        <div className="bg-gradient-to-br from-brand-ocean to-brand-deep-teal text-white p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-brand-navy/70 border border-brand-aqua/40 text-xs font-extrabold uppercase tracking-wider text-brand-aqua">
              <Compass className="h-3.5 w-3.5" aria-hidden="true" />
              Treino guiado · Sem perder vidas
            </span>
            <span className="text-xs font-extrabold text-white tabular-nums">
              {PHASE_META[currentGuided.phase].shortLabel} · {safeGuidedIndex + 1} de {guidedExercises.length}
            </span>
          </div>

          <p lang="pt-BR" className="text-sm text-white/95">
            {currentGuided.prompt}
          </p>

          <div className="py-1 text-center">
            {(currentGuided.kind === 'reading-cloze' ||
              currentGuided.kind === 'listening-cloze' ||
              currentGuided.kind === 'writing-fill') && (
              <p lang="en" className="text-xl sm:text-2xl font-extrabold leading-snug">
                {attempt?.correct ? (
                  <span>{currentGuided.originalLine}</span>
                ) : (
                  <MaskedGuidedSentence maskedLine={currentGuided.maskedLine || currentGuided.originalLine} />
                )}
              </p>
            )}

            {currentGuided.kind === 'reading-order' && (
              <p lang="pt-BR" className="text-sm sm:text-base font-bold text-white/95">
                {attempt?.correct ? (
                  <span lang="en" className="text-xl sm:text-2xl font-extrabold">
                    {currentGuided.originalLine}
                  </span>
                ) : (
                  'Toque nos blocos de sentido abaixo na ordem natural da frase'
                )}
              </p>
            )}

            {(currentGuided.kind === 'speaking-repeat' || currentGuided.kind === 'speaking-phrase') && (
              <div className="space-y-1">
                <p lang="en" className="text-xl sm:text-2xl font-extrabold leading-snug">
                  <HighlightedGuidedSentence
                    sentence={currentGuided.originalLine}
                    phrase={currentGuided.highlightPhrase}
                  />
                </p>
                {currentGuided.answer !== currentGuided.originalLine && (
                  <p lang="pt-BR" className="text-xs font-semibold text-white/90">
                    Foque em falar:{' '}
                    <strong lang="en" className="text-brand-aqua">
                      &ldquo;{currentGuided.answer}&rdquo;
                    </strong>
                  </p>
                )}
              </div>
            )}
          </div>

          <div className="flex justify-center">
            <DualAudioBridge
              spokenText={spokenTarget}
              speechId={`act3-guided-${currentGuided.id}`}
              clip={currentGuided.clip}
              tts={tts}
              playerReady={playerReady}
              spotifyPlaying={spotifyPlaying}
              onPlayClip={onPlayClip}
              variant="dark"
            />
          </div>
        </div>

        <div className="p-4 sm:p-5 space-y-3.5">
          {/* Barra de pistas progressivas (3 degraus) */}
          {hints.length > 0 && !attempt?.correct && (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  disabled={hintStep >= hints.length}
                  onClick={() => setHintStep(s => Math.min(hints.length, s + 1))}
                  className="min-h-11 inline-flex items-center gap-1.5 px-3.5 rounded-xl bg-canvas hover:bg-brand-royal/10 border border-slate-200 hover:border-brand-royal disabled:opacity-50 text-brand-ocean text-xs font-bold cursor-pointer transition-colors"
                >
                  <HelpCircle className="h-4 w-4" aria-hidden="true" />
                  <span>
                    {hintStep === 0
                      ? `Ver pista (1/${hints.length})`
                      : hintStep < hints.length
                        ? `Mais ajuda (${hintStep + 1}/${hints.length})`
                        : `Todas as pistas abertas (${hints.length}/${hints.length})`}
                  </span>
                </button>
                {hintStep > 0 && (
                  <span className="text-xs text-brand-slate font-medium">
                    Pistas abertas: {hintStep}/{hints.length}
                  </span>
                )}
              </div>

              {hintStep > 0 && (
                <div className="rounded-2xl bg-brand-azure/10 border border-brand-azure/35 p-3 space-y-1.5">
                  {hints.slice(0, hintStep).map((hint, idx) => (
                    <p key={idx} lang="pt-BR" className="text-xs sm:text-sm text-brand-navy leading-relaxed">
                      <strong className="text-brand-ocean">Pista {idx + 1}:</strong> {hint}
                    </p>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* 1. Cloze (reading-cloze / listening-cloze) */}
          {(currentGuided.kind === 'reading-cloze' || currentGuided.kind === 'listening-cloze') &&
            currentGuided.options && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {currentGuided.options.map(opt => {
                  const isCorrectSolved = attempt?.correct && checkTypedAnswer(opt, currentGuided.answer);
                  const isWrongPicked = attempt && !attempt.correct && attempt.chosen === opt;
                  return (
                    <button
                      key={opt}
                      type="button"
                      lang="en"
                      disabled={Boolean(attempt?.correct)}
                      onClick={() => handleGuidedOptionPick(opt)}
                      className={`min-h-12 flex items-center justify-between gap-2 px-4 py-3 rounded-2xl border-2 font-bold text-sm sm:text-base transition-all ${
                        isCorrectSolved
                          ? 'bg-brand-mint/20 border-brand-mint text-brand-navy'
                          : isWrongPicked
                            ? 'bg-amber-50 border-amber-300 text-brand-navy'
                            : attempt?.correct
                              ? 'bg-slate-100 border-slate-200 text-brand-slate'
                              : 'bg-canvas hover:bg-brand-royal/10 border-slate-200 border-b-4 hover:border-brand-royal text-brand-navy cursor-pointer active:translate-y-0.5'
                      }`}
                    >
                      <span className="truncate">{opt}</span>
                      {isCorrectSolved && (
                        <CheckCircle2 className="h-5 w-5 text-brand-deep-teal flex-none" aria-hidden="true" />
                      )}
                    </button>
                  );
                })}
              </div>
            )}

          {/* 2. Montagem por blocos de sentido (reading-order) */}
          {currentGuided.kind === 'reading-order' && !attempt?.correct && orderTokens.length > 0 && (
            <div className="space-y-3">
              <div className="min-h-[56px] p-2.5 rounded-2xl bg-canvas border-2 border-dashed border-slate-300 flex flex-wrap gap-2 items-center">
                {pickedTokenIndices.length === 0 ? (
                  <span lang="pt-BR" className="text-xs font-medium text-brand-slate">
                    Toque nos blocos abaixo para montar a frase…
                  </span>
                ) : (
                  pickedTokenIndices.map(tokenIdx => (
                    <button
                      key={`picked-${tokenIdx}`}
                      type="button"
                      lang="en"
                      onClick={() => setPickedTokenIndices(prev => prev.filter(i => i !== tokenIdx))}
                      className="min-h-11 px-3.5 py-2 rounded-xl bg-brand-royal text-white text-sm font-bold shadow-2xs cursor-pointer hover:bg-brand-ocean transition-colors"
                    >
                      {orderTokens[tokenIdx]}
                    </button>
                  ))
                )}
              </div>

              <div className="flex flex-wrap gap-2">
                {orderTokens.map((token, idx) => {
                  const used = pickedTokenIndices.includes(idx);
                  return (
                    <button
                      key={`bank-${idx}-${token}`}
                      type="button"
                      lang="en"
                      disabled={used}
                      onClick={() => setPickedTokenIndices(prev => [...prev, idx])}
                      className={`min-h-11 px-3.5 py-2 rounded-xl text-sm font-bold border-2 border-b-4 transition-all ${
                        used
                          ? 'bg-slate-100 border-slate-200 text-transparent select-none'
                          : 'bg-white border-slate-200 hover:border-brand-royal text-brand-navy cursor-pointer active:translate-y-0.5'
                      }`}
                    >
                      {token}
                    </button>
                  );
                })}
              </div>

              <div className="flex justify-end gap-2">
                {pickedTokenIndices.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setPickedTokenIndices([])}
                    className="min-h-11 px-4 rounded-xl border border-slate-200 text-brand-slate hover:text-brand-navy text-xs font-bold cursor-pointer"
                  >
                    Limpar
                  </button>
                )}
                <button
                  type="button"
                  disabled={pickedTokenIndices.length !== orderTokens.length}
                  onClick={handleGuidedOrderCheck}
                  className="min-h-11 px-5 rounded-xl bg-brand-royal hover:bg-brand-ocean disabled:opacity-45 text-white text-sm font-bold cursor-pointer transition-colors"
                >
                  Verificar ordem
                </button>
              </div>
            </div>
          )}

          {/* 3. Speaking guiado (ASR lexical + opção de acessibilidade sem microfone) */}
          {(currentGuided.kind === 'speaking-repeat' || currentGuided.kind === 'speaking-phrase') &&
            !attempt?.correct && (
              <div className="space-y-3 text-center">
                <p lang="pt-BR" className="text-xs text-brand-slate max-w-md mx-auto leading-relaxed">
                  O microfone faz reconhecimento lexical de palavras (en-US) — não avalia sotaque nem fonética. Este
                  aquecimento não conta nota nem perde vidas.
                </p>

                <div className="flex flex-col items-center gap-2">
                  <button
                    type="button"
                    onClick={() => speech.toggle()}
                    disabled={!speech.supported}
                    className={`min-h-12 inline-flex items-center gap-2 px-6 py-3 rounded-2xl font-bold text-sm sm:text-base border-b-4 cursor-pointer disabled:opacity-50 transition-all ${
                      speech.listening
                        ? 'bg-rose-600 border-rose-800 text-white motion-safe:animate-pulse'
                        : 'bg-brand-deep-teal hover:bg-brand-ocean border-brand-navy text-white shadow-sm'
                    }`}
                  >
                    {speech.listening ? (
                      <MicOff className="h-5 w-5" aria-hidden="true" />
                    ) : (
                      <Mic className="h-5 w-5" aria-hidden="true" />
                    )}
                    <span>{speech.listening ? 'Parar e conferir' : 'Praticar em voz alta (en-US)'}</span>
                  </button>

                  {speech.transcript && (
                    <p className="text-sm font-semibold text-brand-ocean bg-canvas px-4 py-2 rounded-xl border border-slate-200">
                      Captado: <span lang="en">&ldquo;{speech.transcript}&rdquo;</span>
                    </p>
                  )}

                  {speech.error && (
                    <p role="alert" className="text-xs font-semibold text-rose-700">
                      {speech.error}
                    </p>
                  )}
                </div>

                <div className="pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => {
                      speech.cancel();
                      setAttempt({
                        correct: true,
                        chosen: '(prática oral guiada)',
                        selfReported: true,
                        message: 'Aquecimento oral registrado sem microfone · +5 XP de treino guiado.'
                      });
                      onGuidedOutcome({
                        exercise: currentGuided,
                        targetChunk: currentTarget?.chunk,
                        correct: true,
                        usedHint: true,
                        markDone: true
                      });
                    }}
                    className="min-h-11 inline-flex items-center justify-center px-3 text-xs font-bold text-brand-ocean hover:text-brand-royal underline cursor-pointer rounded-lg"
                  >
                    Sem microfone agora? Pratiquei em voz alta e quero continuar
                  </button>
                </div>
              </div>
            )}

          {/* 4. Writing fill guiado */}
          {currentGuided.kind === 'writing-fill' && !attempt?.correct && (
            <form onSubmit={handleGuidedWriteSubmit} className="flex flex-col sm:flex-row gap-2.5">
              <input
                id="guided-write-input"
                name="guidedAnswer"
                type="text"
                value={typed}
                onChange={e => setTyped(e.target.value)}
                autoComplete="off"
                spellCheck={false}
                placeholder="Digite a palavra ou expressão do trecho…"
                aria-label="Sua resposta no treino guiado"
                className="flex-1 min-w-0 min-h-11 px-4 py-3 rounded-2xl border-2 border-slate-200 bg-canvas focus:bg-white focus:border-brand-royal text-base font-semibold text-brand-navy placeholder:text-brand-slate"
              />
              <button
                type="submit"
                className="min-h-11 px-6 py-3 rounded-2xl bg-brand-royal hover:bg-brand-ocean text-white text-sm font-bold border-b-4 border-brand-ocean cursor-pointer active:translate-y-0.5 transition-all"
              >
                Conferir
              </button>
            </form>
          )}

          {/* Feedback formativo de erro (âmbar, retry ilimitado, zero punição) */}
          {attempt && !attempt.correct && (
            <div
              role="status"
              className="rounded-2xl bg-amber-50 border border-amber-300 p-3.5 space-y-2.5 text-brand-navy"
            >
              <div className="flex items-start gap-2 text-xs sm:text-sm font-semibold">
                <Info className="h-4 w-4 text-amber-700 flex-none mt-0.5" aria-hidden="true" />
                <span lang="pt-BR">{attempt.message}</span>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={handleRetry}
                  className="min-h-11 inline-flex items-center gap-1.5 px-4 rounded-xl bg-brand-royal hover:bg-brand-ocean text-white text-xs sm:text-sm font-bold cursor-pointer transition-colors"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Tentar novamente</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAttempt({
                      correct: true,
                      chosen: currentGuided.answer,
                      message: `Resposta do trecho: "${currentGuided.answer}". Revise e siga para o próximo treino.`
                    });
                    onGuidedOutcome({
                      exercise: currentGuided,
                      targetChunk: currentTarget?.chunk,
                      correct: false,
                      usedHint: true,
                      markDone: true
                    });
                  }}
                  className="min-h-11 px-3 text-xs font-bold text-brand-slate hover:text-brand-navy underline cursor-pointer"
                >
                  Ver resposta e seguir
                </button>
              </div>
            </div>
          )}

          {/* Feedback de sucesso + navegação */}
          {isSolved && (
            <div className="space-y-3 pt-1">
              {attempt && (
                <div
                  role="status"
                  className="flex items-start gap-2 px-4 py-3 rounded-2xl bg-brand-mint/20 border border-brand-mint/60 text-brand-navy text-xs sm:text-sm font-bold"
                >
                  <CheckCircle2 className="h-5 w-5 text-brand-deep-teal flex-none mt-0.5" aria-hidden="true" />
                  <span lang="pt-BR">{attempt.message}</span>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => onInspectRow(currentGuided.rowIndex)}
                  className="min-h-11 inline-flex items-center gap-1.5 px-3.5 rounded-xl border border-slate-200 hover:border-brand-deep-teal text-brand-deep-teal text-xs font-bold cursor-pointer transition-colors"
                >
                  <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Ver no Raio-X Livre</span>
                </button>

                <button
                  type="button"
                  onClick={handleAdvanceGuided}
                  className="min-h-11 inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-brand-royal hover:bg-brand-ocean text-white text-sm font-bold border-b-4 border-brand-ocean cursor-pointer active:translate-y-0.5 transition-all"
                >
                  <span>{isLastGuided ? 'Concluir treino guiado' : 'Próximo treino'}</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
