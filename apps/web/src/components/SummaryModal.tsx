import {useEffect, useRef} from 'react';
import {BookOpen, RotateCcw, Star, Volume2, X} from 'lucide-react';
import {starsFromRank, type GuidedTargetCard, type LessonGrade, type Rank, type TrailStage} from '@lyricflow/shared';

interface SummaryModalProps {
  open: boolean;
  completedAll: boolean;
  trailStage: TrailStage | null;
  grade: LessonGrade;
  learnedTargets?: GuidedTargetCard[];
  onSpeakTarget?: (text: string, id: string) => void;
  speakingTargetId?: string | null;
  learningCompleted?: number;
  learningTotal?: number;
  onClose: () => void;
  onNewRound: () => void;
  onBackToHub: () => void;
}

const RANK_STYLE: Record<Rank, string> = {
  S: 'bg-brand-aqua/25 text-brand-navy border-brand-aqua',
  A: 'bg-brand-mint/25 text-brand-navy border-brand-mint',
  B: 'bg-brand-azure/15 text-brand-ocean border-brand-azure',
  C: 'bg-slate-100 text-brand-slate border-slate-300'
};

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function SummaryModal({
  open,
  completedAll,
  trailStage,
  grade,
  learnedTargets,
  onSpeakTarget,
  speakingTargetId,
  learningCompleted,
  learningTotal,
  onClose,
  onNewRound,
  onBackToHub
}: SummaryModalProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    const previousActive = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    closeBtnRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCloseRef.current();
        return;
      }
      if (event.key !== 'Tab' || !dialogRef.current) return;
      const focusables = Array.from(dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR));
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (event.shiftKey) {
        if (document.activeElement === first || !dialogRef.current.contains(document.activeElement)) {
          event.preventDefault();
          last.focus();
        }
      } else if (document.activeElement === last || !dialogRef.current.contains(document.activeElement)) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      if (previousActive && previousActive.isConnected) {
        previousActive.focus();
      }
    };
  }, [open]);

  if (!open) return null;

  const stars = starsFromRank(grade.rank);
  const hasSelfReported = grade.selfReportedCount > 0;
  const rankSCappedBySelfReport =
    hasSelfReported && grade.verifiedAttempts > 0 && grade.accuracy >= 95 && grade.verifiedWrong === 0;
  const passedTrail = Boolean(
    completedAll && trailStage && grade.verifiedAttempts > 0 && grade.accuracy >= trailStage.minAccuracy
  );

  return (
    <div
      onClick={e => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 overflow-y-auto bg-brand-navy/60 backdrop-blur-xs flex items-start justify-center p-4 sm:p-6"
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="summaryTitle"
        className="relative w-full max-w-md my-auto bg-white border border-slate-200 rounded-3xl shadow-2xl p-6 sm:p-7 text-center"
      >
        <button
          ref={closeBtnRef}
          type="button"
          onClick={onClose}
          aria-label="Fechar resumo"
          className="absolute top-3.5 right-3.5 min-h-11 min-w-11 inline-flex items-center justify-center rounded-xl text-brand-slate hover:text-brand-navy hover:bg-canvas cursor-pointer transition-colors"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>

        <p className="text-xs font-extrabold uppercase tracking-widest text-brand-deep-teal">
          {trailStage ? `Trilha · Fase ${trailStage.order}` : 'Resumo da lição'}
        </p>
        <h2 id="summaryTitle" className="text-2xl font-extrabold text-brand-navy mt-1">
          {passedTrail ? 'Fase concluída!' : completedAll ? 'Lição concluída!' : 'Desempenho na lição'}
        </h2>

        {trailStage && (
          <div className="flex justify-center gap-1.5 mt-3" aria-label={`${stars} de 3 estrelas`}>
            {[1, 2, 3].map(n => (
              <Star
                key={n}
                aria-hidden="true"
                className={`h-6 w-6 ${
                  n <= stars ? 'text-amber-500 fill-amber-400' : 'text-slate-200 fill-slate-200'
                }`}
              />
            ))}
          </div>
        )}

        <div
          className={`w-20 h-20 mx-auto my-4 rounded-2xl border-2 grid place-items-center text-4xl font-black tracking-tighter ${RANK_STYLE[grade.rank]}`}
        >
          {grade.rank}
        </div>

        {trailStage && (
          <p className="text-xs font-semibold mb-3 text-brand-deep-teal tabular-nums">
            {passedTrail
              ? `Meta atingida (${grade.accuracy}% ≥ ${trailStage.minAccuracy}%) — próxima fase desbloqueada!`
              : !completedAll && grade.verifiedAttempts > 0 && grade.accuracy >= trailStage.minAccuracy
                ? `Conclua todos os exercícios (${grade.completed}/${grade.total}) mantendo ${trailStage.minAccuracy}%+ para desbloquear a próxima fase.`
                : grade.verifiedAttempts === 0
                  ? 'Responda itens verificados para registrar progresso nesta fase.'
                  : `Meta da fase: ${trailStage.minAccuracy}% de precisão verificada para desbloquear a próxima.`}
          </p>
        )}

        <div className="grid grid-cols-2 gap-2.5 mb-4">
          <div className="bg-canvas border border-slate-200 rounded-2xl p-3">
            <strong className="block text-xl font-extrabold text-brand-navy tabular-nums">
              {grade.verifiedAttempts === 0 ? '—' : `${grade.accuracy}%`}
            </strong>
            <span className="text-xs text-brand-slate">
              {grade.verifiedAttempts === 0
                ? 'Sem itens verificados'
                : hasSelfReported
                  ? 'Precisão verificada'
                  : 'Precisão'}
            </span>
          </div>
          <div className="bg-canvas border border-slate-200 rounded-2xl p-3">
            <strong className="block text-xl font-extrabold text-brand-deep-teal tabular-nums">+{grade.xp} XP</strong>
            <span className="text-xs text-brand-slate">XP ganho</span>
          </div>
          <div className="bg-canvas border border-slate-200 rounded-2xl p-3">
            <strong className="block text-xl font-extrabold text-brand-royal tabular-nums">x{grade.bestCombo}</strong>
            <span className="text-xs text-brand-slate">Melhor combo</span>
          </div>
          <div className="bg-canvas border border-slate-200 rounded-2xl p-3">
            <strong className="block text-xl font-extrabold text-brand-navy tabular-nums">
              {grade.completed}/{grade.total}
            </strong>
            <span className="text-xs text-brand-slate">Exercícios</span>
          </div>
        </div>

        {hasSelfReported && (
          <div className="mb-4 rounded-2xl bg-brand-azure/10 border border-brand-azure/30 px-3.5 py-2.5 text-xs text-brand-navy space-y-1">
            <p className="font-semibold tabular-nums">
              {grade.verifiedCorrect}/{grade.verifiedAttempts} verificados · {grade.selfReportedCount} autodeclarado(s)
            </p>
            {rankSCappedBySelfReport && (
              <p className="text-brand-ocean font-medium">
                Rank S requer Speaking verificado por microfone (teto Rank A com prática autodeclarada).
              </p>
            )}
          </div>
        )}

        {learningTotal !== undefined && learningTotal > 0 && (
          <p className="mb-4 text-xs font-semibold text-brand-deep-teal tabular-nums">
            Etapas de aprendizagem concluídas: {learningCompleted ?? 0}/{learningTotal}
          </p>
        )}

        {learnedTargets && learnedTargets.length > 0 && (
          <section className="mb-5 text-left rounded-2xl bg-canvas border border-slate-200 p-3.5 space-y-2.5">
            <h3 className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-brand-ocean">
              <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
              O que você aprendeu hoje
            </h3>
            <ul className="space-y-2">
              {learnedTargets.map(target => {
                const targetSpeechId = `summary-target-${target.id}`;
                const isSpeaking = speakingTargetId === targetSpeechId;
                return (
                  <li
                    key={target.id}
                    className="flex items-center justify-between gap-2 rounded-xl bg-white border border-slate-200/80 px-3 py-2"
                  >
                    <div className="min-w-0 flex-1">
                      <strong lang="en" className="block text-sm font-extrabold text-brand-navy truncate">
                        {target.chunk}
                      </strong>
                      <span lang="pt-BR" className="block text-xs text-brand-slate leading-snug">
                        {target.meaningPt}
                      </span>
                    </div>
                    {onSpeakTarget && (
                      <button
                        type="button"
                        aria-label={`Ouvir ${target.chunk}`}
                        aria-pressed={isSpeaking}
                        onClick={() => onSpeakTarget(target.chunk, targetSpeechId)}
                        className={`flex-none min-h-11 min-w-11 inline-flex items-center justify-center rounded-xl border cursor-pointer transition-colors ${
                          isSpeaking
                            ? 'bg-brand-royal text-white border-brand-royal'
                            : 'bg-canvas border-slate-200 hover:border-brand-royal text-brand-navy'
                        }`}
                      >
                        <Volume2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        <div className="flex flex-wrap justify-center gap-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-11 px-4 py-2.5 rounded-xl border border-slate-200 hover:border-brand-royal text-brand-navy text-xs sm:text-sm font-bold cursor-pointer transition-colors"
          >
            Revisar aula
          </button>
          <button
            type="button"
            onClick={onNewRound}
            className="min-h-11 inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-brand-deep-teal/35 bg-brand-deep-teal/10 hover:bg-brand-deep-teal/20 text-brand-navy text-xs sm:text-sm font-bold cursor-pointer transition-colors"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            Nova rodada
          </button>
          <button
            type="button"
            onClick={onBackToHub}
            className="min-h-11 px-5 py-2.5 rounded-xl bg-brand-royal hover:bg-brand-ocean text-white text-xs sm:text-sm font-bold cursor-pointer shadow-sm transition-colors"
          >
            {trailStage ? 'Voltar para a Trilha' : 'Outra música'}
          </button>
        </div>
      </div>
    </div>
  );
}
