# Regras do Backend (`@lyricflow/api`)

Escopo: `apps/api/` (Node.js 22+ ESM, Fastify 5, Zod 3, `@fastify/static`).

## Padrões Obrigatórios

- **Validação de entrada**: toda rota `POST /api/*` deve validar `req.body` com schemas Zod em `src/schemas/` antes de chamar services.
- **Proteção anti-CSRF local**: preservar a validação de `origin` e `host` (`127.0.0.1`) no hook `preHandler` em `src/app.ts` enquanto a API operar em modo local.
- **Headers de cache**: respostas de API devem manter `Cache-Control: no-store`.
- **Resiliência externa**: toda chamada `fetch` para LRCLIB ou Gemini deve ter `AbortSignal.timeout(...)`, tratamento de status HTTP (incluindo fallback `503` e `429`) e cancelamento de `res.body` em respostas de erro.
- **Cache atômico**: gravar em `.cache/analyses/` sempre via arquivo temporário + `rename` + limpeza em `finally`, com chave SHA-256 incluindo modelo, prompt, schema e contexto.
- **Injeção de dependência para testes**: manter `buildApp({ lessonService })` e `createLessonService({ request, key, model, fallbackModel, cacheDir })` testáveis sem chamadas reais de rede.

## Verificação

- Sempre executar `npm --workspace @lyricflow/api run typecheck && npm --workspace @lyricflow/api run test` após alterações.
- Novos endpoints ou mudanças de validação devem adicionar testes com `app.inject` em `src/app.test.ts` ou testes de serviço em `src/services/*.test.ts`.
