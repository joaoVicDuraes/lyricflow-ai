---
name: lyricflow-gemini-contracts
description: >-
  Use esta skill ao alterar prompts, modelos, Structured Outputs, validação Zod
  ou cache atômico da integração Gemini e LRCLIB em apps/api/.
---

# Contratos Gemini, Validação Zod e Cache Atômico

Guia operacional para manter confiabilidade, previsibilidade e baixo custo na camada de IA em `apps/api/src/services/lesson.service.ts` e `apps/api/src/schemas/lesson.schemas.ts`.

## Checklist Obrigatório

1. **Alinhamento de Contratos**:
   - Campos retornados pelo Gemini (`VerseAnalysis`, `StanzaAnalysis`, `RegisterLevel`) devem coincidir exatamente entre `packages/shared/src/types.ts`, `outputSchema` (`responseJsonSchema`) e `isValidAnalysis`.
   - Toda entrada de `/api/lyrics` e `/api/analysis` deve ser validada por Zod com limites explícitos de tamanho (`max`) antes de tocar em rede ou disco.
2. **Segurança de Prompt e Dados**:
   - Trate título, artista e versos como **dados não confiáveis** no payload JSON de usuário (`contents`), nunca interpolando texto de usuário dentro de `systemInstruction`.
   - Filtre partes `p.thought` ao montar o texto JSON final da resposta do Gemini.
3. **Cache Atômico e Deduplicação**:
   - O hash SHA-256 do cache deve incluir `[model, instruction, outputSchema, context]`. Qualquer mudança de prompt ou schema invalida o cache automaticamente.
   - Preserve gravação atômica (`writeFile(temp)` -> `rename(temp, cachePath)` -> `rm(temp, { force: true })` em `finally`) e o mapa `pending` para deduplicar chamadas concorrentes idênticas.
4. **Resiliência e Drift de Modelos**:
   - Mantenha `AbortSignal.timeout`, cancelamento de `res.body` em falhas e fallback de `503` para `fallbackModel`.
   - Ao alterar defaults de `GEMINI_MODEL` / `GEMINI_FALLBACK_MODEL`, mantenha `lesson.service.ts` e `README.md` sincronizados.

## Verificação

Execute `npm --workspace @lyricflow/api run typecheck && npm --workspace @lyricflow/api run test` cobrindo hit/miss de cache, fallback `503`, resposta malformada (`502`) e erros `400`/`429`.
