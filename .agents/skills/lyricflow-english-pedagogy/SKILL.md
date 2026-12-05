---
name: lyricflow-english-pedagogy
description: >-
  Use esta skill ao auditar ou desenhar exercícios (Reading, Listening, Speaking,
  Writing), prompts pedagógicos do Gemini, trilhas CEFR, feedbacks, seleção de
  trechos e critérios de correção do LyricFlow AI para estudantes brasileiros.
---

# Pedagogia de Ensino de Inglês com Música — LyricFlow AI

Diretrizes de linguística aplicada e design instrucional para evoluir `@lyricflow/shared`, `apps/api/src/services/lesson.service.ts` e `apps/web/` com foco em aprendizes falantes de português brasileiro (L1 PT-BR).

## 1. Teste Fundamental: Ensino Real vs. Memorização Mecânica

Ao avaliar qualquer exercício ou fluxo, verifique:
- **Compreensão de significado:** o aluno precisa entender o que a frase comunica em contexto, ou consegue acertar apenas combinando padrões superficiais / lembrando o verso anterior?
- **Transferência:** o aluno vê ou pratica a expressão fora da música (em contextos reais de conversa/trabalho)?
- **Feedback formativo:** ao errar (ou acertar), o aluno descobre *por quê* (estrutura, som ligado, registro, diferença para o português) ou recebe apenas certo/errado binário?

## 2. Critérios por Habilidade

- **Reading:** priorizar compreensão de chunks, ordem sintática natural e sentido idiomático. Evitar quebra de fragmentos artificiais ou longos demais (>8–9 tokens em A2) e números/interjeições soltas sem valor lexical.
- **Listening:** distratores devem ser **plausíveis fonológica ou gramaticalmente** (ex.: contrações próximas, homófonos, pares mínimos ou tempos verbais concorrentes) — nunca palavras aleatórias de classe gramatical incompatível com a lacuna. Alertar e filtrar erros óbvios de transcrição da letra quando detectáveis.
- **Speaking:** explicitar na UI que o microfone faz **reconhecimento automático de fala (ASR)** para checar inteligibilidade lexical básica, **não avaliação fonética precisa**. O fallback *"Sem microfone agora?"* não deve inflar notas de domínio nem desbloquear fases com a mesma pontuação de uma verificação real sem transparência pedagógica.
- **Writing:** evitar repetir exatamente a mesma lacuna já revelada no passo de Listening da mesma rodada; variar o alvo ou elevar a produção (chunk/frase curta em contexto) e exibir diff claro entre o que o aluno escreveu e o esperado.

## 3. Connected Speech e Prompts do Gemini (`apps/api/src/services/lesson.service.ts`)

Ao auditar ou revisar `STANZA_PROMPT`, `VERSE_PROMPT` e saídas reais:
- **Epistemologia do áudio (regra permanente):** quando o modelo não recebeu áudio, **proibir** afirmações sobre entonação, melodia, ritmo ou pronúncia efetivamente realizada pelo cantor (ex.: nunca dizer *"a entonação sobe"* ou *"o cantor engoliu o som"*). Distinguir explicitamente *pronúncia convencional* de *reduções possíveis na fala rápida*.
- **Ancoragem estrita ao trecho:** comentar exclusivamente palavras e fenômenos **realmente presentes** no trecho (e, em `linhas[i].dica`, apenas palavras daquele verso `i+1`), sem citar palavras inexistentes (*"he se houver"*) nem reproduzir/continuar versos vizinhos.
- **Precisão fonológica obrigatória:** aproximações em português para brasileiros devem refletir a pronúncia real do inglês (ex.: `'cause` → `/kəz/` *"câz"*, nunca *"cô"*; `supposed to` → `/səˈpoʊstə/` *"sâpôstâ"*, nunca *"suposta-tu"*; `/ʌ/` como em *love/come/enough* → *"â"*, nunca *"ó"* ou *"u"*; não afirmar queda de `/h/` em verbos tônicos como *heard*). Preferir explicação clara do fenômeno (linking C+V, elisão de `/d/`/`/t/`, redução de *weak forms* como *to/and/for/of*) com guia aproximado fiel (e IPA opcional quando útil).
- **Vocalizações e onomatopeias enxutas:** resumir `oh/ooh/yeah/na-na/bloah` em 1 frase curta como preenchimento rítmico ou ênfase expressiva, **sem** inventar significado lexical nem descrever contorno melódico.
- **Licença poética, registro e linguagem explícita (≠ CEFR):** sinalizar explicitamente quando um verso usa estrutura não padrão, elisão lírica, gíria, `ain't`, dupla negação ou linguagem explícita em `registro`/`nivel` (`cotidiano | informal | nicho`), **sem confundir registro pragmático ou explicitidade com nível CEFR**.
- **Contraste L1 PT-BR → L2 EN:** abordar interferências recorrentes de brasileiros (falsos cognatos, sujeito oculto, auxiliares `do`/`did`, preposições *in/on/at*, *phrasal verbs* como *count on*, pronúncia de `-ed` sem vogal epentética, `th` interdental, vogais curtas vs. longas).
- **Tradução natural e exemplos bilíngues revisados:** evitar calques literais palavra por palavra (ex.: *"tenho estado"* para *I've been* em contexto cotidiano); exigir PT-BR idiomático e gramaticalmente revisado tanto em `sentido` quanto nos 2 exemplos estruturados `{ en, pt }` de transferência fora da música.

## 4. Progressão CEFR, Seleção de Trechos e Retenção

- **Calibração CEFR honesta:** diferenciar dificuldade da **música** (velocidade, gíria, léxico, sotaque) da dificuldade da **tarefa** (múltipla escolha vs. produção aberta). Não rotular uma música ou fase como A2/B1/B2/C1 sem evidência objetiva de vocabulário, gramática e carga auditiva.
- **Seleção de trechos (`excerptSelector.ts`):** penalizar linhas puramente vocálicas/repetitivas (*"Ooh-ooh-ooh"*), priorizar versos com *chunks* reutilizáveis, *phrasal verbs* e fenômenos auditivos claros.
- **Retenção e revisão espaçada:** planejar recuperação ativa além da sessão única (revisão de *chunks* errados/aprendidos após intervalos crescentes, sem depender de banco de dados na Fase 1 — iniciando em `localStorage` quando priorizado).
- **Gamificação alinhada:** XP, vidas, estrelas e desbloqueio de fase devem recompensar compreensão, escuta real e correção de erros, nunca cliques mecânicos ou auto-declarações sem prática.

## 5. Rigor e Limites de Auditoria

- Nunca inventar pesquisas, estatísticas ou referências bibliográficas.
- Sempre declarar o escopo inspecionado (arquivos de código + exemplos reais renderizados) e o que ficou fora do alcance da auditoria.
