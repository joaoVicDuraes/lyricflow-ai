import {useEffect, useState, type FormEvent} from 'react';
import {
  BookOpen,
  Bug,
  CheckCircle2,
  ChevronRight,
  Headphones,
  Heart,
  Mic,
  MicOff,
  PenLine,
  Play,
  RotateCcw,
  Trophy,
  XCircle
} from 'lucide-react';
import {
  checkTypedAnswer,
  evaluateDictation,
  evaluateSpokenText,
  evaluateWordOrder,
  PHASE_META,
  PHASE_ORDER,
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
}

interface PracticePanelProps {
  deck: LessonExercise[];
  currentIndex: number;
  results: Map<string, ExerciseResult>;
  session: GameSession;
  playerReady: boolean;
  onPlayClip: (clip: AudioClipWindow) => void;
  onPauseAudio?: () => void | Promise<void>;
  onSubmitAnswer: (exercise: LessonExercise, isCorrect: boolean, chosen: string, detail?: string) => void;
  onNextExercise: () => void;
  onInspectRow: (rowIndex: number) => void;
  onRestoreLives: (practiceMode: boolean) => void;
  onOpenSummary: () => void;
  onNewRound: () => void;
}

const PHASE_ICON: Record<LessonPhase, typeof BookOpen> = {
  reading: BookOpen,
  listening: Headphones,
  speaking: Mic,
  writing: PenLine
};

const PHASE_BADGE: Record<LessonPhase, string> = {
  reading: 'bg-brand-royal text-white',
  listening: 'bg-brand-teal text-white',
  speaking: 'bg-brand-deep-teal text-white',
  writing: 'bg-brand-ocean text-white'
};

function MaskedSentence({maskedLine}: {maskedLine: string}) {
  const parts = maskedLine.split('_____');
  if (parts.length < 2) return <span>{maskedLine}</span>;
  return (
    <>
      {parts[0]}
      <span className="inline-block align-baseline mx-1 px-4 py-0.5 rounded-xl border-2 border-dashed border-brand-aqua bg-brand-aqua/15 text-brand-aqua font-extrabold tracking-widest">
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
      <span className="px-2 py-0.5 rounded-lg bg-brand-aqua/25 text-brand-aqua border border-brand-aqua/50">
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
  onPlayClip,
  onPauseAudio,
  onSubmitAnswer,
  onNextExercise,
  onInspectRow,
  onRestoreLives,
  onOpenSummary,
  onNewRound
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
      onSubmitAnswer(
        exercise,
        evalRes.passed,
        spoken,
        `Você disse: "${spoken}" (${evalRes.accuracy}% de correspondência)`
      );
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
            <Heart className="h-7 w-7" />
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
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-brand-royal hover:bg-brand-ocean text-white text-sm font-bold cursor-pointer shadow-sm"
            >
              <Heart className="h-4 w-4 fill-current" />
              Recarregar 3 vidas
            </button>
            <button
              type="button"
              onClick={() => onRestoreLives(true)}
              className="px-5 py-3 rounded-xl border border-slate-200 hover:border-brand-teal text-brand-navy text-sm font-bold cursor-pointer"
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

  // Handlers por tipo de exercício
  const handleOrderCheck = () => {
    if (!exercise.tokens || result?.answered) return;
    const built = pickedTokenIndices.map(i => exercise.tokens![i]).join(' ');
    const evalRes = evaluateWordOrder(built, exercise.answer);
    onSubmitAnswer(exercise, evalRes.passed, built);
  };

  const handleOptionPick = (opt: string) => {
    if (result?.answered) return;
    const isCorrect =
      exercise.kind === 'listening-match'
        ? opt === exercise.answer
        : checkTypedAnswer(opt, exercise.answer);
    onSubmitAnswer(exercise, isCorrect, opt);
  };

  const handleWriteSubmit = (event: FormEvent) => {
    event.preventDefault();
    const cleaned = typed.trim();
    if (!cleaned || result?.answered) return;
    if (exercise.kind === 'writing-dictation') {
      const evalRes = evaluateDictation(cleaned, exercise.answer);
      onSubmitAnswer(
        exercise,
        evalRes.passed,
        cleaned,
        evalRes.passed ? `Precisão ${evalRes.accuracy}%` : `Precisão ${evalRes.accuracy}%`
      );
    } else {
      const ok = checkTypedAnswer(cleaned, exercise.answer);
      onSubmitAnswer(exercise, ok, cleaned);
    }
  };

  const handleStartSpeaking = () => {
    if (result?.answered) return;
    speech.toggle();
  };

  return (
    <div className="max-w-2xl mx-auto w-full flex flex-col gap-4 pb-4">
      {/* Stepper das 4 Fases (Reading -> Listening -> Speaking -> Writing) */}
      <div className="bg-white border border-slate-200/90 rounded-2xl p-3.5 shadow-2xs space-y-2.5">
        <div className="flex items-center justify-between gap-2 text-xs font-bold text-brand-slate">
          <span>
            Lição curta · Rodada {exercise.round} · Passo {currentIndex + 1} de {deck.length}
          </span>
          <div className="flex items-center gap-2">
            <span className="text-brand-deep-teal">{progressPct}%</span>
            {debugAvailable && (
              <button
                type="button"
                onClick={() => setDebugMode(v => !v)}
                aria-pressed={debugMode}
                title="Mostrar pontuação e critérios dos trechos selecionados (ou use ?debug=1)"
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border text-[11px] font-bold cursor-pointer transition-colors ${
                  debugMode
                    ? 'bg-brand-navy text-brand-aqua border-brand-navy'
                    : 'bg-canvas text-brand-slate border-slate-200 hover:border-brand-royal'
                }`}
              >
                <Bug className="h-3 w-3" />
                <span>Debug</span>
              </button>
            )}
          </div>
        </div>

        <div className="w-full h-2 rounded-full bg-slate-200 overflow-hidden">
          <div
            className="h-full rounded-full bg-gradient-to-r from-brand-royal via-brand-aqua to-brand-mint transition-all duration-300"
            style={{width: `${progressPct}%`}}
          />
        </div>

        <div className="grid grid-cols-4 gap-1.5 pt-0.5">
          {PHASE_ORDER.map((phase, idx) => {
            const Icon = PHASE_ICON[phase];
            const isActive = exercise.phase === phase;
            const phaseDoneInRound = deck.some(
              ex => ex.round === exercise.round && ex.phase === phase && results.get(ex.id)?.answered
            );
            return (
              <div
                key={phase}
                className={`flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-xl text-[11px] sm:text-xs font-bold transition-all ${
                  isActive
                    ? PHASE_BADGE[phase] + ' shadow-xs'
                    : phaseDoneInRound
                      ? 'bg-brand-mint/20 text-brand-deep-teal border border-brand-mint/50'
                      : 'bg-canvas text-brand-slate border border-slate-200/70'
                }`}
              >
                <Icon className="h-3.5 w-3.5 flex-none" />
                <span className="truncate">
                  {idx + 1}. {PHASE_META[phase].shortLabel}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Card principal do exercício atual */}
      <section className="bg-white border border-slate-200/90 rounded-3xl shadow-md shadow-brand-navy/5 overflow-hidden">
        {/* Banner superior do exercício */}
        <div className="bg-gradient-to-br from-brand-navy via-brand-ocean to-brand-deep-teal text-white p-5 sm:p-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 border border-white/15 text-xs font-extrabold uppercase tracking-wider text-brand-aqua">
              <PhaseIcon className="h-3.5 w-3.5" />
              {PHASE_META[exercise.phase].label}
            </span>
            <span className="text-xs font-semibold text-white/75">
              Áudio com folga ±1s
            </span>
          </div>

          <p className="text-sm text-white/85 mt-3">{exercise.prompt}</p>

          {/* Conteúdo principal do banner conforme o tipo */}
          <div className="my-5 text-center">
            {exercise.kind === 'reading-order' && !result?.answered && (
              <p className="text-sm font-semibold text-brand-aqua">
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

            {exercise.kind === 'listening-match' && (
              <p lang="en" className="text-lg sm:text-xl font-extrabold leading-snug">
                {result?.answered ? (
                  <span>{exercise.originalLine}</span>
                ) : (
                  <span className="text-brand-aqua">Ouça o trecho e escolha a frase correspondente abaixo</span>
                )}
              </p>
            )}

            {(exercise.kind === 'speaking-repeat' || exercise.kind === 'speaking-phrase') && (
              <p lang="en" className="text-xl sm:text-2xl font-extrabold leading-snug">
                <HighlightedSentence sentence={exercise.originalLine} phrase={exercise.highlightPhrase} />
              </p>
            )}

            {exercise.kind === 'writing-dictation' && (
              <p lang="en" className="text-lg sm:text-xl font-extrabold leading-snug">
                {result?.answered ? (
                  <span>{exercise.originalLine}</span>
                ) : (
                  <span className="text-brand-aqua">Ouça quantas vezes precisar e escreva a frase abaixo</span>
                )}
              </p>
            )}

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
              onClick={() => onPlayClip(exercise.clip)}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-brand-teal hover:bg-brand-aqua hover:text-brand-navy disabled:opacity-50 text-white text-sm font-bold shadow-md shadow-black/15 cursor-pointer transition-all"
            >
              <Play className="h-4 w-4 fill-current" />
              <span>
                {exercise.phase === 'speaking' ? 'Ouvir modelo no Spotify' : 'Ouvir trecho no Spotify'}
              </span>
            </button>
          </div>
        </div>

        {/* Corpo interativo do exercício */}
        <div className="p-5 sm:p-6 space-y-4">
          {/* 1. READING: Monte a frase (Word Bank) */}
          {exercise.kind === 'reading-order' && !result?.answered && exercise.tokens && (
            <div className="space-y-4">
              <div className="min-h-[60px] p-3 rounded-2xl bg-canvas border-2 border-dashed border-slate-300 flex flex-wrap gap-2 items-center">
                {pickedTokenIndices.length === 0 ? (
                  <span className="text-xs font-medium text-brand-slate">Sua frase aparecerá aqui…</span>
                ) : (
                  pickedTokenIndices.map(tokenIdx => (
                    <button
                      key={`picked-${tokenIdx}`}
                      type="button"
                      lang="en"
                      onClick={() => setPickedTokenIndices(prev => prev.filter(i => i !== tokenIdx))}
                      className="px-3.5 py-2 rounded-xl bg-brand-royal text-white text-sm font-bold shadow-2xs cursor-pointer hover:bg-brand-ocean transition-colors"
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
                      className={`px-3.5 py-2 rounded-xl text-sm font-bold border-2 border-b-4 transition-all ${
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
                    className="px-4 py-2.5 rounded-xl border border-slate-200 text-brand-slate hover:text-brand-navy text-xs font-bold cursor-pointer"
                  >
                    Limpar
                  </button>
                )}
                <button
                  type="button"
                  disabled={pickedTokenIndices.length !== exercise.tokens.length}
                  onClick={handleOrderCheck}
                  className="px-6 py-2.5 rounded-xl bg-brand-royal hover:bg-brand-ocean disabled:opacity-45 text-white text-sm font-bold cursor-pointer shadow-xs"
                >
                  Verificar ordem
                </button>
              </div>
            </div>
          )}

          {/* 2. READING CLOZE & LISTENING CLOZE (4 opções táteis) */}
          {(exercise.kind === 'reading-cloze' || exercise.kind === 'listening-cloze') && exercise.options && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {exercise.options.map((opt, idx) => {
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
                    className={`flex items-center justify-between gap-2 px-4 py-3.5 rounded-2xl border-2 font-bold text-base transition-all ${
                      answered
                        ? isRight
                          ? 'bg-brand-mint/20 border-brand-mint text-brand-navy'
                          : isWrongChosen
                            ? 'bg-rose-50 border-rose-400 text-rose-800'
                            : 'bg-slate-50 border-slate-200 text-slate-400'
                        : 'bg-canvas hover:bg-brand-royal/10 border-slate-200 border-b-4 hover:border-brand-royal text-brand-navy cursor-pointer active:translate-y-0.5'
                    }`}
                  >
                    <span className="flex items-center gap-3 min-w-0">
                      <span className="h-6 w-6 rounded-lg bg-white border border-slate-200 text-xs font-extrabold text-brand-slate grid place-items-center flex-none">
                        {idx + 1}
                      </span>
                      <span className="truncate">{opt}</span>
                    </span>
                    {isRight && <CheckCircle2 className="h-5 w-5 text-brand-deep-teal flex-none" />}
                    {isWrongChosen && <XCircle className="h-5 w-5 text-rose-600 flex-none" />}
                  </button>
                );
              })}
            </div>
          )}

          {/* 3. LISTENING MATCH (escuta pura: escolher qual frase foi cantada) */}
          {exercise.kind === 'listening-match' && exercise.options && (
            <div className="flex flex-col gap-2.5">
              {exercise.options.map((opt, idx) => {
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
                    className={`flex items-center justify-between gap-3 px-4 py-3.5 rounded-2xl border-2 text-left font-bold text-sm sm:text-base transition-all ${
                      answered
                        ? isRight
                          ? 'bg-brand-mint/20 border-brand-mint text-brand-navy'
                          : isWrongChosen
                            ? 'bg-rose-50 border-rose-400 text-rose-800'
                            : 'bg-slate-50 border-slate-200 text-slate-400'
                        : 'bg-canvas hover:bg-brand-teal/10 border-slate-200 border-b-4 hover:border-brand-teal text-brand-navy cursor-pointer active:translate-y-0.5'
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <span className="h-6 w-6 rounded-lg bg-white border border-slate-200 text-xs font-extrabold text-brand-slate grid place-items-center flex-none">
                        {idx + 1}
                      </span>
                      <span>{opt}</span>
                    </span>
                    {isRight && <CheckCircle2 className="h-5 w-5 text-brand-deep-teal flex-none" />}
                    {isWrongChosen && <XCircle className="h-5 w-5 text-rose-600 flex-none" />}
                  </button>
                );
              })}
            </div>
          )}

          {/* 4. SPEAKING (Microfone Web Speech API + fallback elegante) */}
          {(exercise.kind === 'speaking-repeat' || exercise.kind === 'speaking-phrase') && !result?.answered && (
            <div className="space-y-3 text-center">
              <div className="flex flex-col items-center gap-3">
                <button
                  type="button"
                  onClick={handleStartSpeaking}
                  disabled={!speech.supported}
                  className={`inline-flex items-center gap-2.5 px-6 py-4 rounded-2xl font-bold text-base border-b-4 transition-all cursor-pointer disabled:opacity-50 ${
                    speech.listening
                      ? 'bg-rose-600 border-rose-800 text-white animate-pulse'
                      : 'bg-brand-deep-teal hover:bg-brand-teal border-brand-navy text-white shadow-sm'
                  }`}
                >
                  {speech.listening ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
                  <span>{speech.listening ? 'Parar e avaliar fala' : 'Falar em voz alta (en-US)'}</span>
                </button>

                {speech.transcript && (
                  <p className="text-sm font-semibold text-brand-ocean bg-canvas px-4 py-2 rounded-xl border border-slate-200">
                    Captado: &ldquo;{speech.transcript}&rdquo;
                  </p>
                )}

                {speech.error && <p className="text-xs font-semibold text-rose-600">{speech.error}</p>}
              </div>

              <div className="pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    speech.cancel();
                    onSubmitAnswer(
                      exercise,
                      true,
                      '(prática oral guiada)',
                      'Prática oral concluída sem microfone'
                    );
                  }}
                  className="text-xs font-bold text-brand-slate hover:text-brand-royal underline cursor-pointer"
                >
                  Sem microfone agora? Marcar após praticar em voz alta
                </button>
              </div>
            </div>
          )}

          {/* 5. WRITING (Lacuna digitada ou Ditado curto) */}
          {(exercise.kind === 'writing-fill' || exercise.kind === 'writing-dictation') && !result?.answered && (
            <form onSubmit={handleWriteSubmit} className="flex flex-col sm:flex-row gap-2.5">
              <input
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
                className="flex-1 min-w-0 px-4 py-3.5 rounded-2xl border-2 border-slate-200 bg-canvas focus:bg-white focus:border-brand-royal text-base font-semibold text-brand-navy focus:outline-none"
              />
              <button
                type="submit"
                className="px-6 py-3.5 rounded-2xl bg-brand-royal hover:bg-brand-ocean text-white text-sm font-bold border-b-4 border-brand-ocean cursor-pointer active:translate-y-0.5 transition-all"
              >
                Verificar
              </button>
            </form>
          )}

          {/* Feedback e navegação após responder */}
          {result?.answered && (
            <div className="space-y-3 pt-1">
              <div
                className={`flex items-start gap-2.5 px-4 py-3 rounded-2xl text-sm font-bold border ${
                  result.correct
                    ? 'bg-brand-mint/20 text-brand-navy border-brand-mint/60'
                    : 'bg-rose-50 text-rose-800 border-rose-200'
                }`}
              >
                {result.correct ? (
                  <CheckCircle2 className="h-5 w-5 text-brand-deep-teal flex-none mt-0.5" />
                ) : (
                  <XCircle className="h-5 w-5 text-rose-600 flex-none mt-0.5" />
                )}
                <span>{result.feedback}</span>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => onInspectRow(exercise.rowIndex)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 hover:border-brand-teal text-brand-deep-teal text-xs font-bold cursor-pointer"
                >
                  <BookOpen className="h-3.5 w-3.5" />
                  Ver este trecho no Raio-X
                </button>

                <div className="flex items-center gap-2">
                  {!isLast ? (
                    <button
                      type="button"
                      onClick={onNextExercise}
                      className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-brand-royal hover:bg-brand-ocean text-white text-sm font-bold shadow-xs cursor-pointer"
                    >
                      <span>Próximo desafio</span>
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={onNewRound}
                        className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-200 hover:border-brand-royal text-brand-navy text-xs font-bold cursor-pointer"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Nova lição curta
                      </button>
                      <button
                        type="button"
                        onClick={onOpenSummary}
                        className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-brand-teal hover:bg-brand-deep-teal text-white text-sm font-bold shadow-xs cursor-pointer"
                      >
                        <Trophy className="h-4 w-4" />
                        <span>Ver placar final</span>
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
              <Bug className="h-3.5 w-3.5" />
              Debug · Seletor de Trechos
            </span>
            <span className="px-2.5 py-0.5 rounded-full bg-white/10 font-extrabold text-brand-mint">
              Score atual: {exercise.excerptScore >= 0 ? `+${exercise.excerptScore}` : exercise.excerptScore} pts
            </span>
          </div>

          <div className="text-white/80">
            <strong>Janela de áudio:</strong> original {exercise.clip.rawStart.toFixed(2)}s–
            {exercise.clip.rawEnd.toFixed(2)}s → com folga ±{exercise.clip.paddingSec}s:{' '}
            <span className="text-brand-aqua font-bold">
              {exercise.clip.start.toFixed(2)}s–{exercise.clip.end.toFixed(2)}s
            </span>
          </div>

          <div className="flex flex-wrap gap-1.5">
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
            <span className="block text-[11px] uppercase tracking-wider text-white/60 font-bold">
              Trechos selecionados nesta lição ({deck.length})
            </span>
            <ul className="space-y-1">
              {deck.map((ex, i) => (
                <li
                  key={ex.id}
                  className={`flex items-center justify-between gap-2 px-2 py-1 rounded-lg ${
                    i === currentIndex ? 'bg-white/15 text-white' : 'text-white/75'
                  }`}
                >
                  <span className="truncate">
                    #{i + 1} [{ex.phase}] {ex.originalLine}
                  </span>
                  <span className="flex-none font-extrabold text-brand-aqua">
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
