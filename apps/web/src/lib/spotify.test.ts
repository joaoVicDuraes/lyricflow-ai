import {describe, it, expect} from 'vitest';
import {beginLogin, finishLogin, accessToken, startTrack, createPlayer} from './spotify.js';

describe('Spotify PKCE & Player', () => {
  it('PKCE, renovação concorrente e reprodução com position_ms', async () => {
    const storage = new Map<string, string>();
    const mockStorage = {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => {
        storage.set(key, value);
      },
      removeItem: (key: string) => {
        storage.delete(key);
      }
    };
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
});
