import assert from 'node:assert/strict';
import test from 'node:test';
import {beginLogin, finishLogin, accessToken, startTrack, createPlayer} from './dist/spotify.js';

test('PKCE, renovação concorrente e reprodução no dispositivo escolhido', async () => {
  const storage = new Map();
  globalThis.sessionStorage = globalThis.localStorage = {
    getItem:key => storage.get(key) ?? null,
    setItem:(key,value) => storage.set(key,value),
    removeItem:key => storage.delete(key)
  };
  let authorization;
  globalThis.location = {origin:'http://127.0.0.1:4174', pathname:'/', assign:url => { authorization = new URL(url); }};
  globalThis.history = {replaceState() {}};
  await beginLogin('a'.repeat(32));
  const params = authorization.searchParams;
  assert.equal(params.get('redirect_uri'), location.origin + '/');
  location.search = '?code=test&state=invalid';
  await assert.rejects(finishLogin(), /inválido/);
  await beginLogin('a'.repeat(32));
  const current = authorization.searchParams;
  location.search = '?code=test&state=' + current.get('state');
  const calls = [];
  globalThis.fetch = async (url, options) => {
    calls.push({url, options});
    if (options.body instanceof URLSearchParams) {
      const refresh = options.body.get('grant_type') === 'refresh_token';
      if (!refresh) {
        const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(options.body.get('code_verifier')));
        assert.equal(Buffer.from(hash).toString('base64url'), current.get('code_challenge'));
      }
      return Response.json({access_token:refresh ? 'renewed' : 'old',refresh_token:'fixture',expires_in:refresh ? 3600 : 1});
    }
    return new Response(null,{status:204});
  };
  await finishLogin();
  assert.deepEqual(await Promise.all([accessToken(), accessToken()]), ['renewed','renewed']);
  await startTrack('browser-device', 'spotify:track:chosen');
  assert.equal(calls.length, 4);
  assert.deepEqual(JSON.parse(calls[2].options.body), {device_ids:['browser-device'],play:false});
  assert.equal(calls[3].url, 'https://api.spotify.com/v1/me/player/play?device_id=browser-device');
  assert.equal(calls[3].options.headers.Authorization,'Bearer renewed');
  assert.deepEqual(JSON.parse(calls[3].options.body).uris,['spotify:track:chosen']);
  await startTrack('browser-device', 'spotify:track:chosen', 15000);
  assert.deepEqual(JSON.parse(calls[5].options.body), {uris:['spotify:track:chosen'], position_ms:15000});
});

test('createPlayer rejeita em erro de conta sem travar e não reinjeta script já carregado', async () => {
  const listeners = new Map();
  let disconnected = false;
  globalThis.window = {
    Spotify: {
      Player: class {
        addListener(name, fn) { listeners.set(name, fn); }
        connect() {
          queueMicrotask(() => listeners.get('account_error')?.({message:'Premium required'}));
          return Promise.resolve(true);
        }
        disconnect() { disconnected = true; }
      }
    }
  };
  let status = '';
  await assert.rejects(createPlayer({onStatus:text => { status = text; }}), /Premium required/);
  assert.equal(status, 'Spotify: Premium required');
  assert.equal(disconnected, true);
});
