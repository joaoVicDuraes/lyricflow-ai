import {useState} from 'react';
import {AlertTriangle, Check, FastForward, Loader2, RefreshCw} from 'lucide-react';
import type {GuidedLessonPlan, GuidedLessonStep, ScaffoldingLevel} from '@lyricflow/shared';
import {SCAFFOLDING_LABELS} from '../../hooks/useSupportLevel.js';
import {isStepInAct3} from '../../lib/guidedUi.js';

const SCAFFOLDING_OPTIONS: readonly ScaffoldingLevel[] = ['beginner', 'guided', 'independent'];

interface GuidedLessonHeaderProps {
  plan: GuidedLessonPlan;
  currentStepNumber: GuidedLessonStep['stepNumber'];
  completedSteps: ReadonlySet<number>;
  level: ScaffoldingLevel;
  onSelectStep: (stepNumber: GuidedLessonStep['stepNumber']) => void;
  onChangeLevel: (nextLevel: ScaffoldingLevel) => void;
  onJumpToAssessment: () => void;
  onRetryAi?: () => void;
  retryingAi?: boolean;
}

export function GuidedLessonHeader({
  plan,
  currentStepNumber,
  completedSteps,
  level,
  onSelectStep,
  onChangeLevel,
  onJumpToAssessment,
  onRetryAi,
  retryingAi = false
}: GuidedLessonHeaderProps) {
  const [pendingLevel, setPendingLevel] = useState<ScaffoldingLevel | null>(null);

  const activeStep = plan.steps.find(s => s.stepNumber === currentStepNumber) ?? plan.steps[0];
  const acts = [1, 2, 3, 4] as const;

  const handleRequestLevel = (next: ScaffoldingLevel) => {
    if (next === level) return;
    if (isStepInAct3(currentStepNumber)) {
      setPendingLevel(next);
      return;
    }
    setPendingLevel(null);
    onChangeLevel(next);
  };

  return (
    <div className="flex-none space-y-2">
      <div className="bg-white border border-slate-200/90 rounded-2xl px-3 py-2 sm:px-4 sm:py-2.5 shadow-2xs space-y-2">
        {/* Barra segmentada em 8 passos agrupados nos 4 Atos */}
        <div className="grid grid-cols-4 gap-2" aria-label="Progresso dos 4 Atos e 8 Etapas">
          {acts.map(actNum => {
            const actSteps = plan.steps.filter(s => s.actNumber === actNum);
            return (
              <div key={actNum} className="flex items-center gap-1">
                {actSteps.map(step => {
                  const isActive = step.stepNumber === currentStepNumber;
                  const isDone = completedSteps.has(step.stepNumber);
                  const isAssessment = step.role === 'assessment';
                  const barColor = isActive
                    ? isAssessment
                      ? 'bg-brand-ocean'
                      : 'bg-brand-royal'
                    : isDone
                      ? 'bg-brand-mint'
                      : 'bg-slate-200';
                  return (
                    <button
                      key={step.id}
                      type="button"
                      onClick={() => {
                        setPendingLevel(null);
                        onSelectStep(step.stepNumber);
                      }}
                      title={`Ato ${step.actNumber} · Etapa ${step.stepNumber}/8: ${step.title}`}
                      aria-label={`Ato ${step.actNumber}, Etapa ${step.stepNumber} de 8: ${step.title}`}
                      aria-current={isActive ? 'step' : undefined}
                      className="flex-1 min-h-11 flex items-center -my-3.5 cursor-pointer group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-royal rounded-md"
                    >
                      <span
                        className={`block w-full h-2 rounded-full motion-safe:transition-all ${barColor} ${
                          isActive ? 'ring-2 ring-brand-aqua/60' : 'group-hover:bg-brand-azure/60'
                        }`}
                      />
                    </button>
                  );
                })}
              </div>
            );
          })}
        </div>

        {/* Linha de contexto + seletor de apoio + atalho para desafio */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0 flex items-center gap-2">
            <span className="text-xs font-extrabold text-brand-navy tabular-nums whitespace-nowrap">
              Ato {activeStep.actNumber}/4 · Etapa {activeStep.stepNumber}/8
            </span>
            <span className="hidden sm:inline text-xs font-semibold text-brand-slate truncate">
              · {activeStep.title}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <div
              role="group"
              aria-label="Nível de apoio"
              className="inline-flex items-center p-0.5 rounded-xl bg-canvas border border-slate-200"
            >
              {SCAFFOLDING_OPTIONS.map(opt => {
                const selected = opt === level;
                return (
                  <button
                    key={opt}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => handleRequestLevel(opt)}
                    className={`min-h-11 sm:min-h-9 px-2.5 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                      selected
                        ? 'bg-brand-royal text-white shadow-2xs'
                        : 'text-brand-slate hover:text-brand-navy'
                    }`}
                  >
                    {SCAFFOLDING_LABELS[opt]}
                  </button>
                );
              })}
            </div>

            {currentStepNumber < 6 && (
              <button
                type="button"
                onClick={() => {
                  setPendingLevel(null);
                  onJumpToAssessment();
                }}
                className="min-h-11 sm:min-h-9 inline-flex items-center gap-1 px-2.5 rounded-xl border border-slate-200 hover:border-brand-ocean text-brand-ocean text-xs font-bold cursor-pointer transition-colors whitespace-nowrap"
              >
                <FastForward className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden md:inline">Ir direto para o desafio</span>
                <span className="md:hidden">Desafio</span>
              </button>
            )}
          </div>
        </div>

        {/* Confirmação inline ao trocar nível de apoio durante o Ato 3 */}
        {pendingLevel && (
          <div
            role="status"
            className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-amber-50 border border-amber-300 text-brand-navy text-xs font-semibold"
          >
            <span>
              Trocar para <strong>{SCAFFOLDING_LABELS[pendingLevel]}</strong> reinicia os exercícios da etapa atual.
              Continuar?
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  const next = pendingLevel;
                  setPendingLevel(null);
                  onChangeLevel(next);
                }}
                className="min-h-11 sm:min-h-9 inline-flex items-center gap-1 px-3 rounded-lg bg-brand-royal hover:bg-brand-ocean text-white text-xs font-bold cursor-pointer transition-colors"
              >
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                Confirmar
              </button>
              <button
                type="button"
                onClick={() => setPendingLevel(null)}
                className="min-h-11 sm:min-h-9 px-3 rounded-lg bg-white border border-slate-300 hover:border-brand-navy text-brand-navy text-xs font-bold cursor-pointer transition-colors"
              >
                Cancelar
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Banner transparente de modo offline / fallback */}
      {plan.source === 'fallback' && plan.fallbackNoticePt && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-2xl bg-amber-50 border border-amber-300 text-brand-navy text-xs"
        >
          <div className="flex items-start gap-2 min-w-0 flex-1">
            <AlertTriangle className="h-4 w-4 text-amber-700 flex-none mt-0.5" aria-hidden="true" />
            <p lang="pt-BR" className="leading-relaxed font-medium">
              {plan.fallbackNoticePt}
            </p>
          </div>
          {onRetryAi && (
            <button
              type="button"
              disabled={retryingAi}
              onClick={onRetryAi}
              className="min-h-11 sm:min-h-9 inline-flex items-center gap-1.5 px-3 rounded-xl bg-white border border-amber-400 hover:border-brand-royal text-brand-navy text-xs font-bold cursor-pointer disabled:opacity-60 transition-colors whitespace-nowrap"
            >
              {retryingAi ? (
                <Loader2 className="h-3.5 w-3.5 motion-safe:animate-spin" aria-hidden="true" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{retryingAi ? 'Gerando…' : 'Tentar gerar com IA'}</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
