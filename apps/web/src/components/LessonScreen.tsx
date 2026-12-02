import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  AlertCircle,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Flame,
  Gamepad2,
  Heart,
  RotateCcw,
  Trophy
} from 'lucide-react';
import {
  activeIndex,
  applyAnswer,
  AUDIO_CLIP_PADDING_SEC,
  buildLessonDeck,
  computeClipWindow,
  computeGrade,
  createSession,
  restoreLives,
  type AnswerVerification,
  type AudioClipWindow,
  type GameSession,
  type LessonExercise,
  type LyricRow,
  type StanzaAnalysis,
  type Track,
  type TrailStage,
  type VerseAnalysis
} from '@lyricflow/shared';
import {fetchLyrics, fetchStanzaAnalysis, fetchVerseAnalysis, safeImageUrl} from '../lib/api.js';
import type {SpotifyController} from '../lib/spotify.js';
import {StanzaLines} from './StanzaLines.js';
import {UnderstandPanel} from './UnderstandPanel.js';
import {PracticePanel, type ExerciseResult, type SubmitAnswerOptions} from './PracticePanel.js';
import {PlayerBar} from './PlayerBar.js';
import {SummaryModal} from './SummaryModal.js';

interface LessonScreenProps {
  track: Track;
  trailStage: TrailStage | null;
  player: SpotifyController | null;
  playerReady: boolean;
  playing: boolean;
  seconds: number;
  positionMs: number;
  durationMs: number;
  playerStatus: string;
  onEnsurePlayer: () => void;
  onAwardXp: (amount: number) => void;
  onRecordScore: (track: Track, grade: ReturnType<typeof computeGrade>, trailStage: TrailStage | null) => void;
  onBackToHub: () => void;
}

interface ClipStopGuard {
  start: number;
  end: number;
  armed: boolean;
  seeking: boolean;
}

function cloneSession(s: GameSession): GameSession {
  return {
    ...s,
    completedStanzas: new Set(s.completedStanzas),
    registerDone: new Set(s.registerDone)
  };
}

export function LessonScreen({
  track,
  trailStage,
  player,
  playerReady,
  playing,
  seconds,
  positionMs,
  durationMs,
  playerStatus,
  onEnsurePlayer,
  onAwardXp,
  onRecordScore,
  onBackToHub
}: LessonScreenProps) {
  const [rows, setRows] = useState<LyricRow[]>([]);
  const [stanzaIds, setStanzaIds] = useState<number[]>([]);
  const [current, setCurrent] = useState(0);
  const [stageStatus, setStageStatus] = useState('Buscando a letra na LRCLIB…');
  const [stageError, setStageError] = useState('');
  const [retryNonce, setRetryNonce] = useState(0);
  const [following, setFollowing] = useState(true);
  const [activeTab, setActiveTab] = useState<'understand' | 'practice'>(trailStage ? 'practice' : 'understand');
  const [panelScope, setPanelScope] = useState<'stanza' | number>('stanza');
  const [cards, setCards] = useState<Map<number, StanzaAnalysis>>(() => new Map());
  const [verseCards, setVerseCards] = useState<Map<number, VerseAnalysis>>(() => new Map());
  const [analyzingStanzas, setAnalyzingStanzas] = useState<Set<number>>(() => new Set());
  const [analyzingVerses, setAnalyzingVerses] = useState<Set<number>>(() => new Set());

  // Estado da lição curta em 4 fases (Reading -> Listening -> Speaking -> Writing)
  const [deckSeed, setDeckSeed] = useState(0);
  const [exerciseIndex, setExerciseIndex] = useState(0);
  const [exerciseResults, setExerciseResults] = useState<Map<string, ExerciseResult>>(() => new Map());
  const [session, setSession] = useState<GameSession>(() => createSession(0));
  const [summaryOpen, setSummaryOpen] = useState(false);

  const clipStopRef = useRef<ClipStopGuard | null>(null);
  const clipPlayTokenRef = useRef(0);
  const trackTokenRef = useRef(0);

  const deck = useMemo(
    () => buildLessonDeck(rows, track.duration, {rounds: 2, seed: deckSeed}),
    [rows, track.duration, deckSeed]
  );

  // Carrega a letra ao trocar de faixa ou tentar novamente
  useEffect(() => {
    const token = ++trackTokenRef.current;
    clipStopRef.current = null;
    setRows([]);
    setStanzaIds([]);
    setCurrent(0);
    setActiveTab(trailStage ? 'practice' : 'understand');
    setPanelScope('stanza');
    setCards(new Map());
    setVerseCards(new Map());
    setAnalyzingStanzas(new Set());
    setAnalyzingVerses(new Set());
    setDeckSeed(0);
    setExerciseIndex(0);
    setExerciseResults(new Map());
    setSession(createSession(0));
    setSummaryOpen(false);
    setStageError('');
    setStageStatus('Buscando a letra na LRCLIB…');

    let cancelled = false;
    fetchLyrics(track)
      .then(data => {
        if (cancelled || token !== trackTokenRef.current) return;
        const safeRows = Array.isArray(data) ? data : [];
        const ids = [
          ...new Set(safeRows.filter(r => r.text && Number.isInteger(r.stanza)).map(r => r.stanza as number))
        ].sort((a, b) => a - b);
        if (!ids.length) {
          setStageStatus('');
          setStageError('Esta música não tem letra sincronizada disponível. Tente outra música.');
          return;
        }
        const initialDeck = buildLessonDeck(safeRows, track.duration, {rounds: 2, seed: 0});
        // No modo Entender, começa na estrofe do melhor trecho (evitando intros sem conteúdo)
        const bestStanza = initialDeck[0] ? safeRows[initialDeck[0].rowIndex]?.stanza : ids[0];
        const initialPos = bestStanza != null ? Math.max(0, ids.indexOf(bestStanza)) : 0;

        setRows(safeRows);
        setStanzaIds(ids);
        setCurrent(initialPos);
        setSession(createSession(initialDeck.length));
        setStageStatus('');
        setStageError('');
        onEnsurePlayer();
      })
      .catch(error => {
        if (cancelled || token !== trackTokenRef.current) return;
        const msg = error instanceof Error ? error.message : 'Letra indisponível.';
        setStageStatus('');
        setStageError(`${msg} Tente novamente ou escolha outra música.`);
      });

    return () => {
      cancelled = true;
    };
  }, [track, trailStage, onEnsurePlayer, retryNonce]);

  // Controle de parada automática com folga de ±1s + auto-follow na aba Entender
  useEffect(() => {
    const guard = clipStopRef.current;
    if (guard && !guard.seeking && playing && seconds >= 0) {
      if (!guard.armed && seconds >= Math.max(0, guard.start - 1.5) && seconds < guard.end) {
        guard.armed = true;
      } else if (guard.armed && seconds >= guard.end) {
        clipStopRef.current = null;
        void player?.pause().catch(() => {});
      }
    }
    if (seconds >= 0 && following && rows.length > 0 && activeTab === 'understand') {
      const idx = activeIndex(rows, seconds);
      const id = rows[idx]?.stanza;
      if (id != null) {
        const pos = stanzaIds.indexOf(id);
        if (pos >= 0 && pos !== current) {
          setCurrent(pos);
          setPanelScope('stanza');
        }
      }
    }
  }, [seconds, playing, following, rows, stanzaIds, current, player, activeTab]);

  const currentStanzaId = stanzaIds[current];
  const currentLines = useMemo(
    () => (currentStanzaId == null ? [] : rows.filter(r => r.stanza === currentStanzaId && r.text)),
    [rows, currentStanzaId]
  );
  const activeRowIndex = seconds >= 0 ? activeIndex(rows, seconds) : -1;

  // Reproduz qualquer janela de áudio respeitando 1s de folga antes e 1s depois
  const playClip = useCallback(
    (clip: AudioClipWindow) => {
      if (!player) return;
      const playToken = ++clipPlayTokenRef.current;
      const target: ClipStopGuard = {start: clip.start, end: clip.end, armed: false, seeking: true};
      clipStopRef.current = target;
      setStageError('');
      player
        .seek(track, clip.start)
        .then(() => {
          if (playToken === clipPlayTokenRef.current && clipStopRef.current === target) {
            target.seeking = false;
          }
        })
        .catch(err => {
          if (playToken === clipPlayTokenRef.current && clipStopRef.current === target) {
            clipStopRef.current = null;
          }
          setStageError(err instanceof Error ? err.message : String(err));
        });
    },
    [player, track]
  );

  // Tocar verso na aba Entender também usa computeClipWindow com ±1s de folga!
  const playVerse = useCallback(
    (absolute: number) => {
      const clip = computeClipWindow(rows, absolute, track.duration, AUDIO_CLIP_PADDING_SEC);
      playClip(clip);
    },
    [rows, track.duration, playClip]
  );

  const pauseAudio = useCallback(() => {
    clipPlayTokenRef.current += 1;
    clipStopRef.current = null;
    void player?.pause().catch(() => {});
  }, [player]);

  const navigateStanza = (delta: number) => {
    const next = current + delta;
    if (next < 0 || next >= stanzaIds.length) return;
    if (following && seconds >= 0) setFollowing(false);
    setCurrent(next);
    setPanelScope('stanza');
  };

  const handleToggleFollow = (value: boolean) => {
    setFollowing(value);
    if (value && seconds >= 0 && rows.length > 0) {
      const idx = activeIndex(rows, seconds);
      const id = rows[idx]?.stanza;
      if (id != null) {
        const pos = stanzaIds.indexOf(id);
        if (pos >= 0 && pos !== current) {
          setCurrent(pos);
          setPanelScope('stanza');
        }
      }
    }
  };

  const handleAnalyzeStanza = async () => {
    if (currentStanzaId == null || analyzingStanzas.has(currentStanzaId)) return;
    const id = currentStanzaId;
    const token = trackTokenRef.current;
    const verses = currentLines.map(r => r.text);
    setAnalyzingStanzas(prev => new Set(prev).add(id));
    setPanelScope('stanza');
    setStageError('');
    setStageStatus('Analisando a estrofe com a IA…');
    try {
      const value = await fetchStanzaAnalysis(track, id, verses);
      if (token !== trackTokenRef.current) return;
      if (!Array.isArray(value.linhas)) throw new Error('Resposta incompleta. Tente novamente.');
      const isNew = !cards.has(id);
      setCards(prev => new Map(prev).set(id, value));
      if (isNew) {
        setSession(prev => {
          const next = cloneSession(prev);
          next.xp += 10;
          return next;
        });
        onAwardXp(10);
      }
      setStageStatus('');
    } catch (error) {
      if (token === trackTokenRef.current) {
        setStageStatus('');
        setStageError(error instanceof Error ? error.message : 'Não foi possível analisar a estrofe.');
      }
    } finally {
      if (token === trackTokenRef.current) {
        setAnalyzingStanzas(prev => {
          const next = new Set(prev);
          next.delete(id);
          return next;
        });
      }
    }
  };

  const handleAnalyzeVerse = async (absolute: number) => {
    if (analyzingVerses.has(absolute) || verseCards.has(absolute)) {
      setPanelScope(absolute);
      return;
    }
    const target = rows[absolute]?.text;
    if (!target) return;
    const token = trackTokenRef.current;
    setAnalyzingVerses(prev => new Set(prev).add(absolute));
    setPanelScope(absolute);
    setStageError('');
    setStageStatus('Aprofundando o verso com a IA…');
    try {
      const value = await fetchVerseAnalysis(
        track,
        absolute,
        target,
        rows[absolute - 1]?.text || '',
        rows[absolute + 1]?.text || ''
      );
      if (token !== trackTokenRef.current) return;
      setVerseCards(prev => new Map(prev).set(absolute, value));
      setStageStatus('');
    } catch (error) {
      if (token !== trackTokenRef.current) return;
      setStageStatus('');
      setStageError(error instanceof Error ? error.message : 'Não foi possível analisar o verso.');
      setPanelScope('stanza');
    } finally {
      if (token === trackTokenRef.current) {
        setAnalyzingVerses(prev => {
          const next = new Set(prev);
          next.delete(absolute);
          return next;
        });
      }
    }
  };

  const handleSubmitExerciseAnswer = (
    exercise: LessonExercise,
    isCorrect: boolean,
    chosen: string,
    options?: SubmitAnswerOptions
  ) => {
    if (exerciseResults.get(exercise.id)?.answered) return;
    const verification: AnswerVerification = options?.verification ?? 'verified';
    const detail = options?.detail;
    const baseXp = exercise.phase === 'writing' || exercise.phase === 'speaking' ? 25 : 20;
    const slotIndex = deck.findIndex(e => e.id === exercise.id);

    const nextSession = cloneSession(session);
    const res = applyAnswer(nextSession, isCorrect, {
      baseXp,
      stanzaId: slotIndex >= 0 ? slotIndex : exerciseIndex,
      kind: 'cloze',
      verification
    });
    setSession(nextSession);

    if (res.gained > 0) onAwardXp(res.gained);
    const nextGrade = computeGrade(nextSession);
    if (nextGrade.total > 0 && nextGrade.completed >= nextGrade.total) {
      onRecordScore(track, nextGrade, trailStage);
    }

    const feedback =
      verification === 'self-reported'
        ? `Prática oral autodeclarada (sem microfone) · +${res.gained} XP · Não entra na precisão verificada.`
        : isCorrect
          ? `${detail ? `${detail} · ` : 'Excelente! '}+${res.gained} XP${res.combo >= 2 ? ` (Combo x${res.combo})` : ''}`
          : `${detail ? `${detail} · ` : ''}Resposta esperada: "${exercise.answer}".${nextSession.practiceMode ? '' : ' (-1 vida)'}`;

    const nextResults = new Map(exerciseResults);
    nextResults.set(exercise.id, {
      answered: true,
      correct: isCorrect,
      chosen,
      feedback,
      verification
    });
    setExerciseResults(nextResults);
  };

  const handleNewRound = () => {
    const nextSeed = deckSeed + 1;
    const nextDeck = buildLessonDeck(rows, track.duration, {rounds: 2, seed: nextSeed});
    setDeckSeed(nextSeed);
    setExerciseIndex(0);
    setExerciseResults(new Map());
    setSession(createSession(nextDeck.length));
    setSummaryOpen(false);
    setActiveTab('practice');
  };

  const handleInspectRow = (rowIndex: number) => {
    if (seconds >= 0) setFollowing(false);
    const stanza = rows[rowIndex]?.stanza;
    if (stanza != null) {
      const pos = stanzaIds.indexOf(stanza);
      if (pos >= 0) setCurrent(pos);
    }
    setPanelScope(rowIndex);
    setActiveTab('understand');
  };

  const handleRestoreLives = (practiceMode: boolean) => {
    setSession(prev => restoreLives(cloneSession(prev), {practiceMode}));
  };

  const grade = computeGrade(session);
  const cover = safeImageUrl(track.cover);
  const visibleStatus = stageStatus || playerStatus;
  const lessonCompleted = deck.length > 0 && exerciseResults.size >= deck.length;
  const hasAnyAnswer = exerciseResults.size > 0;

  return (
    <section className="flex-1 min-h-0 flex flex-col max-w-6xl w-full mx-auto px-3 sm:px-6 py-2 sm:py-3.5 gap-2 sm:gap-3 relative">
      {/* Barra superior da faixa + HUD gamificado */}
      <div className="flex-none flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 sm:gap-3 bg-white border border-slate-200/90 rounded-2xl px-3 sm:px-4 py-1.5 sm:py-2 shadow-2xs">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          {cover ? (
            <img src={cover} alt="" className="h-8 w-8 sm:h-11 sm:w-11 rounded-xl object-cover bg-slate-200 flex-none" />
          ) : (
            <div className="h-8 w-8 sm:h-11 sm:w-11 rounded-xl bg-slate-200 flex-none" />
          )}
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 min-w-0">
              <strong lang="en" className="text-sm sm:text-base font-extrabold text-brand-navy truncate">
                {track.title}
              </strong>
              {trailStage && (
                <span className="hidden md:inline-flex items-center px-2 py-0.5 rounded-full bg-brand-royal/10 text-brand-royal text-xs font-bold whitespace-nowrap tabular-nums">
                  Fase {trailStage.order} · Meta {trailStage.minAccuracy}%+
                </span>
              )}
            </div>
            <span className="block text-xs text-brand-slate truncate">{track.artist}</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          <div
            className="inline-flex items-center gap-1.5 text-xs font-bold text-brand-slate tabular-nums"
            title="Progresso da lição curta"
          >
            <span>
              {exerciseResults.size}/{deck.length}
            </span>
            <span className="inline-block w-12 sm:w-16 h-2 rounded-full bg-slate-200 overflow-hidden">
              <span
                className="block h-full rounded-full bg-gradient-to-r from-brand-teal to-brand-mint motion-safe:transition-all motion-safe:duration-300"
                style={{width: `${deck.length ? Math.round((exerciseResults.size / deck.length) * 100) : 0}%`}}
              />
            </span>
          </div>

          <span
            aria-label={
              session.practiceMode
                ? 'Modo treino (vidas infinitas)'
                : `${session.lives} de ${session.maxLives} vidas restantes`
            }
            className={`inline-flex items-center gap-1 px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-full text-xs font-bold border ${
              session.practiceMode
                ? 'bg-brand-azure/10 border-brand-azure/30 text-brand-ocean'
                : 'bg-rose-50 border-rose-200 text-rose-700'
            }`}
          >
            {session.practiceMode ? (
              'Modo treino'
            ) : (
              <span className="inline-flex items-center gap-0.5" aria-hidden="true">
                {Array.from({length: session.maxLives}, (_, i) => (
                  <Heart
                    key={i}
                    className={`h-3.5 w-3.5 ${
                      i < session.lives ? 'text-rose-600 fill-rose-600' : 'text-rose-200 fill-rose-100'
                    }`}
                  />
                ))}
              </span>
            )}
          </span>

          {session.combo >= 2 && (
            <span className="inline-flex items-center gap-1 px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-xs font-bold tabular-nums">
              <Flame className="h-3.5 w-3.5" aria-hidden="true" />x{session.combo}
            </span>
          )}

          <span className="inline-flex items-center px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-full bg-brand-mint/20 border border-brand-mint/50 text-brand-navy text-xs font-bold tabular-nums">
            +{session.xp} XP
          </span>

          {hasAnyAnswer && (
            <button
              type="button"
              onClick={() => setSummaryOpen(true)}
              className="min-h-11 inline-flex items-center gap-1.5 px-3 rounded-xl bg-brand-navy hover:bg-brand-ocean text-white text-xs font-bold cursor-pointer transition-colors"
            >
              <Trophy className="h-3.5 w-3.5 text-brand-aqua" aria-hidden="true" />
              <span>Placar</span>
            </button>
          )}
        </div>
      </div>

      {/* Barra de controles: navegação de estrofe (em Entender) + alternador Entender / Praticar */}
      <div className="flex-none flex items-center justify-between gap-1.5 sm:gap-2">
        {activeTab === 'understand' ? (
          <div className="flex items-center gap-1 sm:gap-2.5 min-w-0">
            <button
              type="button"
              disabled={current === 0 || stanzaIds.length === 0}
              onClick={() => navigateStanza(-1)}
              aria-label="Estrofe anterior"
              className="min-h-11 min-w-11 rounded-xl bg-white border border-slate-200 hover:border-brand-royal hover:text-brand-royal disabled:opacity-40 grid place-items-center cursor-pointer transition-colors"
            >
              <ChevronLeft className="h-5 w-5" aria-hidden="true" />
            </button>
            <span className="text-xs font-extrabold uppercase tracking-wider text-brand-navy min-w-[34px] sm:min-w-[124px] text-center tabular-nums">
              {stanzaIds.length > 0 ? (
                <>
                  <span className="sm:hidden">
                    {current + 1}/{stanzaIds.length}
                  </span>
                  <span className="hidden sm:inline">
                    Estrofe {current + 1} de {stanzaIds.length}
                  </span>
                </>
              ) : (
                '…'
              )}
            </span>
            <button
              type="button"
              disabled={current >= stanzaIds.length - 1 || stanzaIds.length === 0}
              onClick={() => navigateStanza(1)}
              aria-label="Próxima estrofe"
              className="min-h-11 min-w-11 rounded-xl bg-white border border-slate-200 hover:border-brand-royal hover:text-brand-royal disabled:opacity-40 grid place-items-center cursor-pointer transition-colors"
            >
              <ChevronRight className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-1 sm:gap-2 min-w-0">
            <button
              type="button"
              disabled={exerciseIndex === 0}
              onClick={() => setExerciseIndex(i => Math.max(0, i - 1))}
              aria-label="Exercício anterior"
              className="min-h-11 min-w-11 rounded-xl bg-white border border-slate-200 hover:border-brand-royal hover:text-brand-royal disabled:opacity-40 grid place-items-center cursor-pointer transition-colors"
            >
              <ChevronLeft className="h-5 w-5" aria-hidden="true" />
            </button>
            <span className="hidden sm:inline text-xs font-extrabold uppercase tracking-wider text-brand-navy">
              4 Fases · Reading → Listening → Speaking → Writing
            </span>
            <button
              type="button"
              disabled={exerciseIndex >= deck.length - 1}
              onClick={() => setExerciseIndex(i => Math.min(deck.length - 1, i + 1))}
              aria-label="Próximo exercício"
              className="min-h-11 min-w-11 rounded-xl bg-white border border-slate-200 hover:border-brand-royal hover:text-brand-royal disabled:opacity-40 grid place-items-center cursor-pointer transition-colors"
            >
              <ChevronRight className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        )}

        {stanzaIds.length > 0 && (
          <div
            role="tablist"
            aria-label="Modo de estudo"
            className="inline-grid grid-cols-2 gap-1 p-1 bg-white border border-slate-200 rounded-xl shadow-2xs flex-none"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'understand'}
              onClick={() => setActiveTab('understand')}
              className={`min-h-11 inline-flex items-center justify-center gap-1 sm:gap-1.5 px-2.5 sm:px-4 rounded-lg text-xs sm:text-sm font-bold cursor-pointer transition-colors ${
                activeTab === 'understand'
                  ? 'bg-brand-royal text-white shadow-2xs'
                  : 'text-brand-slate hover:text-brand-navy'
              }`}
            >
              <BookOpen className="h-4 w-4" aria-hidden="true" />
              <span>Entender</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'practice'}
              onClick={() => setActiveTab('practice')}
              className={`min-h-11 inline-flex items-center justify-center gap-1 sm:gap-1.5 px-2.5 sm:px-4 rounded-lg text-xs sm:text-sm font-bold cursor-pointer transition-colors ${
                activeTab === 'practice'
                  ? 'bg-brand-deep-teal text-white shadow-2xs'
                  : 'text-brand-slate hover:text-brand-navy'
              }`}
            >
              <Gamepad2 className="h-4 w-4" aria-hidden="true" />
              <span>{lessonCompleted ? 'Praticar ✓' : 'Praticar'}</span>
            </button>
          </div>
        )}
      </div>

      {stageError && (
        <div
          role="alert"
          className="flex-none flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-sm font-semibold"
        >
          <span className="inline-flex items-center gap-2 min-w-0">
            <AlertCircle className="h-4 w-4 text-rose-600 flex-none" aria-hidden="true" />
            <span>{stageError}</span>
          </span>
          <div className="flex items-center gap-2">
            {stanzaIds.length === 0 && (
              <button
                type="button"
                onClick={() => setRetryNonce(n => n + 1)}
                className="min-h-11 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-rose-300 hover:border-rose-500 text-rose-800 text-xs font-bold cursor-pointer transition-colors"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                Tentar novamente
              </button>
            )}
            <button
              type="button"
              onClick={onBackToHub}
              className="min-h-11 inline-flex items-center px-3 py-1.5 rounded-lg bg-rose-700 hover:bg-rose-800 text-white text-xs font-bold cursor-pointer transition-colors"
            >
              Voltar ao Hub
            </button>
          </div>
        </div>
      )}

      {visibleStatus && !stageError && (
        <p role="status" className="flex-none text-center text-xs sm:text-sm font-medium text-brand-slate">
          {visibleStatus}
        </p>
      )}

      {/* Palco principal */}
      <div className="flex-1 min-h-0 overflow-auto lg:overflow-hidden">
        {activeTab === 'understand' ? (
          <div className="grid grid-cols-1 lg:h-full lg:grid-cols-[1.1fr_0.9fr] gap-5">
            <div className="min-h-0 lg:overflow-auto pr-0.5">
              {stanzaIds.length > 0 && (
                <StanzaLines
                  rows={rows}
                  lines={currentLines}
                  activeRowIndex={activeRowIndex}
                  stanzaCard={currentStanzaId != null ? cards.get(currentStanzaId) : undefined}
                  verseCards={verseCards}
                  onPlayVerse={playVerse}
                  onInspectVerse={abs => {
                    setActiveTab('understand');
                    setPanelScope(abs);
                  }}
                />
              )}
            </div>

            <div className="min-h-0 lg:overflow-auto pr-0.5">
              <UnderstandPanel
                stanzaNumber={current + 1}
                stanzaId={currentStanzaId}
                rows={rows}
                linesOfStanza={currentLines}
                panelScope={panelScope}
                stanzaCard={currentStanzaId != null ? cards.get(currentStanzaId) : undefined}
                verseCards={verseCards}
                analyzingStanza={currentStanzaId != null && analyzingStanzas.has(currentStanzaId)}
                analyzingVerse={panelScope !== 'stanza' && analyzingVerses.has(panelScope)}
                onBackToStanza={() => setPanelScope('stanza')}
                onAnalyzeStanza={() => void handleAnalyzeStanza()}
                onAnalyzeVerse={idx => void handleAnalyzeVerse(idx)}
                onGoToPractice={() => setActiveTab('practice')}
              />
            </div>
          </div>
        ) : (
          <div className="lg:h-full lg:overflow-auto py-0.5">
            <PracticePanel
              deck={deck}
              currentIndex={exerciseIndex}
              results={exerciseResults}
              session={session}
              playerReady={playerReady}
              playing={playing}
              onPlayClip={playClip}
              onPauseAudio={pauseAudio}
              onSubmitAnswer={handleSubmitExerciseAnswer}
              onNextExercise={() => setExerciseIndex(i => Math.min(deck.length - 1, i + 1))}
              onInspectRow={handleInspectRow}
              onRestoreLives={handleRestoreLives}
              onOpenSummary={() => setSummaryOpen(true)}
              onNewRound={handleNewRound}
            />
          </div>
        )}
      </div>

      {/* Player fixo */}
      <PlayerBar
        ready={playerReady}
        playing={playing}
        positionMs={positionMs}
        durationMs={durationMs || track.duration * 1000}
        following={following}
        showFollowToggle={activeTab === 'understand'}
        onTogglePlay={() => {
          clipStopRef.current = null;
          setStageError('');
          void player?.toggle(track).catch(err => setStageError(err instanceof Error ? err.message : String(err)));
        }}
        onSeek={secs => {
          clipStopRef.current = null;
          setStageError('');
          void player?.seek(track, secs).catch(err => setStageError(err instanceof Error ? err.message : String(err)));
        }}
        onToggleFollow={handleToggleFollow}
      />

      <SummaryModal
        open={summaryOpen}
        completedAll={lessonCompleted}
        trailStage={trailStage}
        grade={grade}
        onClose={() => setSummaryOpen(false)}
        onNewRound={handleNewRound}
        onBackToHub={() => {
          setSummaryOpen(false);
          onBackToHub();
        }}
      />
    </section>
  );
}
