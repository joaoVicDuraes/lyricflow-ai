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

**Correção aplicada nesta rodada:** nenhuma alteração de lógica foi necessária — o
código já satisfazia os 10 refinamentos. A lacuna real era de **cobertura de teste**
para os refinamentos 2 e 8, fechada em
`packages/shared/src/guidedLesson.test.ts` com dois testes novos:
1. *fallback ENSINA ANTES DE TESTAR* nos 3 níveis (apresentação de conteúdo e exemplos
   resolvidos antes de qualquer avaliação; prática guiada antes da independente; CEFR
   declarada só como estimativa);
2. *aula de 1 único alvo* (iniciante absoluto) monta um plano válido que ensina antes
   de avaliar, tanto via `assembleGuidedLesson` quanto via fallback de 1 âncora.

## Resultados de teste e build

Executados na raiz do repositório:

- `npm run typecheck` — **verde** (shared, api, web).
- `npm test` — **verde**, **79 testes**: shared 48 (era 46; +2 novos), api 11, web 20.
- `npm run build` — **verde** (shared → api → web; Vite build OK).

## Aulas reais geradas (chamadas reais de Gemini aprovadas para 2 músicas)

Geradas pelo caminho oficial (servidor em `127.0.0.1`, chave lida do `.env` pelo
servidor; nenhum segredo foi lido, impresso ou commitado).

| Música | Resultado da chamada | Observação |
|---|---|---|
| Blinding Lights — The Weeknd | **HTTP 200** (cache miss, gravado em `.cache/analyses/`) | Lição A2 real com 1 alvo (`on my own`) |
| Count on Me — Bruno Mars | **HTTP 502** (upstream do Google, 2 tentativas) | Usado o **fallback transparente**; falha documentada |

- [`aulas/blinding-lights.md`](./aulas/blinding-lights.md) + [`aulas/blinding-lights.json`](./aulas/blinding-lights.json) (JSON validado real)
- [`aulas/count-on-me.md`](./aulas/count-on-me.md) + [`aulas/count-on-me.json`](./aulas/count-on-me.json) (fallback nas 3 camadas)

Cada doc mostra a lição completa e uma seção de como o **mesmo** conteúdo se adapta a
Iniciante / Guiado / Autônomo, produzida pelo código de adaptação compartilhado.
