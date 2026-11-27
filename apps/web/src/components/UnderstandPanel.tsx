import {ArrowLeft, Loader2, Sparkles} from 'lucide-react';
import type {LyricRow, StanzaAnalysis, VerseAnalysis} from '@lyricflow/shared';
import {LEVELS} from '../lib/levels.js';

interface UnderstandPanelProps {
  stanzaNumber: number;
  stanzaId: number | undefined;
  rows: LyricRow[];
  linesOfStanza: LyricRow[];
  panelScope: 'stanza' | number;
  stanzaCard: StanzaAnalysis | undefined;
  verseCards: Map<number, VerseAnalysis>;
  analyzingStanza: boolean;
  analyzingVerse: boolean;
  onBackToStanza: () => void;
  onAnalyzeStanza: () => void;
  onAnalyzeVerse: (absoluteIndex: number) => void;
}

function AnalysisCards({card}: {card: VerseAnalysis}) {
  const level = LEVELS[card.nivel];
  return (
    <div className="flex flex-col gap-3">
      <section className="bg-white border border-slate-200 rounded-xl p-4">
        <h3 className="text-xs font-bold uppercase tracking-wider text-indigo-600 mb-1.5">O que significa</h3>
        <p className="text-sm text-slate-700 leading-relaxed">{card.sentido}</p>
      </section>

      <section className="bg-white border border-slate-200 rounded-xl p-4">
        <h3 className="text-xs font-bold uppercase tracking-wider text-indigo-600 mb-1.5">Como realmente soa</h3>
        <p className="text-sm text-slate-700 leading-relaxed">{card.escuta}</p>
      </section>

      <section className="bg-white border border-slate-200 rounded-xl p-4">
        <h3 className="text-xs font-bold uppercase tracking-wider text-indigo-600 mb-1.5">Registro e quando usar</h3>
        {level && (
          <span
            title={level.hint}
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border mb-2 ${level.badgeClass}`}
          >
            {level.dot} {level.label}
          </span>
        )}
        <p className="text-sm text-slate-700 leading-relaxed">{card.registro}</p>
      </section>

      <section className="bg-white border border-slate-200 rounded-xl p-4">
        <h3 className="text-xs font-bold uppercase tracking-wider text-indigo-600 mb-1.5">Como usar hoje</h3>
        <div className="space-y-1.5">
          {card.exemplos.map((example, idx) => (
            <p key={idx} className="text-sm text-slate-700 leading-relaxed">
              {example}
            </p>
          ))}
        </div>
      </section>
    </div>
  );
}

export function UnderstandPanel({
  stanzaNumber,
  stanzaId,
  rows,
  linesOfStanza,
  panelScope,
  stanzaCard,
  verseCards,
  analyzingStanza,
  analyzingVerse,
  onBackToStanza,
  onAnalyzeStanza,
  onAnalyzeVerse
}: UnderstandPanelProps) {
  if (stanzaId === undefined) return null;

  const verseActive = panelScope !== 'stanza';

  if (verseActive) {
    const idx = panelScope;
    const deep = verseCards.get(idx);
    const offset = linesOfStanza.findIndex(r => rows.indexOf(r) === idx);
    const lineNote = stanzaCard?.linhas?.[offset];

    return (
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-500 truncate">
            Verso: {rows[idx]?.text || ''}
          </span>
          <button
            type="button"
            onClick={onBackToStanza}
            className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:underline whitespace-nowrap cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Ver a estrofe
          </button>
        </div>

        {deep ? (
          <AnalysisCards card={deep} />
        ) : (
          <>
            {lineNote ? (
              <div className="flex flex-col gap-3">
                <section className="bg-white border border-slate-200 rounded-xl p-4">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-indigo-600 mb-1.5">O que significa</h3>
                  <p className="text-sm text-slate-700 leading-relaxed">{lineNote.sentido}</p>
                </section>
                <section className="bg-white border border-slate-200 rounded-xl p-4">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-indigo-600 mb-1.5">Dica</h3>
                  <p className="text-sm text-slate-700 leading-relaxed">{lineNote.dica}</p>
                </section>
              </div>
            ) : (
              <section className="bg-white border border-slate-200 rounded-xl p-4">
                <h3 className="text-xs font-bold uppercase tracking-wider text-indigo-600 mb-1.5">Sobre este verso</h3>
                <p className="text-sm text-slate-600">
                  Analise a estrofe para ver a explicação deste verso, ou aprofunde individualmente abaixo.
                </p>
              </section>
            )}

            <button
              type="button"
              disabled={analyzingVerse}
              onClick={() => onAnalyzeVerse(idx)}
              className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-sm font-semibold cursor-pointer transition-colors"
            >
              {analyzingVerse ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
              <span>{analyzingVerse ? 'Aprofundando…' : 'Aprofundar este verso'}</span>
            </button>
          </>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Estrofe {stanzaNumber}</span>
      </div>

      {!stanzaCard && (
        <button
          type="button"
          disabled={analyzingStanza}
          onClick={onAnalyzeStanza}
          className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-sm font-semibold cursor-pointer transition-colors"
        >
          {analyzingStanza ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
          <span>{analyzingStanza ? 'Analisando…' : 'Analisar esta estrofe (+10 XP)'}</span>
        </button>
      )}

      {stanzaCard && <AnalysisCards card={stanzaCard} />}
    </div>
  );
}
