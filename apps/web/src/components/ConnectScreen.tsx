import {useState, type FormEvent} from 'react';
import {Check, Copy, ExternalLink, Headphones, Map, Music2, Sparkles} from 'lucide-react';
import {login, redirectUri, savedClientId, validClientId} from '../lib/spotify.js';

interface ConnectScreenProps {
  initialError: string;
}

export function ConnectScreen({initialError}: ConnectScreenProps) {
  const [clientId, setClientId] = useState(() => savedClientId());
  const [status, setStatus] = useState(initialError);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  const uri = redirectUri();

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const trimmed = clientId.trim();
    if (!validClientId(trimmed)) {
      setDetailsOpen(true);
      setStatus('Informe o Client ID de 32 caracteres.');
      return;
    }
    try {
      void login(trimmed);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Erro ao iniciar conexão.');
    }
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(uri);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <section className="flex-1 min-h-0 flex items-center justify-center overflow-auto p-4 sm:p-8">
      <div className="w-full max-w-4xl grid grid-cols-1 md:grid-cols-2 rounded-3xl overflow-hidden bg-white border border-slate-200/90 shadow-xl shadow-brand-navy/10">
        {/* Lado visual / proposta de valor */}
        <div className="bg-gradient-to-br from-brand-navy via-brand-ocean to-brand-deep-teal text-white p-8 sm:p-10 flex flex-col justify-between gap-8">
          <div>
            <p className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 border border-white/15 text-xs font-bold uppercase tracking-widest text-brand-aqua">
              <Headphones className="h-3.5 w-3.5" />
              Inglês falado real
            </p>
            <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight mt-4 leading-tight">
              Domine inglês no ritmo das suas músicas.
            </h1>
            <p className="text-white/80 mt-3 text-sm sm:text-base leading-relaxed">
              Ouça letras sincronizadas no Spotify, entenda reduções reais com o Raio-X do Gemini e avance em trilhas
              gamificadas.
            </p>
          </div>

          <div className="space-y-3">
            <div className="flex items-start gap-3">
              <span className="h-8 w-8 rounded-xl bg-brand-aqua/20 text-brand-aqua grid place-items-center flex-none">
                <Map className="h-4 w-4" />
              </span>
              <div>
                <strong className="block text-sm font-bold">Trilha de Desafios</strong>
                <span className="text-xs text-white/75">Fases progressivas desbloqueáveis com estrelas e metas.</span>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <span className="h-8 w-8 rounded-xl bg-brand-mint/20 text-brand-mint grid place-items-center flex-none">
                <Sparkles className="h-4 w-4" />
              </span>
              <div>
                <strong className="block text-sm font-bold">Raio-X de Connected Speech</strong>
                <span className="text-xs text-white/75">Pistas fonéticas, registro e exemplos prontos para uso.</span>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <span className="h-8 w-8 rounded-xl bg-brand-azure/25 text-brand-aqua grid place-items-center flex-none">
                <Music2 className="h-4 w-4" />
              </span>
              <div>
                <strong className="block text-sm font-bold">Arena de Prática sem Spoiler</strong>
                <span className="text-xs text-white/75">Treine o ouvido completando versos com vidas e combos.</span>
              </div>
            </div>
          </div>
        </div>

        {/* Lado formulário Spotify PKCE */}
        <div className="p-8 sm:p-10 flex flex-col justify-center">
          <h2 className="text-2xl font-extrabold text-brand-navy tracking-tight">Conectar ao Spotify</h2>
          <p className="text-sm text-brand-slate mt-1">
            Autenticação segura via PKCE (requer conta <strong>Spotify Premium</strong> para o player integrado).
          </p>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label htmlFor="clientId" className="block text-sm font-semibold text-brand-navy mb-1.5">
                Client ID do seu app Spotify
              </label>
              <input
                id="clientId"
                value={clientId}
                onChange={e => setClientId(e.target.value)}
                autoComplete="off"
                spellCheck={false}
                maxLength={32}
                placeholder="32 caracteres"
                className="w-full px-3.5 py-3 rounded-xl border border-slate-200 bg-canvas/60 text-brand-navy placeholder:text-brand-slate/60 focus:outline-none focus:ring-2 focus:ring-brand-royal focus:bg-white transition-colors"
              />
            </div>
            <button
              type="submit"
              className="w-full py-3.5 px-5 rounded-xl bg-brand-royal hover:bg-brand-ocean text-white font-bold text-base shadow-md shadow-brand-royal/25 cursor-pointer transition-colors"
            >
              Entrar com Spotify
            </button>
          </form>

          <details
            open={detailsOpen}
            onToggle={e => setDetailsOpen((e.currentTarget as HTMLDetailsElement).open)}
            className="mt-5 text-sm text-brand-slate"
          >
            <summary className="cursor-pointer font-semibold text-brand-royal hover:text-brand-ocean w-fit">
              Como obter o Client ID
            </summary>
            <div className="mt-3 p-4 rounded-xl bg-canvas border border-slate-200 space-y-2.5">
              <p className="text-xs leading-relaxed">
                No{' '}
                <a
                  href="https://developer.spotify.com/dashboard"
                  target="_blank"
                  rel="noreferrer"
                  className="font-semibold text-brand-royal underline inline-flex items-center gap-1"
                >
                  Spotify Developer Dashboard
                  <ExternalLink className="h-3 w-3" />
                </a>
                , crie um app com <strong>Web API</strong> e <strong>Web Playback SDK</strong> e cadastre este Redirect
                URI:
              </p>
              <div className="flex items-center gap-2">
                <code className="flex-1 px-2.5 py-2 rounded-lg bg-white border border-slate-200 text-xs text-brand-navy break-all">
                  {uri}
                </code>
                <button
                  type="button"
                  onClick={handleCopy}
                  className="px-2.5 py-2 rounded-lg bg-white border border-slate-200 hover:border-brand-royal text-brand-navy cursor-pointer"
                  title="Copiar Redirect URI"
                >
                  {copied ? <Check className="h-4 w-4 text-brand-mint" /> : <Copy className="h-4 w-4" />}
                </button>
              </div>
            </div>
          </details>

          {status && (
            <p role="status" className="mt-4 text-sm font-semibold text-rose-600">
              {status}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
