const authKey = 'lyricflow.spotify.auth';
const pendingKey = 'lyricflow.spotify.login';
const clientKey = 'lyricflow.spotify.client';
const redirect = () => location.origin + '/';
const read = key => JSON.parse(sessionStorage.getItem(key) || 'null');
const save = (key, value) => sessionStorage.setItem(key, JSON.stringify(value));
const encode = bytes => btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/, '');
const random = () => encode(crypto.getRandomValues(new Uint8Array(48)));

export async function beginLogin(clientId) {
  if (!/^[a-f\d]{32}$/i.test(clientId)) throw Error('Confira o Client ID de 32 caracteres no Dashboard.');
  const verifier = random();
  const state = random();
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  const params = new URLSearchParams({
    client_id:clientId, response_type:'code', redirect_uri:redirect(), state,
    code_challenge_method:'S256', code_challenge:encode(new Uint8Array(digest)),
    scope:'streaming user-read-email user-read-private user-modify-playback-state'
  });
  localStorage.setItem(clientKey, clientId);
  save(pendingKey, {clientId, verifier, state});
  location.assign('https://accounts.spotify.com/authorize?' + params);
}
async function exchange(fields) {
  const response = await fetch('https://accounts.spotify.com/api/token', {
    method:'POST', body:new URLSearchParams(fields)
  });
  if (!response.ok) throw Error('Falha na autorização (' + response.status + '). Entre novamente no Spotify.');
  return response.json();
}
function storeSession(clientId, data, previousRefresh) {
  const session = {clientId, access:data.access_token, refresh:data.refresh_token || previousRefresh,
    expires:Date.now() + data.expires_in * 1000};
  save(authKey, session);
  return session.access;
}
export async function finishLogin() {
  const query = new URLSearchParams(location.search);
  if (!query.has('code') && !query.has('error')) return;
  const pending = read(pendingKey);
  sessionStorage.removeItem(pendingKey);
  history.replaceState(null, '', location.pathname);
  if (!pending || query.get('state') !== pending.state) throw Error('Retorno de login inválido. Inicie uma nova conexão.');
  if (query.has('error')) throw Error('A autorização foi cancelada. Você pode tentar novamente.');
  const data = await exchange({grant_type:'authorization_code', code:query.get('code'),
    client_id:pending.clientId, code_verifier:pending.verifier, redirect_uri:redirect()});
  storeSession(pending.clientId, data);
}
let refreshing;
export async function accessToken() {
  const session = read(authKey);
  if (!session) throw Error('Entre com sua conta Premium para conectar o player.');
  if (session.expires > Date.now() + 60000) return session.access;
  refreshing ??= exchange({grant_type:'refresh_token', client_id:session.clientId, refresh_token:session.refresh})
    .then(data => {
      if (read(authKey)?.refresh !== session.refresh) throw Error('Sessão encerrada.');
      return storeSession(session.clientId, data, session.refresh);
    }).finally(() => { refreshing = undefined; });
  return refreshing;
}
export async function searchTracks(query) {
  const token = await accessToken();
  const params = new URLSearchParams({q:query, type:'track', limit:'8', market:'from_token'});
  const result = await fetch('https://api.spotify.com/v1/search?' + params, {headers:{Authorization:'Bearer ' + token}});
  if (!result.ok) throw Error('Busca indisponível (' + result.status + '). ' + (result.status === 401 ? 'Entre novamente no Spotify.' : 'Tente novamente.'));
  const items = (await result.json()).tracks?.items || [];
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
export async function startTrack(device, uri, positionMs = 0) {
  const token = await accessToken();
  const put = async (path, payload) => {
    const result = await fetch('https://api.spotify.com/v1/me/player' + path, {method:'PUT',
      headers:{Authorization:'Bearer ' + token, 'Content-Type':'application/json'}, body:JSON.stringify(payload)});
    if (!result.ok) throw Error('Spotify (' + result.status + '): ' + ({
      401:'entre novamente.',403:'confira sua conta Premium e o acesso ao app no Dashboard.',
      404:'dispositivo indisponível. Reconecte o player.',429:'aguarde antes de tentar novamente.'
    }[result.status] || 'falha ao iniciar a reprodução.'));
  };
  await put('', {device_ids:[device], play:false});
  const playBody = positionMs > 0 ? {uris:[uri], position_ms:Math.round(positionMs)} : {uris:[uri]};
  await put('/play?device_id=' + encodeURIComponent(device), playBody);
}
export function redirectUri() { return redirect(); }
export function savedClientId() { return localStorage.getItem(clientKey) || ''; }
export function isConnected() { return Boolean(read(authKey)); }
export function validClientId(value) { return /^[a-f\d]{32}$/i.test(String(value).trim()); }

export function login(clientId) {
  if (!validClientId(clientId)) throw Error('Confira o Client ID de 32 caracteres no Dashboard.');
  return beginLogin(clientId.trim());
}

export function logout() {
  sessionStorage.removeItem(authKey);
  sessionStorage.removeItem(pendingKey);
  location.replace(redirect());
}

// Conecta o Web Playback SDK e devolve um controlador do player que toca qualquer faixa escolhida.
// callbacks: {onPosition(seconds, playing, positionMs, durationMs), onStatus(text), onReady(bool), onPlaying(bool)}
export async function createPlayer(callbacks = {}) {
  const {onPosition = () => {}, onStatus = () => {}, onReady = () => {}, onPlaying = () => {}} = callbacks;
  let sdk;
  let device;
  let state;
  let updatedAt = 0;
  let currentUri = null;
  const matches = () => state?.track_window?.current_track?.uri && state.track_window.current_track.uri === currentUri;
  function updateProgress() {
    const current = matches() ? state : null;
    const duration = current?.duration || 0;
    const position = current ? Math.min(duration, current.position + (current.paused ? 0 : performance.now() - updatedAt)) : 0;
    onPosition(current && position < duration ? position / 1000 : -1, Boolean(current && !current.paused), position, duration);
  }
  const ticker = setInterval(updateProgress, 150);

  await new Promise((resolve, reject) => {
    let settled = false;
    const succeed = () => { if (!settled) { settled = true; resolve(); } };
    const fail = err => {
      if (settled) return;
      settled = true;
      clearInterval(ticker);
      sdk?.disconnect();
      reject(err);
    };
    const initSdk = () => {
      sdk = new window.Spotify.Player({name:'LyricFlow AI', volume:0.65,
        getOAuthToken:cb => { accessToken().then(cb).catch(err => onStatus(err.message)); }});
      sdk.addListener('ready', ({device_id}) => { device = device_id; onReady(true); onStatus(''); succeed(); });
      sdk.addListener('not_ready', () => { device = null; state = null; onReady(false); onPlaying(false); onStatus('Dispositivo desconectado. Recarregue a página para reconectar.'); });
      sdk.addListener('player_state_changed', value => {
        state = value;
        updatedAt = performance.now();
        onPlaying(matches() && !value.paused);
        updateProgress();
      });
      for (const event of ['initialization_error','account_error','authentication_error']) {
        sdk.addListener(event, ({message}) => {
          const text = 'Spotify: ' + message;
          onStatus(text);
          fail(Error(text));
        });
      }
      sdk.addListener('playback_error', ({message}) => onStatus('Spotify: ' + message));
      sdk.addListener('autoplay_failed', () => onStatus('Clique em tocar para liberar o áudio nesta aba.'));
      sdk.connect().then(ok => {
        if (!ok) {
          onStatus('Falha ao conectar. Confira a conta e recarregue a página.');
          fail(Error('connect falhou'));
        }
      }).catch(err => { onStatus(err.message); fail(err); });
    };
    if (window.Spotify?.Player) { initSdk(); return; }
    window.onSpotifyWebPlaybackSDKReady = initSdk;
    const sdkUrl = 'https://sdk.scdn.co/spotify-player.js';
    if (!document.querySelector('script[src="' + sdkUrl + '"]')) {
      const script = document.createElement('script');
      script.src = sdkUrl;
      script.onerror = () => {
        script.remove();
        onStatus('Falha ao carregar o SDK. Confira sua conexão e recarregue a página.');
        fail(Error('Falha ao carregar o SDK do Spotify.'));
      };
      document.head.append(script);
    }
  });

  return {
    get ready() { return Boolean(device); },
    // Alterna play/pause para a faixa escolhida; troca de faixa recomeça a reprodução.
    async toggle(track) {
      if (!device) return;
      await sdk.activateElement();
      if (track.uri !== currentUri) { currentUri = track.uri; state = null; await startTrack(device, track.uri); return; }
      if (matches() && !state.paused) { await sdk.pause(); return; }
      if (matches()) { await sdk.resume(); return; }
      await startTrack(device, track.uri);
    },
    async pause() { if (matches() && !state.paused) await sdk.pause(); },
    // Salta para `seconds` na faixa escolhida; inicia direto na posição se ainda não estiver tocando.
    async seek(track, seconds) {
      if (!device) return;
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
    disconnect() { clearInterval(ticker); sdk?.disconnect(); }
  };
}
