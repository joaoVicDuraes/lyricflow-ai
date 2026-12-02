# Aula gerada — "Blinding Lights" (The Weeknd)

> **Origem:** lição real gerada pelo Gemini através do caminho oficial do projeto
> (`POST /api/lyrics` → seletor de âncoras compartilhado → `POST /api/lesson-plan`,
> servidor em `127.0.0.1`, chave lida do `.env` pelo próprio servidor).
> **Status da chamada:** sucesso (HTTP 200, cache miss na primeira chamada e gravação
> atômica em `.cache/analyses/`). JSON validado bruto em [`blinding-lights.json`](./blinding-lights.json).
>
> Esta aula é **uma única** `GuidedLessonAiContent`. As três camadas de apoio
> (Iniciante / Guiado / Autônomo) abaixo são produzidas **deterministicamente** pelo
> código compartilhado (`assembleGuidedLesson`), sem nenhuma chamada extra de IA.

## 1. Objetivo

- **Título:** Expressando solidão e conexão em Blinding Lights
- **Meta comunicativa:** aprender a falar sobre estar sozinho por um tempo e pedir
  ajuda para se conectar emocionalmente com alguém.
- **Foco de gramática/fala:** uso de "have been on my own" para indicar tempo sozinho.
- **Registro:** linguagem informal e cotidiana, comum em desabafos pessoais (`nivel: cotidiano`).

## 2. Estimativa CEFR (não é certificação)

- **Estimativa:** **A2**
- **Justificativa:** o trecho usa estruturas básicas como o presente perfeito contínuo
  e modais comuns em contextos cotidianos.
- **Aviso:** esta é apenas uma estimativa pedagógica do trecho e **não substitui uma
  certificação oficial CEFR**.

## 3. Contexto do trecho

O cantor expressa que passou tempo demais sozinho e pede que alguém o ensine a amar
novamente para aliviar sua angústia.

| # | Verso-âncora (inglês) | Tradução de apoio (PT-BR) |
|---|---|---|
| 0 | I've been on my own for long enough | Eu estou por minha conta há tempo suficiente |
| 1 | Maybe you can show me how to love, maybe | Talvez você possa me mostrar como amar, talvez |
| 2 | You don't even have to do too much | Você nem precisa fazer tanto esforço |
| 3 | You can turn me on with just a touch, baby | Você pode me excitar com apenas um toque, amor |

**Pergunta global:** o que o cantor sente após passar tanto tempo sozinho?
**Resposta certa:** ele sente falta de conexão e quer aprender a amar novamente.

## 4. Card do alvo (1 alvo — foco enxuto, adequado ao trecho)

> O Gemini escolheu **1 único alvo** porque o trecho é curto e gira em torno de uma
> expressão central. Isso é exatamente o comportamento esperado pelo refinamento 2
> (aulas podem ter 1–2 alvos quando é o certo para o trecho).

### Alvo 1 — `on my own` (expressão idiomática)

- **Sentido:** por conta própria, sozinho.
- **Regra simples:** usamos "on my own" para descrever quando fazemos algo sozinhos
  ou estamos desacompanhados.
- **Contraste PT-BR → EN:** dizemos "on my own" para sozinho; "by myself" também é
  muito comum com sentido similar.
- **Blocos de sentido:** `I've been` · `on my own` · `for long enough`.
- **Guia fonético aproximado:** "on mai ôun".
- **Nota de fala conectada:** na fala rápida, a união de "on" com "my" pode soar
  fluida, mas as palavras mantêm seus sons nítidos. *(sem afirmar como o cantor
  pronuncia — epistemologia estrita do áudio.)*
- **Exemplos fora da música:**
  - "I live on my own in a small apartment." — Eu moro sozinho em um apartamento pequeno.
  - "Can you finish this project on your own?" — Você consegue terminar este projeto sozinho?
- **Distratores diagnósticos:**
  - `in my alone` — interferência do L1: "alone" é adjetivo e não vem após "in" assim.
  - `for my self` — a estrutura fixa é "on my own" / "by myself".

## 5. Prática guiada (sem valer nota, com dicas progressivas)

A prática guiada acontece **antes** da avaliação (ensina antes de testar). No nível
Iniciante ela inclui: reading-cloze → listening-cloze → reading-order (montar os
blocos de sentido) → speaking-phrase (aquecimento oral). Todos os itens têm
`role: learning`: errar não tira vida nem altera o Rank.

## 6. Prática independente (valendo nota)

Aplica o mesmo alvo sem apoio extra. No nível Iniciante:

| Habilidade | Tipo | Resposta esperada |
|---|---|---|
| Reading | reading-cloze | `on my own` |
| Listening | listening-cloze | `enough` |
| Speaking | speaking-repeat | `I've been on my own for long enough` |
| Writing | writing-fill | `long` |

## 7. Transferência para a vida real

- **Situação:** você explica a um amigo que prefere morar sozinho agora.
- **Mensagem recebida (EN):** "I decided to move out last month."
- **Complete:** `Now I live _____ in a new place.` → resposta: **on my own**.
- **Explicação:** usamos "on my own" para indicar que alguém vive ou faz algo por
  conta própria, sem companhia.

## 8. Resumo

Um alvo idiomático de alta frequência (`on my own`), ensinado com significado, regra
simples, exemplos fora da música e prática guiada, antes de uma avaliação curta nas
quatro habilidades. Estimativa A2 declarada como estimativa.

---

## Como a MESMA aula se adapta às três camadas de apoio

Produzido por `assembleGuidedLesson` (código compartilhado, determinístico — **sem
nova chamada ao Gemini**). O conteúdo é idêntico; muda o que é mostrado/escondido, a
velocidade de TTS e os tipos de exercício.

| Dimensão | Iniciante | Guiado | Autônomo |
|---|---|---|---|
| Alvos em foco | 1 | 1 | 1 |
| Velocidade TTS padrão | 0,75× | 0,9× | 1,0× |
| Traduções linha a linha ligadas por padrão | sim | não | não |
| Exposição acelerada (`fastTrack`) | não | não | sim |
| TTS antes do cantado na avaliação | não | não | não |
| Prática guiada | reading-cloze, listening-cloze, reading-order, speaking-phrase | reading-cloze, listening-cloze, speaking-phrase | listening-cloze, speaking-phrase |
| Avaliação | reading-cloze, listening-cloze, speaking-repeat, writing-fill | reading-cloze, listening-cloze, speaking-phrase, writing-fill | reading-cloze, listening-cloze, speaking-phrase, **writing-dictation** |
| Cenários de transferência | 1 | 1 | 1 |

Observações determinísticas:
- O **Iniciante** nunca recebe `writing-dictation` aberto nem `listening-match` cego;
  ganha montagem por blocos de sentido (`reading-order`) e tradução ligada.
- O **Autônomo** troca o `writing-fill` por `writing-dictation` curto e acelera a
  exposição; mantém TTS a 1,0×.
- Em todas as camadas, os exercícios de prática guiada têm `role: learning` e os de
  prática independente têm `role: assessment` — a separação é preservada.
