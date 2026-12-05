# Aula gerada — "Blinding Lights" (The Weeknd)

> **Origem:** lição real gerada pelo Gemini através do caminho oficial do projeto
> (`POST /api/lesson-plan`, servidor em `127.0.0.1`, chave lida do `.env` pelo próprio
> servidor; nenhum segredo foi lido, impresso ou commitado).
> **Status da chamada:** sucesso (HTTP 200, 1 chamada, cache miss e gravação atômica em
> `.cache/analyses/`). Modelo configurado: `gemini-2.5-flash` (com fallback
> `gemini-2.5-flash-lite`). JSON validado bruto em [`blinding-lights.json`](./blinding-lights.json).
>
> Esta aula foi **regerada** nesta rodada porque o `GUIDED_LESSON_PROMPT` mudou (ressalva
> 5 — CEFR justificado). Como o prompt entra no hash do cache, o conteúdo anterior não
> seria reaproveitado.
>
> Esta aula é **uma única** `GuidedLessonAiContent`. As três camadas de apoio
> (Iniciante / Guiado / Autônomo) abaixo são produzidas **deterministicamente** pelo
> código compartilhado (`assembleGuidedLesson`), sem nenhuma chamada extra de IA.

## 1. Objetivo

- **Título:** Desvendando Blinding Lights
- **Meta comunicativa:** usar estruturas de tempo com o present perfect e expressões de
  conexão/afeto para falar sobre sentimentos e solidão no cotidiano.
- **Foco de gramática/fala:** "I've been" para estados que começaram no passado e
  continuam, e o modal "have to" no dia a dia.
- **Registro:** inglês moderno e cotidiano (`nivel: cotidiano`).

## 2. Estimativa CEFR (não é certificação)

- **Estimativa:** **B1**
- **Justificativa (cita as estruturas do próprio trecho):** o present perfect contínuo
  implícito em "I've been on my own", o infinitivo em "show me how to love" e o modal
  "have to do" exigem familiaridade com modais e complementos — acima do piso A2.
- **Aviso:** estimativa estritamente pedagógica deste trecho; **não é certificação
  oficial CEFR**.

> **Ressalva 5 corrigida:** a versão anterior rotulava **A2** embora o próprio
> rationale citasse "presente perfeito contínuo". Com o prompt reforçado, o nível passou
> a **B1**, coerente com a estrutura mais difícil que a aula ensina.

## 3. Contexto do trecho

O narrador expressa solidão e carência após muito tempo sozinho, pedindo ajuda para se
reconectar emocionalmente.

| # | Verso-âncora (inglês) | Tradução de apoio (PT-BR) |
|---|---|---|
| 0 | I've been on my own for long enough | Eu estou por minha conta há tempo suficiente. |
| 1 | Maybe you can show me how to love, maybe | Talvez você possa me ensinar a amar, talvez. |
| 2 | You don't even have to do too much | Você nem precisa fazer tanto esforço. |
| 3 | You can turn me on with just a touch, baby | Você pode me excitar com apenas um toque, amor. |

**Pergunta global:** qual é a principal intenção do eu-lírico nestes versos?
**Resposta certa:** expressar que passou muito tempo sozinho e buscar conexão emocional.

## 4. Cards dos alvos (2 alvos de gramática)

### Alvo 1 — `I've been on my own` (padrão gramatical)

- **Sentido:** "eu estive por minha conta / sozinho".
- **Regra simples:** "I've been" (de "I have been") fala de um estado que começou no
  passado e continua relevante agora.
- **Contraste PT-BR → EN:** "I've been on my own" (situação que perdura) ≠ "I was on my
  own" (algo que terminou no passado).
- **Blocos de sentido:** `I've been` · `on my own`.
- **Guia fonético aproximado:** "Aiv bin on mai oun".
- **Distratores diagnósticos:**
  - `I was be on my own` — mistura "was" (passado) com o verbo base "be".
  - `I have being on my own` — usa gerúndio "being" onde o particípio é "been".

### Alvo 2 — `don't even have to` (padrão gramatical)

- **Sentido:** "nem precisa / não tem a obrigação de".
- **Regra simples:** "don't have to" indica ausência de obrigação (há escolha).
- **Contraste PT-BR → EN:** "don't have to" (sem obrigação) ≠ "must not" (proibição).
- **Blocos de sentido:** `don't even` · `have to`.
- **Guia fonético aproximado:** "dont ivin hev tu" (na fala, "have to" soa /hæftə/).
- **Distratores diagnósticos:**
  - `don't must to` — "must" não aceita "to" depois.
  - `doesn't have to` — "you" exige o auxiliar "don't".

## 5. Prática guiada (sem valer nota, com dicas progressivas)

A prática guiada acontece **antes** da avaliação (ensina antes de testar). Todos os itens
têm `role: learning`: errar não tira vida nem altera o Rank.

## 6. Prática independente (valendo nota)

Aplica os mesmos alvos sem apoio extra, com `role: assessment`.

## 7. Transferência para a vida real (ancorada a alvos ensinados)

Ambos os cenários avaliam **somente chunks que a aula ensinou** (ressalva 1):

1. **`I've been on my own`** — "How have you been living lately?" → complete:
   `_____` → resposta: **I've been on my own**.
2. **`don't even have to`** — "Should I wash all these dishes right now?" → complete:
   `You _____ wash these dishes.` → resposta: **don't even have to**.

## 8. Resumo

Dois alvos gramaticais de alta frequência, ensinados com significado, regra simples,
exemplos fora da música e prática guiada, antes de avaliação e transferência. Estimativa
**B1** declarada como estimativa, coerente com o present perfect do trecho.

---

## Como a MESMA aula se adapta às três camadas de apoio

Produzido por `assembleGuidedLesson` (código compartilhado, determinístico — **sem nova
chamada ao Gemini**). O conteúdo é idêntico; muda o que é mostrado/escondido, a
velocidade de TTS e os tipos de exercício.

| Dimensão | Iniciante | Guiado | Autônomo |
|---|---|---|---|
| Velocidade TTS padrão | 0,75× | 0,9× | 1,0× |
| Traduções linha a linha ligadas por padrão | sim | não | não |
| Exposição acelerada (`fastTrack`) | não | não | sim |
| TTS antes do cantado na avaliação | não | não | não |

Em todas as camadas, os exercícios de prática guiada têm `role: learning` e os de prática
independente têm `role: assessment` — a separação é preservada.
