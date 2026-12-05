# CONTEXT — LyricFlow AI

Plataforma para aprender inglês com músicas: busca faixa no Spotify, mostra a letra
sincronizada da LRCLIB por estrofe, analisa com Gemini (Raio-X) e pratica com
gamificação. Fase 1, sem banco de dados.

## Stack
- Monorepo TypeScript, `npm workspaces`, Node.js 22+ ESM.
- Testes e build com Vitest + tsc.

## Estrutura
- `packages/shared` (`@lyricflow/shared`): tipos de domínio, parser LRC/estrofes,
  motor de gamificação, seletor de trechos, gerador de deck e lição guiada.
- `apps/api` (`@lyricflow/api`): Fastify 5 + Zod 3 + LRCLIB + Gemini REST + cache
  atômico em `.cache/analyses/`.
- `apps/web` (`@lyricflow/web`): React 19 + Vite 6 + Tailwind v4 + Spotify PKCE +
  Web Playback SDK + Web Speech API.

## Invariantes
1. Fonte única de contratos: tipos compartilhados vivem em
   `packages/shared/src/types.ts`, exportados por `index.ts`.
2. Loopback estrito `127.0.0.1` (PKCE e anti-CSRF local dependem disso).
3. Sem banco de dados na Fase 1: `localStorage` (`lyricflow.profile.v1`) no cliente,
   cache JSON atômico em `.cache/analyses/` no servidor.
4. Sem dependências desnecessárias.

## Regras de engenharia e guardrails
Não repetidas aqui. Ver `AGENTS.md` na raiz (fonte única das regras de engenharia,
segurança e uso de agentes).
