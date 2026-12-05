import {Volume2} from 'lucide-react';
import type {LyricRow, StanzaAnalysis, VerseAnalysis} from '@lyricflow/shared';

interface StanzaLinesProps {
  rows: LyricRow[];
  lines: LyricRow[];
  activeRowIndex: number;
  stanzaCard: StanzaAnalysis | undefined;
  verseCards: Map<number, VerseAnalysis>;
  onPlayVerse: (absoluteIndex: number) => void;
  onInspectVerse: (absoluteIndex: number) => void;
}

export function StanzaLines({
  rows,
  lines,
  activeRowIndex,
  stanzaCard,
  verseCards,
  onPlayVerse,
  onInspectVerse
}: StanzaLinesProps) {
  return (
    <div className="bg-white border border-slate-200/90 rounded-2xl shadow-xs p-4 sm:p-6">
      <div className="flex items-center justify-between gap-2 pb-3 mb-3 border-b border-slate-100">
        <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-brand-deep-teal">
          <Volume2 className="h-3.5 w-3.5 text-brand-deep-teal" aria-hidden="true" />
          Clique em qualquer verso para ouvir só ele
        </span>
        <span className="text-xs font-semibold text-brand-slate tabular-nums whitespace-nowrap">
          {lines.length} versos
        </span>
      </div>

      <div className="flex flex-col gap-1.5">
        {lines.map((row, i) => {
          const absolute = rows.indexOf(row);
          const isCurrent = absolute === activeRowIndex;
          const ptText = verseCards.get(absolute)?.sentido || stanzaCard?.linhas?.[i]?.sentido || '';
          return (
            <div
              key={`${absolute}-${row.start}`}
              aria-current={isCurrent ? 'true' : 'false'}
              className={`group flex items-center gap-2 rounded-xl px-3 py-1.5 border transition-all ${
                isCurrent
                  ? 'bg-brand-royal/8 border-brand-royal/40 shadow-2xs'
                  : 'border-transparent hover:bg-canvas hover:border-slate-200/70'
              }`}
            >
              <button
                type="button"
                title="Tocar este verso (com 1s de folga)"
                onClick={() => onPlayVerse(absolute)}
                className="flex-1 min-w-0 min-h-11 text-left rounded-lg py-1.5 cursor-pointer"
              >
                <span
                  lang="en"
                  className={`block text-base sm:text-xl font-bold tracking-tight leading-snug ${
                    isCurrent ? 'text-brand-royal' : 'text-brand-navy'
                  }`}
                >
                  {row.text}
                </span>
                {ptText && (
                  <span lang="pt-BR" className="block text-xs sm:text-sm text-brand-slate mt-0.5">
                    {ptText}
                  </span>
                )}
              </button>

              <button
                type="button"
                title="Ver a explicação deste verso"
                onClick={() => onInspectVerse(absolute)}
                className="flex-none min-h-11 inline-flex items-center opacity-100 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 focus-visible:opacity-100 px-3.5 rounded-full bg-white border border-slate-200 hover:border-brand-deep-teal hover:bg-brand-aqua/10 text-brand-deep-teal text-xs font-bold whitespace-nowrap cursor-pointer transition"
              >
                Este verso
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
