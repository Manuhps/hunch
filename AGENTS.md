# Hunch

Jogo de perguntas com botão de resposta em tempo real. Node, Express, Socket.IO e Vue 3.
Repositório: https://github.com/Manuhps/hunch
App publicada: https://hunch-fpz3.onrender.com

## Comunicação
- Responde ao Manuel em português de Portugal.
- Explica o raciocínio, sê crítico e aponta trade-offs em vez de aceitar um pedido sem o questionar.
- Não inventes resultados. Se não verificaste, diz que não verificaste.
- Antes de uma alteração relevante, propõe o plano e espera a aprovação do Manuel.

## Git
- Não trabalhes diretamente em `main`.
- Cria uma branch, faz commits claros e abre um pull request.
- Não faças merge. O merge só acontece quando o Manuel o aprovar explicitamente.
- Não apagues branches, não forces push e não reescrevas histórico já publicado.

## Código
- Comenta o código em português, em cada alteração.
- Mantém o estilo e a estrutura que já existem no projeto.
- Não alargues o âmbito: faz só o que foi pedido e aprovado.

## Segurança
- Nunca exponhas `.git`, ficheiros `.env`, segredos ou código-fonte em rotas públicas.
- As permissões de anfitrião e a identidade do jogador não podem ser contornadas por um cabeçalho ou por um pedido do cliente.
- Antes de publicar, verifica limite de pedidos, injeção, XSS, CSRF, dependências (`npm audit`) e logs sem dados sensíveis.
- Guarda só os dados necessários. Privacidade e termos devem continuar alinhados com o RGPD.

## Testes e verificação
- Não apagues nem desatives testes que falhem para a verificação passar.
- As variáveis lidas por `server/src/config.js` têm de estar no `.env.example` e no README. `DATABASE_URL` fica comentada no `.env.example`.
- Corre `npm test`, `npm run build`, `npm run smoke` e `npm audit --audit-level=high`.
- No fim, corre a app real e testa os botões, os fluxos e os casos limite, incluindo ecrã de telemóvel.
- Diz o que passou, o que falhou e o que não foi testado.

## Visual
- Mantém a paleta Soft Dark v2 já aprovada.
- Hierarquia sóbria e monocromática. Não uses caixas dentro de caixas.
- Evita vermelho, roxo, gradientes, brilhos, neon, glassmorphism, travessões, ícones em emoji e letras cursivas.
- Uma alteração visual deve ser mostrada com capturas da app real. Atualiza também `docs/DESIGN_SYSTEM.md` e as imagens de `docs/design-system/`.

## Jogo, estado atual
- Partidas de 6, 12 ou 18 rondas.
- Pistas aos 10, 15 e 20 segundos.
- Existe «Trocar pergunta», com limite por partida: 1 troca em 6 rondas, 2 em 12 e 3 em 18.
- Só o anfitrião pode usar «Expulsar».
- Os temas já jogados aparecem marcados como «jogado».
- As regras abrem em pop-up por cima do ecrã atual. `/regras` continua a mostrar a página completa.
- No lobby, o anfitrião pode filtrar por dificuldade: Todas, Fácil, Intermédia ou Difícil, se houver perguntas suficientes.
- No lobby, o anfitrião pode ligar «Perguntas do grupo». Cada jogador escreve até 2 perguntas secretas, com pistas opcionais, e apresenta a ronda da sua pergunta. Ficam só na memória da sala.
- No lobby, o código e a partilha ficam no topo; a seguir vêm os jogadores e «Pronto». Com «Perguntas do grupo» ligadas, o formulário vem antes do «Pronto». As definições ficam num resumo compacto: o anfitrião abre-as com um toque e quem entra só lê o resumo.
- PostgreSQL é opcional: `pg`, migrações e seed em `server/src/db/`, `postgres:16` no CI. Com `DATABASE_URL`, o banco oficial é lido da base no arranque; se falhar ou não houver `DATABASE_URL`, usa `server/data/perguntas.json`.
- No ecrã do apresentador, a pergunta e a resposta ficam inteiras. O lembrete e «Iniciar resposta» vêm logo a seguir, antes do tempo e das pistas.
- Quando o ecrã muda, atualiza as capturas em `docs/screenshots/` e o README, para não ficarem imagens antigas. Se o aspeto mudar, atualiza também `docs/DESIGN_SYSTEM.md` e `docs/design-system/`.

## Comandos
- `npm install`
- `npm run dev`
- `npm test`
- `npm run smoke`
- `npm run build`
- `npm run db:migrate` e `npm run db:seed` (precisam de `DATABASE_URL`)
