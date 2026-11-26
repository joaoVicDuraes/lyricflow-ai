import {
  redirectUri, savedClientId, isConnected, validClientId,
  login, logout, finishLogin, searchTracks, createPlayer
} from './spotify.js';
import {activeIndex} from './lesson.js';

const get = id => document.getElementById(id);
const screens = {connect:get('screenConnect'), search:get('screenSearch'), lesson:get('screenLesson')};
function show(name) {
  for (const [key, el] of Object.entries(screens)) el.hidden = key !== name;
  get('change').hidden = get('logout').hidden = name === 'connect';
}

// ---------- estado da aula ----------
let track = null;        // faixa escolhida {uri,id,title,artist,album,duration,cover}
let rows = [];           // versos da letra com {start,text,stanza}
let stanzaIds = [];      // ids de estrofe em ordem
let current = 0;         // índice no stanzaIds (estrofe visível)
let player = null;
const cards = new Map();        // análise por id de estrofe
const verseCards = new Map();   // análise por índice absoluto de verso
const activeRequests = new Set();  // estrofes em análise
const verseRequests = new Set();   // versos em análise
let panelScope = 'stanza';      // 'stanza' ou índice de verso em exibição no painel
let lessonToken = 0;            // identifica a aula atual; respostas de aulas antigas são descartadas
let verseStop = null;          // {start, end, armed} para reprodução de "um verso"; null = normal
let versePlayToken = 0;        // invalida seeks de verso antigos em caso de cliques seguidos
let lastSeconds = -1;
let following = true;

// Início do próximo verso cantado após `absolute`, ou a duração da faixa se for o último.
function verseEnd(absolute) {
  const start = rows[absolute]?.start ?? 0;
  for (let i = absolute + 1; i < rows.length; i++) {
    if (rows[i].text && rows[i].start > start) return rows[i].start;
  }
  return track?.duration || Infinity;
}
// Toca somente o verso: só arma a parada após o seek e quando a posição entra na janela do verso.
function playVerse(absolute, start) {
  if (!player || !track) return;
  const playToken = ++versePlayToken;
  const target = {start, end: verseEnd(absolute), armed: false, seeking: true};
  verseStop = target;
  player.seek(track, start).then(() => {
    if (playToken === versePlayToken && verseStop === target) target.seeking = false;
  }).catch(err => {
    if (playToken === versePlayToken && verseStop === target) verseStop = null;
    showStage(err);
  });
}

const linesOf = id => rows.filter(r => r.stanza === id && r.text);
const currentId = () => stanzaIds[current];

// ---------- carrossel de estrofes ----------
const LEVELS = {
  cotidiano: {dot:'🟢', label:'Cotidiano geral', hint:'Uso seguro e natural no dia a dia.'},
  informal:  {dot:'🟡', label:'Informal / jovem', hint:'Amigos, redes sociais e ambientes descontraídos.'},
  nicho:     {dot:'🔴', label:'Gíria de nicho', hint:'Bom entender, mas evite em contexto formal.'}
};
function block(title, ...paragraphs) {
  const section = document.createElement('section');
  const h = document.createElement('h3');
  h.textContent = title;
  section.append(h);
  for (const text of paragraphs) {
    const p = document.createElement('p');
    p.textContent = text;
    section.append(p);
  }
  return section;
}
// Card do pilar "Registro" com o selo colorido 🟢🟡🔴.
function registerBlock(card) {
  const section = document.createElement('section');
  const h = document.createElement('h3');
  h.textContent = 'Registro e quando usar';
  section.append(h);
  const level = LEVELS[card.nivel];
  if (level) {
    const badge = document.createElement('span');
    badge.className = 'badge level-' + card.nivel;
    badge.textContent = level.dot + ' ' + level.label;
    badge.title = level.hint;
    section.append(badge);
  }
  const p = document.createElement('p');
  p.textContent = card.registro;
  section.append(p);
  return section;
}
function renderStanza() {
  const id = currentId();
  const lines = linesOf(id);
  get('stanzaCounter').textContent = 'Estrofe ' + (current + 1) + ' de ' + stanzaIds.length;
  get('prevStanza').disabled = current === 0;
  get('nextStanza').disabled = current === stanzaIds.length - 1;

  const box = get('stanzaLines');
  box.replaceChildren();
  const card = cards.get(id);
  lines.forEach((row, i) => {
    const absolute = rows.indexOf(row);
    const verse = document.createElement('div');
    verse.className = 'verse';
    verse.dataset.index = String(absolute);

    const play = document.createElement('button');
    play.className = 'verseText';
    play.title = 'Tocar só este verso';
    const en = document.createElement('span');
    en.className = 'en';
    en.lang = 'en';
    en.textContent = row.text;
    const pt = document.createElement('span');
    pt.className = 'pt';
    pt.textContent = verseCards.get(absolute)?.sentido || card?.linhas?.[i]?.sentido || '';
    play.append(en, pt);
    play.onclick = () => playVerse(absolute, row.start);

    const pick = document.createElement('button');
    pick.className = 'verseAnalyze';
    pick.type = 'button';
    pick.title = 'Ver a explicação deste verso';
    pick.textContent = 'Este verso';
    pick.onclick = () => { panelScope = absolute; renderStanza(); };

    verse.append(play, pick);
    box.append(verse);
  });
  highlight(lastSeconds);
  renderUnderstand();
}
function analysisCards(card) {
  return [
    block('O que significa', card.sentido),
    block('Como realmente soa', card.escuta),
    registerBlock(card),
    block('Como usar hoje', ...card.exemplos)
  ];
}
function renderUnderstand() {
  const id = currentId();
  const panel = get('analysis');
  panel.replaceChildren();
  const verseActive = panelScope !== 'stanza';
  get('backToStanza').hidden = !verseActive;

  if (verseActive) {
    const idx = panelScope;
    get('analysisScope').textContent = 'Verso: ' + (rows[idx]?.text || '');
    get('analyze').hidden = true;
    const deep = verseCards.get(idx);
    if (deep) { panel.append(...analysisCards(deep)); return; }

    // Mostra primeiro a explicação por linha já gerada na análise da estrofe (sentido + dica).
    const stanzaId = rows[idx]?.stanza;
    const stanzaCard = cards.get(stanzaId);
    const offset = linesOf(stanzaId).findIndex(r => rows.indexOf(r) === idx);
    const line = stanzaCard?.linhas?.[offset];
    if (line) {
      panel.append(block('O que significa', line.sentido), block('Dica', line.dica));
    } else {
      panel.append(block('Sobre este verso', 'Analise a estrofe para ver a explicação deste verso, ou aprofunde abaixo.'));
    }
    const deepen = document.createElement('button');
    deepen.className = 'primary';
    deepen.type = 'button';
    deepen.textContent = verseRequests.has(idx) ? 'Aprofundando…' : 'Aprofundar este verso';
    deepen.disabled = verseRequests.has(idx);
    deepen.onclick = () => analyzeVerse(idx);
    panel.append(deepen);
    return;
  }

  const card = cards.get(id);
  get('analysisScope').textContent = 'Estrofe ' + (current + 1);
  get('analyze').disabled = activeRequests.has(id);
  get('analyze').hidden = Boolean(card);
  get('analyze').textContent = activeRequests.has(id) ? 'Analisando…' : 'Analisar esta estrofe';
  if (card) panel.append(...analysisCards(card));
}
function highlight(seconds) {
  const verses = [...get('stanzaLines').querySelectorAll('.verse')];
  const index = activeIndex(rows, seconds);
  verses.forEach(v => v.setAttribute('aria-current', String(Number(v.dataset.index) === index)));
}
function setFollowing(value) {
  following = Boolean(value);
  get('follow').checked = following;
}
function navigateStanza(delta) {
  const next = current + delta;
  if (next < 0 || next >= stanzaIds.length) return;
  if (following && lastSeconds >= 0) setFollowing(false);
  current = next;
  panelScope = 'stanza';
  refreshStanza();
}
get('prevStanza').onclick = () => navigateStanza(-1);
get('nextStanza').onclick = () => navigateStanza(1);
get('backToStanza').onclick = () => { panelScope = 'stanza'; renderUnderstand(); };
function refreshStanza() { renderStanza(); }

// ---------- sincronização com o player ----------
function onPosition(seconds, playing) {
  lastSeconds = seconds;
  get('play').dataset.playing = String(Boolean(playing));
  // modo "um verso só": após o seek, arma ao entrar na janela do verso e pausa ao cruzar o início do próximo.
  if (verseStop && !verseStop.seeking && playing && seconds >= 0) {
    if (!verseStop.armed && seconds >= Math.max(0, verseStop.start - 1.5) && seconds < verseStop.end) {
      verseStop.armed = true;
    } else if (verseStop.armed && seconds >= verseStop.end) {
      verseStop = null;
      player?.pause().catch(() => {});
    }
  }
  if (seconds < 0) return;
  if (following) {
    const index = activeIndex(rows, seconds);
    const id = rows[index]?.stanza;
    const pos = stanzaIds.indexOf(id);
    if (pos >= 0 && pos !== current) { current = pos; panelScope = 'stanza'; refreshStanza(); return; }
  }
  highlight(seconds);
}
get('follow').onchange = () => {
  following = get('follow').checked;
  if (following && lastSeconds >= 0) {
    const index = activeIndex(rows, lastSeconds);
    const pos = stanzaIds.indexOf(rows[index]?.stanza);
    if (pos >= 0 && pos !== current) { current = pos; panelScope = 'stanza'; refreshStanza(); }
  }
};
// Play do player = reprodução normal: cancela o modo "um verso só".
get('play').onclick = () => { verseStop = null; player?.toggle(track).catch(showStage); };
function showStage(err) { get('stageStatus').textContent = typeof err === 'string' ? err : err.message; }

let scrubbing = false;   // true enquanto o usuário arrasta a barra, para não sobrescrever o valor
function updateTimeline(position, duration) {
  const clock = ms => Math.floor(ms / 60000) + ':' + String(Math.floor(ms / 1000) % 60).padStart(2, '0');
  const bar = get('progress');
  bar.max = duration || (track?.duration || 0) * 1000 || 1000;
  if (!scrubbing) {
    bar.value = position || 0;
    get('elapsed').textContent = clock(position || 0);
  }
  get('duration').textContent = clock(duration || (track?.duration || 0) * 1000);
}
// Barra de tempo interativa: arrastar pré-visualiza o tempo; soltar faz o seek.
get('progress').oninput = () => {
  scrubbing = true;
  const clock = ms => Math.floor(ms / 60000) + ':' + String(Math.floor(ms / 1000) % 60).padStart(2, '0');
  get('elapsed').textContent = clock(Number(get('progress').value));
};
get('progress').onchange = () => {
  const seconds = Number(get('progress').value) / 1000;
  scrubbing = false;
  verseStop = null;   // scrub = navegação livre, sai do modo "um verso só"
  if (track) player?.seek(track, seconds).catch(showStage);
};

// ---------- análise (Gemini) ----------
get('analyze').onclick = async () => {
  const id = currentId();
  if (activeRequests.has(id)) return;
  const token = lessonToken;
  const verses = linesOf(id).map(r => r.text);
  activeRequests.add(id);
  panelScope = 'stanza';
  renderUnderstand();
  get('stageStatus').textContent = 'Analisando a estrofe com a IA…';
  try {
    const res = await api('/api/analysis', {track: trackPayload(), index: id, byStanza: true, verses}, 50000);
    const value = await res.json();
    if (token !== lessonToken) return; // aula trocou; descarta
    if (!res.ok) throw Error(value.error || 'Não foi possível analisar a estrofe.');
    if (!Array.isArray(value.linhas)) throw Error('Resposta incompleta. Tente novamente.');
    cards.set(id, value);
    get('stageStatus').textContent = '';
  } catch (error) {
    if (token === lessonToken) get('stageStatus').textContent = error.message;
  } finally {
    if (token === lessonToken) { activeRequests.delete(id); if (currentId() === id) renderStanza(); }
  }
};
// Aprofundamento de um verso (byStanza:false): chamada de IA separada, só sob ação explícita.
// Isolada para virar recurso premium futuramente.
async function analyzeVerse(absolute) {
  if (verseRequests.has(absolute) || verseCards.has(absolute)) { panelScope = absolute; renderStanza(); return; }
  const token = lessonToken;
  const target = rows[absolute]?.text;
  if (!target) return;
  verseRequests.add(absolute);
  panelScope = absolute;
  renderStanza();
  get('stageStatus').textContent = 'Aprofundando o verso com a IA…';
  try {
    const res = await api('/api/analysis', {
      track: trackPayload(), index: absolute, byStanza: false,
      target, before: rows[absolute-1]?.text || '', after: rows[absolute+1]?.text || ''
    }, 50000);
    const value = await res.json();
    if (token !== lessonToken) return; // aula trocou; descarta
    if (!res.ok) throw Error(value.error || 'Não foi possível analisar o verso.');
    verseCards.set(absolute, value);
    get('stageStatus').textContent = '';
  } catch (error) {
    if (token !== lessonToken) return;
    get('stageStatus').textContent = error.message;
    if (panelScope === absolute) panelScope = 'stanza';
  } finally {
    if (token === lessonToken) { verseRequests.delete(absolute); renderStanza(); }
  }
}

// ---------- carregamento da letra ----------
const trackPayload = () => ({id:track.id, title:track.title, artist:track.artist, album:track.album, duration:track.duration});
// timeout maior para análise (o Gemini pode cair no fallback) que para a busca de letra.
function api(path, body, timeout = 20000) {
  return fetch(path, {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(body), signal:AbortSignal.timeout(timeout)});
}
async function loadLyrics() {
  const token = lessonToken;
  get('stageStatus').textContent = 'Buscando a letra na LRCLIB…';
  try {
    const res = await api('/api/lyrics', {track: trackPayload()});
    const data = await res.json();
    if (token !== lessonToken) return false; // aula trocou; descarta
    if (!res.ok) throw Error(data.error || 'Letra indisponível.');
    // mantém o array completo do servidor para que rows.indexOf case com o índice usado na API.
    rows = Array.isArray(data) ? data : [];
    stanzaIds = [...new Set(rows.filter(r => r.text && Number.isInteger(r.stanza)).map(r => r.stanza))].sort((a,b)=>a-b);
    if (!stanzaIds.length) throw Error('Esta música não tem letra sincronizada disponível.');
    current = 0;
    get('stageStatus').textContent = '';
    renderStanza();
    return true;
  } catch (error) {
    if (token !== lessonToken) return false;
    rows = []; stanzaIds = [];
    get('stanzaLines').replaceChildren();
    get('stanzaCounter').textContent = '';
    get('stageStatus').textContent = error.message + ' Tente outra música.';
    return false;
  }
}

// ---------- escolher música ----------
function clearLessonView() {
  rows = [];
  stanzaIds = [];
  current = 0;
  lastSeconds = -1;
  get('stanzaLines').replaceChildren();
  get('stanzaCounter').textContent = '';
  get('analysis').replaceChildren();
  get('analysisScope').textContent = '';
  get('backToStanza').hidden = true;
  get('analyze').hidden = true;
  get('prevStanza').disabled = true;
  get('nextStanza').disabled = true;
}
function safeImageUrl(url) {
  return typeof url === 'string' && /^https?:\/\//i.test(url) ? url : '';
}
async function selectTrack(chosen) {
  const token = ++lessonToken; // invalida respostas pendentes da aula anterior
  track = chosen;
  verseStop = null;
  cards.clear();
  verseCards.clear();
  activeRequests.clear();
  verseRequests.clear();
  panelScope = 'stanza';
  clearLessonView();
  const cover = safeImageUrl(chosen.cover);
  if (cover) get('trackCover').src = cover;
  else get('trackCover').removeAttribute('src');
  get('trackTitle').textContent = chosen.title;
  get('trackArtist').textContent = chosen.artist;
  updateTimeline(0, chosen.duration * 1000);
  show('lesson');
  const loaded = await loadLyrics();
  if (token === lessonToken && loaded && !player) await connectPlayer();
}
async function connectPlayer() {
  get('stageStatus').textContent = 'Conectando o player do Spotify…';
  try {
    player = await createPlayer({
      onPosition: (seconds, playing, position, duration) => { onPosition(seconds, playing); if (position != null) updateTimeline(position, duration); },
      onStatus: text => { if (text) get('stageStatus').textContent = text; },
      onReady: ready => { get('play').disabled = !ready; if (ready && get('stageStatus').textContent.includes('player')) get('stageStatus').textContent = ''; },
      onPlaying: playing => { get('play').dataset.playing = String(playing); }
    });
  } catch (error) { get('stageStatus').textContent = 'Player indisponível: ' + error.message; }
}

// ---------- busca ----------
get('searchForm').onsubmit = async event => {
  event.preventDefault();
  const query = get('searchInput').value.trim();
  if (!query) return;
  get('searchStatus').textContent = 'Buscando…';
  get('results').replaceChildren();
  try {
    const items = await searchTracks(query);
    get('searchStatus').textContent = items.length ? '' : 'Nada encontrado. Tente outros termos.';
    for (const item of items) {
      const li = document.createElement('li');
      const btn = document.createElement('button');
      btn.className = 'result';
      const img = document.createElement('img');
      img.alt = '';
      const cover = safeImageUrl(item.cover);
      if (cover) img.src = cover;
      const meta = document.createElement('span');
      meta.className = 'meta';
      const strong = document.createElement('strong');
      strong.lang = 'en';
      strong.textContent = item.title;
      const span = document.createElement('span');
      span.textContent = item.artist + (item.album ? ' · ' + item.album : '');
      meta.append(strong, span);
      btn.append(img, meta);
      btn.onclick = () => selectTrack(item);
      li.append(btn);
      get('results').append(li);
    }
  } catch (error) { get('searchStatus').textContent = error.message; }
};

// ---------- navegação de topo ----------
get('change').onclick = () => { player?.pause().catch(() => {}); show('search'); get('searchInput').focus(); };
get('logout').onclick = () => logout();

// ---------- login ----------
get('redirectUri').textContent = redirectUri();
get('clientId').value = savedClientId();
get('login').onclick = () => {
  const value = get('clientId').value.trim();
  if (!validClientId(value)) { get('setupDetails').open = true; get('clientId').focus(); get('connectStatus').textContent = 'Informe o Client ID de 32 caracteres.'; return; }
  try { login(value); } catch (error) { get('connectStatus').textContent = error.message; }
};

// ---------- bootstrap ----------
(async () => {
  try { await finishLogin(); } catch (error) { get('connectStatus').textContent = error.message; }
  if (isConnected()) { show('search'); get('searchInput').focus(); }
  else show('connect');
})();
