/**
 * Testes das novas funcionalidades de jogo em grupo:
 * - limite explícito de 16 jogadores por sala (bloqueia o 17.º, permite reconexão);
 * - trocar pergunta pelo apresentador (máx. 1 por ronda, só apresentador, bloqueada durante buzz, sem repetir);
 * - rondas configuráveis (6, 12, 18) com sugestão automática pelo nº de jogadores.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ALLOWED_ROUNDS, Room, maxSwapsForRounds, suggestedRounds } from '../src/game/Room.js';
import { loadConfig } from '../src/config.js';
import { fakeTime, makeBank, makeRoom, sequenceRng } from './helpers.js';

test('suggestedRounds escala 2-5 -> 6, 6-10 -> 12 e 11-16 -> 18', () => {
  assert.deepEqual(ALLOWED_ROUNDS, [6, 12, 18]);
  assert.equal(suggestedRounds(2), 6);
  assert.equal(suggestedRounds(5), 6);
  assert.equal(suggestedRounds(6), 12);
  assert.equal(suggestedRounds(10), 12);
  assert.equal(suggestedRounds(11), 18);
  assert.equal(suggestedRounds(16), 18);
});

test('MAX_PLAYERS = 16 bloqueia o 17.º jogador novo mas permite reconexão de quem já estava na sala', () => {
  const cfg = loadConfig({});
  assert.equal(cfg.maxPlayers, 16);
  const room = new Room({ code: 'FULL', bank: makeBank(30), config: cfg });
  for (let i = 1; i <= 16; i++) {
    room.addPlayer({ id: 'p' + i, name: 'Jogador ' + i });
  }
  assert.equal(room.players.size, 16);
  assert.throws(() => room.addPlayer({ id: 'p17', name: 'Jogador 17' }), { code: 'ROOM_FULL' });

  // Desligar e voltar a entrar como p5 tem de funcionar mesmo com a sala cheia.
  room.disconnect('p5');
  const rejoined = room.addPlayer({ id: 'p5', name: 'Jogador 5' });
  assert.equal(rejoined.id, 'p5');
  assert.equal(rejoined.connected, true);
});

test('rondas ajustam automaticamente no lobby até o anfitrião escolher manualmente; convidados não podem mudar', () => {
  const cfg = loadConfig({});
  const room = new Room({ code: 'RND1', bank: makeBank(30), config: cfg });
  for (let i = 1; i <= 4; i++) room.addPlayer({ id: 'p' + i, name: 'J' + i });
  assert.equal(room.totalRounds, 6);

  // Ao chegar ao 6.º jogador, sobe automaticamente para 12.
  room.addPlayer({ id: 'p5', name: 'J5' });
  assert.equal(room.totalRounds, 6);
  room.addPlayer({ id: 'p6', name: 'J6' });
  assert.equal(room.totalRounds, 12);

  // Ao chegar ao 11.º jogador, sobe automaticamente para 18.
  for (let i = 7; i <= 11; i++) room.addPlayer({ id: 'p' + i, name: 'J' + i });
  assert.equal(room.totalRounds, 18);

  // Convidado não pode alterar rondas.
  assert.throws(() => room.setRounds('p2', 6), { code: 'NOT_HOST' });
  // Valor fora de [6, 12, 18] é rejeitado.
  assert.throws(() => room.setRounds('p1', 9), { code: 'INVALID_ROUNDS' });

  // Anfitrião escolhe 6 manualmente -> mantém 6 mesmo que saiam ou entrem jogadores.
  room.setRounds('p1', 6);
  assert.equal(room.totalRounds, 6);
  room.addPlayer({ id: 'p12', name: 'J12' });
  assert.equal(room.totalRounds, 6);
});

test('swapQuestion permite 1 troca por ronda ao apresentador, sem repetir pergunta e bloqueada durante buzz', () => {
  const time = fakeTime();
  try {
    const room = makeRoom({
      players: ['Ana', 'Bruno', 'Carla'],
      rng: sequenceRng([0]),
      bank: makeBank(25),
      time,
    });
    const ids = Object.fromEntries([...room.players.values()].map((p) => [p.name, p.id]));
    room.startMatch(ids.Ana);
    time.advance(room.config.drawMs);
    const presId = room.presenterId;
    const otherId = presId === ids.Ana ? ids.Bruno : ids.Ana;

    // Antes de trocar, canSwap é true só para o apresentador.
    assert.equal(room.viewFor(presId).question.canSwap, true);
    assert.equal(room.viewFor(otherId).question.canSwap, undefined);

    // Jogador comum não pode trocar.
    assert.throws(() => room.swapQuestion(otherId), { code: 'NOT_PRESENTER' });

    // Se alguém carregou no botão, não pode trocar.
    room.openBuzz(presId);
    room.buzz(otherId);
    assert.equal(room.viewFor(presId).question.canSwap, false);
    assert.throws(() => room.swapQuestion(presId), { code: 'CANNOT_SWAP_NOW' });

    // Nova ronda limpa (fecha esta e avança).
    room.closeQuestion(presId);
    time.advance(room.config.roundEndMs);
    time.advance(room.config.drawMs);
    const pres2 = room.presenterId;
    const firstQId = room.question.data.id;
    const roundBefore = room.round;

    // Troca válida: muda para pergunta diferente, mantém ronda e apresentador, bloqueia 2.ª troca.
    room.swapQuestion(pres2);
    assert.notEqual(room.question.data.id, firstQId);
    assert.equal(room.round, roundBefore);
    assert.equal(room.presenterId, pres2);
    assert.equal(room.viewFor(pres2).question.canSwap, false);
    assert.throws(() => room.swapQuestion(pres2), { code: 'ALREADY_SWAPPED' });
  } finally {
    time.restore();
  }
});


// Avança uma ronda: fecha a pergunta atual sem vencedor e salta os ecrãs intermédios.
function closeAndNext(room, time) {
  room.closeQuestion(room.presenterId);
  time.advance(room.config.roundEndMs);
  time.advance(room.config.drawMs);
}

test('maxSwapsForRounds dá 1 troca com 6 rondas, 2 com 12 e 3 com 18', () => {
  assert.equal(maxSwapsForRounds(6), 1);
  assert.equal(maxSwapsForRounds(12), 2);
  assert.equal(maxSwapsForRounds(18), 3);
});

test('orçamento de trocas por partida: bloqueia quando swapsLeft é 0, bloqueia 2.ª troca na mesma ronda e repõe em newMatch', () => {
  const time = fakeTime();
  try {
    const room = makeRoom({ config: { rounds: 12 }, bank: makeBank(40), time });
    const host = room.hostId;
    room.startMatch(host);
    time.advance(room.config.drawMs);
    assert.equal(room.viewFor(room.presenterId).question.swapsLeft, 2);

    // Ronda 1: 1.ª troca; a 2.ª na mesma ronda é recusada.
    room.swapQuestion(room.presenterId);
    assert.throws(() => room.swapQuestion(room.presenterId), { code: 'ALREADY_SWAPPED' });
    assert.equal(room.viewFor(room.presenterId).question.swapsLeft, 1);

    // Ronda 2: 2.ª troca, esgota o orçamento.
    closeAndNext(room, time);
    room.swapQuestion(room.presenterId);
    assert.equal(room.viewFor(room.presenterId).question.swapsLeft, 0);

    // Ronda 3: sem trocas disponíveis.
    closeAndNext(room, time);
    const view = room.viewFor(room.presenterId).question;
    assert.equal(view.swapsLeft, 0);
    assert.equal(view.canSwap, false);
    assert.throws(() => room.swapQuestion(room.presenterId), { code: 'NO_SWAPS_LEFT' });

    // Termina a partida e começa outra: orçamento reposto.
    while (room.phase !== 'finished') closeAndNext(room, time);
    room.newMatch(host);
    assert.equal(room.swapsUsed, 0);
  } finally {
    time.restore();
  }
});

test('playedThemes regista o tema no fim da partida, mas nunca o geral', () => {
  const time = fakeTime();
  try {
    const room = makeRoom({ config: { rounds: 2 }, bank: makeBank(40), time });
    const host = room.hostId;
    // Partida em 'geral': não fica registada.
    room.startMatch(host);
    time.advance(room.config.drawMs);
    while (room.phase !== 'finished') closeAndNext(room, time);
    assert.deepEqual(room.viewFor(host).playedThemes, []);

    // Partida com tema escolhido: fica registado e visível no lobby seguinte.
    room.newMatch(host);
    room.setTheme(host, 'teste');
    room.startMatch(host);
    time.advance(room.config.drawMs);
    while (room.phase !== 'finished') closeAndNext(room, time);
    room.newMatch(host);
    assert.deepEqual(room.viewFor(host).playedThemes, ['teste']);
  } finally {
    time.restore();
  }
});

