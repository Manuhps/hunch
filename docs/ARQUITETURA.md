# Arquitetura do Hunch

Este documento descreve o estado do código, incluindo o PostgreSQL opcional, o filtro por dificuldade, as perguntas do grupo e os baralhos personalizados (API e ecrã `/baralhos`). O que ainda não está implementado está marcado como **Planeado** ou **Em curso**.

## Visão geral

```mermaid
flowchart LR
  subgraph Telemóveis
    A[Cliente Vue 3<br/>anfitrião / jogador]
    B[Cliente Vue 3<br/>apresentador]
  end
  A <-- Socket.IO --> S[Servidor Node.js<br/>Express + Socket.IO]
  B <-- Socket.IO --> S
  S --> M[RoomManager<br/>salas em memória]
  M --> R[Room<br/>máquina de estados e temporizadores]
  R --> Q[Banco de perguntas<br/>server/data/perguntas.json]
  S -. arranque .-> D[(PostgreSQL opcional<br/>banco oficial e baralhos)]
  D -. se falhar .-> Q
  S -. HTTP .-> H[/api/health<br/>/api/decks<br/>app Vue compilada]
```

- `server/src/app.js`: Express. Serve `/api/health`, `/api/decks` e, em produção, a app Vue compilada (`client/dist`), incluindo as rotas `/regras`, `/privacidade`, `/termos` e `/baralhos`.
- `server/src/socket.js`: traduz eventos Socket.IO em chamadas à sala e envia a cada jogador a sua vista (`room.viewFor(playerId)`).
- `server/src/game/Room.js`: todas as regras do jogo, sem dependência da rede.
- `server/src/game/RoomManager.js`: cria e apaga salas (salas vazias são apagadas ao fim de 10 minutos).
- `server/src/game/hints.js` e `questions.js`: validação das pistas e escolha de perguntas sem repetir.
- `server/src/index.js`: no arranque escolhe o banco com `resolveInitialBank` (PostgreSQL ou JSON), abre um pool persistente se a base estiver disponível e passa ambos a `createApp`. Fecha o pool em `SIGTERM`/`SIGINT`.
- `server/src/decksRouter.js`: rotas HTTP dos baralhos personalizados. Sem pool, responde 503.
- `server/src/db/`: camada PostgreSQL opcional, descrita abaixo.
- `client/src/store.js`: ligação Socket.IO e estado partilhado; `client/src/router.js`: router próprio com links `<a href>` reais (sem vue-router).
- `client/src/decksApi.js` e `client/src/components/DecksView.vue`: ecrã `/baralhos`. Os pedidos de edição levam o token só em `Authorization: Bearer`.

## Eventos Socket.IO

Cliente para servidor (com confirmação `ack`):

| Evento | O que faz |
| --- | --- |
| `room:create` | Cria uma sala e entra como anfitrião |
| `room:join` | Entra numa sala com código, nome e identificador do jogador |
| `room:leave` | Sai da sala |
| `player:ready` | Marca ou desmarca "Pronto" |
| `room:setTheme` | Anfitrião escolhe o tema no lobby |
| `set_rounds` | Anfitrião escolhe 6, 12 ou 18 rondas no lobby |
| `room:setDifficulty` | Anfitrião escolhe Todas, Fácil, Intermédia ou Difícil no lobby, se houver perguntas suficientes |
| `room:setCustomQuestionsEnabled` | Anfitrião liga ou desliga as perguntas do grupo no lobby |
| `room:addCustomQuestion` | Jogador adiciona uma pergunta do grupo (máximo 2 por jogador) |
| `room:removeCustomQuestion` | Jogador remove uma das suas próprias perguntas do grupo |
| `swap_question` | Apresentador troca a pergunta atual, antes de alguém carregar |
| `room:kick` | Anfitrião expulsa um jogador |
| `match:start` | Anfitrião começa a partida |
| `buzz:open` | Apresentador abre os botões |
| `buzz:press` | Jogador carrega no botão |
| `answer:judge` | Apresentador marca Correta ou Errada (com `answerSeq` para recusar marcações antigas) |
| `question:close` | Apresentador fecha a pergunta sem pontos |
| `round:redraw` | Sorteia novo apresentador se o anterior se desligou |
| `match:new` | Nova partida na mesma sala |

Servidor para cliente: `state` (vista do jogador), `timer` (estado dos temporizadores), `replaced` (a mesma identidade abriu noutro separador) e `room:kicked` (o jogador foi expulso).

## Fluxo de uma ronda

Tempos lidos de `server/src/config.js` (todos configuráveis por variável de ambiente):

| Valor | Por defeito |
| --- | --- |
| Rondas por partida (`ROUNDS`) | Sem valor fixo: 6, 12 ou 18, sugeridas pelo número de jogadores e alteráveis pelo anfitrião |
| Jogadores prontos para começar (`MIN_PLAYERS`) | 2 |
| Sorteio do apresentador (`DRAW_MS`) | 3,5 s |
| Pista 1 / 2 / 3 (`HINT1_MS`, `HINT2_MS`, `HINT3_MS`) | 10 s, depois +5 s, depois +5 s (10, 15 e 20 s) |
| Tempo para responder (`ANSWER_MS`) | 3 s |
| Aviso "Errada" (`WRONG_FEEDBACK_MS`) | 2 s |
| Tentativas erradas seguidas (`MAX_CONSECUTIVE_ATTEMPTS`) | 3 |
| Fim de ronda (`ROUND_END_MS`) | 6 s |
| Vida de uma sala vazia (`ROOM_TTL_MS`) | 10 min |

```mermaid
stateDiagram-v2
  [*] --> Sorteio
  Sorteio --> Pergunta: apresentador sorteado
  Pergunta --> BotoesAbertos: Iniciar resposta
  BotoesAbertos --> AResponder: primeiro buzz (decidido no servidor)
  AResponder --> AguardaAvaliacao: passam 3 s sem marcação
  AResponder --> Correta: apresentador marca Correta
  AguardaAvaliacao --> Correta
  AResponder --> Errada: apresentador marca Errada
  AguardaAvaliacao --> Errada
  Errada --> BotoesAbertos: 2 s depois
  BotoesAbertos --> FimRonda: Fechar pergunta (0 pontos)
  Correta --> FimRonda: +1 ponto
  FimRonda --> Sorteio: ronda seguinte
  FimRonda --> FolhaDePontos: depois da última ronda (6, 12 ou 18)
```

Regras importantes:

- As pistas contam a partir da primeira abertura dos botões e só aparecem no ecrã do apresentador. Não há limite de tempo total: o apresentador decide quando fechar.
- Os 3 s são só para o jogador responder. Depois disso nada é dado como errado: a resposta fica à espera da avaliação, sem limite de tempo, e os botões continuam fechados.
- Cada jogador pode errar no máximo 3 vezes seguidas na mesma pergunta; a contagem reinicia quando outro jogador responde. À 3.ª errada seguida fica bloqueado até ao fim da pergunta.
- Se o apresentador se desligar durante uma resposta, a contagem pára e, ao voltar, não há novos 3 s.

## Decisões técnicas e compromissos

- **Estado em memória:** as salas, os pontos e as perguntas do grupo vivem só na memória do servidor. Um jogo dura minutos e não precisa de histórico. Compromisso: as salas perdem-se quando o servidor reinicia ou se publica uma nova versão. O PostgreSQL, quando configurado, guarda o banco oficial e os baralhos personalizados, nunca o estado das salas.
- **Servidor autoritativo no buzz:** os relógios dos telemóveis não são fiáveis nem confiáveis. O servidor aceita o primeiro `buzz:press` que chega e ignora os seguintes, por isso o resultado é igual para todos. Compromisso: a latência da rede de cada jogador conta.
- **Vistas por jogador:** a resposta e as pistas nunca saem do servidor para quem não é apresentador.
- **Páginas informativas sem socket:** `/regras`, `/privacidade`, `/termos` e `/baralhos` são páginas leves que não abrem ligação, para um separador extra não tirar o jogador da sala. Na app, as regras abrem em pop-up por cima do ecrã atual e a sessão mantém-se; `/regras` continua disponível como página completa.
- **bfcache no iPhone:** o Safari pode restaurar a página com o socket fechado ao voltar atrás. O cliente ouve `pageshow` e `popstate` e volta a ligar-se quando é preciso. Ainda falta confirmar num iPhone real.
- **Um só serviço:** em produção o Express serve a app Vue compilada; o deploy no Render é um único serviço web (`render.yaml`).

## PostgreSQL (opcional)

A camada está em `server/src/db/`:

- `pool.js`: cria o `Pool` do driver `pg`. Com `DATABASE_SSL` ativo, verifica o certificado. As mensagens de erro escondem o `DATABASE_URL` e as credenciais.
- `migrate.js`: aplica por ordem os ficheiros `.sql` de `migrations/`, cada um numa transação, e regista-os em `schema_migrations`. Correr outra vez não repete nada. Comando: `npm run db:migrate`.
- `migrations/001_initial_schema.sql`: tabelas `themes`, `questions`, `question_hints`, `deck_owners`, `decks` e `deck_questions`.
- `seed.js`: importa `server/data/perguntas.json` (13 temas, 346 perguntas, 1038 pistas) com upsert, por isso pode repetir-se sem duplicar. Comando: `npm run db:seed`.
- `bankRepository.js`: lê o banco oficial da base no mesmo formato do JSON e valida-o com as mesmas regras. Também abre o pool persistente dos baralhos.
- `deckRepository.js`: cria, lê, edita e apaga baralhos. SQL parametrizado e transações nas escritas.

No arranque, `resolveInitialBank` decide a origem:

- sem `DATABASE_URL`: lê o JSON (`bankSource: json`);
- com `DATABASE_URL` e base disponível: lê o PostgreSQL (`bankSource: postgres`);
- se a ligação falhar, faltarem tabelas ou o banco estiver vazio ou inválido: usa o JSON (`bankSource: json-fallback`).

O `Pool` da leitura inicial é fechado logo depois. Se a base aceitar ligações, `openPersistentPool` deixa um segundo pool aberto para `/api/decks`. Sem esse pool, as rotas de baralhos respondem 503 `{ ok: false, code: 'DB_UNAVAILABLE' }`. `/api/health` mostra `bankSource` e não depende dos baralhos. As queries usam parâmetros (`$1`, `$2`, ...).

As perguntas do grupo não são gravadas na base: ficam apenas em memória na sala.

## Baralhos personalizados

O ecrã `/baralhos` cria, edita e apaga baralhos. A sala ainda não os usa. A API permite guardar um baralho para outro dia:

| Método | Caminho | Auth | O que faz |
| --- | --- | --- | --- |
| `POST` | `/api/decks` | não | Cria o baralho. 201 com `Cache-Control: no-store`. Devolve `code`, `name`, `questionCount`, `difficulties` e `editToken` (só aqui) |
| `GET` | `/api/decks/:code` | não | Resumo público: código, nome, número de perguntas e dificuldades. Sem perguntas, respostas nem pistas |
| `GET` | `/api/decks/:code/editor` | `Authorization: Bearer` | Baralho completo para edição |
| `PUT` | `/api/decks/:code` | `Authorization: Bearer` | Substitui nome e perguntas, sem deixar perguntas órfãs |
| `DELETE` | `/api/decks/:code` | `Authorization: Bearer` | Apaga o dono; o `CASCADE` remove o resto |

O código público tem 8 caracteres sem `0/O/1/I`. O token de edição é aleatório; na base fica só o SHA-256 hex em `deck_owners.token_hash`. O token nunca vai na query string nem nos logs. Sem token: 401. Token inválido: 403, sem dados do baralho. Código inexistente: 404.

Limites: JSON até 64 KB só em `/api/decks`; nome 1 a 60; 1 a 50 perguntas; pergunta 1 a 240; resposta 1 a 120; dificuldade `facil`, `intermedia` ou `dificil`; 3 pistas de 1 a 200. Criação: 10 pedidos por hora por IP. Edição e remoção: 30 por hora por IP. Configurável em `config.js`.

No cliente, a validação repete estes limites antes do pedido. Depois de criar, o ecrã mostra o código e o token com Copiar (há fallback se a Clipboard API falhar) e avisa que o token só aparece uma vez. A lista deste dispositivo fica no `localStorage`, com try/catch. Esquecer tira o baralho só dessa lista. Abrir noutro dispositivo pede código e token e chama `GET /api/decks/:code/editor` com Bearer. Apagar pede confirmação em dois passos, sem `window.confirm`. Sem base, o ecrã mostra a mensagem 503 em pt-PT.

## Estratégia de testes

`npm test` corre os testes em `server/test` com `node:test`:

| Ficheiro | Cobre |
| --- | --- |
| `room.test.js` | Sorteio, primeiro buzz, 3 tentativas seguidas, tempo de resposta, pontuação, rondas e partida |
| `roomManager.test.js` | Criação e limpeza de salas |
| `questions.test.js` | Escolha de perguntas sem repetir |
| `hints.test.js` | Validação das pistas relativas |
| `bank.test.js` | Integridade do banco de perguntas |
| `podium.test.js` | Regras do pódio na folha de pontos |
| `rejoin-errada.test.js` | Voltar à sala depois de recarregar e aviso "Errada" de 2 s |
| `themes.test.js` | Temas: só o anfitrião muda, validação, filtro por tema e mínimo de 25 por tema |
| `env-docs.test.js` | Cada variável lida por `loadConfig` está no `.env.example` e no README; `DATABASE_URL` fica comentada |
| `motion.test.js` | Movimento reduzido, contagem de pontos e text decode |
| `rules-dialog.test.js` | Ciclo do foco e clique simples no pop-up das regras |
| `security.test.js` | Ficheiros ocultos, cabeçalhos, rate limiting, limite de salas, origem, payloads e ações forjadas |
| `features-v2.test.js`, `features-v3.test.js` | Funcionalidades novas: rondas, trocas, temas jogados, expulsar e outras |
| `difficulty.test.js` | Filtro por dificuldade: escolha, limites de perguntas, reposição para Todas e validação |
| `customQuestions.test.js` | Perguntas do grupo: limites, privacidade, mistura, autor apresentador e substituição |
| `db.test.js` | Migrações, importação e restrições do PostgreSQL (saltado sem `DATABASE_URL`) |
| `bankRepository.test.js` | Leitura do banco no PostgreSQL e alternativa para o JSON (saltado sem `DATABASE_URL`) |
| `decks.test.js` | Validação, 503 sem pool, JSON malformado, Bearer e rate limit dos baralhos |
| `deckRepository.test.js` | Criar, resumo, editor, editar, apagar e isolamento do banco oficial (saltado sem `DATABASE_URL`) |
| `decks-ui.test.js` | Rota `/baralhos`, validação do cliente, erros 400/413/429/503, lista local, Bearer sem token na URL e cópia com fallback |

No total são 184 testes. Os testes de PostgreSQL só correm quando `DATABASE_URL` está definida, como no CI com `postgres:16`.

`npm run smoke` arranca o servidor com tempos encurtados e simula 4 telemóveis numa partida completa de 6 rondas com `socket.io-client`. O número de perguntas é lido do banco real (`loadBank()`), e o servidor do smoke corre com `DATABASE_URL` vazia para usar o JSON mesmo quando o ambiente tem PostgreSQL. Este teste falhava porque ainda esperava 241 perguntas (o banco tem 346) e uma partida de 5 rondas; passou a fazer parte do CI.

## Segurança

Postura atual:

- Não há contas, palavras-passe nem dados pessoais guardados; o nome do jogador e as perguntas do grupo vivem só na memória da sala. Os baralhos personalizados guardam o nome do baralho e as perguntas; o token de edição só existe em hash.
- Cada jogador só recebe as suas próprias perguntas do grupo; dos outros só vê o total.
- O servidor serve a app compilada, `/api/health` e `/api/decks`. Foi confirmado no site publicado que `/.git/config`, `/.env`, `package.json` e o código do servidor devolvem 404.
- O nome do jogador é limpo e cortado a um tamanho máximo (`MAX_NAME_LENGTH` em `Room.js`).
- As ações do apresentador e do anfitrião são validadas no servidor contra o papel do jogador na sala.

Revisão de segurança (feita, `server/src/security.js` e `server/test/security.test.js`):

- [x] Um jogador não consegue fingir ser apresentador ou anfitrião (testado com sockets reais).
- [x] Rate limiting: 120 pedidos HTTP por minuto por IP, 10 salas por minuto por IP e 40 eventos em 10 s por ligação, sem atrasar um buzz normal. Nos baralhos: 10 criações e 30 edições/remoções por hora por IP.
- [x] Nomes com HTML ou scripts são mostrados como texto (não há `v-html` nem `innerHTML` no cliente).
- [x] Limite de 500 salas em memória e de 20 ligações simultâneas por IP; mensagens Socket.IO até 16 KB.
- [x] Cabeçalhos de segurança HTTP (CSP estrita, `nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, HSTS em HTTPS), sem `X-Powered-By`, e verificação da origem no Socket.IO.
- [x] Ficheiros ocultos (`.git`, `.env`) devolvem 404; os erros nunca mostram stack traces ao cliente.
- [x] Dependências sem vulnerabilidades conhecidas (`npm audit`).
