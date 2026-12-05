# WORKFLOWS — como usar a memória

Quatro workflows. Cada um definido uma vez aqui.

## resume (início de sessão)
Ler, nesta ordem: `CONTEXT.md`, `STATE.md`, `HANDOFF.md`.

## handoff (antes de encerrar)
Atualizar `STATE.md`, `HANDOFF.md` e `CHANGELOG.md` antes de encerrar.

## status
Resumir `STATE.md` junto com a saída de `git status` e `git log`.

## audit
Conferir se `STATE.md` e `CHANGELOG.md` batem com o git (branch, HEAD, commits).
Apontar diferenças; não corrigir sem avisar.

## Regras

1. **Atualização incremental**: ao concluir uma tarefa relevante, atualizar `STATE.md`
   e `CHANGELOG.md` na mesma entrega. Atualizar `HANDOFF.md` quando trocar de agente
   ou de plataforma.
2. **Anti-segredo**: nunca escrever credenciais, tokens, chaves ou conteúdo de `.env`
   em `.ai/`.
