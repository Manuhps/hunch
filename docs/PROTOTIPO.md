# Protótipo de alta fidelidade (guia para o Figma)

Especificação para construir o protótipo do Hunch no Figma. Os tokens e os ecrãs descritos já existem na app (`client/src/tokens.css` e `client/src/components/`), exceto o que está marcado como **Planeado**. O protótipo no Figma ainda não foi feito.

Formato base: telemóvel, 390 x 844 (iPhone), só modo escuro.

## 1. Identidade visual e tokens (Dark Mode Soft v2)

| Papel | Token | Cor |
| --- | --- | --- |
| Fundo | `--color-bg` | `#222121` |
| Superfície | `--color-surface` | `#2C2B2B` |
| Superfície elevada | `--color-surface-high` | `#3A3939` |
| Bloqueado | `--color-blocked` | `#333232` |
| Títulos | `--color-heading` | `#E8E6E3` |
| Texto | `--color-text` | `#C2C0BE` |
| Texto secundário | | `#B0AEAC`, `#9C9A98` |
| Contorno | `--color-outline` | `#6F6E6D` |
| Tracejado | `--color-dash` | `#8A8987` |
| Sombra | `--color-shadow` | `#121111` |
| Linha separadora | `--color-rule` | `#454444` |
| Ação principal (laranja) | `--color-primary` / sombra | `#E99449` / `#7E491B` |
| Correta (verde) | `--color-ok` / sombra | `#70B15A` / `#3F6B31` |
| Destaque (amarelo) | `--color-highlight` | `#E6CC41` |
| Quem carregou primeiro (ciano) | `--color-first` | `#10B1E1` |

O que **não** usar: vermelho (nem no botão de buzz nem em ações principais), roxo, gradientes, brilhos (glow), neon, glassmorphism, contornos creme ou brancos fortes, ícones emoji e fontes cursivas.

## 2. Tipografia e logótipo

- **Títulos:** Alfa Slab One (serifa egípcia).
- **Corpo:** Atkinson Hyperlegible (sem serifa, pensada para legibilidade).
- **Logótipo:** "H" geométrico com um botão laranja na barra central. Na página inicial aparece só o símbolo.
- **Favicon:** `client/public/favicon.svg` e ícone para iPhone `favicon-180.png` (180 px).

## 3. Mapa de ecrãs e estados

### 3.1 Introdução
![Introdução](screenshots/introducao.png)
- Logótipo com text decode em «Hunch», três passos numerados `01`, `02` e `03` (Opção B) e botão **Entrar**.
- Erro de ligação com **Tentar de novo**.
- Jogador a regressar: salta a introdução e mostra "A voltar à sala…".

### 3.2 Início
![Início](screenshots/inicio.png)
- Nome, **Criar sala**, ou código da sala e **Entrar**.
- Rodapé com Regras do jogo (abre um pop-up por cima do início), Privacidade e Termos.

### 3.3 Sala de espera
![Sala de espera](screenshots/sala-de-espera.png)
- Código da sala, **Copiar link** e **QR code** no topo.
- Lista de jogadores com estado (À espera / Pronto), anfitrião e "Tu", logo a seguir ao código.
- Com «Perguntas do grupo» ligadas, o formulário para escrever a pergunta vem antes do **Pronto**.
- **Pronto** e, para o anfitrião, **Começar partida** (bloqueado até haver pelo menos 2 jogadores prontos).
- Resumo compacto das definições: rondas e tema sempre; dificuldade só quando não é «Todas»; «Perguntas do grupo» só quando está ligado. O anfitrião abre-o com um toque. Quem entra só lê o resumo.
- Temas já jogados nesta sala marcados com «jogado».
- Filtro de dificuldade: Todas, Fácil, Intermédia ou Difícil, se houver perguntas suficientes.
- «Perguntas do grupo»: o anfitrião pode ligar o modo; cada jogador escreve até 2 perguntas secretas, com pistas opcionais, num formulário visível no lobby.
- Botão **Expulsar** do anfitrião em cada jogador, excepto na própria linha.

### 3.4 Jogo: vista do apresentador
![Apresentador](screenshots/apresentador.png)
- Tema e dificuldade, pergunta e resposta, sempre por inteiro.
- Logo a seguir: lembrete «Lê a pergunta em voz alta antes de carregar.», **Iniciar resposta**, à espera de alguém carregar, jogador a responder (3 s), à espera da avaliação (sem limite), **Correta** / **Errada**, **Trocar pergunta**, **Fechar pergunta** e o aviso "<Nome>: Errada. Os botões voltam a abrir." durante 2 s.
- Barra de tempo de 20 blocos de 1 s com marcos P1, P2 e P3 (10, 15 e 20 s) e as pistas: as bloqueadas numa linha compacta, as desbloqueadas a amarelo.
- Lista de tentativas seguidas por jogador e classificação.

### 3.5 Jogo: vista do jogador
![Jogador](screenshots/jogador-primeiro.png)

Outro estado: [aviso «Errada»](screenshots/jogador-errada.png).
- Botão de buzz pronto (laranja) e botão fechado.
- Carregou primeiro: contagem de 3 s para responder; depois "à espera da avaliação do apresentador".
- Outro jogador carregou primeiro: "<Nome> carregou primeiro".
- Errada (2 s): círculo neutro com contorno tracejado, "Errada / Os botões voltam a abrir" para quem respondeu e "<Nome> errou / Botões abertos" para os outros.
- "Seguidas: X de 3" e estado bloqueado até ao fim da pergunta.

### 3.6 Folha de pontos
![Folha de pontos](screenshots/folha-de-pontos.png)
- Tabela com uma coluna por ronda (R1 até R6, R12 ou R18, conforme a partida) e Total. Com muitas rondas a tabela desliza na horizontal.
- Pódio: com 5 ou mais jogadores destacam-se as posições 1 a 3 (2.º e 3.º com badge preenchido); com 4 ou menos, só o 1.º. Empates partilham a posição (1, 1, 3). Sem pontos, não há pódio.
- **Nova partida** (anfitrião) e **Sair da sala**.

### 3.7 Regras e páginas informativas
![Regras em pop-up](screenshots/regras.png)
- Clicar em **Regras** ou **Regras do jogo** abre um pop-up por cima do ecrã atual, sem sair da sala. Fecha com **Fechar**, com Escape, com o botão Voltar do browser e com um clique fora do painel. O texto faz scroll dentro do painel.
- O endereço `/regras` continua a mostrar a página completa, para abrir diretamente ou partilhar. `/privacidade` e `/termos` mantêm-se como páginas próprias.

## 4. Microinterações e motion design (implementado)

Só CSS, curtas e interrompíveis, sem animações ao fazer scroll. Com `prefers-reduced-motion` ativo não há movimento.

- Botão de buzz afunda e volta com efeito de mola; o evento é enviado no toque e a animação nunca o atrasa.
- Pontos sobem a contar quando alguém acerta.
- A linha de quem carregou primeiro destaca-se a partir da posição onde estava.
- Nenhuma animação obriga a esperar que acabe.
- Introdução: o logótipo faz o buzz completo 1 vez ao abrir (botão amarelo, anel amarelo e barras do H com mola) e «Hunch», `01`, `02` e `03` descodificam em sequência.
- Tocar no símbolo do logótipo repete o buzz em qualquer ecrã.

## 5. Evolução futura (ideias, não implementadas)

- Som opcional com botão para ligar e desligar.
- Desempate final quando há empate no 1.º lugar.
- Domínio próprio.
