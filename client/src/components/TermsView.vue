<!--
  Página /termos: termos de utilização curtos e honestos para um jogo de sala entre amigos.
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
    <h2>Termos de utilização</h2>

    <h3>O jogo</h3>
    <ul>
      <li>O Hunch é um jogo de perguntas para jogar em grupo, cada pessoa no seu telemóvel, dentro de uma sala.</li>
      <li>O jogo é gratuito e não tem compras.</li>
    </ul>

    <h3>Utilização</h3>
    <ul>
      <li>Escolhe um nome adequado. Todos os jogadores da sala veem o nome que escolheres.</li>
      <li>Não uses o jogo para incomodar outras pessoas nem tentes interferir com o servidor ou com as salas dos outros.</li>
    </ul>

    <h3>Disponibilidade</h3>
    <ul>
      <li>O jogo é disponibilizado tal como está. Pode haver interrupções e as salas podem perder-se se o servidor reiniciar.</li>
      <li>Os baralhos personalizados ficam na base de dados enquanto existirem. Quem tiver o código e o token de edição pode alterá-los ou apagá-los. Sem o token, o baralho não se recupera.</li>
      <li>As perguntas servem para diversão e podem conter erros.</li>
    </ul>

    <p class="home-links"><a href="/privacidade" @click="onLinkClick($event, '/privacidade')">Política de privacidade</a></p>
  </article>
</template>
