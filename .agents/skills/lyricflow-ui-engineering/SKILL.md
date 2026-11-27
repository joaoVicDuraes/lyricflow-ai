---
name: lyricflow-ui-engineering
description: >-
  Use esta skill ao evoluir, modularizar ou depurar a interface React 19 + Tailwind v4
  do LyricFlow AI em apps/web/, incluindo Spotify Web Playback SDK, Web Speech API e a11y.
---

# Engenharia de UI — LyricFlow AI (`apps/web`)

Diretrizes práticas para manter `apps/web/` modular, acessível e performático sem dependências extras.

## Decomposição e Estado

1. **Evite crescimento monolítico**: `LessonScreen.tsx` (650+ linhas) e `PracticePanel.tsx` (830+ linhas) já concentram responsabilidades múltiplas. Ao adicionar funcionalidades ou refatorar, extraia:
   - Hooks dedicados (ex.: controle de clipe/áudio `±1s`, reconhecimento de voz Web Speech, carregamento de análises).
   - Subcomponentes por tipo de exercício (`reading-order`, `cloze`, `listening-match`, `speaking`, `writing`).
2. **Concorrência de Faixas e Clipes**: preserve tokens de cancelamento (`trackTokenRef`, `clipPlayTokenRef`) para evitar que respostas antigas de LRCLIB/Gemini ou `seek` atrasados sobrescrevam o estado da faixa atual.
3. **Performance**: evite recriar callbacks e mapas desnecessariamente durante o ticker de 150ms do player (`seconds` / `positionMs`).

## Acessibilidade e Verificação Visual

- Garanta `lang="en"` nos trechos em inglês, rótulos `aria-label` em botões de ícone, `role="status"` em mensagens dinâmicas e fluxo completo por teclado.
- Para checagem visual simples da UI em `http://127.0.0.1:4173`, use o subagente `browser` nativo.
- Para inspeção profunda de console, requisições de rede (`/api/*`, Spotify), performance ou auditoria WCAG, ative as skills `chrome-devtools` e `a11y-debugging` do plugin **Chrome DevTools**.

## Ciclo de Vida de Recursos (Browser, DevTools MCP e UI)

- **Abas e sessões compartilhadas**: faça preflight com `list_pages`, rastreie o `pageId` que você abriu via `new_page` e só chame `close_page` em abas próprias (nunca na última aba nem em abas de outros agentes). Não mate processos globais do Chrome.
- **Traces e Heap Snapshots**: sempre finalize traces em andamento (`performance_stop_trace`) e libere memória do servidor MCP com `close_heapsnapshot` ao concluir ou em caso de erro.
- **Recursos de UI**: remova `setInterval`, listeners do Spotify SDK e `SpeechRecognition` (`abort()` + anular handlers) no cleanup de `useEffect` para evitar leaks entre renderizações.

## Verificação

`npm --workspace @lyricflow/web run typecheck && npm --workspace @lyricflow/web run test`
