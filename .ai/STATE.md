# STATE — estado atual

- Branch: `onda-2ab`
- Base da tarefa: `34f6188` — "docs(ai): add Universal Project Memory" (Onda 2B.1 + 2C + 2D commitada e enviada para `origin/onda-2ab`).

## Feito
- Onda 1 e 1.1: parser LRC, estrofes, gamificação, seletor de trechos, deck.
- Onda 2A (`packages/shared`): lição guiada (`selectGuidedAnchors`, `assembleGuidedLesson`, `getScaffoldingConfig`, `buildFallbackGuidedLesson`), separação `learning` vs `assessment`.
- Onda 2B (`apps/api`): `POST /api/lesson-plan` com Gemini Structured Output, validador `isValidGuidedLessonContent`, guardrails preservados.
- **Refinamento 2A+2B (6 achados da revisão multiagente):** preservação de `clip`/`highlightPhrase` no `POST /api/lesson-plan`, filtro de `transferScenarios` por `focusedTargets`, alinhamento de `assess-beg-speaking` (`originalLine === answer`), prevenção de colisão de versos/spoiler intra-avaliação, bloqueio de `sentenceWithBlank` vazia e correção da fixture `'cause` + edge cases.
- **Onda 2C (`apps/web`):** `fetchLessonPlan` (timeout 50s + `AbortSignal` + `clip` real), motor/hook `SpeechSynthesis` com watchdog e exclusão mútua Spotify ↔ TTS ↔ Mic, extração de `useClipPlayer`, `useSupportLevel` (com *fading* progressivo) e `recommendedScaffolding` em `trails.ts`.
- **Onda 2D (`apps/web`):** UI modular da **Aula Guiada em 4 Atos / 8 Etapas** (`DualAudioBridge`, `GuidedLessonHeader`, `Act1Opening`, `Act2UnlockCards`, `Act3PracticeFlow`, `Act4TransferAndSummary`, `GuidedLessonView`), `SummaryModal` com Portfólio Comunicativo (`O que você aprendeu hoje`), 2 abas limpas (`Aula Guiada` padrão na Trilha + `Raio-X Livre` preservado) e validação ao vivo no Chrome DevTools MCP (`1440×900`, `768×1024`, `390×844`).

## Pendente
- Commit/merge da branch `onda-2ab` (aguardando revisão e autorização do dono; não fazer push sem pedir).
- Onda 3 (não autorizada ainda). Ver `ROADMAP.md`.

## Último resultado de teste
- Data: 2026-12-04.
- Comandos na raiz: `npm.cmd run typecheck`, `npm.cmd test`, `npm.cmd run build`.
- `npm.cmd run typecheck`: verde (`shared`, `api`, `web`).
- `npm.cmd test`: **97/97 testes passaram** — `shared` 51, `api` 11, `web` 35.
- `npm.cmd run build`: verde (`shared`, `api`, `web` Vite build).
- Revisões finais: `code-reviewer` (**Aprovado**, ressalvas importantes já corrigidas) e `english-learning-specialist` (**Aprovado**, 0 bloqueadores).
- Validação visual: Chrome DevTools MCP em `1440×900`, `768×1024` e `390×844` (0 erros de console, 0 overflow horizontal).
