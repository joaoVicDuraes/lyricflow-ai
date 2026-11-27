# LyricFlow AI

Aula de inglês em português a partir da música que você escolher no Spotify. Busque uma faixa, ouça a letra sincronizada da LRCLIB dividida em estrofes, destrinche cada trecho com o **Raio-X do Gemini** e pratique com desafios gamificados (**Complete o verso**, **Quiz de registro**, vidas, combo, XP, nível e ofensiva diária).

## Rodar localmente

Com **Node.js 22 ou superior**, abra um terminal nesta pasta e execute:

```powershell
node --env-file=.env server.js
```

(Ou use o atalho `Iniciar-LyricFlow.cmd` no Windows.)

Abra o endereço exibido no terminal (`http://127.0.0.1:4173`). Se a porta estiver ocupada, o servidor tenta automaticamente até `4183`. Acessos via `localhost` são redirecionados para `127.0.0.1`.

Para rodar a suíte de testes unitários:

```powershell
node --test
```

O projeto usa módulos JavaScript nativos e roda sem instalar pacotes externos.

## Como usar

1. Inicie o servidor e abra o endereço impresso com `127.0.0.1`.
2. No [Spotify Developer Dashboard](https://developer.spotify.com/dashboard), crie ou edite seu aplicativo. Selecione **Web API** e **Web Playback SDK** e cadastre o **Redirect URI** exato exibido na tela de conexão (incluindo porta e barra final).
3. Cole o **Client ID** e clique em **Entrar com Spotify**. A autenticação usa **PKCE** (dispensa Client Secret) e exige conta **Spotify Premium**. Em modo de desenvolvimento, autorize sua conta de teste no Dashboard.
4. Busque a música que deseja estudar e escolha uma das faixas retornadas. A reprodução é transferida para o dispositivo **LyricFlow AI** na aba do navegador.
5. Na tela de aula:
   - **Ouvir:** acompanhe a letra sincronizada estrofe por estrofe ou clique em qualquer verso para ouvir **somente aquele verso**. Desmarque **Acompanhar** para navegar livremente.
   - **Entender (Raio-X):** clique em **Analisar esta estrofe** para gerar sentido, pistas de escuta (*connected speech*), registro (`Cotidiano`, `Informal` ou `Nicho`), 2 exemplos originais e notas linha a linha. Você também pode clicar em **Este verso** para aprofundar um verso específico.
   - **Praticar (Gamificação):** alterne para a aba **Praticar** para resolver o desafio **Complete o verso** (múltipla escolha ou digitação, com botão para ouvir o verso) e o **Quiz de registro** usando o Raio-X do Gemini.
   - **Progressão:** acumule **XP**, mantenha sua **ofensiva diária (🔥)**, gerencie suas **vidas (❤️❤️❤️)** (ou ative o **Modo treino**), construa **combos** e veja o **Placar da aula** com precisão e Rank (`S / A / B / C`). Seu nível, streak e melhores notas por música ficam salvos no navegador (`localStorage`).

## Raio-X com Gemini

Crie uma chave no [Google AI Studio](https://aistudio.google.com/) e adicione um arquivo `.env` local na pasta do projeto:

```env
GEMINI_API_KEY=sua_chave
GEMINI_MODEL=gemini-2.5-flash
GEMINI_FALLBACK_MODEL=gemini-2.5-flash-lite
```

- Mantenha o `.env` apenas na sua máquina (ele está no `.gitignore`).
- `GEMINI_MODEL` define o modelo principal; `GEMINI_FALLBACK_MODEL` define o modelo alternativo usado automaticamente em caso de indisponibilidade temporária (`503`).
- Os cards validados ficam em `.cache/analyses/` e são reutilizados em estrofes idênticas.
- A busca de letras tenta primeiro `/api/get` na LRCLIB e, se a faixa tiver sufixos de versão (como *Remaster* ou *Radio Edit*), faz fallback automático em `/api/search` escolhendo o melhor candidato sincronizado por duração.

## Arquivos do projeto

- `server.js` — servidor HTTP local, proteção de origem, redirecionamento `localhost → 127.0.0.1` e rotas `/api/lyrics` e `/api/analysis`.
- `analysis.js` — integração com LRCLIB (com fallback de busca), chamada estruturada ao Gemini e cache atômico em disco.
- `dist/index.html` e `dist/style.css` — interface responsiva (conectar, buscar, aula, HUD de progresso e placar).
- `dist/lesson.js` — leitura dos tempos LRC e divisão em estrofes de até 6 versos.
- `dist/spotify.js` — login PKCE, busca de faixas e controle do Web Playback SDK.
- `dist/game.js` — motor de gamificação (clozes, vidas, combo, XP, nível, streak e cálculo de rank).
- `dist/app.js` — orquestração das telas, sincronização com o player, análises e prática gamificada.
- `*.test.js` — testes unitários nativos (`lesson`, `stanza`, `spotify`, `analysis` e `game`).
