/**
 * Testes da interface do lobby no cliente:
 * - resumo compacto das definições;
 * - ordem do ecrã (código, jogadores, formulário do grupo quando ligado, ações, definições);
 * - CSS morto dos baralhos (textarea e .btn--confirm) já não está no estilo.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { lobbySettingsSummary } from '../../client/src/lobbySettings.js';

const lobbyView = readFileSync(new URL('../../client/src/components/LobbyView.vue', import.meta.url), 'utf8');
const styleCss = readFileSync(new URL('../../client/src/style.css', import.meta.url), 'utf8');

test('lobbySettingsSummary: no estado inicial mostra só rondas e tema', () => {
  assert.equal(
    lobbySettingsSummary({
      totalRounds: 6,
      themeLabel: 'Geral',
      theme: 'geral',
      playedThemes: [],
      difficultyLabel: 'Todas',
      customQuestionsEnabled: false,
    }),
    '6 rondas · Geral',
  );
});

test('lobbySettingsSummary: marca o tema jogado, a dificuldade filtrada e as perguntas do grupo ligadas', () => {
  assert.equal(
    lobbySettingsSummary({
      totalRounds: 12,
      themeLabel: 'Ciência',
      theme: 'ciencia',
      playedThemes: ['ciencia'],
      difficultyLabel: 'Fácil',
      customQuestionsEnabled: true,
    }),
    '12 rondas · Ciência (jogado) · Dificuldade Fácil · Perguntas do grupo',
  );
});

test('LobbyView: código e partilha ficam antes dos jogadores e das ações principais', () => {
  const template = lobbyView.slice(lobbyView.indexOf('<template>'));
  const codeAt = template.indexOf('Código da sala');
  const playersAt = template.indexOf('>Jogadores<');
  const readyAt = template.indexOf('Carrega em Pronto quando estiveres preparado.');
  const startAt = template.indexOf('Começar partida');
  assert.ok(codeAt >= 0 && playersAt > codeAt, 'os jogadores devem vir depois do código da sala');
  assert.ok(readyAt > playersAt, 'o convite a carregar em Pronto deve vir depois da lista de jogadores');
  assert.ok(startAt > readyAt, 'Começar partida deve ficar junto das ações, depois do Pronto');
});

test('LobbyView: as definições são um resumo; o anfitrião abre-as e o convidado só lê', () => {
  assert.match(lobbyView, /lobbySettingsSummary/);
  assert.match(lobbyView, /class="lobby-settings-toggle"/);
  assert.match(lobbyView, /aria-controls="lobby-settings-panel"/);
  assert.match(lobbyView, /settingsOpen = !settingsOpen/);
  assert.match(lobbyView, /class="lobby-settings-summary"/);
  assert.match(lobbyView, /O anfitrião escolhe/);
  // Os controlos de rondas, tema, dificuldade e perguntas do grupo só aparecem com o painel aberto.
  const panelAt = lobbyView.indexOf('id="lobby-settings-panel"');
  const roundsAt = lobbyView.indexOf('aria-label="Número de rondas"');
  const themeAt = lobbyView.indexOf('aria-label="Tema da partida"');
  const difficultyAt = lobbyView.indexOf('aria-label="Dificuldade das perguntas"');
  const groupAt = lobbyView.indexOf('aria-label="Perguntas do grupo"');
  assert.ok(panelAt >= 0, 'o painel das definições tem de existir');
  assert.ok(roundsAt > panelAt && themeAt > panelAt && difficultyAt > panelAt && groupAt > panelAt);
  assert.doesNotMatch(lobbyView, /theme-readonly/, 'os quatro blocos só de leitura do convidado devem ter saído');
});

test('LobbyView: com perguntas do grupo ligadas o formulário vem antes do Pronto e fora das definições', () => {
  const formAt = lobbyView.indexOf('class="group-form"');
  const panelAt = lobbyView.indexOf('id="lobby-settings-panel"');
  const actionsAt = lobbyView.indexOf('class="lobby-actions"');
  const playersAt = lobbyView.indexOf('>Jogadores<');
  assert.ok(formAt > playersAt, 'o formulário deve vir depois da lista de jogadores');
  assert.ok(actionsAt > formAt, 'o Pronto deve vir depois do formulário, para a pergunta ser escrita primeiro');
  assert.ok(panelAt > actionsAt, 'o formulário não pode ficar dentro das definições fechadas');
  assert.doesNotMatch(lobbyView, /Escreve a tua pergunta do grupo mais abaixo/);
  assert.match(lobbyView, /A tua pergunta/);
  assert.match(lobbyView, /KickButton/);
  assert.match(lobbyView, /Copiar link/);
  assert.match(lobbyView, /QR code/);
});

test('style.css: saíram os estilos mortos de textarea e .btn--confirm dos baralhos', () => {
  assert.doesNotMatch(styleCss, /\btextarea\b/);
  assert.doesNotMatch(styleCss, /\.btn--confirm\b/);
  assert.match(styleCss, /\.kick--confirm\b/, 'a confirmação de expulsar continua a usar .kick--confirm');
});
