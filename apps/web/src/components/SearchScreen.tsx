import {useState, type FormEvent} from 'react';
import {Loader2, Search, Trophy} from 'lucide-react';
import type {Track, UserProfile} from '@lyricflow/shared';
import {searchTracks} from '../lib/spotify.js';
import {safeImageUrl} from '../lib/api.js';

interface SearchScreenProps {
  profile: UserProfile;
  onSelectTrack: (track: Track) => void;
}

export function SearchScreen({profile, onSelectTrack}: SearchScreenProps) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Track[]>([]);
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState('');

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) return;
    setLoading(true);
    setStatus('Buscando…');
    setResults([]);
    try {
      const items = await searchTracks(trimmed);
      setResults(items);
      setStatus(items.length ? '' : 'Nada encontrado. Tente outros termos.');
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Erro na busca.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="flex-1 min-h-0 overflow-auto">
      <div className="w-full max-w-3xl mx-auto px-4 sm:px-6 py-8 sm:py-14">
        <p className="text-xs font-bold uppercase tracking-widest text-indigo-600">Passo 1 de 2</p>
        <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-900 mt-1">
          Qual música você quer estudar?
        </h1>

        <form onSubmit={handleSubmit} role="search" className="mt-5 flex gap-2.5">
          <div className="relative flex-1 min-w-0">
            <Search className="h-5 w-5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={e => setQuery(e.target.value)}
              autoFocus
              autoComplete="off"
              placeholder="Busque por música ou artista…"
              aria-label="Buscar música"
              className="w-full pl-11 pr-4 py-3.5 rounded-xl bg-white border border-slate-200 text-slate-900 text-base focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="px-5 py-3.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white font-semibold cursor-pointer inline-flex items-center gap-2 transition-colors"
          >
            {loading && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>Buscar</span>
          </button>
        </form>

        {status && (
          <p role="status" className="mt-3 text-sm text-slate-500">
            {status}
          </p>
        )}

        <ul className="mt-5 space-y-2">
          {results.map(item => {
            const cover = safeImageUrl(item.cover);
            const saved = profile.tracks[item.id];
            return (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => onSelectTrack(item)}
                  className="w-full flex items-center gap-3.5 p-2.5 rounded-xl bg-white border border-slate-200 hover:border-indigo-500 hover:bg-indigo-50/40 text-left cursor-pointer transition-colors"
                >
                  {cover ? (
                    <img src={cover} alt="" className="h-13 w-13 rounded-lg object-cover bg-slate-200 flex-none" />
                  ) : (
                    <div className="h-13 w-13 rounded-lg bg-slate-200 flex-none" />
                  )}
                  <div className="min-w-0 flex-1">
                    <strong lang="en" className="block text-base font-bold text-slate-900 truncate">
                      {item.title}
                    </strong>
                    <span className="block text-sm text-slate-500 truncate">
                      {item.artist}
                      {item.album ? ` · ${item.album}` : ''}
                    </span>
                  </div>
                  {saved?.rank && (
                    <span className="flex-none inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-indigo-50 border border-indigo-200 text-indigo-700 text-xs font-bold">
                      <Trophy className="h-3.5 w-3.5" />
                      Rank {saved.rank} · {saved.accuracy}%
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
