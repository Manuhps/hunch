# Arquitetura do Hunch

Este documento descreve o que existe hoje no ramo `main`. O que ainda não está implementado está marcado como **Planeado** ou **Em curso**.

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
  S -. HTTP .-> H[/api/health<br/>app Vue compilada]
```

- `server/src/app.js`: Express. Serve `/api/health` e, em produção, a app Vue compilada (`client/dist`), incluindo as rotas `/regras`, `/privacidade` e `/termos`.
- `server/src/socket.js`: traduz eventos Socket.IO em chamadas à sala e envia a cada jogador a sua vista (`room.viewFor(playerId)`).
- `server/src/game/Room.js`: todas as regras do jogo, sem dependência da rede.
- `server/src/game/RoomManager.js`: cria e apaga salas (salas vazias são apagadas ao fim de 10 minutos).
- `server/src/game/hints.js` e `questions.js`: validação das pistas e escolha de perguntas sem repetir.
- `client/src/store.js`: ligação Socket.IO e estado partilhado; `client/src/router.js`: router próprio com links `<a href>` reais (sem vue-router).

## Eventos Socket.IO

Cliente para servidor (com confirmação `ack`):

| Evento | O que faz |
| --- | --- |
| `room:create` | Cria uma sala e entra como anfitrião |
| `room:join` | Entra numa sala com código, nome e identificador do jogador |
| `room:leave` | Sai da sala |
| `player:ready` | Marca ou desmarca "Pronto" |
| `match:start` | Anfitrião começa a partida |
| `buzz:open` | Apresentador abre os botões |
| `buzz:press` | Jogador carrega no botão |
| `answer:judge` | Apresentador marca Correta ou Errada (com `answerSeq` para recusar marcações antigas) |
| `question:close` | Apresentador fecha a pergunta sem pontos |
| `round:redraw` | Sorteia novo apresentador se o anterior se desligou |
| `match:new` | Nova partida na mesma sala |

Servidor para cliente: `state` (vista do jogador), `timer` (estado dos temporizadores) e `replaced` (a mesma identidade abriu noutro separador).

## Fluxo de uma ronda

Tempos lidos de `server/src/config.js` (todos configuráveis por variável de ambiente):

| Valor | Por defeito |
| --- | --- |
| Rondas por partida (`ROUNDS`) | 5 |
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
  FimRonda --> FolhaDePontos: depois da 5.ª ronda
```

Regras importantes:

- As pistas contam a partir da primeira abertura dos botões e só aparecem no ecrã do apresentador. Não há limite de tempo total: o apresentador decide quando fechar.
- Os 3 s são só para o jogador responder. Depois disso nada é dado como errado: a resposta fica à espera da avaliação, sem limite de tempo, e os botões continuam fechados.
- Cada jogador pode errar no máximo 3 vezes seguidas na mesma pergunta; a contagem reinicia quando outro jogador responde. À 3.ª errada seguida fica bloqueado até ao fim da pergunta.
- Se o apresentador se desligar durante uma resposta, a contagem pára e, ao voltar, não há novos 3 s.

## Decisões técnicas e compromissos

- **Estado em memória:** um jogo dura minutos e não precisa de histórico. Sem base de dados, o deploy é simples e gratuito. Compromisso: as salas perdem-se quando o servidor reinicia ou se publica uma nova versão.
- **Servidor autoritativo no buzz:** os relógios dos telemóveis não são fiáveis nem confiáveis. O servidor aceita o primeiro `buzz:press` que chega e ignora os seguintes, por isso o resultado é igual para todos. Compromisso: a latência da rede de cada jogador conta.
- **Vistas por jogador:** a resposta e as pistas nunca saem do servidor para quem não é apresentador.
- **Páginas informativas sem socket:** `/regras`, `/privacidade` e `/termos` são páginas leves que não abrem ligação, para um separador extra não tirar o jogador da sala. Na app, as regras abrem em pop-up por cima do ecrã atual e a sessão mantém-se; `/regras` continua disponível como página completa.
- **bfcache no iPhone:** o Safari pode restaurar a página com o socket fechado ao voltar atrás. O cliente ouve `pageshow` e `popstate` e volta a ligar-se quando é preciso. Ainda falta confirmar num iPhone real.
- **Um só serviço:** em produção o Express serve a app Vue compilada; o deploy no Render é um único serviço web (`render.yaml`).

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
| `themes.test.js` | Temas: só o anfitrião muda, validação, filtro por tema e mínimo de 15 por tema |
| `motion.test.js` | Movimento reduzido, contagem de pontos e text decode |
| `rules-dialog.test.js` | Ciclo do foco e clique simples no pop-up das regras |
| `security.test.js` | Ficheiros ocultos, cabeçalhos, rate limiting, limite de salas, origem, payloads e ações forjadas |

No total são 116 testes.

`npm run smoke` arranca o servidor com tempos encurtados e simula 4 telemóveis numa partida completa com `socket.io-client`.

## Segurança

Postura atual:

- Não há contas, palavras-passe nem dados pessoais guardados; o nome do jogador vive só na memória da sala.
- O servidor só serve a app compilada e `/api/health`. Foi confirmado no site publicado que `/.git/config`, `/.env`, `package.json` e o código do servidor devolvem 404.
- O nome do jogador é limpo e cortado a um tamanho máximo (`MAX_NAME_LENGTH` em `Room.js`).
- As ações do apresentador e do anfitrião são validadas no servidor contra o papel do jogador na sala.

Revisão de segurança (feita, `server/src/security.js` e `server/test/security.test.js`):

- [x] Um jogador não consegue fingir ser apresentador ou anfitrião (testado com sockets reais).
- [x] Rate limiting: 120 pedidos HTTP por minuto por IP, 10 salas por minuto por IP e 40 eventos em 10 s por ligação, sem atrasar um buzz normal.
- [x] Nomes com HTML ou scripts são mostrados como texto (não há `v-html` nem `innerHTML` no cliente).
- [x] Limite de 500 salas em memória e de 20 ligações simultâneas por IP; mensagens Socket.IO até 16 KB.
- [x] Cabeçalhos de segurança HTTP (CSP estrita, `nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, HSTS em HTTPS), sem `X-Powered-By`, e verificação da origem no Socket.IO.
- [x] Ficheiros ocultos (`.git`, `.env`) devolvem 404; os erros nunca mostram stack traces ao cliente.
- [x] Dependências sem vulnerabilidades conhecidas (`npm audit`).
