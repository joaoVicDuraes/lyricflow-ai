# Regras do Frontend (`@lyricflow/web`)

Escopo: `apps/web/` (React 19, Vite 6, Tailwind CSS v4, TypeScript strict).

## Padrões Obrigatórios

- **Modularização**: evitar inflar componentes já grandes (`LessonScreen.tsx`, `PracticePanel.tsx`, `HubScreen.tsx`). Ao adicionar novas interações, extrair subcomponentes ou hooks dedicados (`src/hooks/` ou `src/components/<feature>/`).
- **Autenticação e Segurança Spotify**: manter fluxo OAuth 2.0 PKCE em `src/lib/spotify.ts` com tokens em `sessionStorage`, validação de `state` no retorno e renovação concorrente deduplicada (`refreshing`). Nunca persistir tokens em `localStorage` nem expor segredos no bundle.
- **URLs externas**: sempre sanitizar URLs de capa/imagem via `safeImageUrl` antes de renderizar.
- **Áudio e Speech**: limpar timers (`setInterval`), listeners do Spotify SDK e sessões da Web Speech API (`SpeechRecognition.stop()`) no cleanup de `useEffect` para evitar memory leaks. Manter fallback funcional sem microfone na fase de Speaking.
- **Acessibilidade (a11y)**: preservar `lang="en"` em trechos em inglês, `role="tablist"`/`role="tab"`/`aria-selected`, `role="status"` para feedback dinâmico, labels acessíveis em botões de ícone e navegação por teclado.
- **Proxy local**: chamadas à API usam caminhos relativos `/api/*` (proxied pelo Vite em dev e servidos pelo Fastify em produção).

## Verificação

- Executar `npm --workspace @lyricflow/web run typecheck && npm --workspace @lyricflow/web run test` após alterações.
- Para mudanças visuais ou de fluxo no navegador, validar a UI em execução (`http://127.0.0.1:4173`) usando o subagente `browser` nativo ou o plugin Chrome DevTools quando precisar inspecionar console/rede/a11y/performance.
