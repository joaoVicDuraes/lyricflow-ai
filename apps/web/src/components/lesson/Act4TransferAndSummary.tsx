import {useMemo, useState} from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Info,
  MessageSquare,
  RotateCcw,
  Trophy,
  Volume2
} from 'lucide-react';
import type {GuidedLessonPlan} from '@lyricflow/shared';
import type {UseSpeechSynthesisReturn} from '../../hooks/useSpeechSynthesis.js';
import {buildTransferOptions, fillTransferSentence} from '../../lib/guidedUi.js';

interface Act4TransferAndSummaryProps {
  plan: GuidedLessonPlan;
  tts: UseSpeechSynthesisReturn;
  completedIds: ReadonlySet<string>;
  onCompleteScenario: (scenarioId: string, targetChunk: string, correctFirstTry: boolean) => void;
  onOpenSummary: () => void;
  onBackToAssessment: () => void;
  seed: number;
}

interface ScenarioFeedback {
  chosen: string;
  isCorrect: boolean;
  reasonPt: string;
}

function BlankSentence({sentence}: {sentence: string}) {
  const parts = sentence.split('_____');
  if (parts.length < 2) return <span>{sentence}</span>;
  return (
    <>
      {parts[0]}
      <span className="inline-block align-baseline mx-1 px-3 py-0.5 rounded-xl border-2 border-brand-deep-teal bg-brand-aqua/25 text-brand-navy font-extrabold tracking-widest">
        ? ? ?
      </span>
      {parts.slice(1).join('_____')}
    </>
  );
}

export function Act4TransferAndSummary({
  plan,
  tts,
  completedIds,
  onCompleteScenario,
  onOpenSummary,
  onBackToAssessment,
  seed
}: Act4TransferAndSummaryProps) {
  const scenarios = plan.transferScenarios;
  const [feedbackByIdx, setFeedbackByIdx] = useState<Record<number, ScenarioFeedback | null>>({});
  const [hadMistakeByIdx, setHadMistakeByIdx] = useState<Record<number, boolean>>({});

  const optionsByIdx = useMemo(
    () => scenarios.map((sc, idx) => buildTransferOptions(sc, seed + idx * 13)),
    [scenarios, seed]
  );

  const allCompleted = scenarios.every((_, idx) => completedIds.has(`step-7-transfer-${idx}`));

  return (
    <div className="max-w-2xl mx-auto w-full pb-3 space-y-3">
      <section className="bg-white border border-slate-200/90 rounded-3xl shadow-md shadow-brand-navy/5 overflow-hidden">
        <div className="bg-gradient-to-br from-brand-navy via-brand-ocean to-brand-deep-teal text-white p-4 sm:p-5 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-brand-navy/70 border border-white/20 text-xs font-extrabold uppercase tracking-wider text-brand-aqua">
              <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
              Ato 4 · Uso na vida real
            </span>
            <span className="text-xs font-bold text-white/95 tabular-nums">
              {scenarios.filter((_, i) => completedIds.has(`step-7-transfer-${i}`)).length}/{scenarios.length} cenários
            </span>
          </div>
          <p lang="pt-BR" className="text-sm text-white/95 leading-relaxed">
            Agora leve o que você aprendeu na música para conversas reais fora dela — com feedback formativo e novas
            tentativas livres.
          </p>
        </div>

        <div className="p-4 sm:p-5 space-y-4">
          {scenarios.map((scenario, idx) => {
            const scenarioId = `step-7-transfer-${idx}`;
            const solved = completedIds.has(scenarioId);
            const fb = feedbackByIdx[idx];
            const options = optionsByIdx[idx] ?? [];
            const completedSentence = fillTransferSentence(scenario.sentenceWithBlank, scenario.answer);
            const contextSpeechId = `act4-ctx-${idx}`;
            const fullSpeechId = `act4-full-${idx}`;

            return (
              <article
                key={scenarioId}
                className="rounded-2xl border border-slate-200/90 bg-white p-4 space-y-3 shadow-2xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-extrabold uppercase tracking-wider text-brand-ocean tabular-nums">
                    Cenário {idx + 1} de {scenarios.length}
                  </span>
                  {solved && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-brand-mint/25 text-brand-navy text-xs font-bold">
                      <CheckCircle2 className="h-3.5 w-3.5 text-brand-deep-teal" aria-hidden="true" />
                      Concluído · +5 XP
                    </span>
                  )}
                </div>

                <p lang="pt-BR" className="text-xs sm:text-sm font-medium text-brand-slate leading-relaxed">
                  {scenario.situationPt}
                </p>

                {/* Mensagem de contexto em inglês */}
                <div className="rounded-2xl bg-canvas border border-slate-200/80 px-3.5 py-2.5 flex items-center justify-between gap-2">
                  <p lang="en" className="text-sm sm:text-base font-bold text-brand-navy">
                    &ldquo;{scenario.contextMessageEn}&rdquo;
                  </p>
                  {tts.supported && (
                    <button
                      type="button"
                      aria-label={`Ouvir mensagem do cenário ${idx + 1}`}
                      aria-pressed={tts.speaking && tts.activeId === contextSpeechId}
                      onClick={() => {
                        if (tts.speaking && tts.activeId === contextSpeechId) tts.stop();
                        else tts.speak(scenario.contextMessageEn, {id: contextSpeechId});
                      }}
                      className="flex-none min-h-11 min-w-11 inline-flex items-center justify-center rounded-xl bg-white border border-slate-200 hover:border-brand-royal text-brand-navy cursor-pointer transition-colors"
                    >
                      <Volume2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  )}
                </div>

                <div className="space-y-1.5">
                  <p lang="pt-BR" className="text-xs font-bold text-brand-deep-teal">
                    {scenario.promptPt}
                  </p>
                  <p lang="en" className="text-base sm:text-lg font-extrabold text-brand-navy leading-snug">
                    {solved ? completedSentence : <BlankSentence sentence={scenario.sentenceWithBlank} />}
                  </p>
                </div>

                {/* Opções */}
                {!solved && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {options.map(opt => {
                      const isWrongPicked = fb && !fb.isCorrect && fb.chosen === opt.text;
                      return (
                        <button
                          key={opt.text}
                          type="button"
                          lang="en"
                          onClick={() => {
                            if (opt.isCorrect) {
                              setFeedbackByIdx(prev => ({
                                ...prev,
                                [idx]: {
                                  chosen: opt.text,
                                  isCorrect: true,
                                  reasonPt: scenario.explanationPt
                                }
                              }));
                              onCompleteScenario(scenarioId, scenario.targetChunk, !hadMistakeByIdx[idx]);
                            } else {
                              setHadMistakeByIdx(prev => ({...prev, [idx]: true}));
                              setFeedbackByIdx(prev => ({
                                ...prev,
                                [idx]: {
                                  chosen: opt.text,
                                  isCorrect: false,
                                  reasonPt:
                                    opt.reasonPt ||
                                    'Essa opção não encaixa com naturalidade nesta situação. Tente outra!'
                                }
                              }));
                            }
                          }}
                          className={`min-h-12 px-3.5 py-2.5 rounded-2xl border-2 text-sm font-bold transition-all cursor-pointer ${
                            isWrongPicked
                              ? 'bg-amber-50 border-amber-300 text-brand-navy'
                              : 'bg-canvas hover:bg-brand-royal/10 border-slate-200 border-b-4 hover:border-brand-royal text-brand-navy active:translate-y-0.5'
                          }`}
                        >
                          {opt.text}
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Feedback formativo de erro (âmbar, retry livre) */}
                {!solved && fb && !fb.isCorrect && (
                  <div
                    role="status"
                    className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-2xl bg-amber-50 border border-amber-300 text-brand-navy text-xs sm:text-sm font-semibold"
                  >
                    <div className="flex items-start gap-2 min-w-0 flex-1">
                      <Info className="h-4 w-4 text-amber-700 flex-none mt-0.5" aria-hidden="true" />
                      <span lang="pt-BR">{fb.reasonPt}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setFeedbackByIdx(prev => ({...prev, [idx]: null}))}
                      className="min-h-11 sm:min-h-9 inline-flex items-center gap-1 px-3 rounded-xl bg-white border border-amber-400 hover:border-brand-navy text-brand-navy text-xs font-bold cursor-pointer"
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Tentar novamente</span>
                    </button>
                  </div>
                )}

                {/* Feedback de acerto + botão ouvir frase completa */}
                {solved && (
                  <div
                    role="status"
                    className="rounded-2xl bg-brand-mint/20 border border-brand-mint/60 px-3.5 py-3 space-y-2"
                  >
                    <div className="flex items-start gap-2 text-xs sm:text-sm font-bold text-brand-navy">
                      <CheckCircle2 className="h-4 w-4 text-brand-deep-teal flex-none mt-0.5" aria-hidden="true" />
                      <span lang="pt-BR">{scenario.explanationPt}</span>
                    </div>
                    {tts.supported && (
                      <button
                        type="button"
                        aria-pressed={tts.speaking && tts.activeId === fullSpeechId}
                        onClick={() => {
                          if (tts.speaking && tts.activeId === fullSpeechId) tts.stop();
                          else tts.speak(completedSentence, {id: fullSpeechId});
                        }}
                        className="min-h-11 inline-flex items-center gap-1.5 px-3.5 rounded-xl bg-white border border-brand-deep-teal/40 hover:border-brand-royal text-brand-navy text-xs font-bold cursor-pointer transition-colors"
                      >
                        <Volume2 className="h-4 w-4 text-brand-royal" aria-hidden="true" />
                        <span>Ouvir frase completa</span>
                      </button>
                    )}
                  </div>
                )}
              </article>
            );
          })}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={onBackToAssessment}
              className="min-h-11 inline-flex items-center gap-1.5 px-4 rounded-xl border border-slate-200 hover:border-brand-royal text-brand-navy text-xs sm:text-sm font-bold cursor-pointer transition-colors"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Revisar desafio</span>
            </button>

            <button
              type="button"
              onClick={onOpenSummary}
              className={`min-h-11 inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-white text-sm font-bold border-b-4 cursor-pointer active:translate-y-0.5 transition-all ${
                allCompleted
                  ? 'bg-brand-deep-teal hover:bg-brand-ocean border-brand-navy'
                  : 'bg-brand-royal hover:bg-brand-ocean border-brand-ocean'
              }`}
            >
              <Trophy className="h-4 w-4" aria-hidden="true" />
              <span>Ver Resumo &amp; Portfólio →</span>
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
