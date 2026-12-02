import {useState, type FormEvent} from 'react';
import {AlertCircle, AudioLines, Check, Copy, ExternalLink, Headphones, Map, Music2} from 'lucide-react';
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
    <section className="flex-1 min-h-0 flex items-start justify-center overflow-y-auto p-4 sm:p-8">
      <div className="w-full max-w-4xl my-auto grid grid-cols-1 md:grid-cols-2 rounded-3xl overflow-hidden bg-white border border-slate-200/90 shadow-xl shadow-brand-navy/10">
        {/* Lado visual / proposta de valor */}
        <div className="bg-gradient-to-br from-brand-navy via-brand-ocean to-brand-deep-teal text-white p-6 sm:p-10 flex flex-col justify-between gap-7">
          <div>
            <p className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-brand-navy/65 border border-white/20 text-xs font-bold uppercase tracking-widest text-brand-aqua">
              <Headphones className="h-3.5 w-3.5" aria-hidden="true" />
              Inglês falado real
            </p>
            <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight mt-4 leading-tight">
              Domine inglês no ritmo das suas músicas.
            </h1>
            <p className="text-white/90 mt-3 text-sm sm:text-base leading-relaxed">
              Ouça letras sincronizadas no Spotify, entenda reduções reais com o Raio-X do Gemini e avance em trilhas
              gamificadas.
            </p>
          </div>

          <div className="space-y-3">
            <div className="flex items-start gap-3">
              <span className="h-8 w-8 rounded-xl bg-brand-navy/60 border border-white/15 text-brand-aqua grid place-items-center flex-none">
                <Map className="h-4 w-4" aria-hidden="true" />
              </span>
              <div>
                <strong className="block text-sm font-bold">Trilha de Desafios</strong>
                <span className="text-xs text-white/90">Fases progressivas desbloqueáveis com estrelas e metas.</span>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <span className="h-8 w-8 rounded-xl bg-brand-navy/60 border border-white/15 text-brand-mint grid place-items-center flex-none">
                <AudioLines className="h-4 w-4" aria-hidden="true" />
              </span>
              <div>
                <strong className="block text-sm font-bold">Raio-X de Connected Speech</strong>
                <span className="text-xs text-white/90">Pistas fonéticas, registro e exemplos prontos para uso.</span>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <span className="h-8 w-8 rounded-xl bg-brand-navy/60 border border-white/15 text-brand-aqua grid place-items-center flex-none">
                <Music2 className="h-4 w-4" aria-hidden="true" />
              </span>
              <div>
                <strong className="block text-sm font-bold">Arena de Prática sem Spoiler</strong>
                <span className="text-xs text-white/90">Treine o ouvido completando versos com vidas e combos.</span>
              </div>
            </div>
          </div>
        </div>

        {/* Lado formulário Spotify PKCE */}
        <div className="p-6 sm:p-10 flex flex-col justify-center">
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
                name="clientId"
                value={clientId}
                onChange={e => {
                  setClientId(e.target.value);
                  if (status) setStatus('');
                }}
                autoComplete="off"
                spellCheck={false}
                maxLength={32}
                placeholder="32 caracteres"
                aria-invalid={Boolean(status)}
                aria-describedby={status ? 'clientId-error' : undefined}
                className="w-full min-h-11 px-3.5 py-3 rounded-xl border border-slate-200 bg-canvas/60 text-brand-navy placeholder:text-brand-slate focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-royal focus:bg-white transition-colors"
              />
            </div>
            <button
              type="submit"
              className="w-full min-h-11 py-3.5 px-5 rounded-xl bg-brand-royal hover:bg-brand-ocean text-white font-bold text-base shadow-md shadow-brand-royal/25 cursor-pointer transition-colors"
            >
              Entrar com Spotify
            </button>
          </form>

          {status && (
            <div
              id="clientId-error"
              role="alert"
              className="mt-4 flex items-start gap-2 px-3.5 py-3 rounded-xl bg-rose-50 border border-rose-200 text-sm font-semibold text-rose-800"
            >
              <AlertCircle className="h-4 w-4 text-rose-600 flex-none mt-0.5" aria-hidden="true" />
              <span>{status}</span>
            </div>
          )}

          <details
            open={detailsOpen}
            onToggle={e => setDetailsOpen((e.currentTarget as HTMLDetailsElement).open)}
            className="mt-5 text-sm text-brand-slate"
          >
            <summary className="cursor-pointer font-semibold text-brand-royal hover:text-brand-ocean w-fit min-h-11 inline-flex items-center rounded-lg">
              Como obter o Client ID
            </summary>
            <div className="mt-2 p-4 rounded-xl bg-canvas border border-slate-200 space-y-2.5">
              <p className="text-xs leading-relaxed text-brand-navy">
                No{' '}
                <a
                  href="https://developer.spotify.com/dashboard"
                  target="_blank"
                  rel="noreferrer"
                  className="font-semibold text-brand-royal hover:text-brand-ocean underline inline-flex items-center gap-1 py-1"
                >
                  Spotify Developer Dashboard
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                </a>
                , crie um app com <strong>Web API</strong> e <strong>Web Playback SDK</strong> e cadastre este Redirect
                URI:
              </p>
              <div className="flex items-center gap-2">
                <code className="flex-1 px-2.5 py-2.5 rounded-lg bg-white border border-slate-200 text-xs text-brand-navy break-all">
                  {uri}
                </code>
                <button
                  type="button"
                  onClick={handleCopy}
                  aria-label="Copiar Redirect URI"
                  title="Copiar Redirect URI"
                  className="min-h-11 min-w-11 inline-flex items-center justify-center rounded-lg bg-white border border-slate-200 hover:border-brand-royal text-brand-navy cursor-pointer transition-colors"
                >
                  {copied ? (
                    <Check className="h-4 w-4 text-brand-deep-teal" aria-hidden="true" />
                  ) : (
                    <Copy className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>
          </details>
        </div>
      </div>
    </section>
  );
}
