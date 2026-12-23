<!--
  Página /regras: todas as regras do jogo, escritas a partir do comportamento do servidor e da configuração
  (6, 12 ou 18 rondas, mínimo de 2 jogadores prontos, pistas aos 10, 15 e 20 s, 3 s para responder, 3 tentativas seguidas).
-->
<script setup>
import LogoHunch from './LogoHunch.vue';
import { onLinkClick } from '../router.js';

// Se a página foi aberta num novo separador a partir do jogo, «Voltar ao jogo» fecha esse separador,
// para não abrir uma segunda ligação ao jogo que tiraria o jogador da sala no separador original.
function back(event) {
  if (window.opener) {
    event.preventDefault();
    window.close();
    return;
  }
  onLinkClick(event, '/');
}
</script>

<template>
  <article class="screen info">
    <header class="info__head">
      <a href="/" class="info__back" @click="back($event)">Voltar ao jogo</a>
    </header>
    <LogoHunch />
    <h2>Regras do jogo</h2>

    <h3>Sala e início</h3>
    <ul>
      <li>Um jogador cria uma sala. A app gera um código curto e um link de convite para partilhar.</li>
      <li>Os outros entram pelo link ou escrevendo o código e o nome. Não é preciso criar conta.</li>
      <li>No lobby, cada jogador carrega em «Pronto» quando estiver preparado.</li>
      <li>Quem criou a sala é o anfitrião e começa a partida. São precisos pelo menos 2 jogadores prontos: o apresentador e pelo menos 1 jogador.</li>
      <li>Na sala de espera, o anfitrião pode jogar em «Geral» (todas as perguntas) ou escolher um tema específico, e mudar de tema entre partidas.</li>
    </ul>

    <h3>Rondas e apresentador</h3>
    <ul>
      <li>Uma partida tem 6, 12 ou 18 rondas e cada ronda tem uma pergunta, lida em voz alta.</li>
      <li>No início de cada ronda, a app sorteia o apresentador entre os jogadores ligados que apresentaram menos vezes nessa partida, por isso todos apresentam de forma equilibrada e ninguém apresenta duas vezes seguidas se houver alternativa.</li>
      <li>O apresentador vê a pergunta, a resposta certa e as pistas. Não responde nem ganha pontos nessa ronda.</li>
      <li>As respostas são ditas em voz alta. O apresentador carrega em «Iniciar resposta» para abrir os botões dos jogadores.</li>
    </ul>

    <h3>Pistas</h3>
    <ul>
      <li>A contagem do tempo começa quando o apresentador carrega em «Iniciar resposta» pela primeira vez.</li>
      <li>Se ninguém acertar em 10 segundos, aparece a pista 1. Aos 15 segundos aparece a pista 2 e aos 20 segundos a pista 3.</li>
      <li>As pistas aparecem só no ecrã do apresentador, para ele as ler em voz alta. São relativas: não contam um facto novo, só vão apertando o cerco.</li>
      <li>Depois da pista 3 não há mais limite de tempo. O apresentador decide quando fechar a pergunta.</li>
    </ul>

    <h3>Carregar no botão e responder</h3>
    <ul>
      <li>Os jogadores têm um botão grande, que só fica ativo depois de o apresentador carregar em «Iniciar resposta».</li>
      <li>O primeiro a carregar responde. Os outros ficam com o botão bloqueado e veem quem carregou. O servidor decide pela ordem de chegada dos pedidos.</li>
      <li>Quem carrega primeiro tem 3 segundos para dizer a resposta.</li>
      <li>O apresentador pode marcar «Correta» ou «Errada» logo, dentro desses 3 segundos.</li>
      <li>Se os 3 segundos acabarem sem marcação, nada é dado como errado: a resposta fica à espera da avaliação do apresentador, sem limite de tempo, e o botão continua fechado para os outros.</li>
      <li>Na mesma ronda, quem erra não pode carregar logo a seguir: outro jogador tem de tentar primeiro. Se mais ninguém puder tentar, pode voltar a carregar.</li>
      <li>Se a resposta estiver «Correta», o jogador ganha 1 ponto e passa-se à ronda seguinte, com novo sorteio.</li>
    </ul>

    <h3>Respostas erradas e tentativas seguidas</h3>
    <ul>
      <li>Se o apresentador marcar «Errada», os botões voltam a abrir para todos os jogadores que não estejam bloqueados.</li>
      <li>Cada jogador pode falhar no máximo 3 vezes seguidas na mesma pergunta. À 3.ª resposta errada seguida, fica bloqueado até ao fim dessa pergunta.</li>
      <li>A contagem de respostas erradas seguidas reinicia quando outro jogador responde.</li>
      <li>O ecrã do jogador mostra «Seguidas: 1 de 3». Quem está bloqueado vê «Bloqueado até ao fim da pergunta».</li>
    </ul>

    <h3>Fechar a pergunta</h3>
    <ul>
      <li>O apresentador pode carregar em «Fechar pergunta» quando quiser terminar a ronda sem vencedor.</li>
      <li>Nesse caso ninguém ganha pontos nessa ronda (0 pontos) e passa-se à seguinte.</li>
      <li>Antes de alguém carregar no botão, o apresentador pode usar «Trocar pergunta» (no máximo 1 vez por ronda). Cada partida tem 1 troca com 6 rondas, 2 com 12 e 3 com 18.</li>
    </ul>

    <h3>Ligações e anfitrião</h3>
    <ul>
      <li>Se recarregares a página ou perderes a ligação, voltas a entrar automaticamente como o mesmo jogador e manténs os pontos.</li>
      <li>O anfitrião pode expulsar um jogador (com confirmação). Quem é expulso sai da sala e não volta a entrar nela.</li>
      <li>Se o apresentador se desligar a meio de uma ronda, qualquer jogador pode sortear um novo apresentador. Nesse caso usa-se uma pergunta nova, porque o apresentador anterior já tinha visto a resposta.</li>
      <li>Se o apresentador se desligar enquanto alguém está a responder, a contagem dos 3 segundos pára. Quando ele volta, não há novos 3 segundos: a resposta fica à espera da avaliação.</li>
      <li>Se o anfitrião sair, o papel de anfitrião passa para outro jogador ligado.</li>
      <li>As salas vazias são apagadas ao fim de 10 minutos.</li>
    </ul>

    <h3>Fim da partida e pódio</h3>
    <ul>
      <li>Depois das 6, 12 ou 18 rondas aparece a folha de pontos, com as rondas ganhas por cada jogador e o total.</li>
      <li>Ganha quem tiver mais pontos. Se houver empate na pontuação mais alta, todos os empatados são vencedores.</li>
      <li>Com 5 ou mais jogadores, ficam destacados o 1.º, o 2.º e o 3.º lugar. O 1.º fica a amarelo cheio; o 2.º e o 3.º têm um contorno amarelo à volta da linha e uma etiqueta amarela preenchida com a posição.</li>
      <li>Com 4 ou menos jogadores, só o 1.º lugar fica destacado.</li>
      <li>Os empates contam pela posição: se dois jogadores empatam no 1.º lugar, o seguinte fica em 3.º e também entra no pódio.</li>
      <li>O anfitrião pode começar uma nova partida, e a classificação volta a zero.</li>
    </ul>

    <a href="/" class="btn" @click="back($event)">Voltar ao jogo</a>
  </article>
</template>
