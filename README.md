# Hunch

[![CI](https://github.com/Manuhps/hunch/actions/workflows/ci.yml/badge.svg)](https://github.com/Manuhps/hunch/actions/workflows/ci.yml)

<p align="center">
  <img src="docs/screenshots/intro-demo.gif" width="260" alt="Introdução animada do Hunch: o logótipo vibra como um buzzer, o texto aparece letra a letra e surge o botão Entrar">
</p>

Jogo de perguntas para jogar em grupo, na mesma sala, com os telemóveis. Em cada ronda a app sorteia um apresentador, que lê a pergunta em voz alta; os outros jogadores carregam num botão grande e quem carregar primeiro responde de viva voz. Não é preciso instalar nada nem criar conta: basta abrir um link no browser.

**Demo ao vivo:** https://hunch-fpz3.onrender.com

> Corre no plano gratuito do Render: depois de 15 minutos sem tráfego o serviço adormece e a primeira visita pode demorar cerca de 1 minuto a acordar. As salas ficam só em memória e perdem-se quando o serviço reinicia.

## Experimenta uma ronda aqui no README

No Hunch o apresentador lê a pergunta e as pistas vão aparecendo com o tempo. Aqui fazes tu as duas coisas: lê a pergunta, tenta responder e só abre a pista seguinte se precisares. As 3 perguntas são reais, tiradas de `server/data/perguntas.json`.

**1. Portugal:** Qual é o ponto mais alto de Portugal continental?

<details><summary>Pista 1</summary>

Fica no interior do país, na região Centro.

<details><summary>Pista 2</summary>

Fica a mais de 1900 metros de altitude.

<details><summary>Pista 3</summary>

A palavra principal começa por «T» e tem 5 letras.

<details><summary>Ver resposta</summary>

**Torre (Serra da Estrela)**

</details>
</details>
</details>
</details>

**2. Ciência:** Quantos ossos tem um corpo humano adulto?

<details><summary>Pista 1</summary>

Tem 3 algarismos.

<details><summary>Pista 2</summary>

Está entre 200 e 250.

<details><summary>Pista 3</summary>

Está entre 205 e 210 e termina em 6.

<details><summary>Ver resposta</summary>

**206**

</details>
</details>
</details>
</details>

**3. Tecnologia:** Em informática, o que significam as letras HTML?

<details><summary>Pista 1</summary>

É uma expressão em inglês ligada às páginas da web.

<details><summary>Pista 2</summary>

Descreve a estrutura de um documento com etiquetas de marcação.

<details><summary>Pista 3</summary>

Tem 3 palavras (9, 6 e 8 letras) e começa por «H».

<details><summary>Ver resposta</summary>

**HyperText Markup Language**

</details>
</details>
</details>
</details>

## O problema

Num quiz presencial, decidir "quem carregou primeiro" a olho gera discussões, e as apps de quiz habituais pedem contas, instalação ou um ecrã partilhado. O Hunch resolve isto com um servidor que decide a ordem dos toques e com um link que qualquer pessoa abre no telemóvel.

## Capturas de ecrã

| Introdução | Início | Sala de espera (QR code, rondas, temas, dificuldade, perguntas do grupo e expulsar) |
| --- | --- | --- |
| <img src="docs/screenshots/introducao.png" width="220" alt="Introdução com os passos 01, 02 e 03 e o botão Entrar"> | <img src="docs/screenshots/inicio.png" width="220" alt="Ecrã inicial com criar sala, entrar com código e o link Baralhos no rodapé"> | <img src="docs/screenshots/sala-de-espera.png" width="220" alt="Sala de espera do anfitrião com o código, Copiar link, QR code, rondas 6, 12 e 18, temas com a marca jogado, dificuldade, perguntas do grupo e o botão Expulsar"> |

| Apresentador | Jogador (primeiro a carregar) | Folha de pontos |
| --- | --- | --- |
| <img src="docs/screenshots/apresentador.png" width="220" alt="Vista do apresentador com pergunta, resposta, barra de tempo, pistas, Trocar pergunta e classificação"> | <img src="docs/screenshots/jogador-primeiro.png" width="220" alt="Vista do jogador com o tema e a linha de quem carregou primeiro destacada a ciano"> | <img src="docs/screenshots/folha-de-pontos.png" width="220" alt="Folha de pontos final com as rondas da partida, total e pódio"> |

Também: [jogador com aviso «Errada»](docs/screenshots/jogador-errada.png), [regras em pop-up](docs/screenshots/regras.png) e [baralhos](docs/screenshots/baralhos.png). As regras abrem por cima do ecrã atual, sem sair da sala. O endereço `/regras` continua a mostrar a página completa, para quem o abrir diretamente ou o partilhar. Em `/baralhos` crias, editas e apagas baralhos personalizados.

## Destaques técnicos

- **Servidor autoritativo (Socket.IO):** o servidor decide quem carregou primeiro pela ordem de chegada dos pedidos e controla todos os tempos (pistas, 3 s para responder, 2 s de aviso "Errada"). Os clientes só mostram o estado que recebem.
- **Máquina de estados em memória:** as regras vivem em `server/src/game/Room.js`, separadas da rede, e são testadas sem sockets. Cada jogador recebe apenas o que pode ver (a resposta e as pistas só vão para o apresentador).
- **Reconexão:** um identificador guardado no browser permite voltar à mesma sala com os mesmos pontos depois de recarregar ou perder a ligação. Ao voltar atrás a partir das páginas informativas, o cliente volta a ligar-se se o socket estiver fechado (`pageshow`/`popstate`), o que cobre a cache de páginas (bfcache) do Safari no iPhone. As regras abrem em pop-up por cima do ecrã atual, por isso a sala e a sessão mantêm-se; o botão Voltar do browser fecha o pop-up. `/regras` continua a ser uma página real para partilhar.
- **Pistas validadas por código:** as pistas são relativas à resposta (primeira letra, número de letras, intervalos) e são verificadas no arranque; se uma estiver errada, o servidor não arranca.
- **Jogar por temas:** 346 perguntas em pt-PT em 13 temas, mais o modo «Geral». Cada tema tem pelo menos 25 perguntas e nenhuma se repete na mesma partida. Só o anfitrião muda o tema, e o servidor valida-o. Os temas já jogados na sala ficam marcados com «jogado» no lobby.
- **Convite em 1 toque:** link direto `/?sala=XXXX` (o código fica guardado mesmo passando pela introdução) e QR code gerado localmente em SVG, sem pedidos externos.
- **Filtro por dificuldade:** no lobby, o anfitrião pode escolher Todas, Fácil, Intermédia ou Difícil. Uma dificuldade só fica disponível quando há perguntas suficientes para o tema e as rondas escolhidos (o mínimo é o número de rondas, até 15). Se uma mudança de tema ou de rondas deixar a dificuldade sem perguntas suficientes, o servidor volta a «Todas».
- **Perguntas do grupo:** no lobby, o anfitrião pode ligar este modo. Cada jogador escreve até 2 perguntas secretas, com até 3 pistas opcionais, e só vê as suas. Na partida, essas perguntas misturam-se com o banco oficial; se houver mais perguntas do grupo do que rondas, entra primeiro uma de cada jogador. Quem escreveu uma pergunta apresenta essa ronda. Se o autor já não estiver presente, a pergunta é substituída por uma do banco. As perguntas do grupo ficam só na memória da sala.
- **PostgreSQL opcional:** o banco oficial pode ficar em PostgreSQL, com migrações SQL e um script de importação (`server/src/db/`). No arranque, se `DATABASE_URL` estiver definida, o servidor lê o banco da base; se a base falhar, estiver vazia ou `DATABASE_URL` não estiver definida, usa `server/data/perguntas.json`. `/api/health` indica a origem em `bankSource` (`postgres`, `json` ou `json-fallback`). Com a base ligada, o servidor mantém um pool persistente para os baralhos personalizados.
- **Baralhos personalizados:** em `/baralhos` crias um baralho (1 a 50 perguntas, 3 pistas cada), recebes um código e um token de edição (o token só aparece uma vez) e podes copiá-los. A lista deste dispositivo fica no `localStorage`. Noutro dispositivo abres com código e token; o token vai só no cabeçalho `Authorization: Bearer`, nunca na URL. `POST /api/decks` cria, `GET /api/decks/:code/editor` lê para edição, `PUT` grava e `DELETE` apaga. Sem PostgreSQL, a API responde 503. A sala ainda não usa estes baralhos.
- **Rondas e trocas:** salas até 16 jogadores (`MAX_PLAYERS`), partidas de 6, 12 ou 18 rondas (sugeridas pelo tamanho do grupo, o anfitrião pode mudar) e «Trocar pergunta» para o apresentador, com 1, 2 ou 3 trocas por partida e no máximo 1 por ronda.
- **Segurança (`server/src/security.js`):** CSP estrita e cabeçalhos HTTP de segurança, bloqueio de ficheiros ocultos (`.git`, `.env`), rate limiting em HTTP e no Socket.IO, limite de 500 salas em memória, validação da origem e dos payloads. O `npm audit` não aponta vulnerabilidades.
- **Motion e acessibilidade:** microinterações só em CSS (buzz com mola, pontos a subir, linha de quem carregou primeiro), logótipo interativo e text decode sequencial na introdução. Com `prefers-reduced-motion: reduce` fica tudo estático.
- **184 testes automatizados com `node:test`** (regras do jogo, temas, pistas, animações, segurança, documentação das variáveis de ambiente, API e ecrã de baralhos personalizados), um teste de fumo de ponta a ponta com `socket.io-client` e GitHub Actions a correr testes, build, o teste de fumo e `npm audit` em cada push e PR para `main`.
- **Código comentado e interface em português de Portugal.**

Documentação detalhada:

- [Arquitetura e decisões técnicas](docs/ARQUITETURA.md)
- [Guia do protótipo de alta fidelidade (Figma)](docs/PROTOTIPO.md)

## Como funciona o jogo

1. **Criar sala:** um jogador cria uma sala. A app gera um código curto (por exemplo `K7QM`) e um link para partilhar (`/?sala=K7QM`).
2. **Entrar:** os outros abrem o link, leem o QR code do lobby (ou escrevem o código), põem o nome e entram. No lobby vê-se quem está ligado e cada um carrega em **Pronto**.
3. **Lobby:** o anfitrião escolhe o tema, o número de rondas e a dificuldade, e pode ligar «Perguntas do grupo», em que cada jogador escreve até 2 perguntas secretas.
4. **Começar:** quem criou a sala (o anfitrião) começa a partida quando houver pelo menos 2 jogadores prontos (o apresentador e pelo menos 1 jogador).
5. **Partida:** uma partida tem **6, 12 ou 18 rondas** (sugestão automática: 2 a 5 jogadores, 6; 6 a 10, 12; 11 a 16, 18; o anfitrião pode escolher outra) e cada ronda tem **uma pergunta**. Cabem no máximo 16 jogadores por sala.
6. **Sorteio justo:** no início de cada ronda a app sorteia o apresentador entre os jogadores ligados que apresentaram menos vezes nessa partida e, havendo empate, evita repetir o da ronda anterior. Com 6 jogadores e 6 rondas, todos apresentam exatamente 1 vez.
7. **Ecrã do apresentador:** vê a pergunta, a resposta certa, as pistas quando ficam disponíveis, quem carregou primeiro, as tentativas de cada jogador e os botões **Iniciar resposta**, **Correta**, **Errada**, **Fechar pergunta** e **Trocar pergunta** (antes de alguém carregar, no máximo 1 vez por ronda; 1 troca por partida com 6 rondas, 2 com 12 e 3 com 18).
8. **Ecrã dos jogadores:** um botão grande, que só fica ativo quando o apresentador carrega em **Iniciar resposta**. O primeiro a carregar vê o ecrã mudar de cor com a mensagem "És o primeiro! Responde!"; os outros ficam com o botão bloqueado e veem quem carregou. As respostas são ditas em voz alta.
9. **Correta:** o jogador ganha 1 ponto, a classificação atualiza e passa-se à ronda seguinte (com novo sorteio).
10. **Tempo para responder:** quem carrega primeiro tem **3 segundos** para responder. A contagem começa quando o servidor decide quem carregou primeiro e aparece em todos os ecrãs. O apresentador pode marcar **Correta** ou **Errada** logo, dentro desses 3 segundos. Se os 3 segundos acabarem sem marcação, **nada é dado como errado**: a resposta fica **à espera da avaliação do apresentador**, sem limite de tempo, e o botão continua fechado para os outros. O jogador que respondeu vê «Tempo de resposta acabou» e «à espera da avaliação do apresentador»; os outros jogadores veem «Rui carregou primeiro» e «a aguardar avaliação do apresentador» (durante e depois dos 3 segundos); o apresentador vê «Tempo de resposta acabou, avalia a resposta». Uma marcação para uma resposta que já terminou e foi substituída por outra é recusada. Se o apresentador se desligar enquanto alguém está a responder, a contagem pára; quando ele volta não há novos 3 segundos: a resposta fica à espera da avaliação e ele só tem de avaliar.
11. **Errada:** os botões voltam a abrir, mas quem errou espera que outro jogador tente primeiro (só nessa ronda; se mais ninguém puder tentar, pode voltar a carregar). Cada jogador pode falhar no máximo **3 vezes seguidas** na mesma pergunta; à 3.ª resposta errada seguida fica bloqueado até ao fim dessa pergunta. A contagem de seguidas **reinicia quando outro jogador responde**. No ecrã do jogador aparece «Seguidas: 1 de 3» com a nota «reinicia quando outro responde»; quem está bloqueado vê «Bloqueado até ao fim da pergunta».
12. **Tempo e pistas:** quando o apresentador carrega em **Iniciar resposta** pela primeira vez, começa a contagem. Se ninguém acertar em **10 segundos**, aparece a **pista 1** no ecrã do apresentador, para ele a ler. Passados mais **5 segundos** (15 no total) aparece a **pista 2**, e mais **5 segundos** depois (20 no total) aparece a **pista 3**, também só no ecrã do apresentador. As pistas são **relativas**: não contam um facto novo, só vão apertando o cerco. A pista 1 é vaga (continente, século, tipo de coisa), a pista 2 é mais apertada (país vizinho, década, intervalo) e a pista 3 está quase lá (primeira letra, número de letras e palavras, ou um intervalo curto e o último algarismo). Depois disso não há mais limite: o apresentador decide quando fechar com **Fechar pergunta** (sem pontos). A contagem aparece em todos os ecrãs e é controlada pelo servidor.
13. **Fim:** depois da última ronda aparece o pódio e a classificação final. O anfitrião pode começar uma **Nova partida** (a classificação volta a zero).

Outros pormenores:

- Em cada partida saem perguntas diferentes, escolhidas ao acaso entre as 346 do banco (ou só entre as do tema escolhido). Na mesma sala, as perguntas só se repetem depois de todas terem saído.
- Se alguém recarregar a página ou perder a ligação, volta a entrar automaticamente como o mesmo jogador (a app guarda um identificador no browser) e mantém os pontos.
- Se o apresentador se desligar a meio de uma ronda, qualquer jogador pode sortear um novo apresentador. Nesse caso usa-se uma pergunta nova, porque o apresentador anterior já tinha visto a resposta.
- O anfitrião pode expulsar um jogador (no lobby ou durante a partida, com confirmação em dois toques). Se o expulso estava a responder, os botões reabrem; se era o apresentador, sorteia-se outro com uma pergunta nova; se ficarem menos de 2 jogadores, a sala volta ao lobby.
- Se o anfitrião sair, o papel passa para outro jogador ligado.
- Salas vazias são apagadas ao fim de 10 minutos.

## Publicar no Render

Para jogar pela internet, sem estar na mesma rede Wi-Fi, dá para publicar o Hunch de graça no [Render](https://render.com).

1. Entra em https://render.com e cria conta com o GitHub.
2. Autoriza o Render a aceder ao repositório `Manuhps/hunch`.
3. Usa o botão de publicação: https://render.com/deploy?repo=https://github.com/Manuhps/hunch (o repositório é público). Em alternativa, no painel do Render escolhe **New > Blueprint** e seleciona o repositório.
4. O Render lê o ficheiro `render.yaml`: serviço web gratuito em Frankfurt, Node 22, `npm ci --include=dev && npm run build` para compilar e `npm start` para arrancar. O servidor usa a porta indicada pelo Render na variável `PORT`.
5. Quando a publicação terminar, o link `https://hunch-xxxx.onrender.com` aparece na página do serviço. É esse link que se partilha com os amigos; eles só precisam de o abrir no browser.

Notas:

- No plano gratuito, o serviço desliga-se ao fim de 15 minutos sem tráfego e demora cerca de um minuto a voltar a ligar no acesso seguinte.
- As salas ficam só em memória: quando o serviço reinicia, se desliga ou é publicado de novo, as salas e os pontos perdem-se.
- Cada commit no `main` volta a publicar a app automaticamente.

## Stack

- **Servidor:** Node.js (22 em produção), Express e Socket.IO. O servidor é quem manda: decide quem carregou primeiro pela ordem de chegada dos pedidos, controla o tempo e as pistas. As salas e os pontos ficam só em memória. O PostgreSQL é opcional e, quando existe, guarda o banco oficial de perguntas e os baralhos personalizados.
- **Cliente:** Vue 3 com Vite, pensado primeiro para telemóvel (botões grandes, funciona no Safari do iPhone e no Chrome do Android).
- **Testes:** `node:test` (o test runner que já vem com o Node) para a lógica do jogo, e um teste de ponta a ponta com `socket.io-client`.

Em produção, o servidor Express também serve a app Vue já compilada, por isso um só comando põe tudo a correr.

## Pré-requisitos

- [Node.js](https://nodejs.org/) 20.19 ou mais recente (recomendado: a versão LTS atual)
- npm (vem com o Node)

Para confirmar as versões:

```bash
node -v
npm -v
```

## Instalação das dependências

Na pasta do projeto:

```bash
npm ci        # instalação exata a partir do package-lock.json (recomendado)
# ou
npm install   # se fores mudar dependências
```

Isto instala as dependências do servidor e do cliente de uma vez (o projeto usa npm workspaces).

## Correr em desenvolvimento

```bash
npm run dev
```

Arranca o servidor na porta 3000 (reinicia sozinho quando alteras o código) e o Vite na porta 5173 (atualiza a página sozinho). Abre **http://localhost:5173**.

## Correr em produção local

```bash
npm run build
npm start
```

O `build` compila a app Vue para `client/dist` e o `start` arranca o servidor, que serve a app e o jogo na porta 3000. Abre **http://localhost:3000**.

Para usar outra porta: `PORT=8080 npm start` (no Windows PowerShell: `$env:PORT=8080; npm start`).

## Jogar com os telemóveis na mesma rede Wi-Fi

1. Liga o computador e os telemóveis à mesma rede Wi-Fi.
2. Corre `npm run build` e `npm start` no computador. Ao arrancar, o servidor mostra os endereços da rede local, por exemplo:

   ```
   Na rede local:    http://192.168.1.23:3000
   ```

3. Nos telemóveis, abre esse endereço no browser. Quem criar a sala pode depois partilhar o link de convite com os outros.

Se precisares de descobrir o IP do computador à mão:

- **Windows:** abre a Linha de comandos e escreve `ipconfig`. Procura "Endereço IPv4" (ou "IPv4 Address") na ligação Wi-Fi.
- **macOS:** Definições do Sistema > Wi-Fi > Detalhes da rede ligada, ou no Terminal `ipconfig getifaddr en0`.

Em desenvolvimento (`npm run dev`) usa a porta do Vite: `http://192.168.x.x:5173`.

Se os telemóveis não conseguirem abrir a página, normalmente é a firewall do computador a bloquear a porta. No Windows, aceita o aviso da firewall para o Node.js em "redes privadas". Algumas redes públicas ou de empresa também isolam os dispositivos entre si.

## Testes

```bash
npm test
```

Corre os 184 testes de `server/test`. Para além dos testes de segurança (`security.test.js`), dos temas (`themes.test.js`), dos utilitários de animação (`motion.test.js`), do pop-up das regras (`rules-dialog.test.js`) e da documentação das variáveis de ambiente (`env-docs.test.js`), cobre também a dificuldade, as perguntas do grupo, a API e o ecrã de baralhos personalizados e a camada PostgreSQL (estes últimos só correm com `DATABASE_URL`). Cobre a lógica do jogo: sorteio do apresentador, quem carrega primeiro ganha, limite de 3 tentativas seguidas, tempo para responder (3 segundos; depois fica à espera da avaliação do apresentador), pontuação, progressão das rondas e da partida, tempos das pistas (com relógio falso) e escolha de perguntas sem repetir. Também valida o banco de perguntas (346 perguntas em 13 temas com pelo menos 25 cada, ids únicos, sem campos vazios, pistas diferentes e sem a resposta lá dentro). As pistas são verificadas por código a partir da resposta guardada: a primeira letra, o número de letras e de palavras, os intervalos, o número de algarismos, a paridade e o último algarismo têm de estar certos, nenhuma pista pode conter a resposta ou uma palavra dela, a pista 1 e a pista 2 não podem dar letras, e nas respostas numéricas cada pista tem de ser mais apertada do que a anterior. Se uma pista estiver errada, o servidor nem arranca (`server/src/game/hints.js`).

```bash
npm run smoke
```

Arranca o servidor a sério com tempos encurtados e simula 4 telemóveis numa partida completa de 6 rondas: entrada na sala, carregar ao mesmo tempo, respostas erradas e bloqueio à 3.ª tentativa, as três pistas, a espera pela avaliação depois dos 3 segundos, desligar o apresentador e sortear outro, voltar a entrar com o mesmo jogador, fechar uma pergunta, pódio e nova partida. O número de perguntas é lido de `server/data/perguntas.json`, e o servidor do smoke ignora `DATABASE_URL` para correr isolado com o JSON. Se correres `npm run build` antes, também confirma que o servidor serve a página. O GitHub Actions corre este teste depois do build.

## Comandos npm

Todos correm na raiz do projeto (npm workspaces `server` e `client`):

| Comando | O que faz |
| --- | --- |
| `npm ci` | Instala as dependências exatas do `package-lock.json` (servidor e cliente) |
| `npm run dev` | Servidor com `node --watch` na porta 3000 e Vite na porta 5173, em paralelo (`concurrently`) |
| `npm run build` | Compila a app Vue para `client/dist` |
| `npm start` | Arranca o servidor (`node src/index.js`), que serve o jogo e a app compilada |
| `npm test` | Corre os 184 testes de `server/test` com `node:test` (os testes de PostgreSQL são saltados sem `DATABASE_URL`) |
| `npm run db:migrate` | Aplica as migrações SQL pendentes no PostgreSQL indicado por `DATABASE_URL` |
| `npm run db:seed` | Aplica as migrações pendentes e importa o banco oficial (`server/data/perguntas.json`) para o PostgreSQL; pode repetir-se sem duplicar |
| `npm run smoke` | Teste de ponta a ponta com 4 jogadores simulados numa partida de 6 rondas (`server/scripts/smoke.js`) |
| `npm run preview -w client` | Pré-visualização do build do Vite (só o cliente, sem jogo) |
| `npm audit --audit-level=high` | Procura vulnerabilidades conhecidas nas dependências (o CI falha se houver de nível alto) |

## Configuração

Todos os valores têm um valor por omissão (em `server/src/config.js`) e podem ser mudados com variáveis de ambiente. Existe um modelo comentado em `.env.example`, que podes copiar para `.env`. O servidor não carrega um ficheiro `.env` sozinho: define as variáveis no terminal, no painel do Render, ou usa a opção do Node para ler um ficheiro (o `.env` nunca deve ir para o Git).

Exemplo de `.env` pronto a copiar (valores por omissão; `ROUNDS` fica de fora para as rondas se adaptarem ao grupo):

```bash
PORT=3000
MIN_PLAYERS=2
MAX_PLAYERS=16
MAX_CONSECUTIVE_ATTEMPTS=3
HINT1_MS=10000
HINT2_MS=5000
HINT3_MS=5000
DRAW_MS=3500
ANSWER_MS=3000
ROUND_END_MS=6000
WRONG_FEEDBACK_MS=2000
ROOM_TTL_MS=600000
MAX_ROOMS=500
MAX_CONNECTIONS_PER_IP=20
HTTP_RATE_LIMIT_MAX=120
HTTP_RATE_LIMIT_WINDOW_MS=60000
CREATE_ROOM_RATE_LIMIT_MAX=10
CREATE_ROOM_RATE_LIMIT_WINDOW_MS=60000
SOCKET_EVENT_RATE_LIMIT_MAX=40
SOCKET_EVENT_RATE_LIMIT_WINDOW_MS=10000
MAX_HTTP_BUFFER_SIZE=16384
DECK_CREATE_RATE_LIMIT_MAX=10
DECK_CREATE_RATE_LIMIT_WINDOW_MS=3600000
DECK_WRITE_RATE_LIMIT_MAX=30
DECK_WRITE_RATE_LIMIT_WINDOW_MS=3600000
ALLOWED_ORIGINS=
# DATABASE_URL=postgresql://hunch@localhost:5432/hunch
# DATABASE_SSL=false
```

Para arrancar com esse ficheiro: `npm run build && node --env-file=.env server/src/index.js`. Para mudar só um valor: `PORT=8080 npm start`.

| Variável | Por omissão | O que faz |
| --- | --- | --- |
| `PORT` | 3000 | Porta do servidor |
| `ROUNDS` | (vazio) | Se não estiver definida, as rondas adaptam-se ao grupo (6, 12 ou 18) e o anfitrião pode mudar; se tiver um número, fica esse valor fixo |
| `MIN_PLAYERS` | 2 | Jogadores prontos necessários para começar |
| `MAX_PLAYERS` | 16 | Jogadores por sala (quem já estava na sala pode sempre voltar a entrar) |
| `MAX_CONSECUTIVE_ATTEMPTS` | 3 | Tentativas erradas seguidas antes do bloqueio |
| `HINT1_MS` | 10000 | Tempo até à pista 1 (ms) |
| `HINT2_MS` | 5000 | Tempo entre a pista 1 e a pista 2 (ms); pista 2 aos 15 s no total |
| `HINT3_MS` | 5000 | Tempo entre a pista 2 e a pista 3 (ms); pista 3 aos 20 s no total |
| `DRAW_MS` | 3500 | Duração da animação do sorteio (ms) |
| `ANSWER_MS` | 3000 | Tempo para responder depois de carregar no botão (ms); depois a resposta fica à espera da avaliação do apresentador |
| `ROUND_END_MS` | 6000 | Tempo do ecrã de fim de ronda (ms) |
| `WRONG_FEEDBACK_MS` | 2000 | Tempo do aviso «Errada» antes de os botões voltarem a abrir (ms) |
| `ROOM_TTL_MS` | 600000 | Tempo até apagar uma sala vazia (ms) |
| `MAX_ROOMS` | 500 | Salas ativas em memória ao mesmo tempo |
| `MAX_CONNECTIONS_PER_IP` | 20 | Ligações Socket.IO simultâneas por IP |
| `HTTP_RATE_LIMIT_MAX` | 120 | Pedidos HTTP por IP em cada janela |
| `HTTP_RATE_LIMIT_WINDOW_MS` | 60000 | Janela do limite de pedidos HTTP (ms) |
| `CREATE_ROOM_RATE_LIMIT_MAX` | 10 | Salas criadas por IP em cada janela |
| `CREATE_ROOM_RATE_LIMIT_WINDOW_MS` | 60000 | Janela do limite de criação de salas (ms) |
| `SOCKET_EVENT_RATE_LIMIT_MAX` | 40 | Eventos Socket.IO por ligação em cada janela |
| `SOCKET_EVENT_RATE_LIMIT_WINDOW_MS` | 10000 | Janela do limite de eventos Socket.IO (ms) |
| `MAX_HTTP_BUFFER_SIZE` | 16384 | Tamanho máximo de uma mensagem Socket.IO (bytes) |
| `DECK_CREATE_RATE_LIMIT_MAX` | 10 | Baralhos criados por IP em cada janela |
| `DECK_CREATE_RATE_LIMIT_WINDOW_MS` | 3600000 | Janela do limite de criação de baralhos (ms) |
| `DECK_WRITE_RATE_LIMIT_MAX` | 30 | Edições e remoções de baralhos por IP em cada janela |
| `DECK_WRITE_RATE_LIMIT_WINDOW_MS` | 3600000 | Janela do limite de edição e remoção de baralhos (ms) |
| `ALLOWED_ORIGINS` | (vazio) | Origens extra aceites, separadas por vírgulas (a própria origem e `localhost` já são aceites) |
| `DATABASE_URL` | (vazio) | Ligação ao PostgreSQL. Vazia: o servidor usa `server/data/perguntas.json`. Definida: o arranque lê o banco da base; se a base falhar, usa o JSON. No `.env.example` fica comentada. Nunca deve ir para o Git |
| `DATABASE_SSL` | `false` | `true`, `1` ou `require` liga SSL com verificação do certificado (necessário em serviços como o Neon) |

## Estrutura do projeto

```
hunch/
├── package.json            scripts dev, build, start, test, smoke, db:migrate e db:seed (npm workspaces)
├── .env.example            modelo comentado das variáveis de ambiente
├── server/
│   ├── data/perguntas.json banco de 346 perguntas em 13 temas, com 3 pistas cada
│   ├── src/
│   │   ├── index.js        arranque do servidor e endereços da rede local
│   │   ├── app.js          Express, Socket.IO e ficheiros da app compilada
│   │   ├── config.js       configuração por variáveis de ambiente
│   │   ├── security.js     cabeçalhos, CSP, rate limiting, origem e validação de payloads
│   │   ├── socket.js       eventos Socket.IO ligados às regras do jogo
│   │   ├── db/             PostgreSQL: pool.js, migrate.js, seed.js, bankRepository.js, deckRepository.js e migrations/
│   │   ├── decksRouter.js  rotas HTTP dos baralhos personalizados
│   │   └── game/
│   │       ├── Room.js         regras do jogo (sem rede, testável)
│   │       ├── RoomManager.js  códigos de sala e limpeza de salas vazias
│   │       ├── hints.js        verificação das pistas (letras, intervalos, fugas da resposta)
│   │       └── questions.js    validação do banco e escolha de perguntas
│   ├── test/               testes unitários (node:test)
│   └── scripts/smoke.js    teste de ponta a ponta com 4 jogadores simulados
└── client/
    ├── index.html
    ├── public/favicon.svg
    └── src/
        ├── App.vue         escolhe o ecrã conforme a fase do jogo
        ├── store.js        ligação Socket.IO e estado partilhado
        ├── decksApi.js     pedidos HTTP, validação e lista local dos baralhos
        ├── motion.js       contagem de pontos e text decode (respeitam movimento reduzido)
        ├── tokens.css      cores, espaçamentos e tipografia (variáveis CSS)
        ├── style.css       estilos dos componentes
        └── components/     ecrãs: início, baralhos, lobby, sorteio, apresentador, jogador, fim de ronda, pódio
```

As regras do jogo estão todas em `server/src/game/Room.js`, separadas do Socket.IO, para poderem ser testadas sem rede. O `socket.js` só traduz eventos em chamadas a essas regras e envia a cada jogador o estado que ele pode ver (a resposta e as pistas só vão para o apresentador).

## Roadmap

Feito:

- PostgreSQL com migrações, importação do banco oficial e leitura no arranque com alternativa para o JSON (PRs #20 e #21).
- Filtro por dificuldade no lobby: Todas, Fácil, Intermédia ou Difícil (PR #22).
- Perguntas do grupo no lobby, com o autor como apresentador (PR #23).
- Jogar por temas (346 perguntas em 13 temas, pelo menos 25 por tema).
- Convite por link direto e QR code local, «Trocar pergunta» (1, 2 ou 3 por partida), até 16 jogadores, rondas 6, 12 ou 18 e temas jogados marcados no lobby.
- Integração contínua no GitHub Actions (testes, build, teste de fumo e `npm audit` em cada push e PR).
- Motion design só em CSS, logótipo interativo e text decode na introdução, com respeito por `prefers-reduced-motion`.
- Revisão de segurança (ver [docs/ARQUITETURA.md](docs/ARQUITETURA.md#segurança)).

Planeado:

- Baralhos personalizados permanentes: a API e o ecrã `/baralhos` já criam, editam e apagam; falta o uso na sala.
- Histórico de partidas no PostgreSQL, se vier a ser útil.
- Testes da interface com Playwright.
- Protótipo de alta fidelidade no Figma (ver [docs/PROTOTIPO.md](docs/PROTOTIPO.md)).
