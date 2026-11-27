import {ArrowLeft, ArrowRight, Loader2, Sparkles} from 'lucide-react';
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
  onGoToPractice: () => void;
}

function AnalysisCards({card}: {card: VerseAnalysis}) {
  const level = LEVELS[card.nivel];
  return (
    <div className="flex flex-col gap-3">
      <section className="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-2xs">
        <h3 className="text-[11px] font-extrabold uppercase tracking-widest text-brand-ocean mb-1.5">
          O que significa
        </h3>
        <p className="text-sm text-brand-navy leading-relaxed">{card.sentido}</p>
      </section>

      <section className="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-2xs border-l-4 border-l-brand-teal">
        <h3 className="text-[11px] font-extrabold uppercase tracking-widest text-brand-deep-teal mb-1.5">
          Como realmente soa (Connected Speech)
        </h3>
        <p className="text-sm text-brand-navy leading-relaxed">{card.escuta}</p>
      </section>

      <section className="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-2xs">
        <h3 className="text-[11px] font-extrabold uppercase tracking-widest text-brand-ocean mb-1.5">
          Registro e quando usar
        </h3>
        {level && (
          <span
            title={level.hint}
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border mb-2 ${level.badgeClass}`}
          >
            {level.dot} {level.label}
          </span>
        )}
        <p className="text-sm text-brand-navy leading-relaxed">{card.registro}</p>
      </section>

      <section className="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-2xs">
        <h3 className="text-[11px] font-extrabold uppercase tracking-widest text-brand-ocean mb-1.5">
          Como usar hoje
        </h3>
        <div className="space-y-2">
          {card.exemplos.map((example, idx) => (
            <p key={idx} className="text-sm text-brand-navy leading-relaxed bg-canvas px-3 py-2 rounded-xl">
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
  onAnalyzeVerse,
  onGoToPractice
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
          <span className="text-xs font-bold uppercase tracking-wider text-brand-slate truncate">
            Verso: {rows[idx]?.text || ''}
          </span>
          <button
            type="button"
            onClick={onBackToStanza}
            className="inline-flex items-center gap-1 text-xs font-bold text-brand-royal hover:text-brand-ocean whitespace-nowrap cursor-pointer"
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
                <section className="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-2xs">
                  <h3 className="text-[11px] font-extrabold uppercase tracking-widest text-brand-ocean mb-1.5">
                    O que significa
                  </h3>
                  <p className="text-sm text-brand-navy leading-relaxed">{lineNote.sentido}</p>
                </section>
                <section className="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-2xs border-l-4 border-l-brand-aqua">
                  <h3 className="text-[11px] font-extrabold uppercase tracking-widest text-brand-deep-teal mb-1.5">
                    Dica da linha
                  </h3>
                  <p className="text-sm text-brand-navy leading-relaxed">{lineNote.dica}</p>
                </section>
              </div>
            ) : (
              <section className="bg-white border border-slate-200/90 rounded-2xl p-4">
                <h3 className="text-[11px] font-extrabold uppercase tracking-widest text-brand-ocean mb-1.5">
                  Sobre este verso
                </h3>
                <p className="text-sm text-brand-slate">
                  Analise a estrofe para ver a explicação deste verso, ou aprofunde individualmente abaixo.
                </p>
              </section>
            )}

            <button
              type="button"
              disabled={analyzingVerse}
              onClick={() => onAnalyzeVerse(idx)}
              className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-brand-royal hover:bg-brand-ocean disabled:opacity-60 text-white text-sm font-bold cursor-pointer transition-colors"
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
      <div className="bg-white border border-slate-200/90 rounded-2xl p-4 sm:p-5 shadow-xs">
        <div className="flex items-center justify-between gap-2">
          <div>
            <span className="text-[11px] font-extrabold uppercase tracking-widest text-brand-teal">
              Raio-X · Estrofe {stanzaNumber}
            </span>
            <p className="text-xs text-brand-slate mt-0.5">
              {stanzaCard
                ? 'Estrofe analisada! Teste seu ouvido na Arena de Prática sem spoiler.'
                : 'Use a IA para destrinchar sentido, connected speech, registro e exemplos.'}
            </p>
          </div>
          {stanzaCard && (
            <button
              type="button"
              onClick={onGoToPractice}
              className="flex-none inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-brand-teal hover:bg-brand-deep-teal text-white text-xs font-bold cursor-pointer transition-colors"
            >
              <span>Praticar</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {!stanzaCard && (
          <button
            type="button"
            disabled={analyzingStanza}
            onClick={onAnalyzeStanza}
            className="mt-4 w-full inline-flex items-center justify-center gap-2 px-4 py-3.5 rounded-xl bg-brand-royal hover:bg-brand-ocean disabled:opacity-60 text-white text-sm font-bold shadow-sm shadow-brand-royal/25 cursor-pointer transition-colors"
          >
            {analyzingStanza ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
            <span>{analyzingStanza ? 'Analisando com Gemini…' : 'Analisar esta estrofe (+10 XP)'}</span>
          </button>
        )}
      </div>

      {stanzaCard && <AnalysisCards card={stanzaCard} />}
    </div>
  );
}
