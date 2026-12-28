<!--
  Página /privacidade: política de privacidade curta e honesta, de acordo com o que a app guarda de facto.
-->
<script setup>
import LogoHunch from './LogoHunch.vue';
import { onLinkClick } from '../router.js';
</script>

<template>
  <article class="screen info">
    <header class="info__head">
      <a href="/" class="info__back" @click="onLinkClick($event, '/')">Voltar ao jogo</a>
    </header>
    <LogoHunch />
    <h2>Privacidade</h2>

    <h3>O que guardamos</h3>
    <ul>
      <li>Não há contas nem registo. Só pedimos um nome ou alcunha para te identificar na sala.</li>
      <li>O teu browser guarda no localStorage o nome, um identificador de jogador e o código da sala, para voltares a entrar se recarregares a página.</li>
      <li>Se criares ou abrires um baralho personalizado, o browser guarda neste dispositivo o código, o nome e o token de edição, para o voltares a abrir. O token não vai no endereço da página.</li>
      <li>Podes apagar estes dados limpando os dados do site no browser. Esquecer um baralho na lista tira-o só deste dispositivo.</li>
    </ul>

    <h3>Onde ficam os dados</h3>
    <ul>
      <li>O estado das salas (jogadores, pontos e perguntas) fica só na memória do servidor e desaparece quando a sala é apagada ou o servidor reinicia.</li>
      <li>As perguntas do grupo, escritas pelos jogadores na sala de espera, também ficam só na memória da sala e desaparecem quando a sala é apagada ou o servidor reinicia.</li>
      <li>Quando o jogo usa uma base de dados, esta guarda o banco oficial de perguntas e temas e os baralhos personalizados (nome, perguntas, respostas e pistas). O token de edição fica só em hash. Não guarda nomes de jogadores nem as perguntas do grupo da sala.</li>
      <li>As salas vazias são apagadas ao fim de 10 minutos.</li>
      <li>Para evitar abusos (rate limiting), o servidor mantém temporariamente o teu endereço IP apenas em memória durante alguns minutos, sem o guardar em disco.</li>
    </ul>

    <h3>O que não fazemos</h3>
    <ul>
      <li>Não usamos publicidade nem ferramentas de análise.</li>
      <li>Não pedimos email, telefone nem localização.</li>
      <li>As fontes são servidas pelo próprio servidor, sem pedidos a serviços externos.</li>
    </ul>

    <p class="home-links"><a href="/termos" @click="onLinkClick($event, '/termos')">Termos de utilização</a></p>
  </article>
</template>
