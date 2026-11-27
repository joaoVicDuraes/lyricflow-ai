import {useState, type FormEvent} from 'react';
import {Check, Copy, ExternalLink, Headphones} from 'lucide-react';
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
    <section className="flex-1 min-h-0 flex items-center justify-center overflow-auto p-6">
      <div className="w-full max-w-lg bg-white border border-slate-200 rounded-2xl shadow-lg shadow-indigo-950/5 p-6 sm:p-10">
        <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-indigo-600">
          <Headphones className="h-3.5 w-3.5" />
          Aula de inglês com música
        </p>
        <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-900 mt-2 leading-tight">
          Aprenda inglês com a música que você escolher.
        </h1>
        <p className="text-slate-500 mt-3 text-base leading-relaxed">
          Conecte sua conta Spotify Premium para buscar uma faixa, ouvir a letra sincronizada, destrinchar cada estrofe
          com IA e praticar com desafios gamificados.
        </p>

        <form onSubmit={handleSubmit} className="mt-6 space-y-3">
          <div>
            <label htmlFor="clientId" className="block text-sm font-semibold text-slate-700 mb-1.5">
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
              className="w-full px-3.5 py-3 rounded-xl border border-slate-200 text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>
          <button
            type="submit"
            className="w-full py-3.5 px-5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-base cursor-pointer transition-colors"
          >
            Entrar com Spotify
          </button>
        </form>

        <details
          open={detailsOpen}
          onToggle={e => setDetailsOpen((e.currentTarget as HTMLDetailsElement).open)}
          className="mt-5 text-sm text-slate-600"
        >
          <summary className="cursor-pointer font-semibold text-indigo-600 w-fit">Como obter o Client ID</summary>
          <div className="mt-3 p-4 rounded-xl bg-indigo-50/70 border border-indigo-100 space-y-2">
            <p>
              No{' '}
              <a
                href="https://developer.spotify.com/dashboard"
                target="_blank"
                rel="noreferrer"
                className="font-semibold text-indigo-700 underline inline-flex items-center gap-1"
              >
                Spotify Developer Dashboard
                <ExternalLink className="h-3 w-3" />
              </a>
              , crie um app com <strong>Web API</strong> e <strong>Web Playback SDK</strong> e cadastre este Redirect
              URI:
            </p>
            <div className="flex items-center gap-2">
              <code className="flex-1 px-2.5 py-2 rounded-lg bg-white border border-slate-200 text-xs text-slate-800 break-all">
                {uri}
              </code>
              <button
                type="button"
                onClick={handleCopy}
                className="px-2.5 py-2 rounded-lg bg-white border border-slate-200 hover:border-indigo-400 text-slate-700 cursor-pointer"
                title="Copiar Redirect URI"
              >
                {copied ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
              </button>
            </div>
          </div>
        </details>

        {status && (
          <p role="status" className="mt-4 text-sm font-medium text-rose-600">
            {status}
          </p>
        )}
      </div>
    </section>
  );
}
