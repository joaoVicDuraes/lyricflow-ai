import type {LessonGrade, Rank} from '@lyricflow/shared';

interface SummaryModalProps {
  open: boolean;
  completedAll: boolean;
  grade: LessonGrade;
  onClose: () => void;
  onChangeTrack: () => void;
}

const RANK_STYLE: Record<Rank, string> = {
  S: 'bg-amber-100 text-amber-800 border-amber-400',
  A: 'bg-indigo-100 text-indigo-700 border-indigo-400',
  B: 'bg-emerald-100 text-emerald-700 border-emerald-400',
  C: 'bg-slate-100 text-slate-600 border-slate-300'
};

export function SummaryModal({open, completedAll, grade, onClose, onChangeTrack}: SummaryModalProps) {
  if (!open) return null;

  return (
    <div
      onClick={e => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="absolute inset-0 z-20 bg-slate-900/45 backdrop-blur-xs grid place-items-center p-5"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="summaryTitle"
        className="w-full max-w-md bg-white border border-slate-200 rounded-2xl shadow-xl p-7 text-center"
      >
        <p className="text-xs font-bold uppercase tracking-widest text-indigo-600">Resumo da aula</p>
        <h2 id="summaryTitle" className="text-2xl font-extrabold text-slate-900 mt-1">
          {completedAll ? 'Música dominada!' : 'Desempenho na música'}
        </h2>

        <div
          className={`w-20 h-20 mx-auto my-4 rounded-2xl border-2 grid place-items-center text-4xl font-black tracking-tighter ${RANK_STYLE[grade.rank]}`}
        >
          {grade.rank}
        </div>

        <div className="grid grid-cols-2 gap-2.5 mb-5">
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
            <strong className="block text-xl font-extrabold text-slate-900">{grade.accuracy}%</strong>
            <span className="text-xs text-slate-500">Precisão</span>
          </div>
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
            <strong className="block text-xl font-extrabold text-emerald-700">+{grade.xp} XP</strong>
            <span className="text-xs text-slate-500">XP ganho</span>
          </div>
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
            <strong className="block text-xl font-extrabold text-amber-600">x{grade.bestCombo}</strong>
            <span className="text-xs text-slate-500">Melhor combo</span>
          </div>
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
            <strong className="block text-xl font-extrabold text-slate-900">
              {grade.completed}/{grade.total}
            </strong>
            <span className="text-xs text-slate-500">Estrofes</span>
          </div>
        </div>

        <div className="flex flex-wrap justify-center gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl border border-slate-200 hover:border-slate-300 text-slate-700 text-sm font-semibold cursor-pointer"
          >
            Continuar estudando
          </button>
          <button
            type="button"
            onClick={onChangeTrack}
            className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold cursor-pointer"
          >
            Estudar outra música
          </button>
        </div>
      </div>
    </div>
  );
}
