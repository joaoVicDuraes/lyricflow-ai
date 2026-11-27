---
name: lyricflow-tdd-vitest
description: >-
  Use esta skill ao criar ou corrigir funcionalidades com TDD (Red-Green-Refactor)
  no monorepo LyricFlow AI usando Vitest em packages/shared, apps/api ou apps/web.
---

# TDD com Vitest — LyricFlow AI

Fluxo enxuto de desenvolvimento guiado por testes adaptado à estrutura de workspaces do LyricFlow AI.

## Ciclo Obrigatório

1. **Red**: escreva primeiro o teste unitário ou de integração que falha reproduzindo o bug ou requisito.
2. **Green**: implemente a menor mudança necessária para o teste passar.
3. **Refactor**: simplifique duplicações e tipos mantendo todos os testes verdes.

## Padrões por Pacote

- **`packages/shared`**: teste funções puras (`lrc`, `game`, `excerptSelector`, `lessonDeck`) com entradas determinísticas (`seed` fixo, datas explícitas em `recordXp`, `StorageLike` em memória).
  - Sempre execute `npm --workspace @lyricflow/shared run build` após editar `shared` para atualizar `dist/` consumido por `api` e `web`.
- **`apps/api`**:
  - Rotas HTTP: use `buildApp({ lessonService: mockService })` + `app.inject(...)` em `src/app.test.ts`. Teste status 200, 400 (Zod), 403 (anti-CSRF) e 404/413 quando aplicável.
  - Serviços: use `createLessonService({ request: mockFetch, cacheDir: tempDir, key: 'test-key' })` em `src/services/lesson.service.test.ts` (nunca chame LRCLIB ou Gemini reais).
- **`apps/web`**:
  - Mantenha mocks isolados de `sessionStorage`, `localStorage`, `location`, `fetch` e `window.Spotify.Player` (como em `src/lib/spotify.test.ts`).
  - Limpe timers e listeners em todo teste assíncrono.

## Teardown Garantido (`try/finally` e `afterEach`)

- **Instâncias e arquivos temporários**: sempre encerre `await app.close()` e remova `mkdtemp` em `try/finally` ou `afterEach` (nunca apenas no fim do bloco `it`).
- **Estado global e timers**: restaure mocks globais (`vi.unstubAllGlobals()` / `afterEach`) e limpe `setInterval`/fake timers mesmo quando uma asserção falhar.
- **Servidores locais de fumaça**: se um comando iniciar Fastify/Vite localmente para teste HTTP/browser, envolva o probe em `try/finally` para encerrar apenas o PID iniciado por aquele comando, sem matar processos compartilhados.

## Validação Final

Rode em um único comando ao encerrar o ciclo:
`npm run typecheck && npm test`
