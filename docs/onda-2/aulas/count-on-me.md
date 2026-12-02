# Aula — "Count on Me" (Bruno Mars)

> **O que aconteceu na chamada real:** a letra foi obtida com sucesso via
> `POST /api/lyrics` (46 linhas da LRCLIB), mas a chamada `POST /api/lesson-plan`
> ao Gemini **falhou** com **HTTP 502** ("Bad Gateway") do próprio serviço do Google,
> nas duas tentativas (a primeira e uma re-tentativa). Não foi erro de chave nem de
> validação: a chamada gêmea de "Blinding Lights", com a mesma chave e modelo,
> retornou 200. Foi uma indisponibilidade momentânea do upstream.
>
> Seguindo a regra de não entrar em laço, **esta aula usa o fallback transparente
> offline** (`buildFallbackGuidedLesson`, código compartilhado determinístico). JSON
> bruto das três camadas em [`count-on-me.json`](./count-on-me.json).

## Aviso de modo offline (exibido ao aluno)

> Modo guiado offline ativo: a explicação personalizada por IA está indisponível no
> momento, então traduções linha a linha e notas semânticas detalhadas ficam pausadas.
> Você ainda treina os trechos reais da música com apoio gradual, dicas progressivas e
> sem perder vidas antes da avaliação.

O fallback é **honesto sobre seus limites**: ele não inventa traduções nem afirmações
sobre o áudio e **não vira um quiz de adivinhação** — ainda ensina (apresenta blocos,
mostra exemplos e oferece prática guiada com dicas) **antes** de qualquer item que
vale nota.

## 1. Objetivo

- **Título:** Treino guiado de escuta e blocos da música (modo offline).
- **Meta comunicativa:** reconhecer os blocos-chave do trecho em leitura, escuta
  guiada e prática ativa, sem perder vidas no treino.
- **Foco:** `find out` · `called` · `count on`.

## 2. Estimativa CEFR (não é certificação)

- **Estimativa:** **A2** (heurística, baseada na extensão dos versos selecionados).
- **Aviso:** estimativa pedagógica heurística deste trecho — **não é certificação
  oficial CEFR**.

## 3. Contexto do trecho (âncoras reais da LRCLIB)

| # | Verso-âncora (inglês) | Apoio no modo offline |
|---|---|---|
| 0 | We'll find out what we're made of | Tradução automática indisponível — foque nos blocos destacados |
| 1 | When we are called to help our friends in need | idem |
| 2 | You can count on me like 1, 2, 3, I'll be there | idem |
| 3 | I can count on you like 4, 3, 2, and you'll be there | idem |

## 4. Cards dos alvos (heurísticos, ancorados literalmente no verso)

Cada alvo existe **literalmente** no verso-âncora (`containsLiteralChunk`). O modo
offline é explícito sobre o que não consegue oferecer, em vez de inventar.

### Alvo 1 — `find out` (phrasal verb)
- **Regra simples:** "find out" funciona como um bloco único de sentido (verbo + partícula).
- **Blocos:** `We'll find out` · `what we're` · `made of`.
- **Sentido:** *tradução personalizada indisponível no modo offline — observe o papel
  do trecho na frase completa.* (honesto, não inventa.)

### Alvo 2 — `called` (padrão gramatical)
- **Regra simples:** observe a posição de "called" na estrutura da frase em inglês.
- **Verso:** When we are called to help our friends in need.

### Alvo 3 — `count on` (phrasal verb) *(aparece no nível Guiado/Autônomo)*
- **Regra simples:** "count on" funciona como um bloco único de sentido.
- **Verso:** You can count on me like 1, 2, 3, I'll be there.

## 5. Prática guiada (sem valer nota)

Reading-cloze e listening-cloze por alvo, montagem por blocos de sentido
(`reading-order`) e aquecimento oral (`speaking-phrase`), todos com `role: learning` e
dicas progressivas. Errar aqui não tira vida.

## 6. Prática independente (valendo nota) — nível Iniciante

| Habilidade | Tipo | Resposta esperada |
|---|---|---|
| Reading | reading-cloze | `find out` |
| Listening | listening-cloze | `called` |
| Speaking | speaking-repeat | `We'll find out what we're made of` |
| Writing | writing-fill | `help` |

## 7. Transferência para a vida real

Revisão do mesmo bloco trabalhado (`find out`), completando a frase estudada com o
trecho exato — com os distratores diagnósticos do alvo.

## 8. Resumo

Mesmo sem IA, a aula mantém os 4 Atos / 8 Etapas, ensina antes de testar, preserva a
separação learning/assessment e é transparente sobre o modo offline. Quando o Gemini
voltar, a mesma rota produz a versão rica (como em "Blinding Lights").

---

## Como a MESMA aula (fallback) se adapta às três camadas

Produzido por `assembleGuidedLesson`/`buildFallbackGuidedLesson` (determinístico, **sem
IA**).

| Dimensão | Iniciante | Guiado | Autônomo |
|---|---|---|---|
| Alvos em foco | 2 | 3 | 3 |
| Velocidade TTS padrão | 0,75× | 0,9× | 1,0× |
| Traduções ligadas por padrão | sim | não | não |
| Avaliação (Writing) | writing-fill (`help`) | writing-fill (`i'll`) | **writing-dictation** (`We'll find out what we're made of`) |
| Avaliação (Listening) | listening-cloze (`called`) | listening-cloze (`called`) | **listening-match** (frase inteira anti-cola) |
| Cenários de transferência | 1 | 1 | 1 |

Observações determinísticas:
- O **Iniciante** foca 2 alvos, ativa tradução e evita `writing-dictation`/`listening-match`.
- O **Autônomo** usa `listening-match` anti-cola (opções são frases inéditas da música)
  e `writing-dictation` curto; acelera a exposição.
- Em todas as camadas: prática guiada = `role: learning`, prática independente =
  `role: assessment`.
