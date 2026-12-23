/**
 * Testes das regras novas:
 * - na mesma ronda, quem erra espera que outro jogador tente primeiro (sem bloquear a ronda com 1 só jogador);
 * - pistas por omissão aos 10, 15 e 20 s;
 * - sorteio justo do apresentador (quem apresentou menos vezes primeiro, sem repetir seguido);
 * - expulsar jogador (só o anfitrião), no lobby e a meio da ronda, também por Socket.IO.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { io as createClient } from 'socket.io-client';
import { createApp } from '../src/app.js';
import { loadConfig } from '../src/config.js';
import { PHASES } from '../src/game/Room.js';
import { fakeTime, makeBank, makeRoom, startAndSkipDraw } from './helpers.js';

/** Jogadores ligados que não são o apresentador. */
const guessers = (room) => room.connectedPlayers().map((p) => p.id).filter((id) => id !== room.presenterId);

/** Fecha a ronda atual sem vencedor e avança até à pergunta seguinte. */
function closeAndNext(room, time) {
  room.closeQuestion(room.presenterId);
  time.advance(room.config.roundEndMs);
  time.advance(room.config.drawMs);
}

test('mesma ronda: quem errou espera; outro jogador carregar liberta-o', () => {
  const time = fakeTime();
  try {
    const room = makeRoom({ time });
    startAndSkipDraw(room, time);
    const [p1, p2] = guessers(room);
    room.openBuzz(room.presenterId);
    assert.equal(room.buzz(p1), true);
    room.judge(room.presenterId, false);
    time.advance(room.config.wrongFeedbackMs);
    assert.equal(room.buzz(p1), false, 'não pode responder logo a seguir');
    assert.equal(room.viewFor(p1).question.youWaitingTurn, true);
    assert.equal(room.viewFor(p1).question.youBlocked, false);
    assert.equal(room.viewFor(p2).question.youWaitingTurn, false);
    assert.equal(room.buzz(p2), true);
    room.judge(room.presenterId, false);
    time.advance(room.config.wrongFeedbackMs);
    assert.equal(room.viewFor(p1).question.youWaitingTurn, false);
    assert.equal(room.buzz(p1), true, 'depois de outro tentar, volta a poder');
  } finally {
    time.restore();
  }
});

test('mesma ronda: com 2 jogadores (1 apresenta, 1 responde) a ronda não fica presa', () => {
  const time = fakeTime();
  try {
    const room = makeRoom({ players: ['Ana', 'Bruno'], time });
    startAndSkipDraw(room, time);
    const [only] = guessers(room);
    room.openBuzz(room.presenterId);
    assert.equal(room.buzz(only), true);
    room.judge(room.presenterId, false);
    time.advance(room.config.wrongFeedbackMs);
    assert.equal(room.viewFor(only).question.youWaitingTurn, false);
    assert.equal(room.buzz(only), true, 'é o único que pode tentar, por isso pode voltar a carregar');
  } finally {
    time.restore();
  }
});

test('mesma ronda: a espera não passa para a ronda seguinte', () => {
  const time = fakeTime();
  try {
    const room = makeRoom({ players: ['Ana', 'Bruno', 'Carla', 'Duarte'], time });
    startAndSkipDraw(room, time);
    const [p1] = guessers(room);
    room.openBuzz(room.presenterId);
    room.buzz(p1);
    room.judge(room.presenterId, false);
    closeAndNext(room, time);
    if (room.presenterId !== p1) {
      room.openBuzz(room.presenterId);
      assert.equal(room.buzz(p1), true);
    }
  } finally {
    time.restore();
  }
});

test('pistas por omissão aos 10, 15 e 20 s, configuráveis por variável de ambiente', () => {
  const cfg = loadConfig({});
  assert.equal(cfg.hint1Ms, 10_000);
  assert.equal(cfg.hint1Ms + cfg.hint2Ms, 15_000);
  assert.equal(cfg.hint1Ms + cfg.hint2Ms + cfg.hint3Ms, 20_000);
  assert.equal(loadConfig({ HINT1_MS: '45000' }).hint1Ms, 45_000);
});

/** Joga uma partida inteira e devolve quantas vezes cada jogador apresentou. */
function presenterTally(playerCount, rounds) {
  const time = fakeTime();
  try {
    const names = Array.from({ length: playerCount }, (_, i) => 'J' + (i + 1));
    const room = makeRoom({ players: names, config: { rounds }, bank: makeBank(60), time });
    const tally = new Map();
    let previous = null;
    startAndSkipDraw(room, time);
    for (let r = 0; r < rounds; r++) {
      tally.set(room.presenterId, (tally.get(room.presenterId) ?? 0) + 1);
      assert.notEqual(room.presenterId, previous, 'ninguém apresenta duas vezes seguidas');
      previous = room.presenterId;
      closeAndNext(room, time);
    }
    assert.equal(room.phase, PHASES.FINISHED);
    return names.map((n) => tally.get(n.toLowerCase()) ?? 0);
  } finally {
    time.restore();
  }
}

test('sorteio justo: 6 jogadores em 6 rondas apresentam exatamente 1 vez cada', () => {
  for (let i = 0; i < 20; i++) assert.deepEqual(presenterTally(6, 6), [1, 1, 1, 1, 1, 1]);
});

test('sorteio justo: diferença máxima de 1 apresentação em 6, 12 e 18 rondas com 3, 4 e 6 jogadores', () => {
  for (const players of [3, 4, 6]) {
    for (const rounds of [6, 12, 18]) {
      for (let i = 0; i < 10; i++) {
        const counts = presenterTally(players, rounds);
        assert.equal(counts.reduce((a, b) => a + b, 0), rounds);
        assert.ok(Math.max(...counts) - Math.min(...counts) <= 1, players + ' jogadores, ' + rounds + ' rondas: ' + counts);
      }
    }
  }
  // 4 jogadores em 6 rondas: 1 ou 2 vezes, nunca 3.
  for (let i = 0; i < 20; i++) assert.ok(Math.max(...presenterTally(4, 6)) <= 2);
});

test('sorteio justo: quem entra a meio começa no mínimo atual', () => {
  const time = fakeTime();
  try {
    const room = makeRoom({ players: ['Ana', 'Bruno'], config: { rounds: 6 }, time });
    startAndSkipDraw(room, time);
    closeAndNext(room, time);
    closeAndNext(room, time); // rondas 1 a 3 já sorteadas só entre a Ana e o Bruno
    room.addPlayer({ id: 'carla', name: 'Carla' });
    closeAndNext(room, time);
    // A Carla entra no mínimo atual (1), por isso fica empatada com os outros sem os desequilibrar;
    // e o apresentador anterior não repete enquanto houver alternativa empatada.
    const counts = ['ana', 'bruno', 'carla'].map((id) => room.presenterCounts.get(id));
    assert.ok(counts.every((c) => c >= 1 && c <= 2), 'contagens: ' + counts);
    assert.ok(Math.max(...counts) - Math.min(...counts) <= 1);
    closeAndNext(room, time);
    closeAndNext(room, time);
    // Ao fim de 5 rondas, com a Carla a entrar na 3.ª, ela já apresentou pelo menos 1 vez.
    assert.ok(room.presenterCounts.get('carla') >= 2, 'a Carla teve a sua vez');
  } finally {
    time.restore();
  }
});

test('expulsar: só o anfitrião, não a si próprio, e o expulso não volta a entrar', () => {
  const room = makeRoom();
  assert.throws(() => room.kickPlayer('bruno', 'carla'), { code: 'NOT_HOST' });
  assert.throws(() => room.kickPlayer('ana', 'ana'), { code: 'CANNOT_KICK_SELF' });
  assert.throws(() => room.kickPlayer('ana', 'zeca'), { code: 'PLAYER_NOT_FOUND' });
  room.kickPlayer('ana', 'carla');
  assert.equal(room.players.has('carla'), false);
  assert.throws(() => room.addPlayer({ id: 'carla', name: 'Carla' }), { code: 'KICKED' });
});

test('expulsar a meio: quem estava a responder sai e os botões reabrem', () => {
  const time = fakeTime();
  try {
    const room = makeRoom({ players: ['Ana', 'Bruno', 'Carla', 'Duarte'], time });
    startAndSkipDraw(room, time);
    room.openBuzz(room.presenterId);
    const target = guessers(room).find((id) => id !== 'ana');
    room.buzz(target);
    room.kickPlayer('ana', target);
    assert.equal(room.phase, PHASES.QUESTION);
    assert.equal(room.question.buzzedBy, null);
    assert.equal(room.question.buzzOpen, true);
    const other = guessers(room)[0];
    assert.equal(room.buzz(other), true);
  } finally {
    time.restore();
  }
});

test('expulsar o apresentador: novo sorteio com pergunta nova na mesma ronda', () => {
  const time = fakeTime();
  try {
    const room = makeRoom({ players: ['Ana', 'Bruno', 'Carla'], rng: () => 0.99, time });
    startAndSkipDraw(room, time);
    if (room.presenterId === 'ana') closeAndNext(room, time);
    const presenter = room.presenterId;
    const questionId = room.question.data.id;
    const round = room.round;
    room.kickPlayer('ana', presenter);
    assert.equal(room.phase, PHASES.DRAW);
    assert.notEqual(room.presenterId, presenter);
    assert.notEqual(room.question.data.id, questionId);
    assert.equal(room.round, round);
  } finally {
    time.restore();
  }
});

test('expulsar e ficar com menos de 2 jogadores: volta ao lobby com os pontos a zero', () => {
  const time = fakeTime();
  try {
    const room = makeRoom({ players: ['Ana', 'Bruno'], time });
    startAndSkipDraw(room, time);
    room.kickPlayer('ana', 'bruno');
    assert.equal(room.phase, PHASES.LOBBY);
    assert.equal(room.round, 0);
    assert.equal(room.question, null);
  } finally {
    time.restore();
  }
});

/** Arranca o servidor numa porta livre. */
async function startServer() {
  const config = { ...loadConfig({}), drawMs: 20 };
  const instance = createApp({ config });
  await new Promise((resolve) => instance.httpServer.listen(0, '127.0.0.1', resolve));
  return { ...instance, url: 'http://127.0.0.1:' + instance.httpServer.address().port };
}
function connect(url) {
  return new Promise((resolve, reject) => {
    const s = createClient(url, { transports: ['websocket'], reconnection: false });
    s.once('connect', () => resolve(s));
    s.once('connect_error', reject);
  });
}
const emit = (socket, event, payload) => new Promise((resolve) => socket.emit(event, payload, resolve));

test('Socket.IO: room:kick avisa o expulso com room:kicked e recusa quem não é anfitrião', async () => {
  const srv = await startServer();
  const host = await connect(srv.url);
  const guest = await connect(srv.url);
  const third = await connect(srv.url);
  try {
    const created = await emit(host, 'room:create', { name: 'Ana', playerId: 'host-0001' });
    assert.equal(created.ok, true);
    assert.equal((await emit(guest, 'room:join', { code: created.code, name: 'Bruno', playerId: 'guest-0001' })).ok, true);
    assert.equal((await emit(third, 'room:join', { code: created.code, name: 'Carla', playerId: 'third-0001' })).ok, true);

    const denied = await emit(guest, 'room:kick', { targetId: 'third-0001' });
    assert.equal(denied.code, 'NOT_HOST');
    const invalid = await emit(host, 'room:kick', { targetId: '../x' });
    assert.equal(invalid.ok, false);

    const kicked = new Promise((resolve) => guest.once('room:kicked', resolve));
    const res = await emit(host, 'room:kick', { targetId: 'guest-0001' });
    assert.equal(res.ok, true);
    assert.equal((await kicked).message, 'Foste removido da sala pelo anfitrião.');
    const again = await emit(guest, 'room:join', { code: created.code, name: 'Bruno', playerId: 'guest-0001' });
    assert.equal(again.code, 'KICKED');
  } finally {
    host.close();
    guest.close();
    third.close();
    srv.close();
  }
});
