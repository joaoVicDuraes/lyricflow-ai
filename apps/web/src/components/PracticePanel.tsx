import {useState, type FormEvent} from 'react';
import {ChevronRight, Heart, Play, RotateCcw, Sparkles, Trophy} from 'lucide-react';
import {
  checkTypedAnswer,
  type ClozeChallenge,
  type GameSession,
  type RegisterLevel,
  type StanzaAnalysis
} from '@lyricflow/shared';
import {LEVELS} from '../lib/levels.js';

export interface ClozeEntry {
  challenge: ClozeChallenge;
  answered: boolean;
  correct: boolean;
  chosen: string;
  feedback: string;
}

export interface RegisterEntry {
  answered: boolean;
  correct: boolean;
  chosen: RegisterLevel | '';
  feedback: string;
}

interface PracticePanelProps {
  session: GameSession;
  stanzaId: number | undefined;
  canAdvance: boolean;
  playerReady: boolean;
  challengeMode: 'choice' | 'type';
  clozeEntry: ClozeEntry | null;
  stanzaCard: StanzaAnalysis | undefined;
  registerEntry: RegisterEntry | undefined;
  analyzingStanza: boolean;
  onChangeMode: (mode: 'choice' | 'type') => void;
  onListenChallenge: (challenge: ClozeChallenge) => void;
  onAnswerCloze: (value: string) => void;
  onNextCloze: () => void;
  onAnswerRegister: (level: RegisterLevel) => void;
  onRequestAnalysis: () => void;
  onRestoreLives: (practiceMode: boolean) => void;
  onNextStanza: () => void;
  onOpenSummary: () => void;
}

export function PracticePanel({
  session,
  stanzaId,
  canAdvance,
  playerReady,
  challengeMode,
  clozeEntry,
  stanzaCard,
  registerEntry,
  analyzingStanza,
  onChangeMode,
  onListenChallenge,
  onAnswerCloze,
  onNextCloze,
  onAnswerRegister,
  onRequestAnalysis,
  onRestoreLives,
  onNextStanza,
  onOpenSummary
}: PracticePanelProps) {
  const [typed, setTyped] = useState('');

  if (stanzaId === undefined) return null;

  if (!session.practiceMode && session.lives === 0) {
    return (
      <section className="bg-white border border-rose-200 rounded-xl p-5 space-y-3">
        <h3 className="text-xs font-bold uppercase tracking-wider text-rose-600">Suas vidas acabaram</h3>
        <p className="text-sm text-slate-600 leading-relaxed">
          Recarregue suas 3 vidas (zerando o combo atual) ou continue praticando em <strong>Modo treino</strong> sem
          perder vidas.
        </p>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => onRestoreLives(false)}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold cursor-pointer"
          >
            <Heart className="h-4 w-4 fill-current" />
            Recarregar 3 vidas
          </button>
          <button
            type="button"
            onClick={() => onRestoreLives(true)}
            className="px-4 py-2.5 rounded-xl border border-slate-200 hover:border-slate-300 text-slate-700 text-sm font-semibold cursor-pointer"
          >
            Modo treino
          </button>
        </div>
      </section>
    );
  }

  const handleTypeSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!typed.trim()) return;
    onAnswerCloze(typed);
    setTyped('');
  };

  return (
    <div className="flex flex-col gap-3">
      {clozeEntry && (
        <section className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-indigo-600">Complete o verso (+20 XP)</h3>
            <div className="inline-flex p-0.5 rounded-lg bg-slate-100 border border-slate-200">
              {(['choice', 'type'] as const).map(mode => (
                <button
                  key={mode}
                  type="button"
                  aria-pressed={challengeMode === mode}
                  onClick={() => onChangeMode(mode)}
                  className={`px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer transition-colors ${
                    challengeMode === mode ? 'bg-white text-indigo-600 shadow-xs' : 'text-slate-500 hover:text-slate-700'
                  }`}
                >
                  {mode === 'choice' ? 'Alternativas' : 'Digitar'}
                </button>
              ))}
            </div>
          </div>

          <p lang="en" className="text-lg font-bold text-slate-900 leading-snug">
            {clozeEntry.answered ? clozeEntry.challenge.originalLine : clozeEntry.challenge.maskedLine}
          </p>

          <div>
            <button
              type="button"
              disabled={!playerReady}
              onClick={() => onListenChallenge(clozeEntry.challenge)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 hover:border-indigo-400 text-slate-700 disabled:opacity-50 text-xs font-semibold cursor-pointer"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              Ouvir este verso
            </button>
          </div>

          {!clozeEntry.answered ? (
            challengeMode === 'choice' ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {clozeEntry.challenge.options.map(opt => (
                  <button
                    key={opt}
                    type="button"
                    lang="en"
                    onClick={() => onAnswerCloze(opt)}
                    className="px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 hover:border-indigo-500 hover:bg-indigo-50 hover:text-indigo-700 text-slate-900 font-semibold text-sm cursor-pointer transition-colors"
                  >
                    {opt}
                  </button>
                ))}
              </div>
            ) : (
              <form onSubmit={handleTypeSubmit} className="flex gap-2">
                <input
                  type="text"
                  value={typed}
                  onChange={e => setTyped(e.target.value)}
                  autoComplete="off"
                  spellCheck={false}
                  placeholder="Digite a palavra que falta…"
                  aria-label="Palavra que falta no verso"
                  className="flex-1 min-w-0 px-3 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
                <button
                  type="submit"
                  className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold cursor-pointer"
                >
                  Verificar
                </button>
              </form>
            )
          ) : (
            <>
              {challengeMode === 'choice' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {clozeEntry.challenge.options.map(opt => {
                    const isRight = checkTypedAnswer(opt, clozeEntry.challenge.answer);
                    const isWrongChosen = !isRight && checkTypedAnswer(opt, clozeEntry.chosen);
                    return (
                      <button
                        key={opt}
                        type="button"
                        disabled
                        lang="en"
                        className={`px-3 py-2.5 rounded-xl border font-semibold text-sm ${
                          isRight
                            ? 'bg-emerald-50 border-emerald-500 text-emerald-800'
                            : isWrongChosen
                              ? 'bg-rose-50 border-rose-500 text-rose-800'
                              : 'bg-slate-50 border-slate-200 text-slate-400'
                        }`}
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>
              )}

              <div
                className={`px-3 py-2.5 rounded-xl text-sm font-semibold border ${
                  clozeEntry.correct
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                    : 'bg-rose-50 text-rose-800 border-rose-200'
                }`}
              >
                {clozeEntry.feedback}
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={onNextCloze}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 hover:border-slate-300 text-slate-700 text-xs font-semibold cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Outro verso
                </button>
                {canAdvance ? (
                  <button
                    type="button"
                    onClick={onNextStanza}
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer"
                  >
                    Próxima estrofe
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                ) : (
                  session.correct + session.wrong > 0 && (
                    <button
                      type="button"
                      onClick={onOpenSummary}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer"
                    >
                      <Trophy className="h-3.5 w-3.5" />
                      Ver placar
                    </button>
                  )
                )}
              </div>
            </>
          )}
        </section>
      )}

      <section className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <h3 className="text-xs font-bold uppercase tracking-wider text-indigo-600">
          Quiz de registro · Raio-X (+25 XP)
        </h3>

        {!stanzaCard ? (
          <div className="space-y-2.5">
            <p className="text-sm text-slate-600">
              Gere o Raio-X desta estrofe com o Gemini para liberar o desafio de registro (cotidiano, informal ou nicho).
            </p>
            <button
              type="button"
              disabled={analyzingStanza}
              onClick={onRequestAnalysis}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 hover:border-indigo-400 text-indigo-700 text-xs font-semibold cursor-pointer"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {analyzingStanza ? 'Analisando…' : 'Analisar estrofe agora'}
            </button>
          </div>
        ) : (
          <div className="space-y-2.5">
            <p className="text-sm text-slate-700">
              Em qual nível de registro a expressão central desta estrofe se encaixa melhor?
            </p>
            <div className="flex flex-col gap-2">
              {(Object.entries(LEVELS) as Array<[RegisterLevel, (typeof LEVELS)[RegisterLevel]]>).map(([key, meta]) => {
                const answered = Boolean(registerEntry?.answered);
                const isRight = answered && key === stanzaCard.nivel;
                const isWrongChosen = answered && !isRight && key === registerEntry?.chosen;
                return (
                  <button
                    key={key}
                    type="button"
                    disabled={answered}
                    onClick={() => onAnswerRegister(key)}
                    className={`px-3 py-2.5 rounded-xl border text-left text-sm font-medium transition-colors ${
                      answered
                        ? isRight
                          ? 'bg-emerald-50 border-emerald-500 text-emerald-900 font-semibold'
                          : isWrongChosen
                            ? 'bg-rose-50 border-rose-500 text-rose-900'
                            : 'bg-slate-50 border-slate-200 text-slate-400'
                        : 'bg-slate-50 border-slate-200 hover:border-indigo-500 hover:bg-indigo-50 text-slate-800 cursor-pointer'
                    }`}
                  >
                    <strong>
                      {meta.dot} {meta.label}
                    </strong>{' '}
                    — <span className="text-xs opacity-80">{meta.hint}</span>
                  </button>
                );
              })}
            </div>

            {registerEntry?.answered && (
              <>
                <div
                  className={`px-3 py-2.5 rounded-xl text-sm font-semibold border ${
                    registerEntry.correct
                      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                      : 'bg-rose-50 text-rose-800 border-rose-200'
                  }`}
                >
                  {registerEntry.feedback}
                </div>
                <p className="text-sm text-slate-600 leading-relaxed">{stanzaCard.registro}</p>
              </>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
