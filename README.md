# LyricFlow AI

Plataforma estilo SaaS para aprender inglês com músicas do Spotify. Busque uma faixa, ouça a letra sincronizada da LRCLIB dividida em estrofes, estude com o **Raio-X do Gemini** e pratique com desafios gamificados (**Complete o verso**, **Quiz de registro**, vidas, combo, XP, nível, ofensiva diária e placar).

> A versão protótipo original em JavaScript puro (zero dependências) está preservada na tag Git `v0.1.0`.

## Arquitetura (Fase 1 — Monorepo TypeScript)

```text
LyricFlow/
├── packages/shared/   # Tipos, parser LRC/estrofes e motor de gamificação (@lyricflow/shared)
├── apps/api/          # Backend Node.js + Fastify + Zod + LRCLIB + Gemini (@lyricflow/api)
└── apps/web/          # Frontend React 19 + Vite + TypeScript + Tailwind CSS (@lyricflow/web)
```

## Como rodar localmente

Requer **Node.js 22+** (com `npm`).

1. Instale as dependências do monorepo:

```powershell
npm install
```

2. Configure o arquivo `.env` na raiz da pasta `LyricFlow`:

```env
GEMINI_API_KEY=sua_chave
GEMINI_MODEL=gemini-2.5-flash
GEMINI_FALLBACK_MODEL=gemini-2.5-flash-lite
```

3. Inicie o ambiente de desenvolvimento (API em `127.0.0.1:4174` + Web em `http://127.0.0.1:4173` com proxy `/api`):

```powershell
npm run dev
```

*(Ou clique duas vezes em `Iniciar-LyricFlow.cmd` no Windows.)*

### Build e produção local

```powershell
npm run build
npm start
```

Em modo produção (`npm start`), o Fastify serve o bundle compilado de `apps/web/dist` e a API na mesma porta (`http://127.0.0.1:4173`).

### Testes e verificação de tipos

```powershell
npm run typecheck
npm test
```

## Configuração do Spotify

1. No [Spotify Developer Dashboard](https://developer.spotify.com/dashboard), crie ou edite seu app com **Web API** e **Web Playback SDK**.
2. Cadastre o **Redirect URI** `http://127.0.0.1:4173/` (com a barra final).
3. Cole o **Client ID** (32 caracteres) na tela inicial e entre com uma conta **Spotify Premium**. A autenticação usa **PKCE** (dispensa Client Secret).

## Funcionalidades

- **Ouvir:** letra sincronizada por estrofe (com fallback `/api/search` na LRCLIB para faixas *Remaster* / *Edit*) e reprodução isolada de um único verso.
- **Entender (Raio-X com Gemini):** sentido da estrofe, pistas de escuta (*connected speech*), classificação de registro (`Cotidiano`, `Informal` ou `Nicho`), 2 exemplos originais, tradução linha a linha e aprofundamento individual por verso — com cache atômico em `.cache/analyses/`.
- **Praticar (Gamificação):** desafio *Complete o verso* (múltipla escolha ou digitação + áudio do verso), *Quiz de registro* usando o Raio-X, sistema de vidas (`❤️❤️❤️` ou Modo treino), combo, XP, nível, ofensiva diária (🔥) e placar com Rank (`S / A / B / C`).
