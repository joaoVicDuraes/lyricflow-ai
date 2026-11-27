import type {Track} from '@lyricflow/shared';

const authKey = 'lyricflow.spotify.auth';
const pendingKey = 'lyricflow.spotify.login';
const clientKey = 'lyricflow.spotify.client';

interface SpotifySession {
  clientId: string;
  access: string;
  refresh: string;
  expires: number;
}

interface PendingLogin {
  clientId: string;
  verifier: string;
  state: string;
}

interface TokenResponse {
  access_token: string;
  refresh_token?: string;
  expires_in: number;
}

interface SpotifyPlayerState {
  paused: boolean;
  position: number;
  duration: number;
  track_window?: {
    current_track?: {
      uri?: string;
    };
  };
}

interface SpotifySdkPlayer {
  addListener(event: string, cb: (payload: Record<string, unknown>) => void): void;
  removeListener?(event: string, cb?: (payload: Record<string, unknown>) => void): void;
  connect(): Promise<boolean>;
  disconnect(): void;
  activateElement(): Promise<void>;
  pause(): Promise<void>;
  resume(): Promise<void>;
  seek(ms: number): Promise<void>;
}

declare global {
  interface Window {
    Spotify?: {
      Player: new (options: {
        name: string;
        volume: number;
        getOAuthToken: (cb: (token: string) => void) => void;
      }) => SpotifySdkPlayer;
    };
    onSpotifyWebPlaybackSDKReady?: () => void;
  }
}

export interface PlayerCallbacks {
  onPosition?: (seconds: number, playing: boolean, positionMs: number, durationMs: number) => void;
  onStatus?: (text: string) => void;
  onReady?: (ready: boolean) => void;
  onPlaying?: (playing: boolean) => void;
  timeoutMs?: number;
}

export interface SpotifyController {
  readonly ready: boolean;
  toggle(track: Track): Promise<void>;
  pause(): Promise<void>;
  seek(track: Track, seconds: number): Promise<void>;
  destroy(): void;
  disconnect(): void;
}

const redirect = () => location.origin + '/';
const read = <T>(key: string): T | null => JSON.parse(sessionStorage.getItem(key) || 'null') as T | null;
const save = (key: string, value: unknown) => sessionStorage.setItem(key, JSON.stringify(value));
const encode = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=+$/, '');
const random = () => encode(crypto.getRandomValues(new Uint8Array(48)));

export async function beginLogin(clientId: string): Promise<void> {
  if (!/^[a-f\d]{32}$/i.test(clientId)) throw new Error('Confira o Client ID de 32 caracteres no Dashboard.');
  const verifier = random();
  const state = random();
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  const params = new URLSearchParams({
    client_id: clientId,
    response_type: 'code',
    redirect_uri: redirect(),
    state,
    code_challenge_method: 'S256',
    code_challenge: encode(new Uint8Array(digest)),
    scope: 'streaming user-read-email user-read-private user-modify-playback-state'
  });
  localStorage.setItem(clientKey, clientId);
  save(pendingKey, {clientId, verifier, state} satisfies PendingLogin);
  location.assign('https://accounts.spotify.com/authorize?' + params);
}

async function exchange(fields: Record<string, string>): Promise<TokenResponse> {
  const response = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    body: new URLSearchParams(fields)
  });
  if (!response.ok) throw new Error(`Falha na autorização (${response.status}). Entre novamente no Spotify.`);
  return (await response.json()) as TokenResponse;
}

function storeSession(clientId: string, data: TokenResponse, previousRefresh?: string): string {
  const session: SpotifySession = {
    clientId,
    access: data.access_token,
    refresh: data.refresh_token || previousRefresh || '',
    expires: Date.now() + data.expires_in * 1000
  };
  save(authKey, session);
  return session.access;
}

let finishingPromise: Promise<void> | undefined;

export function finishLogin(): Promise<void> {
  if (finishingPromise) return finishingPromise;
  const query = new URLSearchParams(location.search);
  if (!query.has('code') && !query.has('error')) return Promise.resolve();
  const pending = read<PendingLogin>(pendingKey);
  sessionStorage.removeItem(pendingKey);
  history.replaceState(null, '', location.pathname);

  const run = (async () => {
    if (!pending || query.get('state') !== pending.state) {
      throw new Error('Retorno de login inválido. Inicie uma nova conexão.');
    }
    if (query.has('error')) throw new Error('A autorização foi cancelada. Você pode tentar novamente.');
    const data = await exchange({
      grant_type: 'authorization_code',
      code: query.get('code') || '',
      client_id: pending.clientId,
      code_verifier: pending.verifier,
      redirect_uri: redirect()
    });
    storeSession(pending.clientId, data);
  })();

  finishingPromise = run.finally(() => {
    finishingPromise = undefined;
  });
  return finishingPromise;
}

let refreshing: Promise<string> | undefined;
export async function accessToken(): Promise<string> {
  const session = read<SpotifySession>(authKey);
  if (!session) throw new Error('Entre com sua conta Premium para conectar o player.');
  if (session.expires > Date.now() + 60000) return session.access;
  refreshing ??= exchange({
    grant_type: 'refresh_token',
    client_id: session.clientId,
    refresh_token: session.refresh
  })
    .then(data => {
      if (read<SpotifySession>(authKey)?.refresh !== session.refresh) throw new Error('Sessão encerrada.');
      return storeSession(session.clientId, data, session.refresh);
    })
    .finally(() => {
      refreshing = undefined;
    });
  return refreshing;
}

export async function searchTracks(query: string): Promise<Track[]> {
  const token = await accessToken();
  const params = new URLSearchParams({q: query, type: 'track', limit: '8', market: 'from_token'});
  const result = await fetch('https://api.spotify.com/v1/search?' + params, {
    headers: {Authorization: 'Bearer ' + token}
  });
  if (!result.ok) {
    throw new Error(
      `Busca indisponível (${result.status}). ${result.status === 401 ? 'Entre novamente no Spotify.' : 'Tente novamente.'}`
    );
  }
  const payload = (await result.json()) as {
    tracks?: {
      items?: Array<{
        uri: string;
        id: string;
        name: string;
        artists: Array<{name: string}>;
        album?: {name?: string; images?: Array<{url: string}>};
        duration_ms?: number;
      }>;
    };
  };
  const items = payload.tracks?.items || [];
  return items.map(item => ({
    uri: item.uri,
    id: item.id,
    title: item.name,
    artist: item.artists.map(a => a.name).join(', '),
    album: item.album?.name || '',
    duration: Math.round((item.duration_ms || 0) / 1000),
    cover: item.album?.images?.at(-1)?.url || item.album?.images?.[0]?.url || ''
  }));
}

export async function startTrack(device: string, uri: string, positionMs = 0): Promise<void> {
  const token = await accessToken();
  const put = async (path: string, payload: Record<string, unknown>) => {
    const result = await fetch('https://api.spotify.com/v1/me/player' + path, {
      method: 'PUT',
      headers: {Authorization: 'Bearer ' + token, 'Content-Type': 'application/json'},
      body: JSON.stringify(payload)
    });
    if (!result.ok) {
      const reasons: Record<number, string> = {
        401: 'entre novamente.',
        403: 'confira sua conta Premium e o acesso ao app no Dashboard.',
        404: 'dispositivo indisponível. Reconecte o player.',
        429: 'aguarde antes de tentar novamente.'
      };
      throw new Error(`Spotify (${result.status}): ${reasons[result.status] || 'falha ao iniciar a reprodução.'}`);
    }
  };
  await put('', {device_ids: [device], play: false});
  const playBody = positionMs > 0 ? {uris: [uri], position_ms: Math.round(positionMs)} : {uris: [uri]};
  await put('/play?device_id=' + encodeURIComponent(device), playBody);
}

export function redirectUri(): string {
  return redirect();
}
export function savedClientId(): string {
  return localStorage.getItem(clientKey) || '';
}
export function isConnected(): boolean {
  return Boolean(read<SpotifySession>(authKey));
}
export function validClientId(value: string): boolean {
  return /^[a-f\d]{32}$/i.test(String(value).trim());
}

export function login(clientId: string): Promise<void> {
  if (!validClientId(clientId)) throw new Error('Confira o Client ID de 32 caracteres no Dashboard.');
  return beginLogin(clientId.trim());
}

export function logout(): void {
  finishingPromise = undefined;
  refreshing = undefined;
  sessionStorage.removeItem(authKey);
  sessionStorage.removeItem(pendingKey);
  location.replace(redirect());
}

const DEFAULT_PLAYER_TIMEOUT_MS = 15_000;

export async function createPlayer(callbacks: PlayerCallbacks = {}): Promise<SpotifyController> {
  const {
    onPosition = () => {},
    onStatus = () => {},
    onReady = () => {},
    onPlaying = () => {},
    timeoutMs = DEFAULT_PLAYER_TIMEOUT_MS
  } = callbacks;

  let sdk: SpotifySdkPlayer | undefined;
  let device: string | null = null;
  let state: SpotifyPlayerState | null = null;
  let updatedAt = 0;
  let currentUri: string | null = null;
  let destroyed = false;
  let ticker: ReturnType<typeof setInterval> | undefined;
  let initTimeout: ReturnType<typeof setTimeout> | undefined;
  let scriptEl: HTMLScriptElement | undefined;
  let sdkReadyHook: (() => void) | undefined;
  const registeredListeners: Array<[string, (payload: Record<string, unknown>) => void]> = [];

  const matches = () =>
    Boolean(state?.track_window?.current_track?.uri && state.track_window.current_track.uri === currentUri);

  const clearSdkReadyHook = () => {
    if (sdkReadyHook && typeof window !== 'undefined' && window.onSpotifyWebPlaybackSDKReady === sdkReadyHook) {
      try {
        delete window.onSpotifyWebPlaybackSDKReady;
      } catch {
        window.onSpotifyWebPlaybackSDKReady = undefined;
      }
    }
    sdkReadyHook = undefined;
  };

  const cleanup = () => {
    if (destroyed) return;
    destroyed = true;
    if (initTimeout !== undefined) {
      clearTimeout(initTimeout);
      initTimeout = undefined;
    }
    if (ticker !== undefined) {
      clearInterval(ticker);
      ticker = undefined;
    }
    clearSdkReadyHook();
    if (scriptEl) {
      scriptEl.onerror = null;
      scriptEl = undefined;
    }
    if (sdk) {
      for (const [event, handler] of registeredListeners) {
        try {
          sdk.removeListener?.(event, handler);
        } catch {
          // ignore listener removal errors during teardown
        }
      }
      registeredListeners.length = 0;
      try {
        sdk.disconnect();
      } catch {
        // ignore disconnect errors during teardown
      }
      sdk = undefined;
    }
    device = null;
    state = null;
    currentUri = null;
  };

  function updateProgress() {
    if (destroyed) return;
    const current = matches() ? state : null;
    const duration = current?.duration || 0;
    const position = current
      ? Math.min(duration, current.position + (current.paused ? 0 : performance.now() - updatedAt))
      : 0;
    onPosition(current && position < duration ? position / 1000 : -1, Boolean(current && !current.paused), position, duration);
  }

  const listen = (event: string, cb: (payload: Record<string, unknown>) => void) => {
    if (!sdk) return;
    const guarded = (payload: Record<string, unknown>) => {
      if (destroyed) return;
      cb(payload);
    };
    registeredListeners.push([event, guarded]);
    sdk.addListener(event, guarded);
  };

  await new Promise<void>((resolve, reject) => {
    let settled = false;
    const succeed = () => {
      if (settled) return;
      settled = true;
      if (initTimeout !== undefined) {
        clearTimeout(initTimeout);
        initTimeout = undefined;
      }
      resolve();
    };
    const fail = (err: Error) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(err);
    };

    if (timeoutMs > 0) {
      initTimeout = setTimeout(() => {
        const text = 'Tempo esgotado ao conectar o player do Spotify. Recarregue a página para tentar novamente.';
        if (!destroyed) onStatus(text);
        fail(new Error(text));
      }, timeoutMs);
    }

    const initSdk = () => {
      clearSdkReadyHook();
      if (destroyed) return;
      const PlayerCtor = window.Spotify?.Player;
      if (!PlayerCtor) {
        fail(new Error('SDK do Spotify indisponível.'));
        return;
      }
      sdk = new PlayerCtor({
        name: 'LyricFlow AI',
        volume: 0.65,
        getOAuthToken: cb => {
          if (destroyed) return;
          accessToken()
            .then(token => {
              if (!destroyed) cb(token);
            })
            .catch((err: Error) => {
              if (!destroyed) onStatus(err.message);
            });
        }
      });
      listen('ready', payload => {
        device = String(payload.device_id || '');
        if (initTimeout !== undefined) {
          clearTimeout(initTimeout);
          initTimeout = undefined;
        }
        if (ticker === undefined) {
          ticker = setInterval(updateProgress, 150);
        }
        onReady(true);
        onStatus('');
        succeed();
      });
      listen('not_ready', () => {
        device = null;
        state = null;
        onReady(false);
        onPlaying(false);
        onStatus('Dispositivo desconectado. Recarregue a página para reconectar.');
      });
      listen('player_state_changed', value => {
        state = value as unknown as SpotifyPlayerState;
        updatedAt = performance.now();
        onPlaying(matches() && !state.paused);
        updateProgress();
      });
      for (const event of ['initialization_error', 'account_error', 'authentication_error']) {
        listen(event, payload => {
          const text = 'Spotify: ' + String(payload.message || 'erro de autenticação');
          onStatus(text);
          fail(new Error(text));
        });
      }
      listen('playback_error', payload => onStatus('Spotify: ' + String(payload.message || 'erro de reprodução')));
      listen('autoplay_failed', () => onStatus('Clique em tocar para liberar o áudio nesta aba.'));
      sdk
        .connect()
        .then(ok => {
          if (destroyed) return;
          if (!ok) {
            onStatus('Falha ao conectar. Confira a conta e recarregue a página.');
            fail(new Error('connect falhou'));
          }
        })
        .catch((err: Error) => {
          if (destroyed) return;
          onStatus(err.message);
          fail(err);
        });
    };

    if (window.Spotify?.Player) {
      initSdk();
      return;
    }
    sdkReadyHook = initSdk;
    window.onSpotifyWebPlaybackSDKReady = initSdk;
    const sdkUrl = 'https://sdk.scdn.co/spotify-player.js';
    if (typeof document !== 'undefined' && !document.querySelector(`script[src="${sdkUrl}"]`)) {
      const script = document.createElement('script');
      scriptEl = script;
      script.src = sdkUrl;
      script.onerror = () => {
        if (destroyed) return;
        script.remove();
        onStatus('Falha ao carregar o SDK. Confira sua conexão e recarregue a página.');
        fail(new Error('Falha ao carregar o SDK do Spotify.'));
      };
      document.head.append(script);
    }
  });

  return {
    get ready() {
      return Boolean(!destroyed && device);
    },
    async toggle(track: Track) {
      if (destroyed || !device || !sdk) return;
      await sdk.activateElement();
      if (track.uri !== currentUri) {
        currentUri = track.uri;
        state = null;
        await startTrack(device, track.uri);
        return;
      }
      if (matches() && !state?.paused) {
        await sdk.pause();
        return;
      }
      if (matches()) {
        await sdk.resume();
        return;
      }
      await startTrack(device, track.uri);
    },
    async pause() {
      if (destroyed) return;
      if (sdk && matches() && !state?.paused) await sdk.pause();
    },
    async seek(track: Track, seconds: number) {
      if (destroyed || !device || !sdk) return;
      await sdk.activateElement();
      const ms = Math.max(0, Math.round(seconds * 1000));
      if (track.uri !== currentUri || !matches()) {
        currentUri = track.uri;
        state = null;
        await startTrack(device, track.uri, ms);
        return;
      }
      await sdk.seek(ms);
      if (state?.paused) await sdk.resume();
    },
    destroy() {
      cleanup();
    },
    disconnect() {
      cleanup();
    }
  };
}
