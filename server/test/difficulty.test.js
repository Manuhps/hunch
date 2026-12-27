/**
 * Testes do filtro por dificuldade:
 * - 'todas' por omissão mantém o comportamento anterior;
 * - escolha de dificuldade pelo anfitrião e perguntas (incluindo trocas) só dessa dificuldade;
 * - 'dificil' em «geral» com 6 rondas é aceite, mas rejeitado com 18 rondas ou em temas com poucas difíceis;
 * - mudar tema ou rondas para uma combinação incompatível repõe a dificuldade em 'todas';
 * - rejeição de não-anfitrião, fora do lobby e valores inválidos, também por Socket.IO.
 */
import { afterEach, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { io as createClient } from 'socket.io-client';
import { PHASES } from '../src/game/Room.js';
import {
  DIFFICULTY_ALL,
  filterBank,
  filterBankByDifficulty,
  loadBank,
} from '../src/game/questions.js';
import { createApp } from '../src/app.js';
import { loadConfig } from '../src/config.js';
import { fakeTime, makeRoom, startAndSkipDraw } from './helpers.js';

const realBank = loadBank(fileURLToPath(new URL('../data/perguntas.json', import.meta.url)));

/** Fecha a ronda atual e avança até à pergunta da ronda seguinte (ou ao fim da partida). */
function closeAndAdvance(room, time) {
  room.closeQuestion(room.presenterId);
  time.advance(room.config.roundEndMs);
  if (room.phase === PHASES.DRAW) time.advance(room.config.drawMs);
}

describe('filtro por dificuldade', () => {
  let time;
  beforeEach(() => {
    time = fakeTime();
  });
  afterEach(() => {
    time.restore();
  });

  test('os filtros puros separam por dificuldade e \'todas\' devolve tudo', () => {
    assert.equal(DIFFICULTY_ALL, 'todas');
    assert.equal(filterBankByDifficulty(realBank, 'todas').length, 346);
    assert.equal(filterBankByDifficulty(realBank, undefined).length, 346);
    assert.equal(filterBankByDifficulty(realBank, 'facil').length, 159);
    assert.equal(filterBankByDifficulty(realBank, 'intermedia').length, 174);
    assert.equal(filterBankByDifficulty(realBank, 'dificil').length, 13);
    const cinemaDificil = filterBank(realBank, 'cinema', 'dificil');
    assert.equal(cinemaDificil.length, 2);
    assert.ok(cinemaDificil.every((q) => q.tema === 'cinema' && q.dificuldade === 'dificil'));
  });

  test("'todas' é a dificuldade por omissão e a partida usa perguntas de qualquer dificuldade", () => {
    const room = makeRoom({ bank: realBank, time });
    assert.equal(room.difficulty, 'todas');
    const view = room.viewFor('ana');
    assert.equal(view.difficulty, 'todas');
    assert.equal(view.difficultyLabel, 'Todas');
    assert.deepEqual(
      view.availableDifficulties.map((d) => [d.id, d.count]),
      [['todas', 346], ['facil', 159], ['intermedia', 174], ['dificil', 13]],
    );
    room.setRounds('ana', 6);
    startAndSkipDraw(room, time);
    const seen = new Set();
    for (let r = 0; r < 6; r++) {
      seen.add(room.question.data.dificuldade);
      closeAndAdvance(room, time);
    }
    assert.equal(room.phase, PHASES.FINISHED);
    assert.ok(seen.size >= 1);
  });

  test("escolher 'facil' faz com que todas as perguntas sorteadas e as trocas sejam 'facil'", () => {
    const room = makeRoom({ bank: realBank, time });
    room.setRounds('ana', 6);
    room.setDifficulty('ana', 'facil');
    assert.equal(room.difficulty, 'facil');
    assert.equal(room.viewFor('bruno').difficultyLabel, 'Fácil');
    startAndSkipDraw(room, time);

    // Troca a primeira pergunta: a substituta também tem de ser fácil.
    const before = room.question.data.id;
    room.swapQuestion(room.presenterId);
    assert.notEqual(room.question.data.id, before);
    assert.equal(room.question.data.dificuldade, 'facil');

    const ids = new Set();
    for (let r = 0; r < 6; r++) {
      assert.equal(room.question.data.dificuldade, 'facil', 'ronda ' + (r + 1));
      ids.add(room.question.data.id);
      closeAndAdvance(room, time);
    }
    assert.equal(room.phase, PHASES.FINISHED);
    assert.equal(ids.size, 6, 'sem perguntas repetidas na partida');
  });

  test("escolher 'dificil' em «geral» com 6 rondas funciona e só traz perguntas 'dificil'", () => {
    const room = makeRoom({ bank: realBank, time });
    room.setRounds('ana', 6);
    room.setDifficulty('ana', 'dificil');
    assert.equal(room.difficulty, 'dificil');
    startAndSkipDraw(room, time);
    room.swapQuestion(room.presenterId);
    for (let r = 0; r < 6; r++) {
      assert.equal(room.question.data.dificuldade, 'dificil', 'ronda ' + (r + 1));
      closeAndAdvance(room, time);
    }
    assert.equal(room.phase, PHASES.FINISHED);
  });

  test("escolher 'dificil' em «geral» com 18 rondas é rejeitado e a dificuldade não muda", () => {
    const room = makeRoom({ bank: realBank, time });
    room.setRounds('ana', 18);
    const dificil = room.availableDifficulties().find((d) => d.id === 'dificil');
    assert.deepEqual(dificil, { id: 'dificil', label: 'Difícil', count: 13, available: false });
    assert.throws(() => room.setDifficulty('ana', 'dificil'), { code: 'DIFFICULTY_UNAVAILABLE' });
    assert.equal(room.difficulty, 'todas');
  });

  test("escolher 'dificil' num tema com poucas perguntas difíceis é rejeitado", () => {
    const room = makeRoom({ bank: realBank, time });
    room.setRounds('ana', 6);
    room.setTheme('ana', 'desporto'); // desporto não tem perguntas difíceis
    const options = room.availableDifficulties();
    assert.equal(options.find((d) => d.id === 'dificil').count, 0);
    assert.equal(options.find((d) => d.id === 'dificil').available, false);
    assert.throws(() => room.setDifficulty('ana', 'dificil'), { code: 'DIFFICULTY_UNAVAILABLE' });
    room.setTheme('ana', 'cinema'); // cinema tem só 2 difíceis
    assert.throws(() => room.setDifficulty('ana', 'dificil'), { code: 'DIFFICULTY_UNAVAILABLE' });
    assert.equal(room.difficulty, 'todas');
  });

  test("mudar as rondas para 18 repõe 'dificil' em 'todas'", () => {
    const room = makeRoom({ bank: realBank, time });
    room.setRounds('ana', 6);
    room.setDifficulty('ana', 'dificil');
    room.setRounds('ana', 12); // 13 difíceis chegam para 12 rondas
    assert.equal(room.difficulty, 'dificil');
    room.setRounds('ana', 18); // mínimo passa a 15, mais do que as 13 difíceis
    assert.equal(room.difficulty, 'todas');
  });

  test("mudar para um tema incompatível repõe a dificuldade em 'todas'", () => {
    const room = makeRoom({ bank: realBank, time });
    room.setRounds('ana', 6);
    room.setDifficulty('ana', 'dificil');
    room.setTheme('ana', 'cinema');
    assert.equal(room.theme, 'cinema');
    assert.equal(room.difficulty, 'todas');
  });

  test("mudar para um tema compatível mantém a dificuldade escolhida", () => {
    const room = makeRoom({ bank: realBank, time });
    room.setRounds('ana', 6);
    room.setDifficulty('ana', 'facil');
    room.setTheme('ana', 'arte'); // arte tem 7 fáceis, chega para 6 rondas
    assert.equal(room.difficulty, 'facil');
  });

  test('só o anfitrião muda a dificuldade, e só no lobby', () => {
    const room = makeRoom({ bank: realBank, time });
    assert.throws(() => room.setDifficulty('bruno', 'facil'), { code: 'NOT_HOST' });
    assert.throws(() => room.setDifficulty('ninguem', 'facil'), { code: 'NOT_IN_ROOM' });
    assert.equal(room.difficulty, 'todas');
    startAndSkipDraw(room, time);
    assert.throws(() => room.setDifficulty('ana', 'facil'), { code: 'WRONG_PHASE' });
    assert.equal(room.difficulty, 'todas');
  });

  test('valores inválidos ou maliciosos são rejeitados', () => {
    const room = makeRoom({ bank: realBank, time });
    for (const value of ['medio', 'Fácil', 'DIFICIL', '', '<script>', '__proto__', 'constructor', null, 3, ['facil']]) {
      assert.throws(() => room.setDifficulty('ana', value), { code: 'INVALID_DIFFICULTY' }, 'valor: ' + String(value));
    }
    assert.equal(room.difficulty, 'todas');
  });
});

// ---------- Integração por Socket.IO ----------

/** Arranca uma instância temporária numa porta livre. */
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
    s.once('connect_error', (err) => reject(err));
  });
}

function emit(socket, event, payload) {
  return new Promise((resolve) => socket.emit(event, payload, resolve));
}

/** Espera pelo próximo estado enviado ao cliente que cumpra a condição. */
function waitForState(socket, predicate, timeoutMs = 2000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('estado esperado não chegou')), timeoutMs);
    const onState = (state) => {
      if (!predicate(state)) return;
      clearTimeout(timer);
      socket.off('state', onState);
      resolve(state);
    };
    socket.on('state', onState);
  });
}

test('Socket.IO: room:setDifficulty aceita o anfitrião e rejeita convidado, valores inválidos e __proto__', async () => {
  const srv = await startServer();
  const host = await connect(srv.url);
  const guest = await connect(srv.url);
  try {
    const created = await emit(host, 'room:create', { name: 'Ana' });
    assert.equal(created.ok, true);
    const joined = await emit(guest, 'room:join', { code: created.code, name: 'Bruno' });
    assert.equal(joined.ok, true);

    // O anfitrião escolhe 6 rondas e depois 'facil'; o convidado recebe o novo estado.
    assert.equal((await emit(host, 'set_rounds', { rounds: 6 })).ok, true);
    const guestSees = waitForState(guest, (st) => st.difficulty === 'facil');
    const ok = await emit(host, 'room:setDifficulty', { difficulty: 'facil' });
    assert.equal(ok.ok, true);
    assert.equal((await guestSees).difficultyLabel, 'Fácil');

    // Um convidado não pode mudar a dificuldade.
    const denied = await emit(guest, 'room:setDifficulty', { difficulty: 'intermedia' });
    assert.equal(denied.ok, false);
    assert.equal(denied.code, 'NOT_HOST');

    // Valores inventados ou demasiado longos são rejeitados.
    for (const difficulty of ['medio', 'x'.repeat(50), 7]) {
      const res = await emit(host, 'room:setDifficulty', { difficulty });
      assert.equal(res.ok, false, 'dificuldade: ' + String(difficulty));
    }

    // Prototype pollution: payload com __proto__ é recusado antes de chegar à sala.
    const polluted = await emit(host, 'room:setDifficulty', JSON.parse('{"__proto__": {"difficulty": "facil"}}'));
    assert.equal(polluted.ok, false);
    assert.equal(polluted.code, 'INVALID_PAYLOAD');

    // 'dificil' com 18 rondas não tem perguntas suficientes.
    assert.equal((await emit(host, 'set_rounds', { rounds: 18 })).ok, true);
    const unavailable = await emit(host, 'room:setDifficulty', { difficulty: 'dificil' });
    assert.equal(unavailable.ok, false);
    assert.equal(unavailable.code, 'DIFFICULTY_UNAVAILABLE');

    // A dificuldade continua 'facil' depois das tentativas rejeitadas.
    const check = waitForState(host, (st) => Array.isArray(st.availableDifficulties));
    await emit(host, 'player:ready', { ready: true });
    assert.equal((await check).difficulty, 'facil');
  } finally {
    host.close();
    guest.close();
    srv.close();
  }
});
