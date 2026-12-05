# ROADMAP — ondas e próximos passos

## Feito
- **Onda 1** — fundação visual, acessibilidade e integridade pedagógica no monorepo TypeScript (React + Vite + Tailwind + Fastify + Zod).
- **Onda 1.1** — validação real com Gemini e refinamentos de distratores, ASR, `computeClipWindow` e prompts.
- **Onda 2A** (`packages/shared`) — lição guiada que ensina antes de testar; uma lição JSON adaptada a 3 camadas (`Iniciante` / `Guiado` / `Autônomo`) de forma determinística, sem nova chamada de IA.
- **Onda 2B** (`apps/api`) — `POST /api/lesson-plan` com Gemini Structured Output, validador estrutural/pedagógico e preservação de `clip` reais.
- **Onda 2C** (`apps/web`) — cliente `fetchLessonPlan`, motor/hook `SpeechSynthesis` com watchdog e exclusão mútua de áudio, `useClipPlayer`, `useSupportLevel` (*fading*) e `recommendedScaffolding` na Trilha.
- **Onda 2D** (`apps/web`) — interface modular da **Aula Guiada em 4 Atos / 8 Etapas**, `DualAudioBridge`, feedback formativo em âmbar, separação aprendizagem vs. avaliação, `SummaryModal` com Portfólio Comunicativo e `Raio-X Livre` preservado.

## Pendente (aguardando validação/autorização do dono)
- Validação real pelo dono no navegador + commit/merge da branch `onda-2ab`.
- **Onda 3** — não autorizada ainda (evoluções de retenção/revisão espaçada com `chunkHistory`, polimentos ou preparação SaaS conforme decisão do dono).

## Próximos passos
- Testar a nova Aula Guiada no navegador com músicas reais da Trilha.
- Decidir sobre commit/merge da branch `onda-2ab` e escopo da Onda 3.
- Ao concluir qualquer tarefa relevante, seguir o workflow `handoff` (ver `WORKFLOWS.md`).
