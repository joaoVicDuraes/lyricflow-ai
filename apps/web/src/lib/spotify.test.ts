import {afterEach, describe, it, expect, vi} from 'vitest';
import {beginLogin, finishLogin, accessToken, startTrack, createPlayer, isConnected} from './spotify.js';

const originalFetch = globalThis.fetch;
const originalSessionStorage = Object.getOwnPropertyDescriptor(globalThis, 'sessionStorage');
const originalLocalStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
const originalLocation = Object.getOwnPropertyDescriptor(globalThis, 'location');
const originalHistory = Object.getOwnPropertyDescriptor(globalThis, 'history');
const originalWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
const originalDocument = Object.getOwnPropertyDescriptor(globalThis, 'document');

function restoreProp(key: string, desc: PropertyDescriptor | undefined) {
  if (desc) {
    Object.defineProperty(globalThis, key, desc);
  } else {
    delete (globalThis as Record<string, unknown>)[key];
  }
}

function createMemoryStorage() {
  const storage = new Map<string, string>();
  return {
    map: storage,
    storage: {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => {
        storage.set(key, value);
      },
      removeItem: (key: string) => {
        storage.delete(key);
      }
    }
  };
}

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  globalThis.fetch = originalFetch;
  restoreProp('sessionStorage', originalSessionStorage);
  restoreProp('localStorage', originalLocalStorage);
  restoreProp('location', originalLocation);
  restoreProp('history', originalHistory);
  restoreProp('window', originalWindow);
  restoreProp('document', originalDocument);
});

describe('Spotify PKCE & Player', () => {
  it('PKCE, renovação concorrente e reprodução com position_ms', async () => {
    const {storage: mockStorage} = createMemoryStorage();
    Object.defineProperty(globalThis, 'sessionStorage', {value: mockStorage, configurable: true});
    Object.defineProperty(globalThis, 'localStorage', {value: mockStorage, configurable: true});

    let authorization!: URL;
    const mockLocation = {
      origin: 'http://127.0.0.1:4174',
      pathname: '/',
      search: '',
      assign: (url: string) => {
        authorization = new URL(url);
      }
    };
    Object.defineProperty(globalThis, 'location', {value: mockLocation, configurable: true});
    Object.defineProperty(globalThis, 'history', {value: {replaceState() {}}, configurable: true});

    await beginLogin('a'.repeat(32));
    const params = authorization.searchParams;
    expect(params.get('redirect_uri')).toBe(mockLocation.origin + '/');

    mockLocation.search = '?code=test&state=invalid';
    await expect(finishLogin()).rejects.toThrow(/inválido/);

    await beginLogin('a'.repeat(32));
    const current = authorization.searchParams;
    mockLocation.search = '?code=test&state=' + current.get('state');

    const calls: Array<{url: string; options?: RequestInit}> = [];
    globalThis.fetch = (async (url: string | URL | Request, options?: RequestInit) => {
      calls.push({url: String(url), options});
      if (options?.body instanceof URLSearchParams) {
        const refresh = options.body.get('grant_type') === 'refresh_token';
        if (!refresh) {
          const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(options.body.get('code_verifier') || ''));
          expect(Buffer.from(hash).toString('base64url')).toBe(current.get('code_challenge'));
        }
        return Response.json({
          access_token: refresh ? 'renewed' : 'old',
          refresh_token: 'fixture',
          expires_in: refresh ? 3600 : 1
        });
      }
      return new Response(null, {status: 204});
    }) as typeof fetch;

    await finishLogin();
    expect(await Promise.all([accessToken(), accessToken()])).toEqual(['renewed', 'renewed']);

    await startTrack('browser-device', 'spotify:track:chosen');
    expect(calls).toHaveLength(4);
    expect(JSON.parse(String(calls[2].options?.body))).toEqual({device_ids: ['browser-device'], play: false});
    expect(calls[3].url).toBe('https://api.spotify.com/v1/me/player/play?device_id=browser-device');
    expect((calls[3].options?.headers as Record<string, string>).Authorization).toBe('Bearer renewed');
    expect(JSON.parse(String(calls[3].options?.body)).uris).toEqual(['spotify:track:chosen']);

    await startTrack('browser-device', 'spotify:track:chosen', 15000);
    expect(JSON.parse(String(calls[5].options?.body))).toEqual({uris: ['spotify:track:chosen'], position_ms: 15000});
  });

  it('finishLogin é idempotente em dupla chamada no React.StrictMode', async () => {
    const {map: storageMap, storage: mockStorage} = createMemoryStorage();
    Object.defineProperty(globalThis, 'sessionStorage', {value: mockStorage, configurable: true});
    Object.defineProperty(globalThis, 'localStorage', {value: mockStorage, configurable: true});

    let authorization!: URL;
    const mockLocation = {
      origin: 'http://127.0.0.1:4173',
      pathname: '/',
      search: '',
      assign: (url: string) => {
        authorization = new URL(url);
      }
    };
    Object.defineProperty(globalThis, 'location', {value: mockLocation, configurable: true});
    Object.defineProperty(globalThis, 'history', {
      value: {
        replaceState: (_data: unknown, _unused: string, url?: string | URL | null) => {
          if (typeof url === 'string' && !url.includes('?')) {
            mockLocation.search = '';
          }
        }
      },
      configurable: true
    });

    await beginLogin('b'.repeat(32));
    const state = authorization.searchParams.get('state') || '';
    mockLocation.search = `?code=strict-code&state=${state}`;

    let resolveToken!: (res: Response) => void;
    const fetchMock = vi.fn(
      () =>
        new Promise<Response>(resolve => {
          resolveToken = resolve;
        })
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    // 1ª montagem do StrictMode: limpa pendingKey e ?code= antes do exchange resolver
    const first = finishLogin();
    expect(mockLocation.search).toBe('');
    expect(storageMap.has('lyricflow.spotify.login')).toBe(false);
    expect(isConnected()).toBe(false);

    // 2ª montagem do StrictMode enquanto o exchange ainda está em voo
    let secondSettled = false;
    const second = finishLogin().then(() => {
      secondSettled = true;
    });

    await Promise.resolve();
    expect(secondSettled).toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    resolveToken(
      Response.json({
        access_token: 'strict-access',
        refresh_token: 'strict-refresh',
        expires_in: 3600
      })
    );

    await Promise.all([first, second]);
    expect(secondSettled).toBe(true);
    expect(isConnected()).toBe(true);
    expect(await accessToken()).toBe('strict-access');
  });

  it('createPlayer rejeita em erro de conta sem travar', async () => {
    const listeners = new Map<string, (payload: Record<string, unknown>) => void>();
    let disconnected = false;
    Object.defineProperty(globalThis, 'window', {
      value: {
        Spotify: {
          Player: class {
            addListener(name: string, fn: (payload: Record<string, unknown>) => void) {
              listeners.set(name, fn);
            }
            connect() {
              queueMicrotask(() => listeners.get('account_error')?.({message: 'Premium required'}));
              return Promise.resolve(true);
            }
            disconnect() {
              disconnected = true;
            }
          }
        }
      },
      configurable: true
    });

    let status = '';
    await expect(createPlayer({onStatus: text => { status = text; }})).rejects.toThrow(/Premium required/);
    expect(status).toBe('Spotify: Premium required');
    expect(disconnected).toBe(true);
  });

  it('createPlayer rejeita por timeout limpando onSpotifyWebPlaybackSDKReady quando SDK não carrega', async () => {
    vi.useFakeTimers();
    const mockWindow: Record<string, unknown> = {};
    const appendedScripts: Array<{src: string; onerror: (() => void) | null; remove: () => void}> = [];
    Object.defineProperty(globalThis, 'window', {value: mockWindow, configurable: true});
    Object.defineProperty(globalThis, 'document', {
      value: {
        querySelector: () => null,
        createElement: () => {
          const el = {src: '', onerror: null as (() => void) | null, remove: vi.fn()};
          return el;
        },
        head: {
          append: (el: {src: string; onerror: (() => void) | null; remove: () => void}) => {
            appendedScripts.push(el);
          }
        }
      },
      configurable: true
    });

    let status = '';
    const playerPromise = createPlayer({
      timeoutMs: 50,
      onStatus: text => {
        status = text;
      }
    });
    const assertion = expect(playerPromise).rejects.toThrow(/Tempo esgotado|timeout/i);

    expect(typeof mockWindow.onSpotifyWebPlaybackSDKReady).toBe('function');
    expect(appendedScripts).toHaveLength(1);

    await vi.advanceTimersByTimeAsync(50);
    await assertion;

    expect(mockWindow.onSpotifyWebPlaybackSDKReady).toBeUndefined();
    expect(appendedScripts[0].onerror).toBeNull();
    expect(status).toMatch(/Tempo esgotado|timeout/i);
  });

  it('createPlayer rejeita por timeout desconectando SDK, removendo listeners e sem vazar timer', async () => {
    vi.useFakeTimers();
    const listeners = new Map<string, Set<(payload: Record<string, unknown>) => void>>();
    const disconnectSpy = vi.fn();
    const removeListenerSpy = vi.fn((event: string, fn?: (payload: Record<string, unknown>) => void) => {
      if (fn) listeners.get(event)?.delete(fn);
    });

    Object.defineProperty(globalThis, 'window', {
      value: {
        Spotify: {
          Player: class {
            addListener(name: string, fn: (payload: Record<string, unknown>) => void) {
              const set = listeners.get(name) ?? new Set();
              set.add(fn);
              listeners.set(name, set);
            }
            removeListener(name: string, fn?: (payload: Record<string, unknown>) => void) {
              removeListenerSpy(name, fn);
            }
            connect() {
              // nunca emite 'ready'
              return Promise.resolve(true);
            }
            disconnect() {
              disconnectSpy();
            }
          }
        }
      },
      configurable: true
    });

    const onPosition = vi.fn();
    const playerPromise = createPlayer({timeoutMs: 40, onPosition});
    const assertion = expect(playerPromise).rejects.toThrow(/Tempo esgotado|timeout/i);

    await vi.advanceTimersByTimeAsync(40);
    await assertion;

    expect(disconnectSpy).toHaveBeenCalledTimes(1);
    expect(removeListenerSpy).toHaveBeenCalled();
    for (const set of listeners.values()) {
      expect(set.size).toBe(0);
    }

    onPosition.mockClear();
    await vi.advanceTimersByTimeAsync(500);
    expect(onPosition).not.toHaveBeenCalled();
  });

  it('controller.destroy() é idempotente e limpa timer, listeners e disconnect sem leaks', async () => {
    vi.useFakeTimers();
    const rawListeners = new Map<string, Array<(payload: Record<string, unknown>) => void>>();
    const activeListeners = new Map<string, Set<(payload: Record<string, unknown>) => void>>();
    const disconnectSpy = vi.fn();
    const removeListenerSpy = vi.fn((name: string, fn?: (payload: Record<string, unknown>) => void) => {
      if (fn) activeListeners.get(name)?.delete(fn);
    });

    Object.defineProperty(globalThis, 'window', {
      value: {
        Spotify: {
          Player: class {
            addListener(name: string, fn: (payload: Record<string, unknown>) => void) {
              const raw = rawListeners.get(name) ?? [];
              raw.push(fn);
              rawListeners.set(name, raw);
              const set = activeListeners.get(name) ?? new Set();
              set.add(fn);
              activeListeners.set(name, set);
            }
            removeListener(name: string, fn?: (payload: Record<string, unknown>) => void) {
              removeListenerSpy(name, fn);
            }
            connect() {
              queueMicrotask(() => {
                for (const fn of activeListeners.get('ready') ?? []) {
                  fn({device_id: 'dev-123'});
                }
              });
              return Promise.resolve(true);
            }
            disconnect() {
              disconnectSpy();
            }
            activateElement() {
              return Promise.resolve();
            }
            pause() {
              return Promise.resolve();
            }
            resume() {
              return Promise.resolve();
            }
            seek() {
              return Promise.resolve();
            }
          }
        }
      },
      configurable: true
    });

    const onPosition = vi.fn();
    const onStatus = vi.fn();
    const onReady = vi.fn();
    const onPlaying = vi.fn();

    const controller = await createPlayer({onPosition, onStatus, onReady, onPlaying});
    expect(controller.ready).toBe(true);
    expect(onReady).toHaveBeenCalledWith(true);

    await vi.advanceTimersByTimeAsync(300);
    expect(onPosition).toHaveBeenCalled();

    // Teardown idempotente
    controller.destroy();
    controller.destroy();
    controller.disconnect();

    expect(controller.ready).toBe(false);
    expect(disconnectSpy).toHaveBeenCalledTimes(1);
    expect(removeListenerSpy).toHaveBeenCalled();
    for (const set of activeListeners.values()) {
      expect(set.size).toBe(0);
    }

    onPosition.mockClear();
    onStatus.mockClear();
    onReady.mockClear();
    onPlaying.mockClear();

    // Nenhum tick do setInterval dispara após destroy()
    await vi.advanceTimersByTimeAsync(600);
    expect(onPosition).not.toHaveBeenCalled();

    // Mesmo se callbacks antigos forem disparados tardiamente, são ignorados
    for (const fn of rawListeners.get('not_ready') ?? []) fn({});
    for (const fn of rawListeners.get('playback_error') ?? []) fn({message: 'late error'});
    for (const fn of rawListeners.get('player_state_changed') ?? []) fn({paused: false, position: 1000, duration: 5000});

    expect(onPosition).not.toHaveBeenCalled();
    expect(onStatus).not.toHaveBeenCalled();
    expect(onReady).not.toHaveBeenCalled();
    expect(onPlaying).not.toHaveBeenCalled();
  });
});
