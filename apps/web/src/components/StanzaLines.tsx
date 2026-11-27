import type {LyricRow, StanzaAnalysis, VerseAnalysis} from '@lyricflow/shared';

interface StanzaLinesProps {
  rows: LyricRow[];
  lines: LyricRow[];
  activeRowIndex: number;
  stanzaCard: StanzaAnalysis | undefined;
  verseCards: Map<number, VerseAnalysis>;
  onPlayVerse: (absoluteIndex: number, startSeconds: number) => void;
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
    <div className="flex flex-col items-center">
      <div className="w-full max-w-2xl flex flex-col gap-1 text-center" lang="en">
        {lines.map((row, i) => {
          const absolute = rows.indexOf(row);
          const isCurrent = absolute === activeRowIndex;
          const ptText = verseCards.get(absolute)?.sentido || stanzaCard?.linhas?.[i]?.sentido || '';
          return (
            <div
              key={`${absolute}-${row.start}`}
              aria-current={isCurrent ? 'true' : 'false'}
              className={`group flex items-center gap-2 rounded-xl px-2.5 py-1.5 transition-colors ${
                isCurrent ? 'bg-indigo-50' : 'hover:bg-indigo-50/70'
              }`}
            >
              <button
                type="button"
                title="Tocar só este verso"
                onClick={() => onPlayVerse(absolute, row.start)}
                className="flex-1 min-w-0 text-center rounded-lg px-1 py-1 cursor-pointer focus-visible:outline-2 focus-visible:outline-indigo-500"
              >
                <span
                  lang="en"
                  className={`block text-lg sm:text-2xl font-bold tracking-tight leading-snug ${
                    isCurrent ? 'text-indigo-600' : 'text-slate-900'
                  }`}
                >
                  {row.text}
                </span>
                {ptText && <span className="block text-sm text-slate-500 mt-0.5">{ptText}</span>}
              </button>

              <button
                type="button"
                title="Ver a explicação deste verso"
                onClick={() => onInspectVerse(absolute)}
                className="flex-none opacity-100 md:opacity-0 md:group-hover:opacity-100 focus-visible:opacity-100 px-3 py-1 rounded-full bg-white border border-slate-200 hover:border-indigo-500 hover:bg-indigo-50 text-indigo-600 text-xs font-semibold whitespace-nowrap cursor-pointer transition"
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
