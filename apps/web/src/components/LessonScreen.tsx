import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {ChevronLeft, ChevronRight, Flame, Trophy} from 'lucide-react';
import {
  activeIndex,
  applyAnswer,
  buildClozeChallenge,
  checkTypedAnswer,
  computeGrade,
  createSession,
  restoreLives,
  type ClozeChallenge,
  type GameSession,
  type LyricRow,
  type RegisterLevel,
  type StanzaAnalysis,
  type Track,
  type VerseAnalysis
} from '@lyricflow/shared';
import {fetchLyrics, fetchStanzaAnalysis, fetchVerseAnalysis, safeImageUrl} from '../lib/api.js';
import type {SpotifyController} from '../lib/spotify.js';
import {LEVELS} from '../lib/levels.js';
import {StanzaLines} from './StanzaLines.js';
import {UnderstandPanel} from './UnderstandPanel.js';
import {PracticePanel, type ClozeEntry, type RegisterEntry} from './PracticePanel.js';
import {PlayerBar} from './PlayerBar.js';
import {SummaryModal} from './SummaryModal.js';

interface LessonScreenProps {
  track: Track;
  player: SpotifyController | null;
  playerReady: boolean;
  playing: boolean;
  seconds: number;
  positionMs: number;
  durationMs: number;
  playerStatus: string;
  onEnsurePlayer: () => void;
  onAwardXp: (amount: number) => void;
  onRecordScore: (trackId: string, grade: ReturnType<typeof computeGrade>) => void;
  onChangeTrack: () => void;
}

interface VerseStopGuard {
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
  onChangeTrack
}: LessonScreenProps) {
  const [rows, setRows] = useState<LyricRow[]>([]);
  const [stanzaIds, setStanzaIds] = useState<number[]>([]);
  const [current, setCurrent] = useState(0);
  const [stageStatus, setStageStatus] = useState('Buscando a letra na LRCLIB…');
  const [following, setFollowing] = useState(true);
  const [activeTab, setActiveTab] = useState<'understand' | 'practice'>('understand');
  const [panelScope, setPanelScope] = useState<'stanza' | number>('stanza');
  const [challengeMode, setChallengeMode] = useState<'choice' | 'type'>('choice');
  const [cards, setCards] = useState<Map<number, StanzaAnalysis>>(() => new Map());
  const [verseCards, setVerseCards] = useState<Map<number, VerseAnalysis>>(() => new Map());
  const [analyzingStanzas, setAnalyzingStanzas] = useState<Set<number>>(() => new Set());
  const [analyzingVerses, setAnalyzingVerses] = useState<Set<number>>(() => new Set());
  const [session, setSession] = useState<GameSession>(() => createSession(0));
  const [stanzaSeeds, setStanzaSeeds] = useState<Map<number, number>>(() => new Map());
  const [clozeMap, setClozeMap] = useState<Map<number, ClozeEntry>>(() => new Map());
  const [registerMap, setRegisterMap] = useState<Map<number, RegisterEntry>>(() => new Map());
  const [summaryOpen, setSummaryOpen] = useState(false);

  const summaryAutoShownRef = useRef(false);
  const verseStopRef = useRef<VerseStopGuard | null>(null);
  const versePlayTokenRef = useRef(0);
  const trackTokenRef = useRef(0);

  // Carrega a letra ao trocar de faixa
  useEffect(() => {
    const token = ++trackTokenRef.current;
    verseStopRef.current = null;
    summaryAutoShownRef.current = false;
    setRows([]);
    setStanzaIds([]);
    setCurrent(0);
    setActiveTab('understand');
    setPanelScope('stanza');
    setCards(new Map());
    setVerseCards(new Map());
    setAnalyzingStanzas(new Set());
    setAnalyzingVerses(new Set());
    setSession(createSession(0));
    setStanzaSeeds(new Map());
    setClozeMap(new Map());
    setRegisterMap(new Map());
    setSummaryOpen(false);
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
          setStageStatus('Esta música não tem letra sincronizada disponível. Tente outra música.');
          return;
        }
        setRows(safeRows);
        setStanzaIds(ids);
        setSession(createSession(ids.length));
        setStageStatus('');
        onEnsurePlayer();
      })
      .catch(error => {
        if (cancelled || token !== trackTokenRef.current) return;
        const msg = error instanceof Error ? error.message : 'Letra indisponível.';
        setStageStatus(`${msg} Tente outra música.`);
      });

    return () => {
      cancelled = true;
    };
  }, [track, onEnsurePlayer]);

  // Sincronização do player (modo "um verso só" + auto-follow)
  useEffect(() => {
    const guard = verseStopRef.current;
    if (guard && !guard.seeking && playing && seconds >= 0) {
      if (!guard.armed && seconds >= Math.max(0, guard.start - 1.5) && seconds < guard.end) {
        guard.armed = true;
      } else if (guard.armed && seconds >= guard.end) {
        verseStopRef.current = null;
        void player?.pause().catch(() => {});
      }
    }
    if (seconds >= 0 && following && rows.length > 0) {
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
  }, [seconds, playing, following, rows, stanzaIds, current, player]);

  const currentStanzaId = stanzaIds[current];
  const currentLines = useMemo(
    () => (currentStanzaId == null ? [] : rows.filter(r => r.stanza === currentStanzaId && r.text)),
    [rows, currentStanzaId]
  );
  const activeRowIndex = seconds >= 0 ? activeIndex(rows, seconds) : -1;

  // Garante desafio Cloze para a estrofe atual
  const currentCloze = useMemo<ClozeEntry | null>(() => {
    if (currentStanzaId == null) return null;
    const existing = clozeMap.get(currentStanzaId);
    if (existing) return existing;
    const seed = stanzaSeeds.get(currentStanzaId) || 0;
    const challenge = buildClozeChallenge(currentLines, rows, seed);
    if (!challenge) return null;
    return {challenge, answered: false, correct: false, chosen: '', feedback: ''};
  }, [currentStanzaId, clozeMap, stanzaSeeds, currentLines, rows]);

  const verseEnd = useCallback(
    (absolute: number) => {
      const start = rows[absolute]?.start ?? 0;
      for (let i = absolute + 1; i < rows.length; i++) {
        if (rows[i].text && rows[i].start > start) return rows[i].start;
      }
      return track.duration || Infinity;
    },
    [rows, track.duration]
  );

  const playVerse = useCallback(
    (absolute: number, start: number) => {
      if (!player) return;
      const playToken = ++versePlayTokenRef.current;
      const target: VerseStopGuard = {start, end: verseEnd(absolute), armed: false, seeking: true};
      verseStopRef.current = target;
      player
        .seek(track, start)
        .then(() => {
          if (playToken === versePlayTokenRef.current && verseStopRef.current === target) {
            target.seeking = false;
          }
        })
        .catch(err => {
          if (playToken === versePlayTokenRef.current && verseStopRef.current === target) {
            verseStopRef.current = null;
          }
          setStageStatus(err instanceof Error ? err.message : String(err));
        });
    },
    [player, track, verseEnd]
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

  const handleAnalyzeStanza = async () => {
    if (currentStanzaId == null || analyzingStanzas.has(currentStanzaId)) return;
    const id = currentStanzaId;
    const token = trackTokenRef.current;
    const verses = currentLines.map(r => r.text);
    setAnalyzingStanzas(prev => new Set(prev).add(id));
    setPanelScope('stanza');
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
        setStageStatus(error instanceof Error ? error.message : 'Não foi possível analisar a estrofe.');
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
      setStageStatus(error instanceof Error ? error.message : 'Não foi possível analisar o verso.');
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

  const applyGameResult = (isCorrect: boolean, opts: {baseXp: number; stanzaId: number; kind: 'cloze' | 'register'}) => {
    const next = cloneSession(session);
    const res = applyAnswer(next, isCorrect, opts);
    setSession(next);
    if (res.gained > 0) onAwardXp(res.gained);
    const grade = computeGrade(next);
    if (grade.attempts > 0) onRecordScore(track.id, grade);
    if (next.totalStanzas > 0 && next.completedStanzas.size >= next.totalStanzas && !summaryAutoShownRef.current) {
      summaryAutoShownRef.current = true;
      setSummaryOpen(true);
    }
    return {res, next};
  };

  const handleAnswerCloze = (value: string) => {
    if (currentStanzaId == null || !currentCloze || currentCloze.answered) return;
    const ok = checkTypedAnswer(value, currentCloze.challenge.answer);
    const {res, next} = applyGameResult(ok, {baseXp: 20, stanzaId: currentStanzaId, kind: 'cloze'});
    const feedback = ok
      ? `Mandou bem! +${res.gained} XP${res.combo >= 2 ? ` (Combo x${res.combo})` : ''}`
      : `Quase! A palavra certa era "${currentCloze.challenge.answer}".${next.practiceMode ? '' : ' (-1 ❤️)'}`;
    setClozeMap(prev =>
      new Map(prev).set(currentStanzaId, {
        challenge: currentCloze.challenge,
        answered: true,
        correct: ok,
        chosen: value,
        feedback
      })
    );
  };

  const handleNextCloze = () => {
    if (currentStanzaId == null) return;
    setStanzaSeeds(prev => new Map(prev).set(currentStanzaId, (prev.get(currentStanzaId) || 0) + 1));
    setClozeMap(prev => {
      const next = new Map(prev);
      next.delete(currentStanzaId);
      return next;
    });
  };

  const handleAnswerRegister = (level: RegisterLevel) => {
    if (currentStanzaId == null) return;
    const card = cards.get(currentStanzaId);
    if (!card || registerMap.get(currentStanzaId)?.answered) return;
    const ok = level === card.nivel;
    const {res, next} = applyGameResult(ok, {baseXp: 25, stanzaId: currentStanzaId, kind: 'register'});
    const feedback = ok
      ? `Exato! +${res.gained} XP${res.combo >= 2 ? ` (Combo x${res.combo})` : ''}`
      : `O registro principal é ${LEVELS[card.nivel]?.label || card.nivel}.${next.practiceMode ? '' : ' (-1 ❤️)'}`;
    setRegisterMap(prev =>
      new Map(prev).set(currentStanzaId, {answered: true, correct: ok, chosen: level, feedback})
    );
  };

  const handleRestoreLives = (practiceMode: boolean) => {
    setSession(prev => restoreLives(cloneSession(prev), {practiceMode}));
  };

  const handleListenChallenge = (challenge: ClozeChallenge) => {
    const abs = rows.indexOf(challenge.row);
    if (abs >= 0) playVerse(abs, challenge.row.start);
  };

  const grade = computeGrade(session);
  const cover = safeImageUrl(track.cover);
  const visibleStatus = stageStatus || playerStatus;
  const stanzaDone = currentStanzaId != null && session.completedStanzas.has(currentStanzaId);

  return (
    <section className="flex-1 min-h-0 flex flex-col px-4 sm:px-8 py-3 sm:py-5 gap-3 sm:gap-4 relative">
      {/* Trackbar + Game HUD */}
      <div className="flex-none flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          {cover ? (
            <img src={cover} alt="" className="h-11 w-11 rounded-lg object-cover bg-slate-200 flex-none" />
          ) : (
            <div className="h-11 w-11 rounded-lg bg-slate-200 flex-none" />
          )}
          <div className="min-w-0">
            <strong lang="en" className="block text-base font-bold text-slate-900 truncate">
              {track.title}
            </strong>
            <span className="block text-xs sm:text-sm text-slate-500 truncate">{track.artist}</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-2 text-xs font-bold text-slate-500" title="Estrofes dominadas">
            <span>
              {grade.completed}/{grade.total}
            </span>
            <span className="inline-block w-16 h-1.5 rounded-full bg-slate-200 overflow-hidden">
              <span
                className="block h-full rounded-full bg-emerald-500 transition-all duration-300"
                style={{width: `${grade.completion}%`}}
              />
            </span>
          </div>

          <span
            aria-label="Vidas restantes"
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold border ${
              session.practiceMode
                ? 'bg-indigo-50 border-indigo-200 text-indigo-700'
                : 'bg-rose-50 border-rose-200 text-rose-600'
            }`}
          >
            {session.practiceMode
              ? 'Modo treino'
              : '❤️'.repeat(session.lives) + '🤍'.repeat(Math.max(0, session.maxLives - session.lives))}
          </span>

          {session.combo >= 2 && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-700 text-xs font-bold">
              <Flame className="h-3.5 w-3.5" />x{session.combo}
            </span>
          )}

          <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold">
            +{session.xp} XP
          </span>

          {grade.attempts > 0 && (
            <button
              type="button"
              onClick={() => setSummaryOpen(true)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 hover:border-indigo-400 text-slate-700 text-xs font-semibold cursor-pointer"
            >
              <Trophy className="h-3.5 w-3.5 text-indigo-600" />
              Placar
            </button>
          )}
        </div>
      </div>

      {/* Stage */}
      <div className="flex-1 min-h-0 flex flex-col gap-2.5">
        <div className="flex-none flex items-center justify-center gap-4">
          <button
            type="button"
            disabled={current === 0 || stanzaIds.length === 0}
            onClick={() => navigateStanza(-1)}
            aria-label="Estrofe anterior"
            className="h-10 w-10 rounded-full bg-white border border-slate-200 hover:border-indigo-500 hover:text-indigo-600 disabled:opacity-40 grid place-items-center cursor-pointer transition-colors"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <span className="text-xs font-bold uppercase tracking-widest text-slate-500">
            {stanzaIds.length > 0
              ? `Estrofe ${current + 1} de ${stanzaIds.length}${stanzaDone ? ' · ✓' : ''}`
              : ''}
          </span>
          <button
            type="button"
            disabled={current >= stanzaIds.length - 1 || stanzaIds.length === 0}
            onClick={() => navigateStanza(1)}
            aria-label="Próxima estrofe"
            className="h-10 w-10 rounded-full bg-white border border-slate-200 hover:border-indigo-500 hover:text-indigo-600 disabled:opacity-40 grid place-items-center cursor-pointer transition-colors"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        </div>

        {visibleStatus && (
          <p role="status" className="text-center text-sm text-slate-500">
            {visibleStatus}
          </p>
        )}

        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[1.1fr_0.9fr] gap-5 overflow-auto lg:overflow-hidden">
          <div className="min-h-0 lg:overflow-auto p-1">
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
          </div>

          <div className="min-h-0 lg:overflow-auto p-1 flex flex-col gap-3">
            {stanzaIds.length > 0 && (
              <div
                role="tablist"
                aria-label="Modo de estudo"
                className="grid grid-cols-2 gap-1.5 p-1 bg-white border border-slate-200 rounded-xl"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'understand'}
                  onClick={() => setActiveTab('understand')}
                  className={`py-2 px-3 rounded-lg text-sm font-semibold cursor-pointer transition-colors ${
                    activeTab === 'understand'
                      ? 'bg-indigo-600 text-white'
                      : 'text-slate-500 hover:text-slate-900'
                  }`}
                >
                  Entender
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'practice'}
                  onClick={() => setActiveTab('practice')}
                  className={`py-2 px-3 rounded-lg text-sm font-semibold cursor-pointer transition-colors ${
                    activeTab === 'practice'
                      ? 'bg-indigo-600 text-white'
                      : 'text-slate-500 hover:text-slate-900'
                  }`}
                >
                  {stanzaDone ? 'Praticar ✓' : 'Praticar'}
                </button>
              </div>
            )}

            {activeTab === 'understand' ? (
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
              />
            ) : (
              <PracticePanel
                session={session}
                stanzaId={currentStanzaId}
                canAdvance={current < stanzaIds.length - 1}
                playerReady={playerReady}
                challengeMode={challengeMode}
                clozeEntry={currentCloze}
                stanzaCard={currentStanzaId != null ? cards.get(currentStanzaId) : undefined}
                registerEntry={currentStanzaId != null ? registerMap.get(currentStanzaId) : undefined}
                analyzingStanza={currentStanzaId != null && analyzingStanzas.has(currentStanzaId)}
                onChangeMode={setChallengeMode}
                onListenChallenge={handleListenChallenge}
                onAnswerCloze={handleAnswerCloze}
                onNextCloze={handleNextCloze}
                onAnswerRegister={handleAnswerRegister}
                onRequestAnalysis={() => {
                  setActiveTab('understand');
                  setPanelScope('stanza');
                  void handleAnalyzeStanza();
                }}
                onRestoreLives={handleRestoreLives}
                onNextStanza={() => navigateStanza(1)}
                onOpenSummary={() => setSummaryOpen(true)}
              />
            )}
          </div>
        </div>
      </div>

      {/* Player fixo */}
      <PlayerBar
        ready={playerReady}
        playing={playing}
        positionMs={positionMs}
        durationMs={durationMs || track.duration * 1000}
        following={following}
        onTogglePlay={() => {
          verseStopRef.current = null;
          void player?.toggle(track).catch(err => setStageStatus(err instanceof Error ? err.message : String(err)));
        }}
        onSeek={secs => {
          verseStopRef.current = null;
          void player?.seek(track, secs).catch(err => setStageStatus(err instanceof Error ? err.message : String(err)));
        }}
        onToggleFollow={handleToggleFollow}
      />

      <SummaryModal
        open={summaryOpen}
        completedAll={grade.total > 0 && grade.completed >= grade.total}
        grade={grade}
        onClose={() => setSummaryOpen(false)}
        onChangeTrack={() => {
          setSummaryOpen(false);
          onChangeTrack();
        }}
      />
    </section>
  );
}
