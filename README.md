# LyricFlow AI

Aula de inglês em português a partir da música que você escolher no Spotify. Busque uma faixa, ouça a letra sincronizada da LRCLIB em estrofes e avance pelas etapas **Ouvir → Entender → Praticar**, com o Raio-X de cada estrofe gerado pelo Gemini.

## Rodar localmente

Com Node.js 22 ou superior, abra um terminal nesta pasta e execute `node server.js`. Abra o endereço exibido no terminal. O servidor começa na porta 4173 e, se ela estiver ocupada, tenta as seguintes até 4183. Para verificar o leitor de LRC, execute `node --test`. O projeto usa módulos JavaScript nativos e roda sem instalar pacotes.

## Como usar

1. Inicie o servidor e abra o endereço impresso com `127.0.0.1`.
2. No [Spotify Developer Dashboard](https://developer.spotify.com/dashboard), crie ou edite seu aplicativo. Selecione Web API e Web Playback SDK. Cadastre o Redirect URI exato mostrado na tela de conexão, incluindo a porta e a barra final.
3. Cole o **Client ID** e clique em **Entrar com Spotify**. A autenticação usa PKCE e dispensa o Client Secret. Em modo de desenvolvimento, autorize no Dashboard as contas de teste. É necessária uma conta **Premium**.
4. Busque a música que quer estudar e escolha uma das faixas retornadas. A reprodução é transferida para o dispositivo **LyricFlow AI** nesta aba.
5. Avance pelas etapas: **Ouvir** (acompanhe a letra sincronizada), **Entender** (clique em **Analisar esta estrofe** para o Raio-X do Gemini) e **Praticar** (escreva sua própria frase). Use **Trocar de música** no topo para recomeçar com outra faixa.

Se a porta mudar na próxima inicialização, atualize o Redirect URI no painel. Os tokens ficam no armazenamento de sessão da aba. Desmarque **Acompanhar** para navegar pelas estrofes sem avanço automático.

### Arquivos

- `dist/index.html` e `dist/style.css` — interface responsiva em três telas (conectar, buscar, aula).
- `dist/lesson.js` — leitura dos tempos LRC e divisão em estrofes.
- `dist/spotify.js` — login PKCE, busca de faixas e player Web Playback SDK.
- `dist/app.js` — fluxo das telas, carrossel de estrofes, análise e frases salvas no navegador.
- `analysis.js` e `server.js` — servidor local, busca de letra na LRCLIB e chamada ao Gemini.

O Spotify e a letra exigem internet. Nem toda faixa tem letra sincronizada na LRCLIB; quando faltar, escolha outra música. Os tempos retornados pela LRCLIB podem precisar de conferência auditiva com a gravação.

## Raio-X com Gemini

Crie uma chave no Google AI Studio. Na pasta do projeto, crie um arquivo local chamado .env com a linha GEMINI_API_KEY=sua_chave e inicie com node --env-file=.env server.js. Mantenha o arquivo apenas nesta máquina. Para usar outro modelo Flash disponível no seu projeto, defina GEMINI_MODEL no mesmo arquivo.

Na etapa **Entender**, clique em **Analisar esta estrofe**. A API agrupa os versos pela divisão disponível na LRCLIB e usa pausas e blocos curtos quando ela falta. O Gemini recebe a estrofe inteira e devolve sentido, pistas de escuta, registro e exemplos. O card validado fica em .cache/analyses e é reutilizado em estrofes idênticas. As frases de prática ficam no navegador.

> O modelo padrão (`GEMINI_MODEL`) está configurado em `analysis.js`. Ajuste o valor no `.env` para um modelo Flash válido do seu projeto antes de usar o Raio-X.
