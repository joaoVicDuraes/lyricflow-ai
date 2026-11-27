---
name: lyricflow-security-review
description: >-
  Use esta skill para revisar código, diffs e configurações do LyricFlow AI sob os
  eixos de segurança, integridade de contratos, simplificação (anti-slop) e manutenção.
---

# Revisão de Código, Segurança e Simplificação — LyricFlow AI

Checklist focado nos riscos reais da stack atual do LyricFlow AI (sem ruído estilístico).

## 1. Segurança (Bloqueadores)

- **Segredos e `.env`**: nenhum segredo (`GEMINI_API_KEY`) pode ser logado, retornado em erro HTTP, incluído em bundle Vite (`VITE_*`) ou lido em testes/logs.
- **Anti-CSRF Local (`apps/api/src/app.ts`)**: toda rota mutável ou custosa (`POST /api/*`) valida `origin` e `host` em `127.0.0.1` e responde `Cache-Control: no-store`.
- **OAuth PKCE (`apps/web/src/lib/spotify.ts`)**: `state` e `code_verifier` permanecem em `sessionStorage`, são limpos após `finishLogin`, e tokens nunca migram para `localStorage` ou query strings persistidas.
- **Validação e Sanitização**: inputs de API validados por Zod com teto de tamanho; imagens externas filtradas por `safeImageUrl`; ausência de `dangerouslySetInnerHTML` ou `eval`.
- **Prompt & Output Hardening**: letras e metadados de música nunca são concatenados no `systemInstruction`; respostas do Gemini passam por validação estrutural antes de ir para cache ou cliente.

## 2. Integridade & Simplificação

- **Contratos `@lyricflow/shared`**: mudanças de tipos refletem igualmente em `shared`, `api` e `web`.
- **Complexidade Acidental**: sinalizar abstrações sem segundo uso, helpers duplicados (ex.: `seededShuffle` ou normalização de texto repetidos) e efeitos colaterais sem cleanup (`setInterval`, `SpeechRecognition`, listeners do Spotify SDK).
- **Dependências**: qualquer novo pacote em `package.json` deve ter justificativa clara e não duplicar APIs nativas do Node 22+ ou do navegador.

## 3. Saída Esperada

Liste apenas achados acionáveis ordenados por **Crítico**, **Importante** e **Sugestão opcional**, sempre com caminho de arquivo, linha e correção recomendada.
