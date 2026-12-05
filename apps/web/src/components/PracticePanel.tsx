import {useEffect, useState, type FormEvent} from 'react';
import {
  BookOpen,
  Bug,
  CheckCircle2,
  ChevronRight,
  Headphones,
  Heart,
  Info,
  Mic,
  MicOff,
  PenLine,
  Play,
  RotateCcw,
  Trophy,
  Volume2,
  XCircle
} from 'lucide-react';
import {
  checkTypedAnswer,
  evaluateDictation,
  evaluateSpokenText,
  evaluateTypedFill,
  evaluateWordOrder,
  PHASE_META,
  PHASE_ORDER,
  type AnswerVerification,
  type AudioClipWindow,
  type GameSession,
  type LessonExercise,
  type LessonPhase
} from '@lyricflow/shared';
import {useSpeechRecognition} from '../hooks/useSpeechRecognition.js';
import {hasDebugQueryFlag, isDebugPanelEnabled} from '../lib/debug.js';

export interface ExerciseResult {
  answered: boolean;
  correct: boolean;
  chosen: string;
  feedback: string;
  verification?: AnswerVerification;
}

export interface SubmitAnswerOptions {
  detail?: string;
  verification?: AnswerVerification;
}

interface PracticePanelProps {
  deck: LessonExercise[];
  currentIndex: number;
  results: Map<string, ExerciseResult>;
  session: GameSession;
  playerReady: boolean;
  playing?: boolean;
  onPlayClip: (clip: AudioClipWindow) => void;
  onPauseAudio?: () => void | Promise<void>;
  onSubmitAnswer: (
    exercise: LessonExercise,
    isCorrect: boolean,
    chosen: string,
    options?: SubmitAnswerOptions
  ) => void;
  onNextExercise: () => void;
  onInspectRow: (rowIndex: number) => void;
  onRestoreLives: (practiceMode: boolean) => void;
  onOpenSummary: () => void;
  onNewRound: () => void;
  finishLabel?: string;
}

const PHASE_ICON: Record<LessonPhase, typeof BookOpen> = {
  reading: BookOpen,
  listening: Headphones,
  speaking: Mic,
  writing: PenLine
};

const PHASE_BADGE: Record<LessonPhase, string> = {
  reading: 'bg-brand-royal text-white',
  listening: 'bg-brand-deep-teal text-white',
  speaking: 'bg-brand-deep-teal text-white',
  writing: 'bg-brand-ocean text-white'
};

function MaskedSentence({maskedLine}: {maskedLine: string}) {
  const parts = maskedLine.split('_____');
  if (parts.length < 2) return <span>{maskedLine}</span>;
  return (
    <>
      {parts[0]}
      <span className="inline-block align-baseline mx-1 px-3.5 py-0.5 rounded-xl border-2 border-brand-aqua bg-brand-aqua text-brand-navy font-extrabold tracking-widest">
        ? ? ?
      </span>
      {parts.slice(1).join('_____')}
    </>
  );
}

function HighlightedSentence({sentence, phrase}: {sentence: string; phrase?: string}) {
  if (!phrase) return <span>{sentence}</span>;
  const idx = sentence.toLowerCase().indexOf(phrase.toLowerCase());
  if (idx < 0) return <span>{sentence}</span>;
  const before = sentence.slice(0, idx);
  const match = sentence.slice(idx, idx + phrase.length);
  const after = sentence.slice(idx + phrase.length);
  return (
    <>
      {before}
      <span className="px-2 py-0.5 rounded-lg bg-brand-aqua text-brand-navy border border-brand-aqua font-extrabold">
        {match}
      </span>
      {after}
    </>
  );
}

export function PracticePanel({
  deck,
  currentIndex,
  results,
  session,
  playerReady,
  playing = false,
  onPlayClip,
  onPauseAudio,
  onSubmitAnswer,
  onNextExercise,
  onInspectRow,
  onRestoreLives,
  onOpenSummary,
  onNewRound,
  finishLabel
}: PracticePanelProps) {
  const exercise = deck[currentIndex];
  const result = exercise ? results.get(exercise.id) : undefined;

  // Estado local por exercício
  const [typed, setTyped] = useState('');
  const [pickedTokenIndices, setPickedTokenIndices] = useState<number[]>([]);
  const search = typeof window !== 'undefined' ? window.location.search : '';
  const debugAvailable = isDebugPanelEnabled(import.meta.env.DEV, search);
  const [debugMode, setDebugMode] = useState(() => debugAvailable && hasDebugQueryFlag(search));

  const speech = useSpeechRecognition({
    resetKey: exercise?.id ?? null,
    onBeforeStart: onPauseAudio,
    onFinalResult: spoken => {
      if (!exercise || result?.answered) return;
      const evalRes = evaluateSpokenText(spoken, exercise.answer);
      onSubmitAnswer(exercise, evalRes.passed, spoken, {
        detail: `Você disse: "${spoken}" (${evalRes.accuracy}% de correspondência)`,
        verification: 'verified'
      });
    }
  });

  // Limpa estados locais ao trocar de exercício
  useEffect(() => {
    setTyped('');
    setPickedTokenIndices([]);
  }, [exercise?.id]);

  if (!exercise) {
    return (
      <div className="max-w-xl mx-auto w-full bg-white border border-slate-200 rounded-2xl p-6 text-center text-sm text-brand-slate">
        Carregando lição curta…
      </div>
    );
  }

  // Sem vidas: oferece recarregar ou seguir em Modo Treino
  if (!session.practiceMode && session.lives === 0) {
    return (
      <div className="max-w-xl mx-auto w-full">
        <section className="bg-white border-2 border-rose-200 rounded-3xl p-6 sm:p-8 text-center shadow-sm space-y-4">
          <div className="h-14 w-14 mx-auto rounded-2xl bg-rose-50 text-rose-600 grid place-items-center">
            <Heart className="h-7 w-7" aria-hidden="true" />
          </div>
          <div>
            <h3 className="text-xl font-extrabold text-brand-navy">Suas vidas acabaram!</h3>
            <p className="text-sm text-brand-slate mt-1.5 leading-relaxed">
              Recarregue suas 3 vidas (zerando o combo atual) ou siga praticando em <strong>Modo treino</strong> sem
              perder vidas.
            </p>
          </div>
          <div className="flex flex-wrap justify-center gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => onRestoreLives(false)}
              className="min-h-11 inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-brand-royal hover:bg-brand-ocean text-white text-sm font-bold cursor-pointer shadow-sm transition-colors"
            >
              <Heart className="h-4 w-4 fill-current" aria-hidden="true" />
              Recarregar 3 vidas
            </button>
            <button
              type="button"
              onClick={() => onRestoreLives(true)}
              className="min-h-11 px-5 py-2.5 rounded-xl border border-slate-200 hover:border-brand-deep-teal text-brand-navy text-sm font-bold cursor-pointer transition-colors"
            >
              Continuar em Modo treino
            </button>
          </div>
        </section>
      </div>
    );
  }

  const PhaseIcon = PHASE_ICON[exercise.phase];
  const isLast = currentIndex >= deck.length - 1;
  const completedCount = results.size;
  const progressPct = Math.round((completedCount / deck.length) * 100);
  const isSelfReported = result?.verification === 'self-reported';

  // Handlers por tipo de exercício
  const handleOrderCheck = () => {
    if (!exercise.tokens || result?.answered) return;
    const built = pickedTokenIndices.map(i => exercise.tokens![i]).join(' ');
    const evalRes = evaluateWordOrder(built, exercise.answer);
    onSubmitAnswer(exercise, evalRes.passed, built, {verification: 'verified'});
  };

  const handleOptionPick = (opt: string) => {
    if (result?.answered) return;
    const isCorrect =
      exercise.kind === 'listening-match'
        ? opt === exercise.answer
        : checkTypedAnswer(opt, exercise.answer);
    onSubmitAnswer(exercise, isCorrect, opt, {verification: 'verified'});
  };

  const handleWriteSubmit = (event: FormEvent) => {
    event.preventDefault();
    const cleaned = typed.trim();
    if (!cleaned || result?.answered) return;
    if (exercise.kind === 'writing-dictation') {
      const evalRes = evaluateDictation(cleaned, exercise.answer);
      onSubmitAnswer(exercise, evalRes.passed, cleaned, {
        detail: `Precisão ${evalRes.accuracy}%`,
        verification: 'verified'
      });
    } else {
      const evalRes = evaluateTypedFill(cleaned, exercise.answer);
      const detail =
        evalRes.correct && evalRes.missingApostropheHint
          ? `Atenção ao apóstrofo em "${exercise.answer}"`
          : undefined;
      onSubmitAnswer(exercise, evalRes.correct, cleaned, {detail, verification: 'verified'});
    }
  };

  const handleStartSpeaking = () => {
    if (result?.answered) return;
    speech.toggle();
  };

  return (
    <div className="max-w-2xl mx-auto w-full flex flex-col gap-3 pb-3">
      {/* Stepper das 4 Fases (Reading -> Listening -> Speaking -> Writing) */}
      <div className="bg-white border border-slate-200/90 rounded-2xl p-3 shadow-2xs space-y-2">
        <div className="flex items-center justify-between gap-2 text-xs font-bold text-brand-slate tabular-nums">
          <span>
            Rodada {exercise.round} · Passo {currentIndex + 1} de {deck.length}
          </span>
          <div className="flex items-center gap-2">
            <span className="text-brand-deep-teal">{progressPct}%</span>
            {debugAvailable && (
              <button
                type="button"
                onClick={() => setDebugMode(v => !v)}
                aria-pressed={debugMode}
                title="Mostrar pontuação e critérios dos trechos selecionados (ou use ?debug=1)"
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-xs font-bold cursor-pointer transition-colors ${
                  debugMode
                    ? 'bg-brand-navy text-brand-aqua border-brand-navy'
                    : 'bg-canvas text-brand-slate border-slate-200 hover:border-brand-royal'
                }`}
              >
                <Bug className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Debug</span>
              </button>
            )}
          </div>
        </div>

        <div className="w-full h-1.5 rounded-full bg-slate-200 overflow-hidden">
          <div
            className="h-full rounded-full bg-gradient-to-r from-brand-royal via-brand-aqua to-brand-mint motion-safe:transition-all motion-safe:duration-300"
            style={{width: `${progressPct}%`}}
          />
        </div>

        <div className="flex sm:grid sm:grid-cols-4 gap-1.5 pt-0.5">
          {PHASE_ORDER.map((phase, idx) => {
            const Icon = PHASE_ICON[phase];
            const isActive = exercise.phase === phase;
            const phaseDoneInRound = deck.some(
              ex => ex.round === exercise.round && ex.phase === phase && results.get(ex.id)?.answered
            );
            const stepLabel = `${idx + 1}. ${PHASE_META[phase].shortLabel}`;
            return (
              <div
                key={phase}
                title={stepLabel}
                aria-label={stepLabel}
                className={`flex items-center justify-center gap-1.5 py-1.5 rounded-xl text-xs font-bold transition-all ${
                  isActive ? 'flex-1 px-2.5' : 'flex-none px-3 sm:px-2'
                } ${
                  isActive
                    ? PHASE_BADGE[phase] + ' shadow-xs'
                    : phaseDoneInRound
                      ? 'bg-brand-mint/20 text-brand-navy border border-brand-mint/50'
                      : 'bg-canvas text-brand-slate border border-slate-200/70'
                }`}
              >
                <Icon className="h-3.5 w-3.5 flex-none" aria-hidden="true" />
                <span className={isActive ? 'truncate' : 'hidden sm:inline truncate'}>{stepLabel}</span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Card principal do exercício atual */}
      <section className="bg-white border border-slate-200/90 rounded-3xl shadow-md shadow-brand-navy/5 overflow-hidden">
        {/* Banner superior do exercício */}
        <div className="bg-gradient-to-br from-brand-navy via-brand-ocean to-brand-deep-teal text-white p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-brand-navy/65 border border-white/20 text-xs font-extrabold uppercase tracking-wider text-brand-aqua">
              <PhaseIcon className="h-3.5 w-3.5" aria-hidden="true" />
              {PHASE_META[exercise.phase].label}
            </span>
            <span className="text-xs font-semibold text-white/95">Áudio com folga ±1s</span>
          </div>

          <p lang="pt-BR" className="text-sm text-white/95 mt-2.5">
            {exercise.prompt}
          </p>

          {/* Conteúdo principal do banner conforme o tipo */}
          <div className="my-3.5 sm:my-4 text-center">
            {exercise.kind === 'reading-order' && !result?.answered && (
              <p lang="pt-BR" className="text-sm font-semibold text-white/95">
                Toque nas palavras abaixo na ordem certa para montar a frase
              </p>
            )}

            {(exercise.kind === 'reading-cloze' ||
              exercise.kind === 'listening-cloze' ||
              exercise.kind === 'writing-fill') && (
              <p lang="en" className="text-xl sm:text-2xl font-extrabold leading-snug">
                {result?.answered ? (
                  <span>{exercise.originalLine}</span>
                ) : (
                  <MaskedSentence maskedLine={exercise.maskedLine || exercise.originalLine} />
                )}
              </p>
            )}

            {exercise.kind === 'listening-match' &&
              (result?.answered ? (
                <p lang="en" className="text-lg sm:text-xl font-extrabold leading-snug">
                  {exercise.originalLine}
                </p>
              ) : (
                <p lang="pt-BR" className="text-base sm:text-lg font-bold leading-snug text-white/95">
                  Ouça o trecho e escolha a frase correspondente abaixo
                </p>
              ))}

            {(exercise.kind === 'speaking-repeat' || exercise.kind === 'speaking-phrase') && (
              <div className="space-y-1">
                <p lang="en" className="text-xl sm:text-2xl font-extrabold leading-snug">
                  <HighlightedSentence
                    sentence={
                      exercise.kind === 'speaking-repeat' && exercise.answer
                        ? exercise.answer
                        : exercise.originalLine
                    }
                    phrase={exercise.highlightPhrase}
                  />
                </p>
                {exercise.kind === 'speaking-repeat' &&
                  exercise.answer &&
                  exercise.answer !== exercise.originalLine && (
                    <p lang="en" className="text-xs font-medium text-white/85">
                      Verso completo: {exercise.originalLine}
                    </p>
                  )}
              </div>
            )}

            {exercise.kind === 'writing-dictation' &&
              (result?.answered ? (
                <p lang="en" className="text-lg sm:text-xl font-extrabold leading-snug">
                  {exercise.originalLine}
                </p>
              ) : (
                <p lang="pt-BR" className="text-base sm:text-lg font-bold leading-snug text-white/95">
                  Ouça quantas vezes precisar e escreva a frase abaixo
                </p>
              ))}

            {exercise.kind === 'reading-order' && result?.answered && (
              <p lang="en" className="text-xl sm:text-2xl font-extrabold leading-snug">
                {exercise.originalLine}
              </p>
            )}
          </div>

          {/* Botão de áudio (sempre usa clip com folga de ±1s!) */}
          <div className="flex justify-center">
            <button
              type="button"
              disabled={!playerReady}
              aria-pressed={playing}
              onClick={() => onPlayClip(exercise.clip)}
              className="min-h-11 inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-brand-deep-teal hover:bg-brand-aqua hover:text-brand-navy border border-white/25 disabled:opacity-50 text-white text-sm font-bold shadow-md shadow-black/15 cursor-pointer transition-all"
            >
              {playing ? (
                <Volume2 className="h-4 w-4 motion-safe:animate-pulse" aria-hidden="true" />
              ) : (
                <Play className="h-4 w-4 fill-current" aria-hidden="true" />
              )}
              <span>
                {playing
                  ? exercise.phase === 'speaking'
                    ? 'Tocando modelo… (repetir)'
                    : 'Tocando trecho… (repetir)'
                  : exercise.phase === 'speaking'
                    ? 'Ouvir modelo no Spotify'
                    : 'Ouvir trecho no Spotify'}
              </span>
            </button>
          </div>
        </div>

        {/* Corpo interativo do exercício */}
        <div className="p-4 sm:p-5 space-y-3.5">
          {/* 1. READING: Monte a frase (Word Bank) */}
          {exercise.kind === 'reading-order' && !result?.answered && exercise.tokens && (
            <div className="space-y-3.5">
              <div className="min-h-[56px] p-2.5 rounded-2xl bg-canvas border-2 border-dashed border-slate-300 flex flex-wrap gap-2 items-center">
                {pickedTokenIndices.length === 0 ? (
                  <span lang="pt-BR" className="text-xs font-medium text-brand-slate">
                    Sua frase aparecerá aqui…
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
                      {exercise.tokens![tokenIdx]}
                    </button>
                  ))
                )}
              </div>

              <div className="flex flex-wrap gap-2">
                {exercise.tokens.map((token, idx) => {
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
                    className="min-h-11 px-4 py-2 rounded-xl border border-slate-200 text-brand-slate hover:text-brand-navy hover:border-brand-royal text-xs font-bold cursor-pointer transition-colors"
                  >
                    Limpar
                  </button>
                )}
                <button
                  type="button"
                  disabled={pickedTokenIndices.length !== exercise.tokens.length}
                  onClick={handleOrderCheck}
                  className="min-h-11 px-6 py-2 rounded-xl bg-brand-royal hover:bg-brand-ocean disabled:opacity-45 text-white text-sm font-bold cursor-pointer shadow-xs transition-colors"
                >
                  Verificar ordem
                </button>
              </div>
            </div>
          )}

          {/* 2. READING CLOZE & LISTENING CLOZE (4 opções táteis sem badges 1-4) */}
          {(exercise.kind === 'reading-cloze' || exercise.kind === 'listening-cloze') && exercise.options && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {exercise.options.map(opt => {
                const answered = Boolean(result?.answered);
                const isRight = answered && checkTypedAnswer(opt, exercise.answer);
                const isWrongChosen = answered && !isRight && checkTypedAnswer(opt, result?.chosen || '');
                return (
                  <button
                    key={opt}
                    type="button"
                    lang="en"
                    disabled={answered}
                    onClick={() => handleOptionPick(opt)}
                    className={`min-h-12 flex items-center justify-between gap-2 px-4 py-3 rounded-2xl border-2 font-bold text-base transition-all ${
                      answered
                        ? isRight
                          ? 'bg-brand-mint/20 border-brand-mint text-brand-navy'
                          : isWrongChosen
                            ? 'bg-rose-50 border-rose-400 text-rose-800'
                            : 'bg-slate-100 border-slate-200 text-brand-slate'
                        : 'bg-canvas hover:bg-brand-royal/10 border-slate-200 border-b-4 hover:border-brand-royal text-brand-navy cursor-pointer active:translate-y-0.5'
                    }`}
                  >
                    <span className="truncate">{opt}</span>
                    {isRight && <CheckCircle2 className="h-5 w-5 text-brand-deep-teal flex-none" aria-hidden="true" />}
                    {isWrongChosen && <XCircle className="h-5 w-5 text-rose-600 flex-none" aria-hidden="true" />}
                  </button>
                );
              })}
            </div>
          )}

          {/* 3. LISTENING MATCH (escuta pura: escolher qual frase foi cantada, sem badges 1-4) */}
          {exercise.kind === 'listening-match' && exercise.options && (
            <div className="flex flex-col gap-2.5">
              {exercise.options.map(opt => {
                const answered = Boolean(result?.answered);
                const isRight = answered && opt === exercise.answer;
                const isWrongChosen = answered && !isRight && opt === result?.chosen;
                return (
                  <button
                    key={opt}
                    type="button"
                    lang="en"
                    disabled={answered}
                    onClick={() => handleOptionPick(opt)}
                    className={`min-h-12 flex items-center justify-between gap-3 px-4 py-3 rounded-2xl border-2 text-left font-bold text-sm sm:text-base transition-all ${
                      answered
                        ? isRight
                          ? 'bg-brand-mint/20 border-brand-mint text-brand-navy'
                          : isWrongChosen
                            ? 'bg-rose-50 border-rose-400 text-rose-800'
                            : 'bg-slate-100 border-slate-200 text-brand-slate'
                        : 'bg-canvas hover:bg-brand-deep-teal/10 border-slate-200 border-b-4 hover:border-brand-deep-teal text-brand-navy cursor-pointer active:translate-y-0.5'
                    }`}
                  >
                    <span>{opt}</span>
                    {isRight && <CheckCircle2 className="h-5 w-5 text-brand-deep-teal flex-none" aria-hidden="true" />}
                    {isWrongChosen && <XCircle className="h-5 w-5 text-rose-600 flex-none" aria-hidden="true" />}
                  </button>
                );
              })}
            </div>
          )}

          {/* 4. SPEAKING (Microfone Web Speech API + transparência + autodeclaração separada) */}
          {(exercise.kind === 'speaking-repeat' || exercise.kind === 'speaking-phrase') && !result?.answered && (
            <div className="space-y-3 text-center">
              <p lang="pt-BR" className="text-xs text-brand-slate max-w-md mx-auto leading-relaxed">
                O microfone usa reconhecimento automático de fala (en-US) para checar a inteligibilidade das palavras
                reconhecidas — não faz avaliação fonética ou de sotaque.
              </p>

              <div className="flex flex-col items-center gap-2.5">
                <button
                  type="button"
                  onClick={handleStartSpeaking}
                  disabled={!speech.supported}
                  className={`min-h-12 inline-flex items-center gap-2.5 px-6 py-3.5 rounded-2xl font-bold text-base border-b-4 transition-all cursor-pointer disabled:opacity-50 ${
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
                  <span>{speech.listening ? 'Parar e avaliar fala' : 'Falar em voz alta (en-US)'}</span>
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

              <div className="pt-2.5 border-t border-slate-100 space-y-1">
                <button
                  type="button"
                  onClick={() => {
                    speech.cancel();
                    onSubmitAnswer(exercise, true, '(prática oral guiada)', {
                      verification: 'self-reported',
                      detail: 'Prática oral autodeclarada (sem microfone)'
                    });
                  }}
                  className="min-h-11 inline-flex items-center justify-center px-3 text-xs font-bold text-brand-ocean hover:text-brand-royal underline cursor-pointer rounded-lg"
                >
                  Sem microfone agora? Registrar prática oral autodeclarada
                </button>
                <p lang="pt-BR" className="text-xs text-brand-slate">
                  Registra +5 XP de prática guiada — não entra na precisão verificada nem libera Rank S.
                </p>
              </div>
            </div>
          )}

          {/* 5. WRITING (Lacuna digitada ou Ditado curto) */}
          {(exercise.kind === 'writing-fill' || exercise.kind === 'writing-dictation') && !result?.answered && (
            <div className="space-y-2">
              {exercise.hintPt && (
                <p lang="pt-BR" className="text-xs font-semibold text-brand-ocean bg-brand-azure/10 border border-brand-azure/30 rounded-xl px-3 py-1.5">
                  Dica: {exercise.hintPt}
                </p>
              )}
              <form onSubmit={handleWriteSubmit} className="flex flex-col sm:flex-row gap-2.5">
                <input
                  id="practice-write-input"
                  name="practiceAnswer"
                  type="text"
                  value={typed}
                  onChange={e => setTyped(e.target.value)}
                  autoFocus
                  autoComplete="off"
                  spellCheck={false}
                  placeholder={
                    exercise.kind === 'writing-dictation'
                      ? 'Transcreva a frase que você ouviu em inglês…'
                      : 'Digite a palavra que completa a frase…'
                  }
                  aria-label="Sua resposta escrita"
                  className="flex-1 min-w-0 min-h-11 px-4 py-3 rounded-2xl border-2 border-slate-200 bg-canvas focus:bg-white focus:border-brand-royal text-base font-semibold text-brand-navy placeholder:text-brand-slate focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-royal"
                />
                <button
                  type="submit"
                  className="min-h-11 px-6 py-3 rounded-2xl bg-brand-royal hover:bg-brand-ocean text-white text-sm font-bold border-b-4 border-brand-ocean cursor-pointer active:translate-y-0.5 transition-all"
                >
                  Verificar
                </button>
              </form>
            </div>
          )}

          {/* Preservação da resposta do aluno para comparação visual com o gabarito */}
          {(exercise.kind === 'reading-order' ||
            exercise.kind === 'writing-fill' ||
            exercise.kind === 'writing-dictation') &&
            result?.answered && (
              <div className="rounded-2xl bg-canvas border border-slate-200 p-3.5 space-y-1.5 text-sm">
                <div className="flex flex-wrap items-baseline gap-1.5">
                  <span className="text-xs font-bold uppercase tracking-wider text-brand-slate">Sua resposta:</span>
                  <span lang="en" className={`font-bold ${result.correct ? 'text-brand-deep-teal' : 'text-rose-700'}`}>
                    {result.chosen}
                  </span>
                </div>
                {!result.correct && (
                  <div className="flex flex-wrap items-baseline gap-1.5">
                    <span className="text-xs font-bold uppercase tracking-wider text-brand-slate">Gabarito:</span>
                    <span lang="en" className="font-bold text-brand-navy">
                      {exercise.answer}
                    </span>
                  </div>
                )}
              </div>
            )}

          {/* Feedback e navegação após responder */}
          {result?.answered && (
            <div className="space-y-3 pt-1">
              <div
                role="status"
                className={`flex items-start gap-2.5 px-4 py-3 rounded-2xl text-sm font-bold border ${
                  isSelfReported
                    ? 'bg-brand-azure/10 text-brand-navy border-brand-azure/40'
                    : result.correct
                      ? 'bg-brand-mint/20 text-brand-navy border-brand-mint/60'
                      : 'bg-rose-50 text-rose-800 border-rose-200'
                }`}
              >
                {isSelfReported ? (
                  <Info className="h-5 w-5 text-brand-ocean flex-none mt-0.5" aria-hidden="true" />
                ) : result.correct ? (
                  <CheckCircle2 className="h-5 w-5 text-brand-deep-teal flex-none mt-0.5" aria-hidden="true" />
                ) : (
                  <XCircle className="h-5 w-5 text-rose-600 flex-none mt-0.5" aria-hidden="true" />
                )}
                <span>{result.feedback}</span>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => onInspectRow(exercise.rowIndex)}
                  className="min-h-11 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 hover:border-brand-deep-teal text-brand-deep-teal text-xs font-bold cursor-pointer transition-colors"
                >
                  <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                  Ver este trecho no Raio-X
                </button>

                <div className="flex flex-wrap items-center gap-2">
                  {!isLast ? (
                    <button
                      type="button"
                      onClick={onNextExercise}
                      className="min-h-11 inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-brand-royal hover:bg-brand-ocean text-white text-sm font-bold shadow-xs cursor-pointer transition-colors"
                    >
                      <span>Próximo desafio</span>
                      <ChevronRight className="h-4 w-4" aria-hidden="true" />
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={onNewRound}
                        className="min-h-11 inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-200 hover:border-brand-royal text-brand-navy text-xs font-bold cursor-pointer transition-colors"
                      >
                        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                        Nova lição curta
                      </button>
                      <button
                        type="button"
                        onClick={onOpenSummary}
                        className="min-h-11 inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-brand-deep-teal hover:bg-brand-ocean text-white text-sm font-bold shadow-xs cursor-pointer transition-colors"
                      >
                        <Trophy className="h-4 w-4" aria-hidden="true" />
                        <span>{finishLabel || 'Ver placar final'}</span>
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Painel técnico de Debug (pontuação do seletor + folga de áudio ±1s) */}
      {debugAvailable && debugMode && (
        <section className="bg-brand-navy text-white rounded-2xl p-4 border border-brand-ocean/50 shadow-sm space-y-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2">
            <span className="inline-flex items-center gap-1.5 font-extrabold uppercase tracking-wider text-brand-aqua">
              <Bug className="h-3.5 w-3.5" aria-hidden="true" />
              Debug · Seletor de Trechos
            </span>
            <span className="px-2.5 py-0.5 rounded-full bg-white/10 font-extrabold text-brand-mint tabular-nums">
              Score atual: {exercise.excerptScore >= 0 ? `+${exercise.excerptScore}` : exercise.excerptScore} pts
            </span>
          </div>

          <div className="text-white/90 tabular-nums">
            <strong>Janela de áudio:</strong> original {exercise.clip.rawStart.toFixed(2)}s–
            {exercise.clip.rawEnd.toFixed(2)}s → com folga ±{exercise.clip.paddingSec}s:{' '}
            <span className="text-brand-aqua font-bold">
              {exercise.clip.start.toFixed(2)}s–{exercise.clip.end.toFixed(2)}s
            </span>
          </div>

          <div className="flex flex-wrap gap-1.5 tabular-nums">
            {exercise.excerptBreakdown.map((factor, i) => (
              <span
                key={`${factor.label}-${i}`}
                className={`px-2 py-0.5 rounded-md font-bold ${
                  factor.delta >= 0
                    ? 'bg-brand-mint/20 text-brand-mint border border-brand-mint/30'
                    : 'bg-rose-500/20 text-rose-200 border border-rose-400/30'
                }`}
              >
                {factor.delta >= 0 ? `+${factor.delta}` : factor.delta} {factor.label}
              </span>
            ))}
          </div>

          <div className="pt-2 border-t border-white/10 space-y-1">
            <span className="block text-xs uppercase tracking-wider text-white/80 font-bold tabular-nums">
              Trechos selecionados nesta lição ({deck.length})
            </span>
            <ul className="space-y-1">
              {deck.map((ex, i) => (
                <li
                  key={ex.id}
                  className={`flex items-center justify-between gap-2 px-2 py-1 rounded-lg ${
                    i === currentIndex ? 'bg-white/15 text-white' : 'text-white/85'
                  }`}
                >
                  <span className="truncate">
                    #{i + 1} [{ex.phase}] {ex.originalLine}
                  </span>
                  <span className="flex-none font-extrabold text-brand-aqua tabular-nums">
                    {ex.excerptScore >= 0 ? `+${ex.excerptScore}` : ex.excerptScore} pts
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}
    </div>
  );
}
