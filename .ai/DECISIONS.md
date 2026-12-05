# DECISIONS — registro de decisões (ADR curto)

Formato: decisão · motivo · fonte. Só decisões com evidência no repo, no git ou em
`docs/onda-2/`.

## 2026-12-03 — Criar a Universal Project Memory (UPM) em `.ai/`
- Decisão: memória do projeto em `.ai/`, igual para Codex, Antigravity e Kiro; ponte
  curta no fim de `AGENTS.md`.
- Motivo: o dono alterna entre as três plataformas por limite de créditos e quer uma
  memória única.
- Fonte: esta tarefa (commit "docs(ai): add Universal Project Memory").

## Migração para monorepo TypeScript
- Decisão: React + Vite + Tailwind + Fastify + Zod em `npm workspaces`.
- Motivo: evoluir o protótipo v0.1 para uma base tipada e modular.
- Fonte: git `bd65f3b`, `README.md`.

## Sem banco de dados na Fase 1
- Decisão: persistência em `localStorage` no cliente e cache JSON atômico em
  `.cache/analyses/` no servidor.
- Motivo: simplicidade na Fase 1.
- Fonte: `AGENTS.md` (invariante 3).

## Loopback estrito `127.0.0.1`
- Decisão: usar `127.0.0.1`, nunca `localhost`.
- Motivo: Spotify PKCE e anti-CSRF local dependem da origem exata.
- Fonte: `AGENTS.md` (invariante 2), `README.md`.

## Modelos Gemini padrão
- Decisão: `gemini-2.5-flash` e `gemini-2.5-flash-lite`.
- Motivo: corrigir defaults inexistentes apontados na revisão (ressalva 2).
- Fonte: `docs/onda-2/README.md`, git `72f8ad5`.
