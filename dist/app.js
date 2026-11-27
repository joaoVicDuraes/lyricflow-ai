import {
  redirectUri, savedClientId, isConnected, validClientId,
  login, logout, finishLogin, searchTracks, createPlayer
} from './spotify.js';
import {activeIndex} from './lesson.js';
import {
  loadProfile, saveProfile, levelFromXp, recordXp, recordTrackScore,
  createSession, applyAnswer, restoreLives, computeGrade,
  buildClozeChallenge, checkTypedAnswer
} from './game.js';

const get = id => document.getElementById(id);
const screens = {connect:get('screenConnect'), search:get('screenSearch'), lesson:get('screenLesson')};
function show(name) {
  for (const [key, el] of Object.entries(screens)) el.hidden = key !== name;
  const connected = name !== 'connect';
  get('change').hidden = get('logout').hidden = get('profileHud').hidden = !connected;
  if (connected) renderProfileHud();
}

// ---------- estado da aula e gamificação ----------
let profile = loadProfile();
let session = createSession(0);
let track = null;        // faixa escolhida {uri,id,title,artist,album,duration,cover}
let rows = [];           // versos da letra com {start,text,stanza}
let stanzaIds = [];      // ids de estrofe em ordem
let current = 0;         // índice no stanzaIds (estrofe visível)
let player = null;
const cards = new Map();        // análise por id de estrofe
const verseCards = new Map();   // análise por índice absoluto de verso
const activeRequests = new Set();  // estrofes em análise
const verseRequests = new Set();   // versos em análise
const stanzaSeeds = new Map();     // rotação de versos no desafio por estrofe
const clozeState = new Map();      // estado do desafio "Complete o verso" por estrofe
const registerState = new Map();   // estado do quiz de registro por estrofe
let activeTab = 'understand';      // 'understand' | 'practice'
let challengeMode = 'choice';      // 'choice' | 'type'
let summaryAutoShown = false;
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
function renderProfileHud() {
  const info = levelFromXp(profile.xp);
  get('hudStreak').textContent = '🔥 ' + profile.streak + (profile.streak === 1 ? ' dia' : ' dias');
  get('hudLevelText').textContent = 'Nv. ' + info.level;
  get('hudXpFill').style.width = info.pct + '%';
  get('hudXpText').textContent = info.xp + ' XP';
}
function renderGameBar() {
  const done = session.completedStanzas.size;
  const total = session.totalStanzas;
  get('progressLabel').textContent = done + '/' + total;
  get('progressFill').style.width = (total ? Math.round((done / total) * 100) : 0) + '%';
  const livesEl = get('livesDisplay');
  livesEl.classList.toggle('practice', session.practiceMode);
  livesEl.textContent = session.practiceMode
    ? 'Modo treino'
    : '❤️'.repeat(session.lives) + '🤍'.repeat(Math.max(0, session.maxLives - session.lives));
  const comboEl = get('comboDisplay');
  comboEl.hidden = session.combo < 2;
  comboEl.textContent = '🔥 x' + session.combo;
  get('sessionXp').textContent = '+' + session.xp + ' XP';
  get('openSummary').hidden = session.correct + session.wrong === 0;
}
function awardXp(amount) {
  if (amount <= 0) return;
  profile = recordXp(profile, amount);
  saveProfile(profile);
  renderProfileHud();
}
function submitGameAnswer(isCorrect, opts) {
  const res = applyAnswer(session, isCorrect, opts);
  if (res.gained > 0) awardXp(res.gained);
  if (track?.id && session.correct + session.wrong > 0) {
    profile = recordTrackScore(profile, track.id, computeGrade(session));
    saveProfile(profile);
  }
  renderGameBar();
  if (session.totalStanzas > 0 && session.completedStanzas.size >= session.totalStanzas && !summaryAutoShown) {
    summaryAutoShown = true;
    openSummary(true);
  }
  return res;
}
function openSummary(completedAll = false) {
  const grade = computeGrade(session);
  get('summaryTitle').textContent = completedAll ? 'Música dominada!' : 'Resumo da aula';
  const badge = get('summaryRank');
  badge.textContent = grade.rank;
  badge.className = 'rankBadge rank-' + grade.rank;
  get('statAccuracy').textContent = grade.accuracy + '%';
  get('statXp').textContent = '+' + grade.xp + ' XP';
  get('statCombo').textContent = 'x' + grade.bestCombo;
  get('statStanzas').textContent = grade.completed + '/' + grade.total;
  get('summaryOverlay').hidden = false;
}
function closeSummary() { get('summaryOverlay').hidden = true; }

function renderStanza() {
  const id = currentId();
  const lines = linesOf(id);
  const doneMark = session.completedStanzas.has(id) ? ' · ✓' : '';
  get('stanzaCounter').textContent = 'Estrofe ' + (current + 1) + ' de ' + stanzaIds.length + doneMark;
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
    pick.onclick = () => { activeTab = 'understand'; panelScope = absolute; renderStanza(); };

    verse.append(play, pick);
    box.append(verse);
  });
  highlight(lastSeconds);
  renderRightPanel();
}
function renderRightPanel() {
  const id = currentId();
  const done = session.completedStanzas.has(id);
  get('tabUnderstand').setAttribute('aria-selected', String(activeTab === 'understand'));
  get('tabPractice').setAttribute('aria-selected', String(activeTab === 'practice'));
  get('tabPractice').textContent = done ? 'Praticar ✓' : 'Praticar';
  get('understandView').hidden = activeTab !== 'understand';
  get('practiceView').hidden = activeTab !== 'practice';
  if (activeTab === 'understand') renderUnderstand();
  else renderPractice();
}
function getClozeEntry(id, lines) {
  if (!clozeState.has(id)) {
    const seed = stanzaSeeds.get(id) || 0;
    const challenge = buildClozeChallenge(lines, rows, seed);
    clozeState.set(id, {challenge, answered:false, correct:false, chosen:'', feedback:''});
  }
  return clozeState.get(id);
}
function renderPractice() {
  const container = get('practiceView');
  container.replaceChildren();
  if (!stanzaIds.length) return;
  const id = currentId();
  const lines = linesOf(id);

  // Sem vidas: oferece recarregar ou seguir em modo treino
  if (!session.practiceMode && session.lives === 0) {
    const card = document.createElement('section');
    card.className = 'challengeCard';
    const h = document.createElement('h3');
    h.textContent = 'Suas vidas acabaram';
    const p = document.createElement('p');
    p.textContent = 'Recarregue suas 3 vidas (zerando o combo atual) ou continue praticando em Modo Treino sem perder vidas.';
    const actions = document.createElement('div');
    actions.className = 'challengeActions';
    const refill = document.createElement('button');
    refill.className = 'primary';
    refill.type = 'button';
    refill.textContent = 'Recarregar ❤️❤️❤️';
    refill.onclick = () => { restoreLives(session, {practiceMode:false}); renderGameBar(); renderPractice(); };
    const free = document.createElement('button');
    free.className = 'ghost';
    free.type = 'button';
    free.textContent = 'Modo treino';
    free.onclick = () => { restoreLives(session, {practiceMode:true}); renderGameBar(); renderPractice(); };
    actions.append(refill, free);
    card.append(h, p, actions);
    container.append(card);
    return;
  }

  // Card 1: Complete o verso (LyricsTraining)
  const entry = getClozeEntry(id, lines);
  if (entry.challenge) {
    const ch = entry.challenge;
    const card = document.createElement('section');
    card.className = 'challengeCard';

    const head = document.createElement('div');
    head.className = 'challengeHead';
    const h = document.createElement('h3');
    h.textContent = 'Complete o verso (+20 XP)';
    const switcher = document.createElement('div');
    switcher.className = 'modeSwitch';
    for (const [mode, label] of [['choice', 'Alternativas'], ['type', 'Digitar']]) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'modeBtn';
      btn.textContent = label;
      btn.setAttribute('aria-pressed', String(challengeMode === mode));
      btn.onclick = () => { challengeMode = mode; renderPractice(); };
      switcher.append(btn);
    }
    head.append(h, switcher);

    const verseP = document.createElement('p');
    verseP.className = 'maskedVerse';
    verseP.lang = 'en';
    verseP.textContent = entry.answered ? ch.originalLine : ch.maskedLine;

    const tools = document.createElement('div');
    tools.className = 'challengeTools';
    const listen = document.createElement('button');
    listen.type = 'button';
    listen.className = 'ghost smallBtn';
    listen.textContent = '▶ Ouvir este verso';
    listen.disabled = !player?.ready;
    listen.onclick = () => {
      const abs = rows.indexOf(ch.row);
      if (abs >= 0) playVerse(abs, ch.row.start);
    };
    tools.append(listen);
    card.append(head, verseP, tools);

    const resolveCloze = value => {
      if (entry.answered) return;
      const ok = checkTypedAnswer(value, ch.answer);
      entry.answered = true;
      entry.correct = ok;
      entry.chosen = value;
      const res = submitGameAnswer(ok, {baseXp:20, stanzaId:id, kind:'cloze'});
      entry.feedback = ok
        ? 'Mandou bem! +' + res.gained + ' XP' + (res.combo >= 2 ? ' (Combo x' + res.combo + ')' : '')
        : 'Quase! A palavra certa era "' + ch.answer + '".' + (session.practiceMode ? '' : ' (-1 ❤️)');
      renderStanza();
    };

    if (!entry.answered) {
      if (challengeMode === 'choice') {
        const grid = document.createElement('div');
        grid.className = 'optionsGrid';
        for (const opt of ch.options) {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'optionBtn';
          btn.lang = 'en';
          btn.textContent = opt;
          btn.onclick = () => resolveCloze(opt);
          grid.append(btn);
        }
        card.append(grid);
      } else {
        const form = document.createElement('form');
        form.className = 'typeForm';
        const input = document.createElement('input');
        input.type = 'text';
        input.autocomplete = 'off';
        input.spellcheck = false;
        input.placeholder = 'Digite a palavra que falta…';
        input.setAttribute('aria-label', 'Palavra que falta no verso');
        const send = document.createElement('button');
        send.type = 'submit';
        send.className = 'primary';
        send.textContent = 'Verificar';
        form.onsubmit = event => {
          event.preventDefault();
          if (input.value.trim()) resolveCloze(input.value);
        };
        form.append(input, send);
        card.append(form);
      }
    } else {
      if (challengeMode === 'choice') {
        const grid = document.createElement('div');
        grid.className = 'optionsGrid';
        for (const opt of ch.options) {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'optionBtn';
          btn.disabled = true;
          btn.lang = 'en';
          btn.textContent = opt;
          if (checkTypedAnswer(opt, ch.answer)) btn.classList.add('is-correct');
          else if (checkTypedAnswer(opt, entry.chosen)) btn.classList.add('is-wrong');
          grid.append(btn);
        }
        card.append(grid);
      }
      const fb = document.createElement('div');
      fb.className = 'feedbackBox ' + (entry.correct ? 'ok' : 'err');
      fb.textContent = entry.feedback;
      const actions = document.createElement('div');
      actions.className = 'challengeActions';
      const another = document.createElement('button');
      another.type = 'button';
      another.className = 'ghost smallBtn';
      another.textContent = 'Outro verso';
      another.onclick = () => {
        stanzaSeeds.set(id, (stanzaSeeds.get(id) || 0) + 1);
        clozeState.delete(id);
        renderPractice();
      };
      actions.append(another);
      if (current < stanzaIds.length - 1) {
        const nextBtn = document.createElement('button');
        nextBtn.type = 'button';
        nextBtn.className = 'primary smallBtn';
        nextBtn.textContent = 'Próxima estrofe ›';
        nextBtn.onclick = () => navigateStanza(1);
        actions.append(nextBtn);
      } else if (session.correct + session.wrong > 0) {
        const scoreBtn = document.createElement('button');
        scoreBtn.type = 'button';
        scoreBtn.className = 'primary smallBtn';
        scoreBtn.textContent = 'Ver placar';
        scoreBtn.onclick = () => openSummary(session.completedStanzas.size >= session.totalStanzas);
        actions.append(scoreBtn);
      }
      card.append(fb, actions);
    }
    container.append(card);
  }

  // Card 2: Quiz de Registro usando o Raio-X do Gemini (+25 XP)
  const regCard = document.createElement('section');
  regCard.className = 'challengeCard';
  const rh = document.createElement('h3');
  rh.textContent = 'Quiz de registro · Raio-X (+25 XP)';
  regCard.append(rh);

  const aiCard = cards.get(id);
  if (!aiCard) {
    const p = document.createElement('p');
    p.textContent = 'Gere o Raio-X desta estrofe com o Gemini para liberar o desafio de registro (cotidiano, informal ou nicho).';
    const go = document.createElement('button');
    go.type = 'button';
    go.className = 'ghost smallBtn';
    go.textContent = activeRequests.has(id) ? 'Analisando…' : 'Analisar estrofe agora';
    go.disabled = activeRequests.has(id);
    go.onclick = () => { activeTab = 'understand'; panelScope = 'stanza'; renderRightPanel(); get('analyze').click(); };
    regCard.append(p, go);
  } else {
    const rState = registerState.get(id) || {answered:false, correct:false, chosen:'', feedback:''};
    const q = document.createElement('p');
    q.textContent = 'Em qual nível de registro a expressão central desta estrofe se encaixa melhor?';
    regCard.append(q);
    const list = document.createElement('div');
    list.className = 'regOptions';
    for (const [key, meta] of Object.entries(LEVELS)) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'optionBtn';
      btn.textContent = meta.dot + ' ' + meta.label + ' — ' + meta.hint;
      btn.disabled = rState.answered;
      if (rState.answered) {
        if (key === aiCard.nivel) btn.classList.add('is-correct');
        else if (key === rState.chosen) btn.classList.add('is-wrong');
      } else {
        btn.onclick = () => {
          const ok = key === aiCard.nivel;
          const res = submitGameAnswer(ok, {baseXp:25, stanzaId:id, kind:'register'});
          registerState.set(id, {
            answered:true, correct:ok, chosen:key,
            feedback: ok
              ? 'Exato! +' + res.gained + ' XP' + (res.combo >= 2 ? ' (Combo x' + res.combo + ')' : '')
              : 'O registro principal é ' + (LEVELS[aiCard.nivel]?.label || aiCard.nivel) + '.' + (session.practiceMode ? '' : ' (-1 ❤️)')
          });
          renderStanza();
        };
      }
      list.append(btn);
    }
    regCard.append(list);
    if (rState.answered) {
      const fb = document.createElement('div');
      fb.className = 'feedbackBox ' + (rState.correct ? 'ok' : 'err');
      fb.textContent = rState.feedback;
      const explain = document.createElement('p');
      explain.textContent = aiCard.registro;
      regCard.append(fb, explain);
    }
  }
  container.append(regCard);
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
get('tabUnderstand').onclick = () => { activeTab = 'understand'; renderRightPanel(); };
get('tabPractice').onclick = () => { activeTab = 'practice'; renderRightPanel(); };
get('openSummary').onclick = () => openSummary(session.completedStanzas.size >= session.totalStanzas && session.totalStanzas > 0);
get('closeSummary').onclick = () => closeSummary();
get('summaryOverlay').onclick = event => { if (event.target === get('summaryOverlay')) closeSummary(); };
get('summaryChange').onclick = () => { closeSummary(); player?.pause().catch(() => {}); show('search'); get('searchInput').focus(); };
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
    const isNew = !cards.has(id);
    cards.set(id, value);
    if (isNew) { session.xp += 10; awardXp(10); renderGameBar(); }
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
    session = createSession(stanzaIds.length);
    renderGameBar();
    get('stageStatus').textContent = '';
    renderStanza();
    return true;
  } catch (error) {
    if (token !== lessonToken) return false;
    rows = []; stanzaIds = [];
    session = createSession(0);
    renderGameBar();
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
  closeSummary();
  get('stanzaLines').replaceChildren();
  get('stanzaCounter').textContent = '';
  get('analysis').replaceChildren();
  get('practiceView').replaceChildren();
  get('analysisScope').textContent = '';
  get('backToStanza').hidden = true;
  get('analyze').hidden = true;
  get('prevStanza').disabled = true;
  get('nextStanza').disabled = true;
  renderGameBar();
}
function safeImageUrl(url) {
  return typeof url === 'string' && /^https?:\/\//i.test(url) ? url : '';
}
async function selectTrack(chosen) {
  const token = ++lessonToken; // invalida respostas pendentes da aula anterior
  track = chosen;
  verseStop = null;
  session = createSession(0);
  cards.clear();
  verseCards.clear();
  activeRequests.clear();
  verseRequests.clear();
  stanzaSeeds.clear();
  clozeState.clear();
  registerState.clear();
  summaryAutoShown = false;
  activeTab = 'understand';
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
      onReady: ready => {
        get('play').disabled = !ready;
        if (ready && get('stageStatus').textContent.includes('player')) get('stageStatus').textContent = '';
        if (activeTab === 'practice') renderPractice();
      },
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
      const saved = profile.tracks?.[item.id];
      if (saved?.rank) {
        const score = document.createElement('span');
        score.className = 'resultScore';
        score.textContent = 'Rank ' + saved.rank + ' · ' + saved.accuracy + '%';
        btn.append(score);
      }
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
