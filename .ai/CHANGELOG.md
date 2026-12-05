# CHANGELOG — tarefas concluídas por data

Base: `git log` + sessões registradas. Mais recente no topo.

## 2026-12-04
- **Onda 2B.1 + 2C + 2D (`onda-2ab`):**
  - **6 correções em `shared` + `api`:** `lesson.schemas.ts` / `lesson.service.ts` preservando `clip` e `highlightPhrase` reais e bloqueando `sentenceWithBlank` sem contexto; `guidedLesson.ts` filtrando `transferScenarios` por `focusedTargets`, alinhando `assess-beg-speaking` (`originalLine === answer`) e evitando colisão de versos/spoiler intra-avaliação; `guidedLesson.test.ts` corrigindo fixture `'cause` + novos testes TDD; `game.ts` normalizando apóstrofos curvos em `chunkHistory`.
  - **Sub-onda 2C (`apps/web`):** `fetchLessonPlan` (timeout 50s + `AbortSignal` + `clip`), `speechSynthesis.ts` + `useSpeechSynthesis.ts` (watchdog + exclusão mútua Spotify ↔ TTS ↔ Mic), `useClipPlayer.ts`, `useSupportLevel.ts` (*fading* progressivo) e `recommendedScaffolding` em `trails.ts`.
  - **Sub-onda 2D (`apps/web`):** UI completa da **Aula Guiada em 4 Atos / 8 Etapas** (`apps/web/src/components/lesson/*`, `lib/guidedUi.ts`), `SummaryModal` com Portfólio Comunicativo (`O que você aprendeu hoje`), `LessonScreen` com 2 abas limpas (`Aula Guiada` padrão na Trilha + `Raio-X Livre` intacto), feedback diagnóstico no erro avaliativo, contagem exata de etapas concluídas e reset consistente ao trocar nível de apoio.
  - **Validação:** `typecheck` verde, **97/97 testes** (`shared` 51, `api` 11, `web` 35), `build` verde, Chrome DevTools MCP (`1440×900`, `768×1024`, `390×844`) e aprovações de `code-reviewer` e `english-learning-specialist`.

## 2026-12-03
- **docs(ai): add Universal Project Memory** — criada a memória do projeto em `.ai/`
  (CONTEXT, STATE, ROADMAP, DECISIONS, HANDOFF, CHANGELOG, WORKFLOWS) e adicionada a
  ponte no fim de `AGENTS.md`. Arquivos tocados: `.ai/*` (novos) e `AGENTS.md`
  (só adição). Testes na raiz: typecheck verde; `npm test` 81 (shared 50, api 11,
  web 20). Sem mudança de código funcional.

## Commits anteriores (git `72f8ad5` e antes)
- `72f8ad5` fix(api,shared): corrige 5 ressalvas das revisões (Onda 2A+2B).
- `e99c1af` test(shared): cobre refinamentos 2 e 8 + docs Onda 2.
- `346dd03` fix(shared): `learningStepsDone` como `string[]` (Onda 2A).
- `3c2122a` chore: snapshot Onda 1.1 antes da Onda 2.
- `5e5a9c8` feat(web,shared): deck de lição hub/trilhas, correções PKCE/player e fala.
- `6f9e2f9` chore(agents): agentes nativos, skills, regras e safety guard.
- `bd65f3b` feat: migração para monorepo TypeScript.
- `d677251` feat: modo de gamificação e polish v0.1.
- `442f2f1` chore: commit inicial do LyricFlow AI v0.1.

Arquivos tocados e resultado de teste por commit antigo: não verificado (não há
registro por commit no repo). Ver `docs/onda-2/` para detalhe da Onda 2.
