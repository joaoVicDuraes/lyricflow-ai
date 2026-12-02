---
name: lyricflow-design-system
description: >-
  Use esta skill ao projetar, evoluir ou revisar a interface visual, tokens CSS,
  responsividade, acessibilidade WCAG AA, estados de UI e validação via Chrome
  DevTools MCP no frontend do LyricFlow AI (apps/web/).
---

# Design System & Padrões de UI/UX — LyricFlow AI

Guia prescritivo derivado das auditorias estática e ao vivo (Chrome DevTools MCP) do LyricFlow AI. Priorize sempre evidências observadas no navegador real sobre inferências em código CSS.

## 1. Identidade Visual Oceânica-Editorial

Preservar a personalidade própria do produto: **clareza editorial para estudar letras** (`Entender`) combinada a **tactilidade contida** (`border-b-4 active:translate-y-0.5`) na Arena de Prática (`Praticar`), sobre canvas claro e calmo.

### Diretrizes Anti-Slop (Evitar Cara de App Genérico Gerado por IA)
- **Não usar:** gradientes roxo/magenta neon, dark-mode genérico com glow exagerado, glassmorphism pesado sem propósito, bibliotecas de UI externas (manter Tailwind CSS v4 + Lucide React).
- **Marca e iconografia:** substituir gradualmente o ícone de "sparkle" genérico por motivo musical/onda discreto; usar ícones **Lucide React** de forma consistente no lugar de emojis crus (`❤️`, `★`, `🟢`) para evitar variação por SO.
- **Unidade de botões:** não misturar botão tátil (`border-b-4`) e botão flat no mesmo grupo de ação.

## 2. Tokens Semânticos (Base `apps/web/src/index.css`)

### Paleta e Regras de Contraste (WCAG 2.1 AA: ≥ 4.5:1 normal · ≥ 3.0:1 grande)

| Papel Semântico | Token / Hex | Uso Aprovado | Contraste |
| :--- | :--- | :--- | :---: |
| Texto principal | `brand-navy` `#2D3F54` | Títulos, corpo em `#FFFFFF` / `canvas` `#F3F7FB` | 10.77 / 10.00:1 (AAA) |
| Texto secundário | `brand-slate` `#52647A` | Subtítulos, metadados, placeholders em fundo claro | 6.06 / 5.63:1 (AA) |
| CTA primário | `brand-royal` `#006ECF` | Botões principais com texto `#FFFFFF` | 5.08:1 (AA) |
| Ação secundária / destaque | `brand-deep-teal` `#028183` | Texto `#FFFFFF` em botões/abas ativas, títulos pequenos em `#FFFFFF` | 4.70:1 (AA) |
| Destaque escuro profundo | `brand-ocean` `#004C94` | Superfícies hero, estados ativos com `#FFFFFF` | 8.53:1 (AAA) |
| Superfície de KPI sobre banner | `bg-brand-navy/65` + `text-white/90` | Cards sobre gradiente oceânico (garante AA para acentos `aqua`/`mint`/`amber-300`) | ≥ 4.5:1 (AA) |
| Destaque em frase / lacuna | `bg-brand-aqua text-brand-navy` ou `bg-brand-navy/60 text-white border-brand-aqua` | `HighlightedSentence` e `MaskedSentence` sobre banner escuro | ≥ 7.0:1 (AAA) |
| Canvas e superfícies | `canvas` `#F3F7FB` / `#FFFFFF` | Fundo de página e cards limpos com borda sutil | — |

**Combinações PROIBIDAS (reprovadas ao vivo / WCAG Fail):**
- `#FFFFFF` sobre `brand-teal` (`#0FA69D`) ou `text-brand-teal` sobre `#FFFFFF` (**3.02:1**). Reservar `#0FA69D`, `#00D4C6` (`aqua`) e `#73CC80` (`mint`) apenas para bordas, indicadores gráficos ou texto escuro sobre fundo claro.
- `brand-aqua`, `brand-mint`, `amber-300` ou `white/70` diretamente sobre a extremidade `brand-deep-teal` de gradientes (**1.94–3.35:1**).
- `text-slate-400` sobre `bg-slate-50` (**2.45:1**) e `placeholder:text-brand-slate/60` (**2.50:1**).

### Tipografia e Espaçamento
- **Piso mínimo:** `12px` (`text-xs`). Evitar `text-[11px]` em KPIs, rótulos de fase e cabeçalhos do Raio-X.
- **Alinhamento numérico:** aplicar `tabular-nums` em XP, `0/8`, porcentagens, estrelas, placar do `SummaryModal` e relógio da `PlayerBar`.
- **Diferenciação bilíngue:** destacar visualmente versos/exemplos em inglês (`lang="en"`) em relação a instruções e traduções (`lang="pt-BR"`).
- **Orçamento de chrome vertical:** em `390×844`, cabeçalho + HUD + barra de controles + `PlayerBar` devem somar **≤ 30% da viewport** (≤ ~255px), garantindo que o exercício e seus controles primários fiquem visíveis sem rolagem forçada.

## 3. Responsividade Mobile-First (`390×844` · `768×1024` · `1440×900`)

1. **Zero clipping vertical em containers centralizados:** em telas com rolagem vertical (ex.: `ConnectScreen`), usar `items-start` + `my-auto` no card interno — **nunca** `flex items-center justify-center overflow-auto`.
2. **Zero sobreposição em `<1024px`:** em `LessonScreen` (`Entender`), não aplicar `h-full` rígido em `StanzaLines` dentro de grid de coluna única (`grid-cols-1`); usar altura natural com fluxo vertical limpo em `<lg` e duas colunas com scroll independente apenas em `lg:` (`≥1024px`).
3. **Tablet `768×1024` sem truncamento nem perda de ações:** KPI cards devem suportar largura intermediária sem quebrar `"Nv. 1"` ou vazar `"OFENSIVA"`; ações de verso (`"Este verso"`) devem usar `[@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100` (nunca `md:opacity-0`, que oculta em tablets touch).
4. **Desktop `1440×900` sem corte de CTA:** em `PracticePanel`, o card de exercício + botão `"Próximo desafio"` devem caber confortavelmente sem cortar o botão primário na dobra nem flutuar scrollbar no centro da tela.
5. **Truncamento inteligente:** separar título da música e artista em linhas ou slots distintos em mobile para não cortar o artista (`Count on Me — Bruno Mars`), e compactar o stepper de 4 fases em `<640px` (nome completo da fase ativa + ícones das demais).

## 4. Acessibilidade WCAG AA

- **Tap targets:** mínimo `44×44px` (`min-h-11 min-w-11`) em mobile/touch para todos os botões, abas, chevrons e links interativos.
- **Foco visível:** preservar `:focus-visible` com alto contraste em todos os controles; usar `peer-focus-visible:ring-2` em switches (`sr-only peer`) e nunca remover `outline` sem ring equivalente.
- **Idioma (`lang`):** aplicar `lang="en"` estritamente a versos/exemplos em inglês e `lang="pt-BR"` a instruções e traduções (nunca deixar tradução PT-BR herdar `lang="en"`).
- **Semântica e ARIA:**
  - Botões só-ícone (como `"Hub / Trilhas"` mobile e `"Copiar Redirect URI"`) exigem `aria-label`.
  - Logo não clicável deve ser `<div>`/`<span>`, nunca `<button>` inerte.
  - Formulários exigem `id`/`name`, `aria-invalid`, `aria-describedby` e mensagem de erro adjacente ao campo.
  - Modais (`SummaryModal`) devem usar `fixed inset-0 overflow-y-auto`, `role="dialog"`, `aria-modal="true"`, fechamento por `Escape`, botão `×`, foco inicial dentro do diálogo e backdrop cobrindo toda a viewport (inclusive `Header`).
- **Movimento reduzido:** incluir `@media (prefers-reduced-motion: reduce)` em `apps/web/src/index.css` e condicionar animações/transições com `motion-safe:` (`150–200ms`).

## 5. Padrões de Componentes, Estados e Microinterações

- **Carregamento:** usar skeletons leves (`motion-safe:animate-pulse`) para letra, análise Gemini e busca Spotify; em botões de navegação/ação assíncrona (ex.: `"Iniciar fase"`), exibir indicador explícito (`"Carregando…"`).
- **Erro:** separar visualmente erros de mensagens de status usando alerta dedicado (`role="alert"`, paleta `rose`, ícone) + CTA de recuperação (`Tentar novamente` / `Voltar ao Hub`).
- **Sucesso e feedback de prática:** nunca abrir `SummaryModal` automaticamente sobre o feedback da última questão; preservar a resposta do aluno em `reading-order` e `writing` para comparação visual com o gabarito; exibir estado `playing` no botão `"Ouvir trecho no Spotify"`; ocultar o toggle `"Acompanhar"` da `PlayerBar` fora da aba `Entender`; só mostrar badges de tecla (`1–4`) quando os atalhos de teclado existirem de fato.

## 6. Checklist Visual & Validação com Chrome DevTools MCP

Antes de concluir qualquer alteração visual em `apps/web/`:
1. Validar ao vivo nas 3 resoluções via `emulate`: `390x844x2,mobile,touch`, `768x1024x2,touch` e `1440x900x1`.
2. Verificar por `evaluate_script` + `take_screenshot`:
   - `document.documentElement.scrollWidth <= window.innerWidth` (zero overflow horizontal).
   - Zero clipping vertical, zero overlap entre painéis, zero corte do CTA principal.
   - Tap targets `≥ 44×44px` em `390×844` e visibilidade de ações em `768×1024` touch.
   - `list_console_messages` sem erros `404` nem issues de formulário (`id`/`name`).
   - Navegação por teclado (`Tab`, `Escape` em modal) e `prefersReducedMotion: "reduce"`.

### Ciclo de Vida de Recursos do Navegador (Obrigatório)
- Executar `list_pages` antes de abrir abas; criar aba própria via `new_page` e rastrear seu `pageId`.
- Fechar apenas a aba criada pelo agente com `close_page` (nunca fechar a última aba aberta nem abas de outros agentes) e encerrar traces/snapshots ativos mesmo em falha.
- Encerrar servidores locais iniciados pelo agente (`npm run dev` / `dev:web`) ao finalizar a validação.
