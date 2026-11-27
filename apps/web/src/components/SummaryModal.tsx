import {RotateCcw, Star} from 'lucide-react';
import {starsFromRank, type LessonGrade, type Rank, type TrailStage} from '@lyricflow/shared';

interface SummaryModalProps {
  open: boolean;
  completedAll: boolean;
  trailStage: TrailStage | null;
  grade: LessonGrade;
  onClose: () => void;
  onNewRound: () => void;
  onBackToHub: () => void;
}

const RANK_STYLE: Record<Rank, string> = {
  S: 'bg-brand-aqua/20 text-brand-navy border-brand-aqua',
  A: 'bg-brand-mint/25 text-brand-navy border-brand-mint',
  B: 'bg-brand-azure/15 text-brand-ocean border-brand-azure',
  C: 'bg-slate-100 text-brand-slate border-slate-300'
};

export function SummaryModal({
  open,
  completedAll,
  trailStage,
  grade,
  onClose,
  onNewRound,
  onBackToHub
}: SummaryModalProps) {
  if (!open) return null;

  const stars = starsFromRank(grade.rank);
  const passedTrail = Boolean(trailStage && grade.accuracy >= trailStage.minAccuracy);

  return (
    <div
      onClick={e => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="absolute inset-0 z-20 bg-brand-navy/55 backdrop-blur-xs grid place-items-center p-5"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="summaryTitle"
        className="w-full max-w-md bg-white border border-slate-200 rounded-3xl shadow-2xl p-7 text-center"
      >
        <p className="text-xs font-extrabold uppercase tracking-widest text-brand-teal">
          {trailStage ? `Trilha · Fase ${trailStage.order}` : 'Resumo da lição'}
        </p>
        <h2 id="summaryTitle" className="text-2xl font-extrabold text-brand-navy mt-1">
          {passedTrail ? 'Fase concluída!' : completedAll ? 'Lição concluída!' : 'Desempenho na lição'}
        </h2>

        {trailStage && (
          <div className="flex justify-center gap-1.5 mt-3">
            {[1, 2, 3].map(n => (
              <Star
                key={n}
                className={`h-6 w-6 ${
                  n <= stars ? 'text-amber-400 fill-amber-400' : 'text-slate-200 fill-slate-200'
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
          <p className="text-xs font-semibold mb-4 text-brand-deep-teal">
            {passedTrail
              ? `Meta atingida (${grade.accuracy}% ≥ ${trailStage.minAccuracy}%) — próxima fase desbloqueada!`
              : `Meta da fase: ${trailStage.minAccuracy}% de precisão para desbloquear a próxima.`}
          </p>
        )}

        <div className="grid grid-cols-2 gap-2.5 mb-6">
          <div className="bg-canvas border border-slate-200 rounded-2xl p-3">
            <strong className="block text-xl font-extrabold text-brand-navy">{grade.accuracy}%</strong>
            <span className="text-xs text-brand-slate">Precisão</span>
          </div>
          <div className="bg-canvas border border-slate-200 rounded-2xl p-3">
            <strong className="block text-xl font-extrabold text-brand-deep-teal">+{grade.xp} XP</strong>
            <span className="text-xs text-brand-slate">XP ganho</span>
          </div>
          <div className="bg-canvas border border-slate-200 rounded-2xl p-3">
            <strong className="block text-xl font-extrabold text-brand-royal">x{grade.bestCombo}</strong>
            <span className="text-xs text-brand-slate">Melhor combo</span>
          </div>
          <div className="bg-canvas border border-slate-200 rounded-2xl p-3">
            <strong className="block text-xl font-extrabold text-brand-navy">
              {grade.completed}/{grade.total}
            </strong>
            <span className="text-xs text-brand-slate">Exercícios</span>
          </div>
        </div>

        <div className="flex flex-wrap justify-center gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl border border-slate-200 hover:border-brand-royal text-brand-navy text-xs sm:text-sm font-bold cursor-pointer"
          >
            Revisar aula
          </button>
          <button
            type="button"
            onClick={onNewRound}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-brand-teal/40 bg-brand-teal/10 hover:bg-brand-teal/20 text-brand-deep-teal text-xs sm:text-sm font-bold cursor-pointer"
          >
            <RotateCcw className="h-4 w-4" />
            Nova rodada
          </button>
          <button
            type="button"
            onClick={onBackToHub}
            className="px-5 py-2.5 rounded-xl bg-brand-royal hover:bg-brand-ocean text-white text-xs sm:text-sm font-bold cursor-pointer shadow-sm"
          >
            {trailStage ? 'Voltar para a Trilha' : 'Outra música'}
          </button>
        </div>
      </div>
    </div>
  );
}
