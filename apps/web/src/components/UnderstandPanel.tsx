import {ArrowLeft, ArrowRight, AudioLines, Loader2} from 'lucide-react';
import {
  normalizeBilingualExample,
  type LyricRow,
  type StanzaAnalysis,
  type VerseAnalysis
} from '@lyricflow/shared';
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
        <h3 className="text-xs font-extrabold uppercase tracking-widest text-brand-ocean mb-1.5">
          O que significa
        </h3>
        <p lang="pt-BR" className="text-sm text-brand-navy leading-relaxed">
          {card.sentido}
        </p>
      </section>

      <section className="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-2xs border-l-4 border-l-brand-teal">
        <h3 className="text-xs font-extrabold uppercase tracking-widest text-brand-deep-teal mb-1.5">
          Como realmente soa (Connected Speech)
        </h3>
        <p lang="pt-BR" className="text-sm text-brand-navy leading-relaxed">
          {card.escuta}
        </p>
      </section>

      <section className="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-2xs">
        <h3 className="text-xs font-extrabold uppercase tracking-widest text-brand-ocean mb-1.5">
          Registro e quando usar
        </h3>
        {level && (
          <span
            title={level.hint}
            className={`inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-bold border mb-2 ${level.badgeClass}`}
          >
            <span aria-hidden="true" className={`h-2.5 w-2.5 rounded-full flex-none ${level.dotClass}`} />
            <span>{level.label}</span>
          </span>
        )}
        <p lang="pt-BR" className="text-sm text-brand-navy leading-relaxed">
          {card.registro}
        </p>
      </section>

      <section className="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-2xs">
        <h3 className="text-xs font-extrabold uppercase tracking-widest text-brand-ocean mb-1.5">
          Como usar hoje
        </h3>
        <div className="space-y-2">
          {card.exemplos.map((example, idx) => {
            const ex = normalizeBilingualExample(example);
            return (
              <div key={idx} className="bg-canvas border border-slate-200/70 px-3.5 py-2.5 rounded-xl">
                <p lang="en" className="text-sm font-semibold text-brand-navy leading-relaxed">
                  {ex.en}
                </p>
                {ex.pt && (
                  <p lang="pt-BR" className="text-xs text-brand-slate mt-1 leading-relaxed">
                    {ex.pt}
                  </p>
                )}
              </div>
            );
          })}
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
            Verso:{' '}
            <span lang="en" className="normal-case font-semibold text-brand-navy">
              {rows[idx]?.text || ''}
            </span>
          </span>
          <button
            type="button"
            onClick={onBackToStanza}
            className="min-h-11 inline-flex items-center gap-1 px-2.5 rounded-xl text-xs font-bold text-brand-royal hover:text-brand-ocean whitespace-nowrap cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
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
                  <h3 className="text-xs font-extrabold uppercase tracking-widest text-brand-ocean mb-1.5">
                    O que significa
                  </h3>
                  <p lang="pt-BR" className="text-sm text-brand-navy leading-relaxed">
                    {lineNote.sentido}
                  </p>
                </section>
                <section className="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-2xs border-l-4 border-l-brand-aqua">
                  <h3 className="text-xs font-extrabold uppercase tracking-widest text-brand-deep-teal mb-1.5">
                    Dica da linha
                  </h3>
                  <p lang="pt-BR" className="text-sm text-brand-navy leading-relaxed">
                    {lineNote.dica}
                  </p>
                </section>
              </div>
            ) : (
              <section className="bg-white border border-slate-200/90 rounded-2xl p-4">
                <h3 className="text-xs font-extrabold uppercase tracking-widest text-brand-ocean mb-1.5">
                  Sobre este verso
                </h3>
                <p lang="pt-BR" className="text-sm text-brand-slate">
                  Analise a estrofe para ver a explicação deste verso, ou aprofunde individualmente abaixo.
                </p>
              </section>
            )}

            <button
              type="button"
              disabled={analyzingVerse}
              onClick={() => onAnalyzeVerse(idx)}
              className="min-h-11 inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-brand-royal hover:bg-brand-ocean disabled:opacity-60 text-white text-sm font-bold cursor-pointer transition-colors"
            >
              {analyzingVerse ? (
                <Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden="true" />
              ) : (
                <AudioLines className="h-4 w-4" aria-hidden="true" />
              )}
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
            <span className="text-xs font-extrabold uppercase tracking-widest text-brand-deep-teal tabular-nums">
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
              className="flex-none min-h-11 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-brand-deep-teal hover:bg-brand-ocean text-white text-xs font-bold cursor-pointer transition-colors"
            >
              <span>Praticar</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>

        {!stanzaCard && (
          <button
            type="button"
            disabled={analyzingStanza}
            onClick={onAnalyzeStanza}
            className="mt-4 w-full min-h-11 inline-flex items-center justify-center gap-2 px-4 py-3.5 rounded-xl bg-brand-royal hover:bg-brand-ocean disabled:opacity-60 text-white text-sm font-bold shadow-sm shadow-brand-royal/25 cursor-pointer transition-colors"
          >
            {analyzingStanza ? (
              <Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden="true" />
            ) : (
              <AudioLines className="h-4 w-4" aria-hidden="true" />
            )}
            <span>{analyzingStanza ? 'Analisando com Gemini…' : 'Analisar esta estrofe (+10 XP)'}</span>
          </button>
        )}
      </div>

      {stanzaCard && <AnalysisCards card={stanzaCard} />}
    </div>
  );
}
