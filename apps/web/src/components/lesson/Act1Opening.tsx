import {useEffect, useMemo, useState} from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Compass,
  Eye,
  EyeOff,
  Info,
  Music2,
  Play,
  Volume2
} from 'lucide-react';
import type {AudioClipWindow, GuidedLessonPlan, GuidedTargetCard} from '@lyricflow/shared';
import type {UseSpeechSynthesisReturn} from '../../hooks/useSpeechSynthesis.js';
import {LEVELS} from '../../lib/levels.js';
import {buildContextCheckOptions, splitLineByTargets, TARGET_KIND_LABEL} from '../../lib/guidedUi.js';

interface Act1OpeningProps {
  plan: GuidedLessonPlan;
  stepNumber: 1 | 2;
  tts: UseSpeechSynthesisReturn;
  playerReady: boolean;
  spotifyPlaying: boolean;
  onPlayClip: (clip: AudioClipWindow) => void;
  contextCompleted: boolean;
  onCompleteContextCheck: () => void;
  onGoToStep: (stepNumber: 1 | 2 | 3) => void;
  seed: number;
}

export function Act1Opening({
  plan,
  stepNumber,
  tts,
  playerReady,
  spotifyPlaying,
  onPlayClip,
  contextCompleted,
  onCompleteContextCheck,
  onGoToStep,
  seed
}: Act1OpeningProps) {
  const {objective, context} = plan.content;
  const levelMeta = LEVELS[objective.nivel];

  const [showTranslations, setShowTranslations] = useState(plan.scaffolding.showLineTranslationsByDefault);
  const [selectedTarget, setSelectedTarget] = useState<GuidedTargetCard | null>(null);
  const [pickedOption, setPickedOption] = useState<string | null>(null);
  const [wrongFeedback, setWrongFeedback] = useState(false);

  useEffect(() => {
    setShowTranslations(plan.scaffolding.showLineTranslationsByDefault);
  }, [plan.scaffolding.showLineTranslationsByDefault]);

  const contextOptions = useMemo(() => buildContextCheckOptions(context, seed), [context, seed]);

  const targetsByExcerpt = useMemo(() => {
    const map = new Map<number, GuidedTargetCard[]>();
    for (const target of plan.focusedTargets) {
      const list = map.get(target.excerptIndex) ?? [];
      list.push(target);
      map.set(target.excerptIndex, list);
    }
    return map;
  }, [plan.focusedTargets]);

  if (stepNumber === 1) {
    return (
      <div className="max-w-2xl mx-auto w-full pb-3 space-y-3">
        <section className="bg-white border border-slate-200/90 rounded-3xl shadow-md shadow-brand-navy/5 overflow-hidden">
          <div className="bg-gradient-to-br from-brand-navy via-brand-ocean to-brand-deep-teal text-white p-5 sm:p-6 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-brand-navy/70 border border-white/20 text-xs font-extrabold uppercase tracking-wider text-brand-aqua">
                <Compass className="h-3.5 w-3.5" aria-hidden="true" />
                Ato 1 · Objetivo da aula
              </span>
              <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-brand-navy/70 border border-white/20 text-xs font-bold text-white tabular-nums">
                Estimativa CEFR · {objective.cefrEstimate.level}
              </span>
            </div>

            <h2 lang="pt-BR" className="text-xl sm:text-2xl font-extrabold tracking-tight leading-snug">
              {objective.title}
            </h2>
            <p lang="pt-BR" className="text-sm text-white/95 leading-relaxed">
              {objective.communicativeGoal}
            </p>
          </div>

          <div className="p-4 sm:p-5 space-y-4">
            {/* O que vamos destravar hoje */}
            <div className="space-y-2">
              <h3 className="text-xs font-extrabold uppercase tracking-widest text-brand-ocean">
                Expressões e blocos que você vai dominar ({plan.focusedTargets.length})
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {plan.focusedTargets.map(target => (
                  <div
                    key={target.id}
                    className="rounded-2xl bg-canvas border border-slate-200/90 px-3.5 py-2.5 flex items-start justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <span lang="en" className="block text-base font-extrabold text-brand-navy">
                        {target.chunk}
                      </span>
                      <span lang="pt-BR" className="block text-xs text-brand-slate mt-0.5 leading-snug">
                        {target.meaningPt}
                      </span>
                    </div>
                    <span className="flex-none px-2 py-0.5 rounded-full bg-white border border-slate-200 text-xs font-bold text-brand-deep-teal whitespace-nowrap">
                      {TARGET_KIND_LABEL[target.kind]}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Estimativa CEFR transparente + Registro */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="rounded-2xl bg-canvas border border-slate-200/80 p-3.5 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold uppercase tracking-wider text-brand-ocean">
                    Nível estimado do trecho
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full bg-brand-royal text-white text-xs font-extrabold tabular-nums">
                    {objective.cefrEstimate.level}
                  </span>
                </div>
                <p lang="pt-BR" className="text-xs text-brand-navy leading-relaxed">
                  {objective.cefrEstimate.rationalePt}
                </p>
                <p lang="pt-BR" className="text-xs text-brand-slate italic leading-snug">
                  {objective.cefrEstimate.disclaimerPt}
                </p>
              </div>

              <div className="rounded-2xl bg-canvas border border-slate-200/80 p-3.5 space-y-1.5">
                <span className="block text-xs font-extrabold uppercase tracking-wider text-brand-ocean">
                  Foco e registro
                </span>
                {levelMeta && (
                  <span
                    title={levelMeta.hint}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold border ${levelMeta.badgeClass}`}
                  >
                    <span aria-hidden="true" className={`h-2 w-2 rounded-full ${levelMeta.dotClass}`} />
                    {levelMeta.label}
                  </span>
                )}
                <p lang="pt-BR" className="text-xs text-brand-navy leading-relaxed">
                  <strong>Foco:</strong> {objective.grammarOrSpeechFocus}
                </p>
                <p lang="pt-BR" className="text-xs text-brand-slate leading-relaxed">
                  {objective.registerSummary}
                </p>
              </div>
            </div>

            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={() => onGoToStep(2)}
                className="min-h-11 inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-brand-royal hover:bg-brand-ocean text-white text-sm font-bold border-b-4 border-brand-ocean cursor-pointer active:translate-y-0.5 transition-all"
              >
                <span>Ouvir a música no contexto</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </section>
      </div>
    );
  }

  // Etapa 2: Contextualização Musical + Micro-checagem global
  const handlePickContextOption = (optText: string, isCorrect: boolean) => {
    setPickedOption(optText);
    if (isCorrect) {
      setWrongFeedback(false);
      onCompleteContextCheck();
    } else {
      setWrongFeedback(true);
    }
  };

  return (
    <div className="max-w-2xl mx-auto w-full pb-3 space-y-3">
      <section className="bg-white border border-slate-200/90 rounded-3xl shadow-md shadow-brand-navy/5 overflow-hidden">
        <div className="bg-gradient-to-br from-brand-ocean to-brand-deep-teal text-white p-4 sm:p-5 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-brand-navy/70 border border-white/20 text-xs font-extrabold uppercase tracking-wider text-brand-aqua">
              <Music2 className="h-3.5 w-3.5" aria-hidden="true" />
              Ato 1 · Contextualização musical
            </span>
            <button
              type="button"
              onClick={() => setShowTranslations(v => !v)}
              aria-pressed={showTranslations}
              className="min-h-11 sm:min-h-9 inline-flex items-center gap-1.5 px-3 rounded-xl bg-brand-navy/70 hover:bg-brand-navy border border-white/20 text-white text-xs font-bold cursor-pointer transition-colors"
            >
              {showTranslations ? (
                <EyeOff className="h-3.5 w-3.5 text-brand-aqua" aria-hidden="true" />
              ) : (
                <Eye className="h-3.5 w-3.5 text-brand-aqua" aria-hidden="true" />
              )}
              <span>{showTranslations ? 'Ocultar tradução' : 'Mostrar tradução'}</span>
            </button>
          </div>
          <p lang="pt-BR" className="text-sm text-white/95 leading-relaxed">
            {context.summaryPt}
          </p>
        </div>

        <div className="p-4 sm:p-5 space-y-4">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-extrabold uppercase tracking-wider text-brand-deep-teal">
                Toque nos trechos destacados para ouvir falado ou clique em ouvir cada verso
              </span>
              <span className="text-xs font-semibold text-brand-slate tabular-nums">
                {plan.anchors.length} versos-âncora
              </span>
            </div>

            <div className="space-y-2">
              {plan.anchors.map((anchor, idx) => {
                const lineTargets = targetsByExcerpt.get(anchor.excerptIndex) ?? [];
                const segments = splitLineByTargets(anchor.text, lineTargets);
                const translation = context.lineTranslationsPt[idx];
                const lineSpeechId = `act1-line-${anchor.excerptIndex}`;
                const isLineSpeaking = tts.speaking && tts.activeId === lineSpeechId;

                return (
                  <div
                    key={`${anchor.rowIndex}-${idx}`}
                    className="rounded-2xl bg-canvas border border-slate-200/90 p-3 sm:p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <p lang="en" className="text-base sm:text-lg font-bold text-brand-navy leading-snug">
                        {segments.map((seg, sIdx) =>
                          seg.target ? (
                            <button
                              key={`${seg.target.id}-${sIdx}`}
                              type="button"
                              lang="en"
                              onClick={() => {
                                setSelectedTarget(seg.target);
                                tts.speak(seg.target!.chunk, {id: `act1-chunk-${seg.target!.id}`});
                              }}
                              className="inline align-baseline mx-0.5 px-1.5 py-0.5 rounded-md bg-brand-aqua/25 hover:bg-brand-aqua/45 text-brand-navy border-b-2 border-brand-deep-teal font-extrabold cursor-pointer transition-colors"
                            >
                              {seg.text}
                            </button>
                          ) : (
                            <span key={sIdx}>{seg.text}</span>
                          )
                        )}
                      </p>
                      {showTranslations && translation && (
                        <p lang="pt-BR" className="text-xs sm:text-sm text-brand-slate leading-relaxed">
                          {translation}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 flex-none">
                      {tts.supported && (
                        <button
                          type="button"
                          aria-label={`Ouvir verso ${idx + 1} falado`}
                          aria-pressed={isLineSpeaking}
                          onClick={() => {
                            if (isLineSpeaking) {
                              tts.stop();
                            } else {
                              tts.speak(anchor.text, {id: lineSpeechId});
                            }
                          }}
                          className={`min-h-11 min-w-11 inline-flex items-center justify-center gap-1 px-2.5 rounded-xl border text-xs font-bold cursor-pointer transition-colors ${
                            isLineSpeaking
                              ? 'bg-brand-royal text-white border-brand-royal'
                              : 'bg-white border-slate-200 hover:border-brand-royal text-brand-navy'
                          }`}
                        >
                          <Volume2 className="h-4 w-4" aria-hidden="true" />
                          <span className="sm:hidden">Falado</span>
                        </button>
                      )}

                      <button
                        type="button"
                        disabled={!playerReady}
                        aria-label={`Ouvir verso ${idx + 1} cantado no Spotify`}
                        onClick={() => {
                          tts.stop();
                          onPlayClip(anchor.clip);
                        }}
                        className="min-h-11 min-w-11 inline-flex items-center justify-center gap-1 px-3 rounded-xl bg-brand-deep-teal hover:bg-brand-ocean disabled:opacity-50 text-white text-xs font-bold cursor-pointer transition-colors"
                      >
                        <Play className={`h-3.5 w-3.5 fill-current ${spotifyPlaying ? 'motion-safe:animate-pulse' : ''}`} aria-hidden="true" />
                        <span>Cantado</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Painel ancorado do chunk clicado (sem sobrepor versos) */}
            {selectedTarget && (
              <div
                role="status"
                className="rounded-2xl bg-brand-azure/10 border border-brand-azure/35 p-3.5 flex flex-wrap items-start justify-between gap-2"
              >
                <div className="space-y-0.5 min-w-0 flex-1">
                  <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-brand-ocean">
                    <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                    Destaque clicado
                  </span>
                  <p className="text-sm text-brand-navy">
                    <strong lang="en">{selectedTarget.chunk}</strong>
                    {' — '}
                    <span lang="pt-BR">{selectedTarget.meaningPt}</span>
                  </p>
                  <p lang="pt-BR" className="text-xs text-brand-slate">
                    {selectedTarget.phoneticGuidePt}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedTarget(null)}
                  className="min-h-11 sm:min-h-9 px-3 rounded-lg bg-white border border-slate-200 text-xs font-bold text-brand-slate hover:text-brand-navy cursor-pointer"
                >
                  Fechar
                </button>
              </div>
            )}
          </div>

          {/* Micro-checagem global de sentido (sem perder vidas, +5 XP idempotente) */}
          <div className="rounded-2xl bg-white border-2 border-slate-200 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-extrabold uppercase tracking-wider text-brand-deep-teal">
                Checagem rápida · Sem perder vidas
              </span>
              {contextCompleted && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-brand-mint/25 text-brand-navy text-xs font-bold">
                  <CheckCircle2 className="h-3.5 w-3.5 text-brand-deep-teal" aria-hidden="true" />
                  +5 XP
                </span>
              )}
            </div>

            <p lang="pt-BR" className="text-sm font-bold text-brand-navy">
              {context.globalQuestionPt}
            </p>

            <div className="grid grid-cols-1 gap-2">
              {contextOptions.map(opt => {
                const chosen = pickedOption === opt.text;
                const isDoneCorrect = contextCompleted && opt.isCorrect;
                return (
                  <button
                    key={opt.text}
                    type="button"
                    lang="pt-BR"
                    disabled={contextCompleted}
                    onClick={() => handlePickContextOption(opt.text, opt.isCorrect)}
                    className={`min-h-12 text-left px-4 py-3 rounded-2xl border-2 text-sm font-bold transition-all ${
                      isDoneCorrect
                        ? 'bg-brand-mint/20 border-brand-mint text-brand-navy'
                        : chosen && !opt.isCorrect
                          ? 'bg-amber-50 border-amber-300 text-brand-navy'
                          : contextCompleted
                            ? 'bg-slate-100 border-slate-200 text-brand-slate'
                            : 'bg-canvas hover:bg-brand-royal/10 border-slate-200 border-b-4 hover:border-brand-royal text-brand-navy cursor-pointer active:translate-y-0.5'
                    }`}
                  >
                    {opt.text}
                  </button>
                );
              })}
            </div>

            {wrongFeedback && !contextCompleted && (
              <div
                role="status"
                className="flex items-start gap-2 px-3.5 py-2.5 rounded-xl bg-amber-50 border border-amber-300 text-brand-navy text-xs font-semibold"
              >
                <Info className="h-4 w-4 text-amber-700 flex-none mt-0.5" aria-hidden="true" />
                <span lang="pt-BR">
                  Quase! Ouça um verso acima ou ative a tradução para conferir a ideia principal — sem perder vidas.
                </span>
              </div>
            )}

            {contextCompleted && (
              <div
                role="status"
                className="flex items-start gap-2 px-3.5 py-2.5 rounded-xl bg-brand-mint/20 border border-brand-mint/60 text-brand-navy text-xs font-bold"
              >
                <CheckCircle2 className="h-4 w-4 text-brand-deep-teal flex-none mt-0.5" aria-hidden="true" />
                <span lang="pt-BR">Boa! Você pegou a ideia geral. Agora vamos destravar as expressões e os sons.</span>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={() => onGoToStep(1)}
              className="min-h-11 inline-flex items-center gap-1.5 px-4 rounded-xl border border-slate-200 hover:border-brand-royal text-brand-navy text-xs sm:text-sm font-bold cursor-pointer transition-colors"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Objetivo</span>
            </button>

            <button
              type="button"
              onClick={() => onGoToStep(3)}
              className="min-h-11 inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-brand-royal hover:bg-brand-ocean text-white text-sm font-bold border-b-4 border-brand-ocean cursor-pointer active:translate-y-0.5 transition-all"
            >
              <span>Destravar expressões</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
