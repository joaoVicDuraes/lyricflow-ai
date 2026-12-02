import {useMemo, useState, type FormEvent} from 'react';
import {
  AlertCircle,
  AudioLines,
  CheckCircle2,
  Compass,
  Crown,
  Flame,
  Loader2,
  Lock,
  Music2,
  Play,
  Search,
  Star,
  Trophy
} from 'lucide-react';
import {
  isStageUnlocked,
  levelFromXp,
  type Track,
  type TrailStage,
  type UserProfile
} from '@lyricflow/shared';
import {TRAILS} from '../data/trails.js';
import {searchTracks} from '../lib/spotify.js';
import {safeImageUrl} from '../lib/api.js';

interface HubScreenProps {
  profile: UserProfile;
  onSelectTrack: (track: Track, stage?: TrailStage) => void;
}

const QUICK_SEARCHES = ['Bruno Mars', 'Adele', 'The Weeknd', 'Coldplay', 'J. Cole', 'Dua Lipa'];

export function HubScreen({profile, onSelectTrack}: HubScreenProps) {
  const [mode, setMode] = useState<'trail' | 'free'>('trail');
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Track[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchStatus, setSearchStatus] = useState('');
  const [searchError, setSearchError] = useState('');
  const [loadingStageId, setLoadingStageId] = useState<string | null>(null);
  const [trailError, setTrailError] = useState('');

  const levelInfo = levelFromXp(profile.xp);
  const primaryTrail = TRAILS[0];
  const proTrail = TRAILS[1];

  const completedCount = useMemo(
    () =>
      primaryTrail.stages.filter(stage => {
        const p = profile.trailProgress[stage.id];
        return Boolean(p && p.accuracy >= stage.minAccuracy);
      }).length,
    [primaryTrail.stages, profile.trailProgress]
  );

  const totalStars = useMemo(
    () =>
      primaryTrail.stages.reduce((sum, stage) => sum + (profile.trailProgress[stage.id]?.stars || 0), 0),
    [primaryTrail.stages, profile.trailProgress]
  );

  const recentTracks = useMemo(() => {
    return Object.entries(profile.tracks)
      .filter(([, score]) => Boolean(score.title && score.artist && score.uri))
      .map(([id, score]) => ({id, score}))
      .slice(-6)
      .reverse();
  }, [profile.tracks]);

  const runSearch = async (term: string) => {
    const trimmed = term.trim();
    if (!trimmed) return;
    setQuery(trimmed);
    setSearching(true);
    setSearchError('');
    setSearchStatus('Buscando no Spotify…');
    setResults([]);
    try {
      const items = await searchTracks(trimmed);
      setResults(items);
      setSearchStatus(items.length ? '' : 'Nada encontrado. Tente outros termos.');
    } catch (error) {
      setSearchStatus('');
      setSearchError(error instanceof Error ? error.message : 'Erro na busca.');
    } finally {
      setSearching(false);
    }
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    void runSearch(query);
  };

  const handleStartStage = async (stage: TrailStage) => {
    setLoadingStageId(stage.id);
    setTrailError('');
    try {
      const items = await searchTracks(stage.searchQuery);
      const match = items[0];
      if (!match) {
        setTrailError(`Não encontramos "${stage.title}" no Spotify no momento.`);
        return;
      }
      onSelectTrack(match, stage);
    } catch (error) {
      setTrailError(error instanceof Error ? error.message : 'Erro ao abrir a fase.');
    } finally {
      setLoadingStageId(null);
    }
  };

  return (
    <section className="flex-1 min-h-0 overflow-auto">
      {/* Hero Banner */}
      <div className="bg-gradient-to-r from-brand-navy via-brand-ocean to-brand-deep-teal text-white">
        <div className="max-w-5xl mx-auto px-4 sm:px-8 py-6 sm:py-9">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-5">
            <div className="min-w-0">
              <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-brand-aqua">
                <AudioLines className="h-3.5 w-3.5" aria-hidden="true" />
                Seu painel de estudos
              </p>
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight mt-1">
                Escolha como treinar seu inglês hoje
              </h1>
              <p className="text-sm text-white/90 mt-1 max-w-xl">
                Avance pelas fases desbloqueáveis da Trilha de Desafios ou explore livremente qualquer música do Spotify.
              </p>
            </div>

            <div className="grid grid-cols-3 gap-2 sm:gap-3 md:flex-none min-w-0">
              <div className="px-2.5 sm:px-3.5 py-2.5 rounded-2xl bg-brand-navy/65 border border-white/20 min-w-0">
                <span className="text-xs uppercase tracking-wide text-white/90 font-semibold block truncate">Nível</span>
                <strong className="text-base sm:text-lg font-extrabold text-brand-aqua tabular-nums whitespace-nowrap block">
                  Nv. {levelInfo.level}
                </strong>
              </div>
              <div className="px-2.5 sm:px-3.5 py-2.5 rounded-2xl bg-brand-navy/65 border border-white/20 min-w-0">
                <span className="text-xs uppercase tracking-wide text-white/90 font-semibold block truncate">
                  Ofensiva
                </span>
                <strong className="text-base sm:text-lg font-extrabold text-amber-300 inline-flex items-center gap-1 tabular-nums whitespace-nowrap">
                  <Flame className="h-4 w-4 flex-none" aria-hidden="true" />
                  {profile.streak}d
                </strong>
              </div>
              <div className="px-2.5 sm:px-3.5 py-2.5 rounded-2xl bg-brand-navy/65 border border-white/20 min-w-0">
                <span className="text-xs uppercase tracking-wide text-white/90 font-semibold block truncate">
                  Trilha
                </span>
                <strong className="text-base sm:text-lg font-extrabold text-brand-mint tabular-nums whitespace-nowrap block">
                  {completedCount}/{primaryTrail.stages.length}
                </strong>
              </div>
            </div>
          </div>

          {/* Seletor dos 2 modos */}
          <div
            role="tablist"
            aria-label="Modo de estudo no Hub"
            className="mt-6 inline-grid grid-cols-2 p-1 rounded-2xl bg-brand-navy/65 border border-white/20"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'trail'}
              onClick={() => setMode('trail')}
              className={`min-h-11 inline-flex items-center justify-center gap-2 px-4 sm:px-6 py-2.5 rounded-xl text-sm font-bold cursor-pointer transition-all ${
                mode === 'trail'
                  ? 'bg-white text-brand-navy shadow-sm'
                  : 'text-white/90 hover:text-white'
              }`}
            >
              <Compass
                className={`h-4 w-4 ${mode === 'trail' ? 'text-brand-royal' : 'text-brand-aqua'}`}
                aria-hidden="true"
              />
              <span>Trilha de Desafios</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'free'}
              onClick={() => setMode('free')}
              className={`min-h-11 inline-flex items-center justify-center gap-2 px-4 sm:px-6 py-2.5 rounded-xl text-sm font-bold cursor-pointer transition-all ${
                mode === 'free'
                  ? 'bg-white text-brand-navy shadow-sm'
                  : 'text-white/90 hover:text-white'
              }`}
            >
              <Music2
                className={`h-4 w-4 ${mode === 'free' ? 'text-brand-deep-teal' : 'text-brand-aqua'}`}
                aria-hidden="true"
              />
              <span>Estudo Livre</span>
            </button>
          </div>
        </div>
      </div>

      {/* Conteúdo do modo ativo */}
      <div className="max-w-5xl mx-auto px-4 sm:px-8 py-6 sm:py-8">
        {mode === 'trail' ? (
          <div className="space-y-6">
            {/* Cabeçalho da Trilha 1 */}
            <div className="bg-white border border-slate-200/90 rounded-2xl p-5 sm:p-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold bg-brand-mint/20 text-brand-navy border border-brand-mint/50">
                  {primaryTrail.badge}
                </span>
                <h2 className="text-xl font-extrabold text-brand-navy mt-2">{primaryTrail.name}</h2>
                <p className="text-sm text-brand-slate mt-0.5">{primaryTrail.subtitle}</p>
              </div>
              <div className="flex-none flex sm:flex-col items-center sm:items-end gap-2">
                <div className="inline-flex items-center gap-1.5 text-sm font-extrabold text-brand-navy tabular-nums">
                  <Star className="h-4 w-4 text-amber-500 fill-amber-400" aria-hidden="true" />
                  <span>
                    {totalStars} / {primaryTrail.stages.length * 3} estrelas
                  </span>
                </div>
                <div className="w-36 h-2 rounded-full bg-slate-200 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-brand-royal via-brand-aqua to-brand-mint motion-safe:transition-all motion-safe:duration-300"
                    style={{width: `${Math.round((completedCount / primaryTrail.stages.length) * 100)}%`}}
                  />
                </div>
              </div>
            </div>

            {trailError && (
              <div
                role="alert"
                className="flex items-start gap-2.5 px-4 py-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-sm font-semibold"
              >
                <AlertCircle className="h-4 w-4 text-rose-600 flex-none mt-0.5" aria-hidden="true" />
                <span>{trailError}</span>
              </div>
            )}

            {/* Mapa visual das fases */}
            <div className="relative space-y-3">
              {primaryTrail.stages.map((stage, idx) => {
                const unlocked = isStageUnlocked(primaryTrail.stages, idx, profile.trailProgress);
                const prog = profile.trailProgress[stage.id];
                const passed = Boolean(prog && prog.accuracy >= stage.minAccuracy);
                const isNext = unlocked && !passed;
                const loading = loadingStageId === stage.id;

                return (
                  <div
                    key={stage.id}
                    className={`relative rounded-2xl border p-4 sm:p-5 transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                      passed
                        ? 'bg-white border-brand-mint/70 shadow-xs'
                        : isNext
                          ? 'bg-white border-brand-royal ring-2 ring-brand-royal/15 shadow-md shadow-brand-royal/10'
                          : 'bg-slate-100/80 border-slate-200 opacity-85'
                    }`}
                  >
                    <div className="flex items-start sm:items-center gap-4 min-w-0">
                      <div
                        className={`h-12 w-12 rounded-2xl flex-none grid place-items-center font-extrabold text-base tabular-nums ${
                          passed
                            ? 'bg-brand-mint text-brand-navy'
                            : isNext
                              ? 'bg-gradient-to-br from-brand-royal to-brand-azure text-white shadow-sm'
                              : 'bg-slate-200 text-brand-slate'
                        }`}
                      >
                        {passed ? (
                          <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
                        ) : unlocked ? (
                          stage.order
                        ) : (
                          <Lock className="h-5 w-5" aria-hidden="true" />
                        )}
                      </div>

                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-canvas text-brand-ocean border border-slate-200">
                            Fase {stage.order} · {stage.levelLabel}
                          </span>
                          {passed && prog && (
                            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-brand-deep-teal tabular-nums">
                              <span
                                className="inline-flex items-center gap-0.5"
                                aria-label={`${prog.stars} de 3 estrelas`}
                              >
                                {[1, 2, 3].map(n => (
                                  <Star
                                    key={n}
                                    aria-hidden="true"
                                    className={`h-3.5 w-3.5 ${
                                      n <= prog.stars
                                        ? 'text-amber-500 fill-amber-400'
                                        : 'text-slate-300 fill-slate-200'
                                    }`}
                                  />
                                ))}
                              </span>
                              <span>
                                · Rank {prog.rank} ({prog.accuracy}%)
                              </span>
                            </span>
                          )}
                        </div>
                        <h3 lang="en" className="text-lg font-extrabold text-brand-navy mt-1 truncate">
                          {stage.title} <span className="font-semibold text-brand-slate">— {stage.artist}</span>
                        </h3>
                        <p className="text-xs sm:text-sm text-brand-slate mt-0.5">{stage.focus}</p>
                      </div>
                    </div>

                    <div className="flex-none flex items-center gap-2">
                      {unlocked ? (
                        <button
                          type="button"
                          disabled={loading || loadingStageId !== null}
                          onClick={() => void handleStartStage(stage)}
                          className={`w-full sm:w-auto min-h-11 inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl font-bold text-sm cursor-pointer transition-colors disabled:opacity-60 ${
                            isNext
                              ? 'bg-brand-royal hover:bg-brand-ocean text-white shadow-sm shadow-brand-royal/25'
                              : 'bg-canvas hover:bg-brand-mint/20 text-brand-navy border border-slate-200'
                          }`}
                        >
                          {loading ? (
                            <Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden="true" />
                          ) : (
                            <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                          )}
                          <span>{loading ? 'Carregando…' : passed ? 'Rejogar fase' : 'Iniciar fase'}</span>
                        </button>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-200/80 text-brand-navy text-xs font-semibold tabular-nums">
                          <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                          Conclua a fase {stage.order - 1} ({stage.minAccuracy}%+)
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Preview Trilha 2 (SaaS Pro) */}
            {proTrail && (
              <div className="rounded-2xl border border-dashed border-brand-deep-teal/40 bg-gradient-to-r from-brand-navy/5 via-brand-aqua/5 to-brand-mint/10 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-brand-navy text-brand-aqua">
                    <Crown className="h-3.5 w-3.5" aria-hidden="true" />
                    {proTrail.badge}
                  </span>
                  <h3 className="text-lg font-extrabold text-brand-navy mt-2">{proTrail.name}</h3>
                  <p className="text-sm text-brand-slate mt-0.5">{proTrail.subtitle}</p>
                </div>
                <span className="flex-none px-4 py-2 rounded-xl bg-white border border-slate-200 text-brand-slate text-xs font-bold">
                  Disponível na Fase 4 (Pro)
                </span>
              </div>
            )}
          </div>
        ) : (
          /* Modo Estudo Livre */
          <div className="space-y-6">
            <div className="bg-white border border-slate-200/90 rounded-2xl p-5 sm:p-6 shadow-xs">
              <h2 className="text-lg font-extrabold text-brand-navy">Buscar qualquer música no Spotify</h2>
              <p className="text-sm text-brand-slate mt-0.5">
                Estude no seu ritmo com Raio-X do Gemini e Arena de Prática sem travas de progressão.
              </p>

              <form onSubmit={handleSubmit} role="search" className="mt-4 flex flex-col sm:flex-row gap-2.5">
                <div className="relative flex-1 min-w-0">
                  <Search
                    className="h-5 w-5 text-brand-slate absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    id="trackSearch"
                    name="trackSearch"
                    type="search"
                    value={query}
                    onChange={e => setQuery(e.target.value)}
                    autoFocus
                    autoComplete="off"
                    placeholder="Busque por música ou artista…"
                    aria-label="Buscar música"
                    className="w-full min-h-11 pl-11 pr-4 py-3 rounded-xl bg-canvas border border-slate-200 text-brand-navy placeholder:text-brand-slate text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-royal focus:bg-white transition-colors"
                  />
                </div>
                <button
                  type="submit"
                  disabled={searching}
                  className="min-h-11 px-6 py-3 rounded-xl bg-brand-royal hover:bg-brand-ocean disabled:opacity-60 text-white font-bold cursor-pointer inline-flex items-center justify-center gap-2 transition-colors"
                >
                  {searching && <Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden="true" />}
                  <span>{searching ? 'Buscando…' : 'Buscar'}</span>
                </button>
              </form>

              <div className="mt-3.5 flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold text-brand-slate">Sugestões rápidas:</span>
                {QUICK_SEARCHES.map(term => (
                  <button
                    key={term}
                    type="button"
                    onClick={() => void runSearch(term)}
                    className="min-h-11 px-3.5 py-1.5 rounded-full bg-canvas hover:bg-brand-azure/15 border border-slate-200 hover:border-brand-azure text-xs font-semibold text-brand-navy cursor-pointer transition-colors"
                  >
                    {term}
                  </button>
                ))}
              </div>

              {searchError && (
                <div
                  role="alert"
                  className="mt-3 flex items-start gap-2 px-3.5 py-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-sm font-semibold"
                >
                  <AlertCircle className="h-4 w-4 text-rose-600 flex-none mt-0.5" aria-hidden="true" />
                  <span>{searchError}</span>
                </div>
              )}

              {searchStatus && !searchError && (
                <p role="status" className="mt-3 text-sm text-brand-slate">
                  {searchStatus}
                </p>
              )}
            </div>

            {results.length > 0 && (
              <ul className="space-y-2">
                {results.map(item => {
                  const cover = safeImageUrl(item.cover);
                  const saved = profile.tracks[item.id];
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => onSelectTrack(item)}
                        className="w-full min-h-11 flex items-center gap-3.5 p-3 rounded-2xl bg-white border border-slate-200 hover:border-brand-royal hover:shadow-sm text-left cursor-pointer transition-all"
                      >
                        {cover ? (
                          <img src={cover} alt="" className="h-13 w-13 rounded-xl object-cover bg-slate-200 flex-none" />
                        ) : (
                          <div className="h-13 w-13 rounded-xl bg-slate-200 flex-none" />
                        )}
                        <div className="min-w-0 flex-1">
                          <strong lang="en" className="block text-base font-bold text-brand-navy truncate">
                            {item.title}
                          </strong>
                          <span className="block text-sm text-brand-slate truncate">
                            {item.artist}
                            {item.album ? ` · ${item.album}` : ''}
                          </span>
                        </div>
                        {saved?.rank && (
                          <span className="flex-none inline-flex items-center gap-1 px-3 py-1 rounded-full bg-brand-mint/20 border border-brand-mint/50 text-brand-navy text-xs font-bold tabular-nums">
                            <Trophy className="h-3.5 w-3.5" aria-hidden="true" />
                            Rank {saved.rank} · {saved.accuracy}%
                          </span>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}

            {results.length === 0 && recentTracks.length > 0 && (
              <div className="space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-widest text-brand-slate">Estudadas recentemente</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {recentTracks.map(({id, score}) => {
                    const cover = safeImageUrl(score.cover);
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() =>
                          onSelectTrack({
                            id,
                            uri: score.uri || `spotify:track:${id}`,
                            title: score.title || 'Música estudada',
                            artist: score.artist || '',
                            album: score.album || '',
                            duration: score.duration || 0,
                            cover: score.cover || ''
                          })
                        }
                        className="min-h-11 flex items-center gap-3 p-3 rounded-2xl bg-white border border-slate-200 hover:border-brand-royal text-left cursor-pointer transition-all"
                      >
                        {cover ? (
                          <img src={cover} alt="" className="h-12 w-12 rounded-xl object-cover bg-slate-200 flex-none" />
                        ) : (
                          <div className="h-12 w-12 rounded-xl bg-slate-200 flex-none" />
                        )}
                        <div className="min-w-0 flex-1">
                          <strong lang="en" className="block text-sm font-bold text-brand-navy truncate">
                            {score.title}
                          </strong>
                          <span className="block text-xs text-brand-slate truncate">{score.artist}</span>
                          <span className="inline-block mt-1 text-xs font-bold text-brand-deep-teal tabular-nums">
                            Rank {score.rank} · {score.accuracy}%
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
