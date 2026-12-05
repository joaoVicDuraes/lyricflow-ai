# Onda 2 — Sub-ondas 2A (packages/shared) e 2B (apps/api)

Aula guiada de inglês orientada a músicas, que **ensina antes de avaliar** e adapta uma
mesma lição gerada a três camadas de apoio (Iniciante / Guiado / Autônomo).

## O que 2A e 2B entregam

**2A — `packages/shared` (lógica de domínio)**
- `selectGuidedAnchors`: escolhe 1–4 versos-âncora coesos, reaproveitando os filtros de
  higiene/pontuação da Onda 1.1 (sem intros, interjeições soltas ou typos).
- `assembleGuidedLesson`: monta o `GuidedLessonPlan` completo (4 Atos / 8 Etapas)
  adaptando o **mesmo** `GuidedLessonAiContent` aos 3 níveis, de forma determinística,
  **sem nova chamada de IA**.
- `getScaffoldingConfig`: parâmetros por camada (TTS 0,75/0,9/1,0×, tradução
  ligada/desligada, nº de alvos em foco, fast-track).
- `buildFallbackGuidedLesson`: fallback transparente offline (sem IA) que ainda ensina
  antes de testar e não inventa traduções.
- Separação estrita `role: learning` vs `role: assessment`; `learningStepsDone` como
  `string[]` (sobrevive a JSON/localStorage).

**2B — `apps/api` (servidor Fastify)**
- `POST /api/lesson-plan`: âncoras pelo seletor compartilhado + Gemini Structured
  Output, com `GUIDED_LESSON_PROMPT`, schema `responseJsonSchema` e validador
  `isValidGuidedLessonContent` (ancoragem literal do chunk, contagem de
  `lineTranslationsPt` = nº de âncoras, CEFR com disclaimer, 2 distratores distintos).
- Guardrails preservados: anti-CSRF `127.0.0.1`, `Cache-Control: no-store`,
  `AbortSignal.timeout`, fallback de modelo em 503, cache atômico SHA-256 em
  `.cache/analyses/`.

## Refinamentos do dono: já atendidos vs. corrigidos

| # | Refinamento | Situação |
|---|---|---|
| 1 | Funciona para alunos com inglês zero/quase zero | **Já atendido** (camada Iniciante: tradução ligada, 0,75×, dicas) |
| 2 | Aulas podem ter 1–2 alvos para iniciante absoluto | **Já atendido** (schema `minItems:1`, validador, `getScaffoldingConfig`, fallback); **cobertura de teste adicionada** |
| 3 | Sem nº fixo de exercícios e sem duração obrigatória | **Já atendido** (nenhuma regra de duração na lógica/prompt) |
| 4 | Explicação, exemplos resolvidos e prática guiada primeiro | **Já atendido** (etapas 1–5 `learning` antes das 6–7 `assessment`) |
| 5 | Sem simplificação gramatical como regra universal | **Já atendido** (`GUIDED_LESSON_PROMPT` regra 1) |
| 6 | Sem afirmações acústicas sobre a gravação | **Já atendido** (`GUIDED_LESSON_PROMPT` regra 2 — epistemologia estrita do áudio) |
| 7 | CEFR é estimativa justificada, nunca certificação | **Já atendido** (`cefrEstimate` + `disclaimerPt`; validador exige disclaimer) |
| 8 | Fallback transparente que ensina antes de testar (sem quiz de adivinhação) | **Já atendido**; **cobertura de teste adicionada** (ordem ensina-antes-de-testar nos 3 níveis) |
| 9 | Separação learning vs assessment intacta | **Já atendido** (testado na suíte 2A) |
| 10 | Uma lição JSON serve as 3 camadas, adaptação determinística no shared | **Já atendido** (`assembleGuidedLesson`) |

**Cobertura de teste anterior (rodada 2A/2B):** dois testes novos em
`packages/shared/src/guidedLesson.test.ts` cobriram os refinamentos 2 (aula de 1 alvo) e
8 (fallback ensina antes de testar nos 3 níveis).

## Ressalvas corrigidas (revisões técnica e pedagógica)

Esta rodada fechou as 5 ressalvas apontadas pelas revisões. Para cada uma há teste Vitest.

| # | Ressalva | Correção | Arquivo | Teste |
|---|---|---|---|---|
| 1 | Transferência não ancorada: `transferScenarios` só validava `excerptIndex` e `_____`, podendo avaliar um chunk nunca ensinado | `isValidGuidedLessonContent` agora exige que `targetChunk` corresponda a algum `targets[].chunk` ensinado (normalizado por `normOptionKey`) e que `answer` seja coerente com ele; rejeita com **502** como os demais casos | `apps/api/src/services/lesson.service.ts` | `lesson.service.test.ts` (casos 3b e 3c) |
| 2 | Modelos padrão inexistentes (`gemini-3.8-flash` / `gemini-3.5-flash-lite`) | defaults trocados para os do README: `gemini-2.5-flash` e `gemini-2.5-flash-lite` (o `.env` não foi tocado) | `apps/api/src/services/lesson.service.ts` | validado nas chamadas reais (200) |
| 3 | Distratores do fallback com `reasonPt` circular | cada `reasonPt` agora explica de forma simples e honesta por que a opção está errada naquele verso (ex.: "não aparece neste verso; ouça de novo o trecho"), sem regra universal e sem afirmar nada sobre o áudio | `packages/shared/src/guidedLesson.ts` | `guidedLesson.test.ts` (ressalva 3) |
| 4 | Pista fonética do fallback vazia | `phoneticGuidePt` nunca é vazio: pista determinística para padrões conhecidos (contrações, `'cause` → /kəz/ "câz", `-ed`, `th`, /ʌ/) ou aviso transparente de que a pista detalhada só vem com a IA | `packages/shared/src/guidedLesson.ts` | `guidedLesson.test.ts` (ressalva 4) |
| 5 | CEFR sem justificativa coerente (Blinding Lights dizia A2 com present perfect no trecho) | `GUIDED_LESSON_PROMPT` reforçado: `rationalePt` deve citar nominalmente as estruturas/palavras do trecho e o nível deve ser coerente com a estrutura mais difícil ensinada | `apps/api/src/services/lesson.service.ts` | `lesson.service.test.ts` (assert do prompt) |

## Resultados de teste e build

Executados na raiz do repositório:

- `npm run typecheck` — **verde** (shared, api, web).
- `npm test` — **verde**, **81 testes**: shared 50 (+2 novos desta rodada), api 11, web 20.
- `npm run build` — **verde** (shared → api → web; Vite build OK).

## Aulas reais geradas (chamadas reais de Gemini para 2 músicas)

Regeradas nesta rodada pelo caminho oficial (servidor em `127.0.0.1`, `POST /api/lesson-plan`
com `Origin` 127.0.0.1; chave lida do `.env` pelo servidor; nenhum segredo foi lido,
impresso ou commitado). Como o `GUIDED_LESSON_PROMPT` mudou, o hash do cache mudou e as
duas músicas foram geradas de novo.

| Música | Resultado da chamada | Modelo | Observação |
|---|---|---|---|
| Blinding Lights — The Weeknd | **HTTP 200** (1 chamada) | `gemini-2.5-flash` | Lição **B1** real com 2 alvos; CEFR agora coerente com o present perfect (ressalva 5) |
| Count on Me — Bruno Mars | **HTTP 200** (1 chamada) | `gemini-2.5-flash` | Lição **A2** real com 2 alvos (`count on`, `I'll be there`); o 502 anterior do upstream não se repetiu |

- [`aulas/blinding-lights.md`](./aulas/blinding-lights.md) + [`aulas/blinding-lights.json`](./aulas/blinding-lights.json) (JSON validado real)
- [`aulas/count-on-me.md`](./aulas/count-on-me.md) + [`aulas/count-on-me.json`](./aulas/count-on-me.json) (JSON validado real)

Cada doc mostra a lição completa e uma seção de como o **mesmo** conteúdo se adapta a
Iniciante / Guiado / Autônomo, produzida pelo código de adaptação compartilhado.
