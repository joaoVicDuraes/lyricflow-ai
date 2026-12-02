# Aula gerada — "Count on Me" (Bruno Mars)

> **Origem:** lição real gerada pelo Gemini através do caminho oficial do projeto
> (`POST /api/lesson-plan`, servidor em `127.0.0.1`, chave lida do `.env` pelo próprio
> servidor; nenhum segredo foi lido, impresso ou commitado).
> **Status da chamada:** sucesso (HTTP 200, 1 chamada). Modelo configurado:
> `gemini-2.5-flash`. JSON validado bruto em [`count-on-me.json`](./count-on-me.json).
>
> **Atualização desta rodada:** na geração anterior, o Gemini havia retornado **HTTP 502**
> (indisponibilidade momentânea do upstream do Google) e a aula caíra no fallback offline.
> Com o prompt alterado (ressalva 5) o cache foi invalidado e a música foi **regerada**;
> desta vez o upstream respondeu **200** e temos a aula real. O fallback (agora com
> distratores e pista fonética melhores — ressalvas 3 e 4) continua sendo a rede de
> segurança caso o Google volte a falhar.
>
> Esta aula é **uma única** `GuidedLessonAiContent`. As três camadas de apoio
> (Iniciante / Guiado / Autônomo) são produzidas **deterministicamente** por
> `assembleGuidedLesson`, sem chamada extra de IA.

## 1. Objetivo

- **Título:** Contar com os amigos em inglês.
- **Meta comunicativa:** expressar confiança mútua e apoio usando o phrasal verb
  "count on" e a promessa com "will".
- **Foco de gramática/fala:** "count on" (contar com) e contrações de futuro com "will".
- **Registro:** linguagem cotidiana, calorosa e informal (`nivel: cotidiano`).

## 2. Estimativa CEFR (não é certificação)

- **Estimativa:** **A2**
- **Justificativa (cita as estruturas do próprio trecho):** o phrasal verb "count on",
  o futuro com "will" em "We'll find out" e "I'll be there", e orações temporais simples
  como "When we are called" — vocabulário e gramática de nível A2.
- **Aviso:** estimativa estritamente pedagógica deste trecho; **não é certificação
  oficial CEFR**.

## 3. Contexto do trecho (âncoras reais da LRCLIB)

| # | Verso-âncora (inglês) | Tradução de apoio (PT-BR) |
|---|---|---|
| 0 | We'll find out what we're made of | Vamos descobrir do que somos feitos. |
| 1 | When we are called to help our friends in need | Quando formos chamados para ajudar nossos amigos que precisam. |
| 2 | You can count on me like 1, 2, 3, I'll be there | Você pode contar comigo como 1, 2, 3, eu estarei lá. |
| 3 | I can count on you like 4, 3, 2, and you'll be there | Eu posso contar com você como 4, 3, 2, e você estará lá. |

**Pergunta global:** qual é a principal mensagem destes versos?
**Resposta certa:** a importância da lealdade e da ajuda mútua entre amigos.

## 4. Cards dos alvos (2 alvos)

### Alvo 1 — `count on` (phrasal verb)

- **Sentido:** contar com (confiar em alguém).
- **Regra simples:** "count on + pessoa" indica que podemos depender dela.
- **Contraste PT-BR → EN:** "count" sozinho = contar números; "count on" = confiar.
- **Blocos de sentido:** `You can` · `count on` · `me`.
- **Guia fonético aproximado:** "caunt on" (na fala rápida, "caun-ton").
- **Distratores diagnósticos:**
  - `count with` — interferência do "contar com" português; em inglês é "count on".
  - `count in` — "count in" é *incluir* alguém, não confiar.

### Alvo 2 — `I'll be there` (contração/redução)

- **Sentido:** eu estarei lá.
- **Regra simples:** "I'll" une "I" + o auxiliar de futuro "will".
- **Contraste PT-BR → EN:** na fala casual, "I'll be there" é mais comum que "I will be there".
- **Blocos de sentido:** `I'll` · `be` · `there`.
- **Guia fonético aproximado:** "ái-ôl bi thér" (o "th" com a língua entre os dentes).
- **Distratores diagnósticos:**
  - `I am be there` — mistura "to be" no presente com o infinitivo "be".
  - `I will to be there` — "to" é desnecessário após o modal "will".

## 5. Prática guiada (sem valer nota, com dicas progressivas)

Acontece **antes** da avaliação (ensina antes de testar). Todos os itens têm
`role: learning`: errar não tira vida nem altera o Rank.

## 6. Prática independente (valendo nota)

Aplica os mesmos alvos sem apoio extra, com `role: assessment`.

## 7. Transferência para a vida real (ancorada a alvo ensinado)

O cenário avalia **somente o chunk ensinado** `count on` (ressalva 1):

- **Situação:** garantir a um colega que ele pode confiar em você para terminar o
  projeto. "Don't worry about the report deadline." → complete:
  `You can _____ me for the report.` → resposta: **count on**.

## 8. Resumo

Dois alvos de alta frequência ("count on" e a contração de futuro "I'll be there"),
ensinados com significado, regra simples, exemplos fora da música e prática guiada, antes
de avaliação e transferência. Estimativa **A2** declarada como estimativa.

---

## Como a MESMA aula se adapta às três camadas de apoio

Produzido por `assembleGuidedLesson` (determinístico — **sem nova chamada ao Gemini**).

| Dimensão | Iniciante | Guiado | Autônomo |
|---|---|---|---|
| Velocidade TTS padrão | 0,75× | 0,9× | 1,0× |
| Traduções linha a linha ligadas por padrão | sim | não | não |
| Exposição acelerada (`fastTrack`) | não | não | sim |
| TTS antes do cantado na avaliação | não | não | não |

Em todas as camadas: prática guiada = `role: learning`, prática independente =
`role: assessment`.
