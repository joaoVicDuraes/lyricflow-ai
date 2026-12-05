import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  AlertCircle,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Compass,
  Flame,
  Heart,
  RotateCcw,
  Trophy
} from 'lucide-react';
import {
  activeIndex,
  applyAnswer,
  assembleGuidedLesson,
  AUDIO_CLIP_PADDING_SEC,
  buildFallbackGuidedLesson,
  computeClipWindow,
  computeGrade,
  createSession,
  recordChunkPerformance,
  restoreLives,
  selectGuidedAnchors,
  type AnswerVerification,
  type GameSession,
  type GuidedLessonAiContent,
  type GuidedLessonAnchor,
  type GuidedLessonStep,
  type LessonExercise,
  type LyricRow,
  type ScaffoldingLevel,
  type StanzaAnalysis,
  type Track,
  type TrailStage,
  type UserProfile,
  type VerseAnalysis
} from '@lyricflow/shared';
import {
  fetchLessonPlan,
  fetchLyrics,
  fetchStanzaAnalysis,
  fetchVerseAnalysis,
  safeImageUrl
} from '../lib/api.js';
import type {SpotifyController} from '../lib/spotify.js';
import {useClipPlayer} from '../hooks/useClipPlayer.js';
import {useSpeechSynthesis} from '../hooks/useSpeechSynthesis.js';
import {useSupportLevel} from '../hooks/useSupportLevel.js';
import {resolveAnchorsWithRealClips} from '../lib/guidedUi.js';
import {StanzaLines} from './StanzaLines.js';
import {UnderstandPanel} from './UnderstandPanel.js';
import type {ExerciseResult, SubmitAnswerOptions} from './PracticePanel.js';
import {PlayerBar} from './PlayerBar.js';
import {SummaryModal} from './SummaryModal.js';
import {GuidedLessonView} from './lesson/GuidedLessonView.js';

interface LessonScreenProps {
  track: Track;
  trailStage: TrailStage | null;
  profile: UserProfile;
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
  onUpdateProfile: (updater: (prev: UserProfile) => UserProfile) => void;
  onBackToHub: () => void;
}

interface RawGuidedPlanSource {
  anchors: GuidedLessonAnchor[];
  content: GuidedLessonAiContent;
  source: 'ai' | 'fallback';
  fallbackNoticePt?: string;
}

function cloneSession(s: GameSession): GameSession {
  return {
    ...s,
    completedStanzas: new Set(s.completedStanzas),
    registerDone: new Set(s.registerDone),
    ...(s.learningStepsDone ? {learningStepsDone: [...s.learningStepsDone]} : {})
  };
}

export function LessonScreen({
  track,
  trailStage,
  profile,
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
  onUpdateProfile,
  onBackToHub
}: LessonScreenProps) {
  const [rows, setRows] = useState<LyricRow[]>([]);
  const [stanzaIds, setStanzaIds] = useState<number[]>([]);
  const [current, setCurrent] = useState(0);
  const [stageStatus, setStageStatus] = useState('Buscando a letra na LRCLIB…');
  const [stageError, setStageError] = useState('');
  const [retryNonce, setRetryNonce] = useState(0);
  const [following, setFollowing] = useState(true);
  const [activeTab, setActiveTab] = useState<'guided' | 'xray'>(trailStage ? 'guided' : 'xray');
  const [panelScope, setPanelScope] = useState<'stanza' | number>('stanza');
  const [cards, setCards] = useState<Map<number, StanzaAnalysis>>(() => new Map());
  const [verseCards, setVerseCards] = useState<Map<number, VerseAnalysis>>(() => new Map());
  const [analyzingStanzas, setAnalyzingStanzas] = useState<Set<number>>(() => new Set());
  const [analyzingVerses, setAnalyzingVerses] = useState<Set<number>>(() => new Set());

  // Estado da Aula Guiada (4 Atos / 8 Etapas)
  const [deckSeed, setDeckSeed] = useState(0);
  const [aiRetryNonce, setAiRetryNonce] = useState(0);
  const [guidedStep, setGuidedStep] = useState<GuidedLessonStep['stepNumber']>(1);
  const [planSource, setPlanSource] = useState<RawGuidedPlanSource | null>(null);
  const [planLoading, setPlanLoading] = useState(false);
  const [retryingAi, setRetryingAi] = useState(false);
  const [completedSteps, setCompletedSteps] = useState<Set<number>>(() => new Set());
  const [completedLearningIds, setCompletedLearningIds] = useState<Set<string>>(() => new Set());

  // Estado da Etapa 6 (Avaliação · PracticePanel) e Sessão
  const [assessmentIndex, setAssessmentIndex] = useState(0);
  const [assessmentResults, setAssessmentResults] = useState<Map<string, ExerciseResult>>(() => new Map());
  const [session, setSession] = useState<GameSession>(() => createSession(0));
  const [summaryOpen, setSummaryOpen] = useState(false);

  const trackTokenRef = useRef(0);
  const planAbortRef = useRef<AbortController | null>(null);
  const planFetchKeyRef = useRef('');
  const manualOfflineRef = useRef(false);
  const ttsStopRef = useRef<() => void>(() => {});
  const sessionRef = useRef(session);
  sessionRef.current = session;

  const handlePersistProfile = useCallback(
    (nextProfile: UserProfile) => {
      onUpdateProfile(() => nextProfile);
    },
    [onUpdateProfile]
  );

  const supportLevel = useSupportLevel({
    profile,
    recommendedScaffolding: trailStage?.recommendedScaffolding,
    onProfileChange: handlePersistProfile
  });

  // Exclusão mútua estrita: Spotify ↔ TTS ↔ Microfone
  const {playClip, stopClip, clearClipTimer} = useClipPlayer({
    track,
    player,
    playing,
    seconds,
    onBeforePlay: () => ttsStopRef.current(),
    onError: setStageError
  });

  const tts = useSpeechSynthesis({
    initialRate: supportLevel.level === 'beginner' ? 0.75 : supportLevel.level === 'independent' ? 1.0 : 0.9,
    resetKey: `${track.id}-${activeTab}-${guidedStep}`,
    onBeforeSpeak: stopClip
  });
  ttsStopRef.current = tts.stop;

  const stopAllAudio = useCallback(() => {
    stopClip();
    tts.stop();
  }, [stopClip, tts]);

  // Sincroniza velocidade padrão de TTS quando o nível de apoio muda
  useEffect(() => {
    const defaultRate = supportLevel.level === 'beginner' ? 0.75 : supportLevel.level === 'independent' ? 1.0 : 0.9;
    tts.setRate(defaultRate);
  }, [supportLevel.level, tts.setRate]);

  const localAnchors = useMemo(
    () => (rows.length > 0 ? selectGuidedAnchors(rows, track.duration, {maxAnchors: 4, seed: deckSeed}) : []),
    [rows, track.duration, deckSeed]
  );

  const guidedPlan = useMemo(() => {
    if (!planSource || rows.length === 0) return null;
    return assembleGuidedLesson(planSource.anchors, planSource.content, supportLevel.level, rows, {
      seed: deckSeed,
      source: planSource.source,
      fallbackNoticePt: planSource.fallbackNoticePt
    });
  }, [planSource, supportLevel.level, rows, deckSeed]);

  // Carrega a letra ao trocar de faixa ou tentar novamente
  useEffect(() => {
    const token = ++trackTokenRef.current;
    planAbortRef.current?.abort();
    planAbortRef.current = null;
    planFetchKeyRef.current = '';
    manualOfflineRef.current = false;
    clearClipTimer();
    ttsStopRef.current();

    setRows([]);
    setStanzaIds([]);
    setCurrent(0);
    setActiveTab(trailStage ? 'guided' : 'xray');
    setPanelScope('stanza');
    setCards(new Map());
    setVerseCards(new Map());
    setAnalyzingStanzas(new Set());
    setAnalyzingVerses(new Set());
    setDeckSeed(0);
    setAiRetryNonce(0);
    setGuidedStep(1);
    setPlanSource(null);
    setPlanLoading(false);
    setRetryingAi(false);
    setCompletedSteps(new Set());
    setCompletedLearningIds(new Set());
    setAssessmentIndex(0);
    setAssessmentResults(new Map());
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
        const initialAnchors = selectGuidedAnchors(safeRows, track.duration, {maxAnchors: 4, seed: 0});
        const bestStanza = initialAnchors[0] ? safeRows[initialAnchors[0].rowIndex]?.stanza : ids[0];
        const initialPos = bestStanza != null ? Math.max(0, ids.indexOf(bestStanza)) : 0;

        setRows(safeRows);
        setStanzaIds(ids);
        setCurrent(initialPos);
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
      planAbortRef.current?.abort();
    };
  }, [track, trailStage, onEnsurePlayer, retryNonce, clearClipTimer]);

  // Busca o plano de Aula Guiada quando o aluno está na aba `Aula Guiada`
  useEffect(() => {
    if (activeTab !== 'guided' || rows.length === 0 || localAnchors.length === 0) return;
    const fetchKey = `${track.id}:${deckSeed}:${aiRetryNonce}`;
    if (planFetchKeyRef.current === fetchKey) return;
    planFetchKeyRef.current = fetchKey;
    manualOfflineRef.current = false;

    const token = trackTokenRef.current;
    planAbortRef.current?.abort();
    const controller = new AbortController();
    planAbortRef.current = controller;
    let settled = false;

    const isRetryFromFallback = Boolean(planSource);
    if (isRetryFromFallback) {
      setRetryingAi(true);
    } else {
      setPlanLoading(true);
    }

    const anchorPayloads = localAnchors.map(anchor => ({
      rowIndex: anchor.rowIndex,
      text: anchor.text,
      ...(rows[anchor.rowIndex - 1]?.text ? {before: rows[anchor.rowIndex - 1].text} : {}),
      ...(rows[anchor.rowIndex + 1]?.text ? {after: rows[anchor.rowIndex + 1].text} : {}),
      clip: anchor.clip,
      ...(anchor.highlightPhrase ? {highlightPhrase: anchor.highlightPhrase} : {})
    }));

    fetchLessonPlan({track, anchors: anchorPayloads, seed: deckSeed}, {signal: controller.signal})
      .then(response => {
        if (controller.signal.aborted || token !== trackTokenRef.current) return;
        settled = true;
        const resolvedAnchors = resolveAnchorsWithRealClips(response.anchors, localAnchors);
        setPlanSource({
          anchors: resolvedAnchors,
          content: response.content,
          source: 'ai'
        });
      })
      .catch(() => {
        if (controller.signal.aborted || token !== trackTokenRef.current) return;
        settled = true;
        const fb = buildFallbackGuidedLesson(rows, track.duration, supportLevel.level, {seed: deckSeed});
        setPlanSource({
          anchors: fb.anchors,
          content: fb.content,
          source: 'fallback',
          fallbackNoticePt: fb.fallbackNoticePt
        });
      })
      .finally(() => {
        if (token === trackTokenRef.current) {
          setPlanLoading(false);
          setRetryingAi(false);
        }
      });

    return () => {
      controller.abort();
      if (!settled && !manualOfflineRef.current && planFetchKeyRef.current === fetchKey) {
        planFetchKeyRef.current = '';
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab, rows, localAnchors, track, deckSeed, aiRetryNonce]);

  // Atualiza metadados de sessão quando o plano é montado/alterado
  const assessmentCount = guidedPlan?.assessmentExercises.length ?? 0;
  const activeLearningIds = useMemo(() => {
    if (!guidedPlan) return new Set<string>();
    const ids = new Set<string>(['step-1-objective', 'step-2-context', 'step-3-content', 'step-4-examples']);
    for (const ex of guidedPlan.guidedExercises) ids.add(ex.id);
    guidedPlan.transferScenarios.forEach((_, idx) => ids.add(`step-7-transfer-${idx}`));
    return ids;
  }, [guidedPlan]);
  const learningTotalSteps = activeLearningIds.size;
  const activeLearningCompleted = useMemo(() => {
    if (!guidedPlan || !session.learningStepsDone) return 0;
    let count = 0;
    for (const id of session.learningStepsDone) {
      if (activeLearningIds.has(id)) count += 1;
    }
    return count;
  }, [guidedPlan, session.learningStepsDone, activeLearningIds]);

  useEffect(() => {
    if (!guidedPlan) return;
    setSession(prev => {
      const next = cloneSession(prev);
      next.totalStanzas = guidedPlan.assessmentExercises.length;
      next.learningTotalSteps = learningTotalSteps;
      next.scaffoldingLevel = supportLevel.level;
      return next;
    });
  }, [guidedPlan, learningTotalSteps, supportLevel.level]);

  // Auto-follow na aba Raio-X Livre
  useEffect(() => {
    if (seconds >= 0 && following && rows.length > 0 && activeTab === 'xray') {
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
  }, [seconds, following, rows, stanzaIds, current, activeTab]);

  const currentStanzaId = stanzaIds[current];
  const currentLines = useMemo(
    () => (currentStanzaId == null ? [] : rows.filter(r => r.stanza === currentStanzaId && r.text)),
    [rows, currentStanzaId]
  );
  const activeRowIndex = seconds >= 0 ? activeIndex(rows, seconds) : -1;

  // Tocar verso no Raio-X Livre respeita computeClipWindow com ±1s de folga
  const playVerse = useCallback(
    (absolute: number) => {
      const clip = computeClipWindow(rows, absolute, track.duration, AUDIO_CLIP_PADDING_SEC);
      playClip(clip);
    },
    [rows, track.duration, playClip]
  );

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

  const handleUseOfflineNow = () => {
    manualOfflineRef.current = true;
    planFetchKeyRef.current = `${track.id}:${deckSeed}:${aiRetryNonce}`;
    planAbortRef.current?.abort();
    const fb = buildFallbackGuidedLesson(rows, track.duration, supportLevel.level, {seed: deckSeed});
    setPlanSource({
      anchors: fb.anchors,
      content: fb.content,
      source: 'fallback',
      fallbackNoticePt: fb.fallbackNoticePt
    });
    setPlanLoading(false);
    setRetryingAi(false);
  };

  const resetAssessmentForLevel = (nextLevel: ScaffoldingLevel) => {
    if (guidedStep === 5 || guidedStep === 6 || assessmentResults.size > 0) {
      setAssessmentIndex(0);
      setAssessmentResults(new Map());
      setSession(prev => {
        const fresh = createSession(assessmentCount);
        fresh.xp = prev.xp;
        fresh.learningStepsDone = prev.learningStepsDone ? [...prev.learningStepsDone] : [];
        fresh.learningTotalSteps = learningTotalSteps;
        fresh.scaffoldingLevel = nextLevel;
        return fresh;
      });
    }
  };

  const handleChangeLevel = (nextLevel: ScaffoldingLevel) => {
    stopAllAudio();
    supportLevel.setLevel(nextLevel);
    resetAssessmentForLevel(nextLevel);
  };

  const handleCompleteLearningStep = useCallback(
    (learningStepId: string, stepNumberToMark?: number) => {
      setCompletedLearningIds(prev => new Set(prev).add(learningStepId));
      if (stepNumberToMark !== undefined) {
        setCompletedSteps(prev => new Set(prev).add(stepNumberToMark));
      }
      const next = cloneSession(sessionRef.current);
      const res = applyAnswer(next, true, {role: 'learning', learningStepId});
      sessionRef.current = next;
      setSession(next);
      if (res.gained > 0) {
        onAwardXp(res.gained);
      }
    },
    [onAwardXp]
  );

  const handleGuidedOutcome = useCallback(
    ({
      exercise,
      targetChunk,
      correct,
      usedHint,
      markDone
    }: {
      exercise: LessonExercise;
      targetChunk?: string;
      correct: boolean;
      usedHint: boolean;
      markDone: boolean;
    }) => {
      supportLevel.recordLearningOutcome({correct, usedHint});
      if (targetChunk) {
        onUpdateProfile(prev => recordChunkPerformance(prev, targetChunk, correct, supportLevel.level));
      }
      if (markDone) {
        setCompletedLearningIds(prev => {
          const nextIds = new Set(prev).add(exercise.id);
          if (guidedPlan && guidedPlan.guidedExercises.every(ex => nextIds.has(ex.id))) {
            setCompletedSteps(s => new Set(s).add(5));
          }
          return nextIds;
        });
        if (correct) {
          const next = cloneSession(sessionRef.current);
          const res = applyAnswer(next, true, {role: 'learning', learningStepId: exercise.id});
          sessionRef.current = next;
          setSession(next);
          if (res.gained > 0) {
            onAwardXp(res.gained);
          }
        }
      }
    },
    [guidedPlan, onAwardXp, onUpdateProfile, supportLevel]
  );

  const handleCompleteTransferScenario = useCallback(
    (scenarioId: string, targetChunk: string, correctFirstTry: boolean) => {
      handleCompleteLearningStep(scenarioId);
      onUpdateProfile(prev => recordChunkPerformance(prev, targetChunk, correctFirstTry, supportLevel.level));
      if (guidedPlan) {
        setCompletedLearningIds(prev => {
          const nextIds = new Set(prev).add(scenarioId);
          const allDone = guidedPlan.transferScenarios.every((_, idx) =>
            nextIds.has(`step-7-transfer-${idx}`)
          );
          if (allDone) {
            setCompletedSteps(s => new Set(s).add(7));
          }
          return nextIds;
        });
      }
    },
    [guidedPlan, handleCompleteLearningStep, onUpdateProfile, supportLevel.level]
  );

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

  const handleSubmitAssessmentAnswer = (
    exercise: LessonExercise,
    isCorrect: boolean,
    chosen: string,
    options?: SubmitAnswerOptions
  ) => {
    if (assessmentResults.get(exercise.id)?.answered) return;
    const assessmentDeck = guidedPlan?.assessmentExercises ?? [];
    const verification: AnswerVerification = options?.verification ?? 'verified';
    const detail = options?.detail;
    const baseXp = exercise.phase === 'writing' || exercise.phase === 'speaking' ? 25 : 20;
    const slotIndex = assessmentDeck.findIndex(e => e.id === exercise.id);

    const nextSession = cloneSession(session);
    nextSession.totalStanzas = assessmentDeck.length;
    const res = applyAnswer(nextSession, isCorrect, {
      baseXp,
      stanzaId: slotIndex >= 0 ? slotIndex : assessmentIndex,
      kind: 'cloze',
      verification,
      role: 'assessment'
    });
    setSession(nextSession);

    if (res.gained > 0) onAwardXp(res.gained);

    if (exercise.targetId && guidedPlan) {
      const target =
        guidedPlan.focusedTargets.find(t => t.id === exercise.targetId) ??
        guidedPlan.content.targets.find(t => t.id === exercise.targetId);
      if (target) {
        onUpdateProfile(prev => recordChunkPerformance(prev, target.chunk, isCorrect, supportLevel.level));
      }
    }

    const nextGrade = computeGrade(nextSession);
    if (nextGrade.total > 0 && nextGrade.completed >= nextGrade.total) {
      onRecordScore(track, nextGrade, trailStage);
      setCompletedSteps(prev => new Set(prev).add(6));
    }

    const diagnosticNote = !isCorrect ? exercise.diagnosticReasons?.[chosen] : undefined;
    const feedback =
      verification === 'self-reported'
        ? `Prática oral autodeclarada (sem microfone) · +${res.gained} XP · Não entra na precisão verificada.`
        : isCorrect
          ? `${detail ? `${detail} · ` : 'Excelente! '}+${res.gained} XP${res.combo >= 2 ? ` (Combo x${res.combo})` : ''}`
          : `${detail ? `${detail} · ` : ''}${diagnosticNote ? `${diagnosticNote} · ` : ''}Resposta esperada: "${exercise.answer}".${nextSession.practiceMode ? '' : ' (-1 vida)'}`;

    const nextResults = new Map(assessmentResults);
    nextResults.set(exercise.id, {
      answered: true,
      correct: isCorrect,
      chosen,
      feedback,
      verification
    });
    setAssessmentResults(nextResults);
  };

  const handleNewRound = () => {
    stopAllAudio();
    const nextSeed = deckSeed + 1;
    planFetchKeyRef.current = '';
    manualOfflineRef.current = false;
    setDeckSeed(nextSeed);
    setPlanSource(null);
    setAiRetryNonce(0);
    setGuidedStep(1);
    setCompletedSteps(new Set());
    setCompletedLearningIds(new Set());
    setAssessmentIndex(0);
    setAssessmentResults(new Map());
    setSession(createSession(0));
    supportLevel.resetStreaks();
    setSummaryOpen(false);
    setActiveTab('guided');
  };

  const handleInspectRow = (rowIndex: number) => {
    stopAllAudio();
    if (seconds >= 0) setFollowing(false);
    const stanza = rows[rowIndex]?.stanza;
    if (stanza != null) {
      const pos = stanzaIds.indexOf(stanza);
      if (pos >= 0) setCurrent(pos);
    }
    setPanelScope(rowIndex);
    setActiveTab('xray');
  };

  const handleRestoreLives = (practiceMode: boolean) => {
    setSession(prev => restoreLives(cloneSession(prev), {practiceMode}));
  };

  const grade = computeGrade(session);
  const cover = safeImageUrl(track.cover);
  const visibleStatus = stageStatus || playerStatus;
  const assessmentTotal = guidedPlan?.assessmentExercises.length ?? 0;
  const lessonCompleted = assessmentTotal > 0 && assessmentResults.size >= assessmentTotal;
  const hasAnyProgress = assessmentResults.size > 0 || completedLearningIds.size > 0;
  const isInAssessmentStep = activeTab === 'guided' && guidedStep === 6;
  const hidePlayerBarOnMobile = activeTab === 'guided' && guidedStep >= 3 && guidedStep <= 7;

  return (
    <section className="flex-1 min-h-0 flex flex-col max-w-6xl w-full mx-auto px-3 sm:px-6 py-2 sm:py-3 gap-2 sm:gap-2.5 relative">
      {/* Barra superior da faixa + HUD contextual (Aprendizagem vs Avaliação) */}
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
          {isInAssessmentStep ? (
            <>
              <div
                className="inline-flex items-center gap-1.5 text-xs font-bold text-brand-slate tabular-nums"
                title="Progresso do desafio avaliativo"
              >
                <span>
                  {assessmentResults.size}/{assessmentTotal}
                </span>
                <span className="inline-block w-12 sm:w-16 h-2 rounded-full bg-slate-200 overflow-hidden">
                  <span
                    className="block h-full rounded-full bg-gradient-to-r from-brand-teal to-brand-mint motion-safe:transition-all motion-safe:duration-300"
                    style={{
                      width: `${assessmentTotal ? Math.round((assessmentResults.size / assessmentTotal) * 100) : 0}%`
                    }}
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
            </>
          ) : (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-brand-azure/10 border border-brand-azure/30 text-brand-ocean text-xs font-bold">
              <Compass className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{activeTab === 'guided' ? 'Aprendizagem' : 'Raio-X Livre'}</span>
            </span>
          )}

          <span className="inline-flex items-center px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-full bg-brand-mint/20 border border-brand-mint/50 text-brand-navy text-xs font-bold tabular-nums">
            +{session.xp} XP
          </span>

          {hasAnyProgress && (
            <button
              type="button"
              onClick={() => setSummaryOpen(true)}
              className="min-h-11 sm:min-h-9 inline-flex items-center gap-1.5 px-3 rounded-xl bg-brand-navy hover:bg-brand-ocean text-white text-xs font-bold cursor-pointer transition-colors"
            >
              <Trophy className="h-3.5 w-3.5 text-brand-aqua" aria-hidden="true" />
              <span>Placar</span>
            </button>
          )}
        </div>
      </div>

      {/* Barra de controles: navegação de estrofe (Raio-X Livre) + 2 abas limpas */}
      <div className="flex-none flex items-center justify-between gap-1.5 sm:gap-2">
        {activeTab === 'xray' ? (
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
          <div className="hidden sm:flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-brand-ocean min-w-0">
            <Compass className="h-4 w-4 text-brand-deep-teal flex-none" aria-hidden="true" />
            <span className="truncate">Aula Guiada · 4 Atos (Ensinar → Treinar → Provar → Usar)</span>
          </div>
        )}

        {stanzaIds.length > 0 && (
          <div
            role="tablist"
            aria-label="Modo de estudo"
            className="inline-grid grid-cols-2 gap-1 p-1 bg-white border border-slate-200 rounded-xl shadow-2xs flex-none ml-auto"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'guided'}
              onClick={() => {
                stopAllAudio();
                setActiveTab('guided');
              }}
              className={`min-h-11 sm:min-h-10 inline-flex items-center justify-center gap-1.5 px-3 sm:px-4 rounded-lg text-xs sm:text-sm font-bold cursor-pointer transition-colors ${
                activeTab === 'guided'
                  ? 'bg-brand-deep-teal text-white shadow-2xs'
                  : 'text-brand-slate hover:text-brand-navy'
              }`}
            >
              <Compass className="h-4 w-4" aria-hidden="true" />
              <span>{lessonCompleted ? 'Aula Guiada ✓' : 'Aula Guiada'}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'xray'}
              onClick={() => {
                stopAllAudio();
                setActiveTab('xray');
              }}
              className={`min-h-11 sm:min-h-10 inline-flex items-center justify-center gap-1.5 px-3 sm:px-4 rounded-lg text-xs sm:text-sm font-bold cursor-pointer transition-colors ${
                activeTab === 'xray'
                  ? 'bg-brand-royal text-white shadow-2xs'
                  : 'text-brand-slate hover:text-brand-navy'
              }`}
            >
              <BookOpen className="h-4 w-4" aria-hidden="true" />
              <span>Raio-X Livre</span>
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
        {activeTab === 'xray' ? (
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
                    setActiveTab('xray');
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
                onGoToPractice={() => {
                  stopAllAudio();
                  setActiveTab('guided');
                }}
              />
            </div>
          </div>
        ) : stanzaIds.length > 0 ? (
          <GuidedLessonView
            loading={planLoading || (rows.length > 0 && !guidedPlan)}
            plan={guidedPlan}
            currentStepNumber={guidedStep}
            completedSteps={completedSteps}
            completedLearningIds={completedLearningIds}
            level={supportLevel.level}
            suggestion={supportLevel.suggestion}
            tts={tts}
            session={session}
            playerReady={playerReady}
            spotifyPlaying={playing}
            seed={deckSeed}
            retryingAi={retryingAi}
            assessmentIndex={assessmentIndex}
            assessmentResults={assessmentResults}
            onSelectStep={setGuidedStep}
            onChangeLevel={handleChangeLevel}
            onJumpToAssessment={() => setGuidedStep(6)}
            onUseOfflineNow={handleUseOfflineNow}
            onOpenFreeXray={() => {
              stopAllAudio();
              setActiveTab('xray');
            }}
            onRetryAi={() => setAiRetryNonce(n => n + 1)}
            onPlayClip={playClip}
            onStopAllAudio={stopAllAudio}
            onCompleteLearningStep={handleCompleteLearningStep}
            onGuidedOutcome={handleGuidedOutcome}
            onAcceptSuggestion={() => {
              const target = supportLevel.suggestion?.targetLevel;
              stopAllAudio();
              supportLevel.acceptSuggestion();
              if (target) {
                resetAssessmentForLevel(target);
              }
            }}
            onDismissSuggestion={supportLevel.dismissSuggestion}
            onSubmitAssessmentAnswer={handleSubmitAssessmentAnswer}
            onNextAssessmentExercise={() =>
              setAssessmentIndex(i => Math.min(Math.max(0, assessmentTotal - 1), i + 1))
            }
            onInspectRow={handleInspectRow}
            onRestoreLives={handleRestoreLives}
            onNewRound={handleNewRound}
            onCompleteTransferScenario={handleCompleteTransferScenario}
            onOpenSummary={() => setSummaryOpen(true)}
          />
        ) : null}
      </div>

      {/* Player fixo (oculto em <640px nas Etapas 3-7 da Aula Guiada para respeitar chrome <=30%) */}
      <div className={hidePlayerBarOnMobile ? 'hidden sm:block flex-none' : 'flex-none'}>
        <PlayerBar
          ready={playerReady}
          playing={playing}
          positionMs={positionMs}
          durationMs={durationMs || track.duration * 1000}
          following={following}
          showFollowToggle={activeTab === 'xray'}
          onTogglePlay={() => {
            tts.stop();
            clearClipTimer();
            setStageError('');
            void player?.toggle(track).catch(err => setStageError(err instanceof Error ? err.message : String(err)));
          }}
          onSeek={secs => {
            tts.stop();
            clearClipTimer();
            setStageError('');
            void player?.seek(track, secs).catch(err => setStageError(err instanceof Error ? err.message : String(err)));
          }}
          onToggleFollow={handleToggleFollow}
        />
      </div>

      <SummaryModal
        open={summaryOpen}
        completedAll={lessonCompleted}
        trailStage={trailStage}
        grade={grade}
        learnedTargets={guidedPlan?.focusedTargets}
        onSpeakTarget={
          tts.supported
            ? (text, id) => {
                if (tts.speaking && tts.activeId === id) tts.stop();
                else tts.speak(text, {id});
              }
            : undefined
        }
        speakingTargetId={tts.speaking ? tts.activeId : null}
        learningCompleted={guidedPlan ? activeLearningCompleted : grade.learningCompleted}
        learningTotal={guidedPlan ? learningTotalSteps : grade.learningTotal}
        onClose={() => setSummaryOpen(false)}
        onNewRound={handleNewRound}
        onBackToHub={() => {
          stopAllAudio();
          setSummaryOpen(false);
          onBackToHub();
        }}
      />
    </section>
  );
}
