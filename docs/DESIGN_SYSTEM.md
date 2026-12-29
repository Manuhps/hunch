# Design system do Hunch

Este documento descreve o aspeto que a app já tem. Não acrescenta regras novas. Os valores vêm de `client/src/tokens.css`, o uso vem de `client/src/style.css` e dos componentes em `client/src/components/`. O mapa de ecrãs continua em [PROTOTIPO.md](PROTOTIPO.md).

A paleta chama-se Soft Dark v2: fundo carvão, texto claro, laranja na ação principal, verde na resposta correta, ciano em quem carregou primeiro e amarelo no destaque. Só existe modo escuro.

## Telemóvel primeiro

O Hunch joga-se no telemóvel, na mesma sala. O layout parte daí:

- A coluna da app tem no máximo `--content-max-width` (480 px) e centra-se em ecrãs largos.
- O viewport usa `width=device-width` e `viewport-fit=cover`. O fundo inferior soma `env(safe-area-inset-bottom)`.
- Os botões principais e os campos medem pelo menos `--touch-target` (52 px) de altura.
- O botão de resposta ocupa `min(72vw, 300px)` e reage no `pointerdown`, para o toque contar logo.
- Em ecrãs com menos de 700 px de altura, as pastilhas do código no lobby passam de 2,4 rem para 2 rem.
- A folha de pontos desliza na horizontal quando há 12 ou 18 rondas; a página em si não ganha scroll lateral.

<img src="screenshots/inicio.png" width="220" alt="Início num telemóvel, com o campo do nome, Criar sala e Entrar">

<img src="screenshots/sala-de-espera.png" width="220" alt="Sala de espera do anfitrião num telemóvel, com o código, os jogadores e o resumo das definições">

## Cores

Cada cor abaixo é um token de `client/src/tokens.css`. O comentário desse ficheiro pede contraste de 4,5:1 ou mais no texto do corpo sobre as superfícies, e tinta escura (`--color-ink`) sobre os preenchimentos laranja, verde, ciano e amarelo.

<img src="design-system/cores.png" width="420" alt="Paleta Soft Dark v2 com o papel de cada cor">

| Papel | Token | Cor | Onde aparece |
| --- | --- | --- | --- |
| Fundo | `--color-bg` | `#222121` | Fundo da página e `theme-color` |
| Superfície | `--color-surface` | `#2C2B2B` | Cartões, campos, botão Errada, classificação |
| Superfície elevada | `--color-surface-high` | `#3A3939` | Botão secundário, linhas de jogador, pastilhas do código |
| Bloqueado | `--color-blocked` | `#333232` | Botão desativado e botão de resposta fechado |
| Títulos | `--color-heading` | `#E8E6E3` | `h1`, `h2`, nomes, texto dos campos |
| Texto | `--color-text` | `#C2C0BE` | Corpo |
| Texto secundário | `--color-text-2` | `#B0AEAC` | Notas, `h3`, texto de ajuda |
| Texto terciário | `--color-text-3` | `#9C9A98` | Placeholder e botão desativado |
| Contorno | `--color-outline` | `#6F6E6D` | Contorno de 2 px dos botões, campos e chips |
| Tracejado | `--color-dash` | `#8A8987` | Contorno tracejado de espera, Errada e botão fechado |
| Sombra | `--color-shadow` | `#121111` | Sombra do botão de resposta fechado ou ciano; fundo do pop-up das regras |
| Linha separadora | `--color-rule` | `#454444` | Tracejado dos `h3` e contorno do botão desativado |
| Tinta escura | `--color-ink` | `#181717` | Texto sobre laranja, verde, ciano e amarelo |
| Ação principal | `--color-primary` | `#E99449` | Criar sala, Entrar, Começar, Iniciar resposta, botão aberto |
| Sombra da ação | `--color-primary-shadow` | `#7E491B` | Sombra sólida por baixo do botão laranja |
| Correta | `--color-ok` | `#70B15A` | Botão Correta e etiqueta da resposta |
| Sombra da correta | `--color-ok-shadow` | `#3F6B31` | Sombra sólida por baixo de Correta |
| Primeiro a carregar | `--color-first` | `#10B1E1` | Botão de quem foi o primeiro, barra dos 3 s, linha «a responder» |
| Destaque | `--color-highlight` | `#E6CC41` | Código da sala, chips ativos, pistas abertas, foco, pódio |

O pop-up das regras usa `--color-shadow` com opacidade (`rgba(18, 17, 17, 0.88)`), sem desfoque.

## Tipografia

As fontes estão no próprio servidor, via `@fontsource`. Não há pedido a um CDN.

<img src="design-system/tipografia.png" width="420" alt="Amostras de Alfa Slab One e Atkinson Hyperlegible nos tamanhos da app">

| Token | Valor | Uso |
| --- | --- | --- |
| `--font-display` | Alfa Slab One, Georgia, Times New Roman, serif | Títulos `h1`/`h2`, código da sala, números grandes |
| `--font-sans` | Atkinson Hyperlegible, system-ui, Segoe UI, Roboto, Arial, sans-serif | Corpo, botões, etiquetas |
| `--text-xs` | 0,75 rem | Cabeçalhos de ronda, `h3`, notas pequenas |
| `--text-sm` | 0,875 rem | Texto secundário, chips, botão pequeno |
| `--text-md` | 1 rem | Corpo e botão normal |
| `--text-lg` | 1,25 rem | Pergunta, campos, botão enorme |
| `--text-xl` | 1,75 rem | `h2`, botão de resposta, segundos da contagem |
| `--text-xxl` | 2,5 rem | Logótipo em texto e nome no sorteio |
| `--weight-regular` | 400 | Corpo e títulos de destaque |
| `--weight-bold` | 700 | Botões, nomes, etiquetas |

O corpo usa `line-height: 1.45` e `font-variant-numeric: tabular-nums`. Os `h3` vão em maiúsculas, com `letter-spacing: 0.16em` e um tracejado `--color-rule` até ao fim da linha.

Há tamanhos pontuais fora da escala, já usados na app: 11 px nas etiquetas e nas pistas, 12 px no estado da barra de tempo, 2,1 rem no número dessa barra, 2,4 rem nas pastilhas do código (2 rem em ecrã baixo).

## Espaçamento, forma e toque

| Token | Valor |
| --- | --- |
| `--space-1` | 4 px |
| `--space-2` | 8 px |
| `--space-3` | 12 px |
| `--space-4` | 16 px |
| `--space-5` | 24 px |
| `--space-6` | 32 px |
| `--radius-sm` | 8 px |
| `--radius-md` | 12 px |
| `--radius-lg` | 14 px |
| `--radius-full` | 999 px |
| `--border-width` | 2 px |
| `--content-max-width` | 480 px |
| `--touch-target` | 52 px |

A `.app` usa `--space-4` nas laterais. Os ecrãs empilham blocos com `--space-3`. Os cartões usam `--radius-lg` e padding `--space-4`. Botões e campos usam `--radius-md`.

O alvo mínimo de toque dos botões principais e dos campos é 52 px. Há controlos mais baixos, já existentes: botão pequeno 44 px, chip de tema 38 px, linha compacta 40 px, Expulsar 32 px. O botão enorme mede 80 px; no apresentador, o enorme das ações mede 64 px.

Os contornos são sólidos a 2 px (`--color-outline`) ou tracejados a 2 px (`--color-dash`). O foco visível é um outline amarelo de 3 px com offset de 2 px. Não há sombra difusa: a profundidade faz-se com uma faixa sólida da mesma família de cor (4 px no botão principal, 3 px em Correta, 9 px no botão de resposta).

## Componentes

As imagens seguintes foram tiradas da app a correr em produção local, com Chrome, em viewport de telemóvel.

### Botões

<img src="design-system/botoes.png" width="420" alt="Botão principal, botão secundário, Correta e Errada">

- **Principal** (`.btn--primary` / `.btn--accent`): fundo `--color-primary`, texto `--color-ink`, maiúsculas, setas laterais, sombra `--color-primary-shadow`. Ao carregar, desce 3 px.
- **Secundário** (`.btn`): fundo `--color-surface-high`, contorno `--color-outline`, texto `--color-heading`. Desativado: fundo `--color-blocked`, texto `--color-text-3`.
- **Fantasma** (`.btn--ghost`): o mesmo contorno, fundo transparente. Serve para Sair, Fechar pergunta e Trocar pergunta.
- **Correta** (`.btn--ok`): fundo `--color-ok`, texto `--color-ink`.
- **Errada** (`.btn--bad`): fundo `--color-surface`, contorno tracejado, texto «Errada» riscado e um X. Nunca é preenchido e nunca é vermelho.
- **Pequeno** (`.btn--small`): 44 px de altura, largura automática. Copiar link e QR code usam este tamanho.

### Campos

<img src="design-system/campo.png" width="320" alt="Campo do nome com placeholder">

O `input` tem fundo `--color-surface`, contorno `--color-outline`, texto `--color-heading`, altura mínima 52 px e raio 12 px. O placeholder usa `--color-text-3`. O código da sala (`.code-input`) usa Alfa Slab One, amarelo, maiúsculas e `letter-spacing: 0.3em`. A etiqueta do campo (`.field`) fica em `--text-sm` e `--color-text-2`.

### Etiquetas

<img src="design-system/etiquetas.png" width="320" alt="Lista de jogadores com as etiquetas Tu e À espera">

| Classe | Aspeto | Uso |
| --- | --- | --- |
| `.tag` | Fundo `--color-bg`, texto `--color-text` | Pronto |
| `.tag--me` | Fundo `--color-heading`, texto `--color-ink` | Tu |
| `.tag--wait` | Transparente, contorno tracejado | À espera |
| `.tag--accent` | Fundo `--color-highlight`, texto `--color-ink` | Apresenta: Nome |
| `.tag--first` | Fundo `--color-ink`, texto `--color-first` | Primeiro |
| `.tab` | Aba amarela no topo do cartão | Código da sala, Apresentador |

As etiquetas usam 11 px, maiúsculas e raio 6 px. Na lista de jogadores a etiqueta de estado não encolhe.

### Opções

<img src="design-system/opcoes.png" width="320" alt="Chips de rondas, tema e dificuldade no lobby">

As opções do lobby são chips (`.theme-chip`): fundo `--color-surface`, contorno `--color-outline`, altura mínima 38 px. A opção ativa passa a `--color-highlight` com texto `--color-ink`. Sem perguntas suficientes, o chip fica visível, desativado e com opacidade 0,45. Os grupos usam `role="radiogroup"` e cada chip `role="radio"`.

O resumo das definições é uma linha única, com contorno, sem caixas interiores. O anfitrião abre-o com Alterar; quem entra só lê.

### Cartões

<img src="design-system/cartao.png" width="320" alt="Cartão da pergunta com a aba Apresentador">

<img src="design-system/cartao-codigo.png" width="320" alt="Cartão do código da sala">

O cartão (`.card`) assenta em `--color-surface` com raio 14 px. A aba (`.tab`) fica por cima, a amarelo, e o canto superior esquerdo do cartão fica reto. A pergunta usa `--text-lg` e `--color-heading`. A resposta vai numa etiqueta verde (`.answer__tag`).

Pistas abertas usam o cartão amarelo; pistas fechadas, no ecrã atual, resumem-se numa linha com a hora. Estados de espera usam `.status` com contorno tracejado.

### Botão de resposta

<img src="design-system/botao-resposta.png" width="420" alt="Botão de resposta fechado, aberto, primeiro e Errada">

O botão (`.buzzer`) é um círculo:

| Estado | Fundo | Contorno | Texto |
| --- | --- | --- | --- |
| Fechado, à espera do apresentador | `--color-blocked` | Tracejado `--color-dash` | Aguarda / o apresentador |
| Aberto | `--color-primary` | Nenhum; sombra `--color-primary-shadow` | Carregar |
| Primeiro | `--color-first` | Nenhum; sombra `--color-shadow` | És o primeiro! / Responde! |
| Errada | `--color-blocked` | Tracejado | Errada / Os botões voltam a abrir |

<img src="screenshots/jogador-primeiro.png" width="220" alt="Ecrã do jogador num telemóvel, com o botão de resposta no estado primeiro">

<img src="screenshots/apresentador.png" width="220" alt="Ecrã do apresentador num telemóvel, com a pergunta, a resposta e Iniciar resposta">

## Animação

O movimento está em `client/src/style.css` e em `client/src/motion.js`. É curto, só CSS nas microinterações, e interrompível. Os tokens são:

| Token | Valor |
| --- | --- |
| `--motion-fast` | 140 ms |
| `--motion-med` | 220 ms |
| `--motion-spring` | `cubic-bezier(0.34, 1.56, 0.64, 1)` |
| `--motion-out` | `cubic-bezier(0.22, 1, 0.36, 1)` |

O que já se mexe:

- Botões e chips afundam no toque e voltam com mola.
- O botão de resposta aberto afunda no toque; ao ficar «primeiro» faz um pop de 240 ms. O evento de buzz sai no toque; a animação não o atrasa.
- A linha de quem carregou primeiro sobe 2 px e ganha contorno ciano.
- Os pontos sobem a contar; com movimento reduzido o valor final aparece logo.
- As pistas abertas entram em 220 ms. A barra de tempo enche o bloco atual em 1 s.
- A introdução faz o buzz do logótipo, descodifica «Hunch» e os passos 01, 02 e 03, e mostra Entrar.
- Tocar no símbolo do logótipo repete o buzz, com anel amarelo sólido, sem brilho.
- O pop-up das regras entra em 180 ms, a subir 12 px.
- O aviso Errada entra com opacidade e escala, sem vermelho.

Com `prefers-reduced-motion: reduce`, animações e transições ficam desligadas. A introdução mostra tudo de imediato. O logótipo não se mexe ao toque.

## Acessibilidade

O que a app já faz:

- `lang="pt-PT"` e contraste pedido nos tokens.
- Foco visível amarelo em `:focus-visible`.
- O pop-up das regras é `role="dialog"` `aria-modal="true"`, prende o foco, fecha com Escape, com Fechar, com o botão Voltar e com um clique fora.
- Código da sala, QR code e tentativas seguidas têm texto alternativo (`aria-label` ou `role="img"`).
- A contagem dos 3 s e o número da barra de tempo usam `role="timer"`.
- O aviso de Errada no apresentador usa `role="status"`.
- O decode da introdução deixa o texto real para leitores de ecrã; o texto a rodar fica `aria-hidden`.
- Há uma classe `.sr-only` para texto só de leitores de ecrã.
- Quem carrega primeiro no telemóvel pode receber uma vibração curta (`navigator.vibrate(200)`), se o aparelho a tiver.
- Atkinson Hyperlegible foi escolhida pela legibilidade.

## O que não se usa

Isto descreve o que a app evita hoje, alinhado com o guia visual do projeto:

- Vermelho, mesmo no botão de resposta e em Errada ou Expulsar.
- Roxo.
- Gradientes, brilhos, neon e glassmorphism. O pop-up das regras escurece o fundo sem desfoque.
- Contornos creme ou brancos fortes.
- Ícones em emoji.
- Letras cursivas.
- Caixas dentro de caixas: o resumo do lobby, as pistas fechadas e o formulário do grupo são linhas simples.
- Travessões no texto da interface.

## Ficheiros

| Ficheiro | Papel |
| --- | --- |
| `client/src/tokens.css` | Cores, tipo, espaço, raios, toque e movimento |
| `client/src/style.css` | Componentes e estados |
| `client/src/components/` | Ecrãs que usam estas classes |
| `client/src/motion.js` | Contagem de pontos, decode e leitura de movimento reduzido |
| [PROTOTIPO.md](PROTOTIPO.md) | Mapa de ecrãs para o protótipo no Figma |
