# HANDOFF — o que o próximo agente precisa saber agora

- Branch de trabalho: `onda-2ab` (enviada para `origin/onda-2ab`). **Não fazer merge na `main` nem novo push sem pedir.**
- **Onda 2 completa (2A + 2B + 6 correções + 2C + 2D) concluída e commitada** em `onda-2ab`, pronta para teste real pelo usuário no navegador (`npm run dev` — lembrar de reiniciar qualquer servidor antigo que esteja ocupando as portas `4173`/`4174` para carregar o frontend novo).
- Validação real em 2026-12-04: `typecheck` verde; `npm test` **97/97** (`shared` 51, `api` 11, `web` 35); `build` verde; Chrome DevTools MCP (`1440×900`, `768×1024`, `390×844`) sem erros de console nem overflow; `code-reviewer` e `english-learning-specialist` aprovaram.
- Ressalvas menores opcionais restantes (não bloqueantes): regerar exemplos estáticos em `docs/onda-2/aulas/` após o prompt atualizado (o hash SHA-256 novo já invalida o cache automaticamente em uso real) e avaliar code-splitting futuro (`dist` JS em ~500 kB).
- Onda 3 **não** está autorizada. Aguardar o dono testar a Aula Guiada e aprovar os próximos passos.
- No início da sessão: rode o workflow `resume` (ver `WORKFLOWS.md`).
- Ao concluir tarefa relevante: rode o workflow `handoff`.
- Nunca escrever segredos em `.ai/`.
