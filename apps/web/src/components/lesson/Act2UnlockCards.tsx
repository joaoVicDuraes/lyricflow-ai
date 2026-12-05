import {useEffect, useState} from 'react';
import {
  ArrowLeft,
  ArrowRight,
  AudioLines,
  BookOpen,
  CheckCircle2,
  FastForward,
  Lightbulb,
  Volume2
} from 'lucide-react';
import {normalizeBilingualExample, type AudioClipWindow, type GuidedLessonPlan} from '@lyricflow/shared';
import type {UseSpeechSynthesisReturn} from '../../hooks/useSpeechSynthesis.js';
import {LEVELS} from '../../lib/levels.js';
import {splitLineByTargets, TARGET_KIND_LABEL} from '../../lib/guidedUi.js';
import {DualAudioBridge} from './DualAudioBridge.js';

interface Act2UnlockCardsProps {
  plan: GuidedLessonPlan;
  stepNumber: 3 | 4;
  tts: UseSpeechSynthesisReturn;
  playerReady: boolean;
  spotifyPlaying: boolean;
  onPlayClip: (clip: AudioClipWindow) => void;
  onMarkStepDone: (stepId: 'step-3-content' | 'step-4-examples') => void;
  onGoToStep: (stepNumber: 2 | 3 | 4 | 5) => void;
}

export function Act2UnlockCards({
  plan,
  stepNumber,
  tts,
  playerReady,
  spotifyPlaying,
  onPlayClip,
  onMarkStepDone,
  onGoToStep
}: Act2UnlockCardsProps) {
  const targets = plan.focusedTargets;
  const [cardIndex, setCardIndex] = useState(0);
  const [visitedIds, setVisitedIds] = useState<Set<string>>(() => new Set(targets[0] ? [targets[0].id] : []));

  useEffect(() => {
    setCardIndex(0);
    setVisitedIds(new Set(targets[0] ? [targets[0].id] : []));
  }, [targets]);

  const safeIndex = Math.min(cardIndex, Math.max(0, targets.length - 1));
  const currentTarget = targets[safeIndex];

  const selectCard = (idx: number) => {
    const target = targets[idx];
    setCardIndex(idx);
    if (target) {
      setVisitedIds(prev => new Set(prev).add(target.id));
    }
  };

  if (!currentTarget) {
    return (
      <div className="max-w-2xl mx-auto w-full bg-white border border-slate-200 rounded-2xl p-6 text-center text-sm text-brand-slate">
        Nenhum cartão de conteúdo disponível para este trecho.
      </div>
    );
  }

  const anchor = plan.anchors[currentTarget.excerptIndex] ?? plan.anchors[0];
  const levelMeta = LEVELS[currentTarget.nivel];
  const fastTrack = plan.scaffolding.fastTrackExposition;

  if (stepNumber === 3) {
    return (
      <div className="max-w-2xl mx-auto w-full pb-3 space-y-3">
        {/* Resumo rápido para Autônomo (fast-track) mantendo os cartões inspecionáveis */}
        {fastTrack && (
          <div className="bg-brand-azure/10 border border-brand-azure/35 rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-2.5">
            <div className="space-y-0.5 min-w-0 flex-1">
              <span className="text-xs font-extrabold uppercase tracking-wider text-brand-ocean">
                Modo Autônomo · Resumo rápido
              </span>
              <p lang="pt-BR" className="text-xs text-brand-navy">
                Inspecione os cartões abaixo se quiser, ou avance direto para o aquecimento prático.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                onMarkStepDone('step-3-content');
                onMarkStepDone('step-4-examples');
                onGoToStep(5);
              }}
              className="min-h-11 inline-flex items-center gap-1.5 px-4 rounded-xl bg-brand-ocean hover:bg-brand-navy text-white text-xs font-bold cursor-pointer transition-colors whitespace-nowrap"
            >
              <FastForward className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Ir direto para prática →</span>
            </button>
          </div>
        )}

        <section className="bg-white border border-slate-200/90 rounded-3xl shadow-md shadow-brand-navy/5 overflow-hidden">
          <div className="bg-gradient-to-br from-brand-navy via-brand-ocean to-brand-deep-teal text-white p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-brand-navy/70 border border-white/20 text-xs font-extrabold uppercase tracking-wider text-brand-aqua">
                <AudioLines className="h-3.5 w-3.5" aria-hidden="true" />
                Ato 2 · Destravar expressões e sons
              </span>
              <span className="text-xs font-extrabold text-white tabular-nums">
                Cartão {safeIndex + 1} / {targets.length}
              </span>
            </div>

            {/* Navegação de cartões */}
            {targets.length > 1 && (
              <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Cartões de expressões da aula">
                {targets.map((t, idx) => {
                  const active = idx === safeIndex;
                  const seen = visitedIds.has(t.id);
                  return (
                    <button
                      key={t.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => selectCard(idx)}
                      className={`min-h-11 inline-flex items-center gap-1.5 px-3 rounded-xl text-xs font-bold cursor-pointer transition-colors ${
                        active
                          ? 'bg-brand-aqua text-brand-navy shadow-2xs'
                          : 'bg-brand-navy/65 hover:bg-brand-navy text-white border border-white/20'
                      }`}
                    >
                      <span className="tabular-nums">{idx + 1}.</span>
                      <span lang="en" className="truncate max-w-[140px]">
                        {t.chunk}
                      </span>
                      {seen && !active && <CheckCircle2 className="h-3.5 w-3.5 text-brand-mint" aria-hidden="true" />}
                    </button>
                  );
                })}
              </div>
            )}

            <div className="space-y-1.5 pt-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 lang="en" className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
                  {currentTarget.chunk}
                </h2>
                <span className="px-2.5 py-0.5 rounded-full bg-brand-navy/70 border border-white/20 text-xs font-bold text-brand-aqua">
                  {TARGET_KIND_LABEL[currentTarget.kind]}
                </span>
              </div>
              <p lang="pt-BR" className="text-sm sm:text-base font-semibold text-white/95">
                {currentTarget.meaningPt}
              </p>
            </div>

            {/* Ponte Falado -> Cantado */}
            <DualAudioBridge
              spokenText={currentTarget.spokenText}
              speechId={`act2-card-${currentTarget.id}`}
              clip={anchor?.clip}
              tts={tts}
              playerReady={playerReady}
              spotifyPlaying={spotifyPlaying}
              onPlayClip={onPlayClip}
              variant="dark"
            />
          </div>

          <div className="p-4 sm:p-5 space-y-3.5">
            {/* Blocos visuais de sentido */}
            {currentTarget.visualChunks.length > 0 && (
              <div className="space-y-1.5">
                <span className="block text-xs font-extrabold uppercase tracking-wider text-brand-slate">
                  Frase dividida em blocos de sentido
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {currentTarget.visualChunks.map((block, bIdx) => (
                    <button
                      key={`${block}-${bIdx}`}
                      type="button"
                      lang="en"
                      onClick={() => tts.speak(block, {id: `act2-vchunk-${currentTarget.id}-${bIdx}`})}
                      className="min-h-11 px-3 py-1.5 rounded-xl bg-canvas hover:bg-brand-royal/10 border border-slate-200 hover:border-brand-royal text-sm font-bold text-brand-navy cursor-pointer transition-colors"
                    >
                      {block}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Regra simples + Contraste PT -> EN */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="rounded-2xl bg-canvas border border-slate-200/80 p-3.5 space-y-1">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-brand-ocean">
                  Como funciona
                </h3>
                <p lang="pt-BR" className="text-sm text-brand-navy leading-relaxed">
                  {currentTarget.simpleRulePt}
                </p>
              </div>

              <div className="rounded-2xl bg-canvas border border-slate-200/80 p-3.5 space-y-1">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-brand-ocean">
                  Contraste PT-BR → EN
                </h3>
                <p lang="pt-BR" className="text-sm text-brand-navy leading-relaxed">
                  {currentTarget.contrastPtEn}
                </p>
              </div>
            </div>

            {/* Ponte Fonética + Connected Speech + Falado vs Cantado */}
            <div className="rounded-2xl bg-white border border-slate-200/90 border-l-4 border-l-brand-teal p-3.5 space-y-1.5">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-brand-deep-teal">
                Pronúncia e ponte Falado → Cantado
              </h3>
              <p lang="pt-BR" className="text-sm font-semibold text-brand-navy">
                Guia aproximado: <span className="text-brand-ocean">{currentTarget.phoneticGuidePt}</span>
              </p>
              <p lang="pt-BR" className="text-xs sm:text-sm text-brand-navy leading-relaxed">
                {currentTarget.connectedSpeechNote}
              </p>
              <p lang="pt-BR" className="text-xs text-brand-slate leading-relaxed">
                {currentTarget.spokenVsSungTip}
              </p>
            </div>

            {/* Registro e uso */}
            <div className="rounded-2xl bg-canvas border border-slate-200/80 p-3.5 flex flex-wrap items-center gap-2">
              {levelMeta && (
                <span
                  title={levelMeta.hint}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold border ${levelMeta.badgeClass}`}
                >
                  <span aria-hidden="true" className={`h-2 w-2 rounded-full ${levelMeta.dotClass}`} />
                  {levelMeta.label}
                </span>
              )}
              <p lang="pt-BR" className="text-xs sm:text-sm text-brand-navy flex-1 min-w-[200px]">
                {currentTarget.usageNote}
              </p>
            </div>

            {/* Navegação inferior */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  if (safeIndex > 0) {
                    selectCard(safeIndex - 1);
                  } else {
                    onGoToStep(2);
                  }
                }}
                className="min-h-11 inline-flex items-center gap-1.5 px-4 rounded-xl border border-slate-200 hover:border-brand-royal text-brand-navy text-xs sm:text-sm font-bold cursor-pointer transition-colors"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                <span>{safeIndex > 0 ? 'Cartão anterior' : 'Contexto'}</span>
              </button>

              <div className="flex items-center gap-2">
                {safeIndex < targets.length - 1 ? (
                  <button
                    type="button"
                    onClick={() => selectCard(safeIndex + 1)}
                    className="min-h-11 inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-brand-royal hover:bg-brand-ocean text-white text-sm font-bold border-b-4 border-brand-ocean cursor-pointer active:translate-y-0.5 transition-all"
                  >
                    <span>Próximo cartão ({safeIndex + 2}/{targets.length})</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      onMarkStepDone('step-3-content');
                      onGoToStep(4);
                    }}
                    className="min-h-11 inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-brand-royal hover:bg-brand-ocean text-white text-sm font-bold border-b-4 border-brand-ocean cursor-pointer active:translate-y-0.5 transition-all"
                  >
                    <span>Ver exemplos resolvidos</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>
          </div>
        </section>
      </div>
    );
  }

  // Etapa 4: Exemplos Resolvidos (Na música + 2 everydayExamples bilíngues)
  return (
    <div className="max-w-2xl mx-auto w-full pb-3 space-y-3">
      <section className="bg-white border border-slate-200/90 rounded-3xl shadow-md shadow-brand-navy/5 overflow-hidden">
        <div className="bg-gradient-to-br from-brand-ocean to-brand-deep-teal text-white p-4 sm:p-5 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-brand-navy/70 border border-white/20 text-xs font-extrabold uppercase tracking-wider text-brand-aqua">
              <Lightbulb className="h-3.5 w-3.5" aria-hidden="true" />
              Ato 2 · Exemplos resolvidos
            </span>
            <span className="text-xs font-bold text-white/95">Antes de testar, veja em ação</span>
          </div>
          <p lang="pt-BR" className="text-sm text-white/95 leading-relaxed">
            Compare como cada expressão funciona no verso da música e em conversas reais do dia a dia.
          </p>
        </div>

        <div className="p-4 sm:p-5 space-y-4">
          {targets.map(target => {
            const targetAnchor = plan.anchors[target.excerptIndex] ?? plan.anchors[0];
            const segments = targetAnchor ? splitLineByTargets(targetAnchor.text, [target]) : [];
            const linePt = plan.content.context.lineTranslationsPt[target.excerptIndex];

            return (
              <article
                key={target.id}
                className="rounded-2xl border border-slate-200/90 bg-white p-4 space-y-3 shadow-2xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <BookOpen className="h-4 w-4 text-brand-deep-teal flex-none" aria-hidden="true" />
                    <strong lang="en" className="text-base font-extrabold text-brand-navy">
                      {target.chunk}
                    </strong>
                    <span lang="pt-BR" className="text-xs font-semibold text-brand-slate truncate">
                      · {target.meaningPt}
                    </span>
                  </div>
                </div>

                {/* Exemplo na música */}
                {targetAnchor && (
                  <div className="rounded-xl bg-brand-azure/8 border border-brand-azure/30 p-3 space-y-2">
                    <span className="block text-xs font-extrabold uppercase tracking-wider text-brand-ocean">
                      Na música
                    </span>
                    <p lang="en" className="text-sm sm:text-base font-bold text-brand-navy leading-snug">
                      {segments.map((seg, sIdx) =>
                        seg.target ? (
                          <span
                            key={sIdx}
                            className="px-1.5 py-0.5 rounded-md bg-brand-aqua/30 text-brand-navy font-extrabold"
                          >
                            {seg.text}
                          </span>
                        ) : (
                          <span key={sIdx}>{seg.text}</span>
                        )
                      )}
                    </p>
                    {linePt && (
                      <p lang="pt-BR" className="text-xs text-brand-slate">
                        {linePt}
                      </p>
                    )}
                    <DualAudioBridge
                      spokenText={targetAnchor.text}
                      speechId={`act2-ex-music-${target.id}`}
                      clip={targetAnchor.clip}
                      tts={tts}
                      playerReady={playerReady}
                      spotifyPlaying={spotifyPlaying}
                      onPlayClip={onPlayClip}
                      variant="light"
                    />
                  </div>
                )}

                {/* 2 exemplos cotidianos fora da música */}
                <div className="space-y-2">
                  <span className="block text-xs font-extrabold uppercase tracking-wider text-brand-deep-teal">
                    No dia a dia (fora da música)
                  </span>
                  <div className="grid grid-cols-1 gap-2">
                    {target.everydayExamples.map((rawEx, exIdx) => {
                      const ex = normalizeBilingualExample(rawEx);
                      const speechId = `act2-everyday-${target.id}-${exIdx}`;
                      const isSpeaking = tts.speaking && tts.activeId === speechId;
                      return (
                        <div
                          key={exIdx}
                          className="rounded-xl bg-canvas border border-slate-200/80 px-3.5 py-2.5 flex items-start justify-between gap-2.5"
                        >
                          <div className="min-w-0 flex-1 space-y-0.5">
                            <p lang="en" className="text-sm font-bold text-brand-navy leading-relaxed">
                              {ex.en}
                            </p>
                            {ex.pt && (
                              <p lang="pt-BR" className="text-xs text-brand-slate leading-relaxed">
                                {ex.pt}
                              </p>
                            )}
                          </div>
                          {tts.supported && (
                            <button
                              type="button"
                              aria-label={`Ouvir exemplo: ${ex.en}`}
                              aria-pressed={isSpeaking}
                              onClick={() => {
                                if (isSpeaking) tts.stop();
                                else tts.speak(ex.en, {id: speechId});
                              }}
                              className={`flex-none min-h-11 min-w-11 inline-flex items-center justify-center rounded-xl border cursor-pointer transition-colors ${
                                isSpeaking
                                  ? 'bg-brand-royal text-white border-brand-royal'
                                  : 'bg-white border-slate-200 hover:border-brand-royal text-brand-navy'
                              }`}
                            >
                              <Volume2 className="h-4 w-4" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </article>
            );
          })}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={() => onGoToStep(3)}
              className="min-h-11 inline-flex items-center gap-1.5 px-4 rounded-xl border border-slate-200 hover:border-brand-royal text-brand-navy text-xs sm:text-sm font-bold cursor-pointer transition-colors"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Cartões</span>
            </button>

            <button
              type="button"
              onClick={() => {
                onMarkStepDone('step-3-content');
                onMarkStepDone('step-4-examples');
                onGoToStep(5);
              }}
              className="min-h-11 inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-brand-deep-teal hover:bg-brand-ocean text-white text-sm font-bold border-b-4 border-brand-navy cursor-pointer active:translate-y-0.5 transition-all"
            >
              <span>Começar Treino Guiado</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
