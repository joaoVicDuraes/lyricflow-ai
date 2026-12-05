# LyricFlow AI — Diretrizes Globais do Monorepo

Este repositório é um monorepo TypeScript (`npm workspaces`, Node.js 22+ ESM) para aprender inglês com músicas do Spotify, letras sincronizadas da LRCLIB e análises com Gemini.

## Mapa do Monorepo

- `packages/shared` (`@lyricflow/shared`): tipos de domínio, parser LRC/estrofes, motor de gamificação (`localStorage`), seletor de trechos e gerador de deck (Reading, Listening, Speaking, Writing).
- `apps/api` (`@lyricflow/api`): Fastify 5 + Zod 3 + LRCLIB + Gemini REST API + cache atômico em `.cache/analyses/`.
- `apps/web` (`@lyricflow/web`): React 19 + Vite 6 + Tailwind CSS v4 + Spotify PKCE / Web Playback SDK + Web Speech API.

## Comandos Oficiais

- Validar tipos em todo o monorepo: `npm run typecheck`
- Rodar toda a suíte Vitest: `npm test`
- Build completo (obrigatório compilar `@lyricflow/shared` antes de `api` e `web`): `npm run build`
- Desenvolvimento local (`127.0.0.1:4174` API + `127.0.0.1:4173` Web): `npm run dev`

## Invariantes Arquiteturais

1. **Fonte única de contratos**: tipos compartilhados entre frontend e backend vivem exclusivamente em `packages/shared/src/types.ts` e são exportados por `packages/shared/src/index.ts`.
2. **Loopback estrito (`127.0.0.1`)**: Spotify PKCE e a proteção anti-CSRF local dependem de `127.0.0.1` (nunca trocar para `localhost` sem atualizar Redirect URI e hooks de origem).
3. **Sem banco de dados na Fase 1**: persistência atual é `localStorage` (`lyricflow.profile.v1`) no cliente e cache JSON atômico em `.cache/analyses/` no servidor. Não introduzir ORM/DB sem plano explícito aprovado.
4. **Sem dependências desnecessárias**: preferir APIs nativas do Node 22+, Web APIs e pacotes já instalados. Qualquer nova dependência exige justificativa clara e aprovação do usuário.

## Segurança e Higiene

- Nunca ler, imprimir, logar ou commitar segredos de `.env` (especialmente `GEMINI_API_KEY`).
- Nunca editar arquivos gerados em `.cache/analyses/` manualmente.
- Nunca executar scripts externos (`curl | sh`, `npx` desconhecido) sem revisão explícita do usuário.

## Ciclo de Vida de Recursos (MCP, Navegador e Processos)

- **Propriedade estrita**: feche apenas abas (`pageId`), traces, snapshots ou processos que o próprio agente criou; nunca encerre instâncias de navegador/MCP ou servidores locais compartilhados por outros agentes.
- **Liberação garantida**: use `try/finally` (ou `afterEach` em testes) para encerrar instâncias Fastify (`app.close()`), servidores de teste nas portas `4173`/`4174`, diretórios temporários, timers, listeners e streams HTTP (`res.body?.cancel()`).
- **Chrome DevTools MCP**: execute `list_pages` antes de operar; só feche via `close_page` abas criadas pelo agente (e nunca a última aba aberta); finalize traces ativos e libere snapshots com `close_heapsnapshot` mesmo em falhas.

## Economia de Tokens e Uso de Agentes

- Delegar tarefas focadas aos agentes em `.agents/agents/` respeitando o escopo de cada camada (`architect`, `frontend-engineer`, `backend-engineer`, `database-architect`, `qa-test-engineer`, `code-reviewer`).
- Usar o agente `code-reviewer` (somente leitura) antes de encerrar mudanças multi-arquivo ou críticas de segurança.
- Manter respostas, diffs e logs objetivos; evitar re-ler arquivos já conhecidos e inalterados.

## Memória do Projeto (UPM — `.ai/`)

Memória única do projeto para Codex, Antigravity e Kiro (todos leem este arquivo).

- No início de cada sessão, rode o workflow `resume` de `.ai/WORKFLOWS.md`
  (ler `.ai/CONTEXT.md`, `.ai/STATE.md`, `.ai/HANDOFF.md`).
- Ao concluir uma tarefa relevante, rode o workflow `handoff`
  (atualizar `.ai/STATE.md`, `.ai/HANDOFF.md` e `.ai/CHANGELOG.md`).
- `.ai/` nunca recebe segredos (credenciais, tokens, chaves ou conteúdo de `.env`).
