# STATE — estado atual

- Branch: `onda-2ab`
- HEAD (antes deste commit): `72f8ad5` — "fix(api,shared): corrige 5 ressalvas das
  revisoes (Onda 2A+2B)"
- Base da tarefa: `72f8ad5`

## Feito
- Onda 1 e 1.1: parser LRC, estrofes, gamificação, seletor de trechos, deck.
- Onda 2A (`packages/shared`): lição guiada (`selectGuidedAnchors`,
  `assembleGuidedLesson`, `getScaffoldingConfig`, `buildFallbackGuidedLesson`),
  separação `learning` vs `assessment`.
- Onda 2B (`apps/api`): `POST /api/lesson-plan` com Gemini Structured Output,
  validador `isValidGuidedLessonContent`, guardrails preservados.
- 5 ressalvas das revisões técnica e pedagógica corrigidas (ver `docs/onda-2/`).

## Pendente
- Onda 2C e 2D: não autorizadas ainda. Ver `ROADMAP.md`.

## Último resultado de teste
- Data: 2026-12-03.
- Comandos na raiz: `npm run typecheck` e `npm test`.
- `npm run typecheck`: verde (shared, api, web).
- `npm test`: 81 testes passaram — shared 50, api 11, web 20.
- Fonte: execução real nesta sessão nesta máquina.
