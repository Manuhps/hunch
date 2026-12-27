/**
 * Testes das perguntas do grupo no lobby:
 * - ativar/desativar só pelo anfitrião e só no lobby;
 * - até 2 perguntas por jogador, pistas opcionais, validação de campos e __proto__;
 * - remover apenas as próprias perguntas;
 * - privacidade: ninguém recebe o texto das perguntas dos outros;
 * - mistura com o banco oficial, autor como apresentador, autor que sai ou é expulso;
 * - pistas opcionais durante a ronda, troca de pergunta e integração Socket.IO.
 */
import { afterEach, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { io as createClient } from 'socket.io-client';
import { PHASES } from '../src/game/Room.js';
import { loadBank } from '../src/game/questions.js';
import { createApp } from '../src/app.js';
import { loadConfig } from '../src/config.js';
import { fakeTime, makeRoom, startAndSkipDraw } from './helpers.js';

const realBank = loadBank(fileURLToPath(new URL('../data/perguntas.json', import.meta.url)));

/** Fecha a ronda atual e avança até à pergunta seguinte (ou ao fim da partida). */
function closeAndAdvance(room, time) {
  room.closeQuestion(room.presenterId);
  time.advance(room.config.roundEndMs);
  if (room.phase === PHASES.DRAW) time.advance(room.config.drawMs);
}

/** Sala com o modo de perguntas do grupo ligado e 6 rondas. */
function groupRoom(options = {}) {
  const room = makeRoom({ bank: realBank, ...options });
  room.setRounds(room.hostId, 6);
  room.setCustomQuestionsEnabled(room.hostId, true);
  return room;
}

/** Joga a partida inteira e devolve, por ronda, a pergunta e o apresentador. */
function playAll(room, time) {
  const rounds = [];
  for (let i = 0; i < room.totalRounds; i++) {
    rounds.push({ data: room.question.data, presenterId: room.presenterId });
    closeAndAdvance(room, time);
  }
  return rounds;
}

describe('perguntas do grupo', () => {
  let time;
  beforeEach(() => {
    time = fakeTime();
  });
  afterEach(() => {
    time.restore();
  });

  test('só o anfitrião liga ou desliga as perguntas do grupo, e só no lobby', () => {
    const room = makeRoom({ bank: realBank, time });
    assert.equal(room.customQuestionsEnabled, false);
    assert.throws(() => room.setCustomQuestionsEnabled('bruno', true), { code: 'NOT_HOST' });
    assert.throws(() => room.setCustomQuestionsEnabled('ana', 'sim'), { code: 'INVALID_INPUT' });
    room.setCustomQuestionsEnabled('ana', true);
    assert.equal(room.viewFor('bruno').customQuestionsEnabled, true);
    room.setCustomQuestionsEnabled('ana', false);
    assert.equal(room.customQuestionsEnabled, false);
    room.setCustomQuestionsEnabled('ana', true);
    startAndSkipDraw(room, time);
    assert.throws(() => room.setCustomQuestionsEnabled('ana', false), { code: 'WRONG_PHASE' });
  });

  test('cada jogador escreve até 2 perguntas, com 0, 1, 2 ou 3 pistas; a 3.ª é rejeitada', () => {
    const room = groupRoom({ time });
    const q0 = room.addCustomQuestion('bruno', { pergunta: 'Quem é o mais alto?', resposta: 'Rui' });
    assert.deepEqual([q0.pista1, q0.pista2, q0.pista3], ['', '', '']);
    assert.equal(q0.isCustom, true);
    assert.equal(q0.tema, 'grupo');
    assert.equal(q0.dificuldade, null);
    room.addCustomQuestion('bruno', { pergunta: 'Quem chegou atrasado?', resposta: 'Ana', pista2: 'Foi hoje' });
    // A pista escrita sozinha fica como primeira pista, sem buracos.
    assert.equal(room.customQuestions[1].pista1, 'Foi hoje');
    assert.throws(() => room.addCustomQuestion('bruno', { pergunta: 'Outra?', resposta: 'Não' }), { code: 'CUSTOM_LIMIT' });

    room.addCustomQuestion('carla', { pergunta: 'P1?', resposta: 'R1', pista1: 'a', pista2: 'b', pista3: 'c' });
    room.addCustomQuestion('ana', { pergunta: 'P2?', resposta: 'R2', pista1: 'a' });
    assert.equal(room.customQuestions.length, 4);
    assert.equal(room.viewFor('ana').customQuestionsCount, 4);
  });

  test('não deixa adicionar com o modo desligado ou fora do lobby', () => {
    const room = makeRoom({ bank: realBank, time });
    assert.throws(() => room.addCustomQuestion('ana', { pergunta: 'P?', resposta: 'R' }), { code: 'CUSTOM_DISABLED' });
    room.setCustomQuestionsEnabled('ana', true);
    startAndSkipDraw(room, time);
    assert.throws(() => room.addCustomQuestion('ana', { pergunta: 'P?', resposta: 'R' }), { code: 'WRONG_PHASE' });
  });

  test('valida campos vazios, demasiado longos ou de tipo errado', () => {
    const room = groupRoom({ time });
    const bad = [
      { pergunta: '   ', resposta: 'R' },
      { pergunta: 'P?', resposta: '' },
      { pergunta: 'x'.repeat(241), resposta: 'R' },
      { pergunta: 'P?', resposta: 'x'.repeat(121) },
      { pergunta: 'P?', resposta: 'R', pista1: 'x'.repeat(201) },
      { pergunta: 5, resposta: 'R' },
      { pergunta: 'P?', resposta: { a: 1 } },
    ];
    for (const input of bad) {
      assert.throws(() => room.addCustomQuestion('ana', input), { code: 'INVALID_CUSTOM_QUESTION' }, JSON.stringify(input).slice(0, 40));
    }
    // Nos limites exatos é aceite.
    room.addCustomQuestion('ana', { pergunta: 'x'.repeat(240), resposta: 'y'.repeat(120), pista1: 'z'.repeat(200) });
    assert.equal(room.customQuestions.length, 1);
  });

  test('cada jogador só remove as suas próprias perguntas', () => {
    const room = groupRoom({ time });
    const q = room.addCustomQuestion('bruno', { pergunta: 'Segredo do Bruno?', resposta: 'R' });
    assert.throws(() => room.removeCustomQuestion('carla', q.id), { code: 'CUSTOM_NOT_FOUND' });
    assert.throws(() => room.removeCustomQuestion('ana', q.id), { code: 'CUSTOM_NOT_FOUND' });
    assert.equal(room.customQuestions.length, 1);
    room.removeCustomQuestion('bruno', q.id);
    assert.equal(room.customQuestions.length, 0);
  });

  test('privacidade: o estado de cada jogador só traz as suas perguntas e o total', () => {
    const room = groupRoom({ time });
    room.addCustomQuestion('ana', { pergunta: 'Pergunta secreta da Ana?', resposta: 'Resposta secreta da Ana' });
    room.addCustomQuestion('bruno', { pergunta: 'Pergunta secreta do Bruno?', resposta: 'Resposta secreta do Bruno' });

    const bruno = room.viewFor('bruno');
    const brunoJson = JSON.stringify(bruno);
    assert.ok(!brunoJson.includes('secreta da Ana'), 'o Bruno não pode ver a pergunta da Ana');
    assert.equal(bruno.customQuestionsCount, 2);
    assert.deepEqual(bruno.myCustomQuestions.map((q) => q.pergunta), ['Pergunta secreta do Bruno?']);
    assert.equal(bruno.customQuestions, undefined);

    const carla = JSON.stringify(room.viewFor('carla'));
    assert.ok(!carla.includes('secreta'), 'a Carla não escreveu nada e não vê perguntas de ninguém');
  });

  test('4 perguntas do grupo numa partida de 6 rondas: 4 do grupo + 2 oficiais do tema e dificuldade escolhidos', () => {
    const room = groupRoom({ players: ['Ana', 'Bruno', 'Carla', 'Dinis'], time });
    room.setTheme('ana', 'cinema');
    room.setDifficulty('ana', 'facil');
    room.addCustomQuestion('ana', { pergunta: 'G1?', resposta: 'R' });
    room.addCustomQuestion('bruno', { pergunta: 'G2?', resposta: 'R' });
    room.addCustomQuestion('carla', { pergunta: 'G3?', resposta: 'R' });
    room.addCustomQuestion('dinis', { pergunta: 'G4?', resposta: 'R' });
    startAndSkipDraw(room, time);
    const rounds = playAll(room, time);
    const custom = rounds.filter((r) => r.data.isCustom);
    const official = rounds.filter((r) => !r.data.isCustom);
    assert.equal(custom.length, 4);
    assert.equal(official.length, 2);
    assert.ok(official.every((r) => r.data.tema === 'cinema' && r.data.dificuldade === 'facil'));
    assert.equal(room.phase, PHASES.FINISHED);
    // O autor apresenta sempre a sua pergunta.
    for (const r of custom) assert.equal(r.presenterId, r.data.authorId);
  });

  test('mais perguntas do grupo do que rondas: entra primeiro uma de cada jogador', () => {
    const room = groupRoom({ players: ['Ana', 'Bruno', 'Carla', 'Dinis'], time });
    for (const name of ['ana', 'bruno', 'carla', 'dinis']) {
      room.addCustomQuestion(name, { pergunta: name + ' 1?', resposta: 'R' });
      room.addCustomQuestion(name, { pergunta: name + ' 2?', resposta: 'R' });
    }
    startAndSkipDraw(room, time);
    const rounds = playAll(room, time);
    assert.equal(rounds.length, 6);
    assert.ok(rounds.every((r) => r.data.isCustom), 'sem perguntas oficiais quando o grupo chega para todas as rondas');
    const authors = new Set(rounds.map((r) => r.data.authorId));
    assert.equal(authors.size, 4, 'cada autor tem pelo menos uma pergunta');
  });

  test('o autor não pode carregar no botão da sua pergunta', () => {
    const room = groupRoom({ time });
    room.addCustomQuestion('bruno', { pergunta: 'G?', resposta: 'R' });
    startAndSkipDraw(room, time);
    // Avança até encontrar a ronda da pergunta do grupo.
    while (!room.question.data.isCustom) closeAndAdvance(room, time);
    assert.equal(room.presenterId, 'bruno');
    room.openBuzz('bruno');
    assert.equal(room.buzz('bruno'), false);
    assert.equal(room.question.buzzedBy, null);
    assert.equal(room.buzz('carla'), true);
  });

  test('se o autor sair durante o sorteio da sua pergunta, esta é trocada por uma oficial', () => {
    const room = groupRoom({ time });
    room.addCustomQuestion('bruno', { pergunta: 'G?', resposta: 'R' });
    room.startMatch('ana');
    // Procura a ronda do grupo ainda na fase de sorteio.
    while (!room.question.data.isCustom) {
      time.advance(room.config.drawMs);
      room.closeQuestion(room.presenterId);
      time.advance(room.config.roundEndMs); // a ronda seguinte começa no sorteio
      if (room.phase === PHASES.FINISHED) break;
    }
    assert.equal(room.phase, PHASES.DRAW);
    room.disconnect('bruno');
    time.advance(room.config.drawMs); // fim do sorteio: deteta o autor ausente
    time.advance(room.config.drawMs); // fim do novo sorteio
    assert.equal(room.phase, PHASES.QUESTION);
    assert.ok(!room.question.data.isCustom, 'a pergunta do grupo foi substituída');
    assert.notEqual(room.presenterId, 'bruno');
  });

  test('se o autor for expulso durante a sua pergunta, esta é trocada por uma oficial', () => {
    const room = groupRoom({ players: ['Ana', 'Bruno', 'Carla', 'Dinis'], time });
    room.addCustomQuestion('bruno', { pergunta: 'G?', resposta: 'R' });
    startAndSkipDraw(room, time);
    while (!room.question.data.isCustom) closeAndAdvance(room, time);
    assert.equal(room.presenterId, 'bruno');
    room.kickPlayer('ana', 'bruno');
    time.advance(room.config.drawMs);
    assert.ok(!room.question.data.isCustom);
    assert.notEqual(room.presenterId, 'bruno');
  });

  test('pistas opcionais: 0 ou 1 pista não dá erros e não mostra pistas vazias', () => {
    const room = groupRoom({ time });
    room.addCustomQuestion('bruno', { pergunta: 'Sem pistas?', resposta: 'R' });
    room.addCustomQuestion('carla', { pergunta: 'Uma pista?', resposta: 'R', pista1: 'Única pista' });
    startAndSkipDraw(room, time);
    let checked = 0;
    for (let i = 0; i < 6; i++) {
      if (room.question.data.isCustom) {
        room.openBuzz(room.presenterId);
        time.advance(20000); // desbloqueia as 3 pistas
        const view = room.viewFor(room.presenterId).question;
        const expected = room.question.data.pergunta === 'Sem pistas?' ? [] : ['Única pista'];
        assert.deepEqual(view.hints, expected);
        assert.equal(view.hintCount, expected.length);
        assert.ok(view.hints.every((h) => h.trim() !== ''));
        checked += 1;
      }
      closeAndAdvance(room, time);
    }
    assert.equal(checked, 2);
  });

  test('trocar pergunta numa ronda do grupo traz uma pergunta oficial e o autor continua apresentador', () => {
    const room = groupRoom({ time });
    room.addCustomQuestion('bruno', { pergunta: 'G?', resposta: 'R' });
    startAndSkipDraw(room, time);
    while (!room.question.data.isCustom) closeAndAdvance(room, time);
    room.swapQuestion('bruno');
    assert.ok(!room.question.data.isCustom);
    assert.equal(room.presenterId, 'bruno');
  });

  test('sem perguntas do grupo, a partida continua igual: só perguntas oficiais', () => {
    const room = makeRoom({ bank: realBank, time });
    room.setRounds('ana', 6);
    startAndSkipDraw(room, time);
    const rounds = playAll(room, time);
    assert.ok(rounds.every((r) => !r.data.isCustom));
  });
});

// ---------- Integração por Socket.IO ----------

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

test('Socket.IO: perguntas do grupo de ponta a ponta, com privacidade e rejeição de __proto__', async () => {
  const srv = await startServer();
  const host = await connect(srv.url);
  const guest = await connect(srv.url);
  try {
    const created = await emit(host, 'room:create', { name: 'Ana' });
    await emit(guest, 'room:join', { code: created.code, name: 'Bruno' });

    // Convidado não liga o modo.
    assert.equal((await emit(guest, 'room:setCustomQuestionsEnabled', { enabled: true })).code, 'NOT_HOST');
    assert.equal((await emit(host, 'room:setCustomQuestionsEnabled', { enabled: true })).ok, true);

    const added = await emit(guest, 'room:addCustomQuestion', { pergunta: 'Segredo do Bruno?', resposta: 'Resposta do Bruno' });
    assert.equal(added.ok, true);

    // O anfitrião vê o total, mas não o texto da pergunta do Bruno.
    const hostState = await new Promise((resolve) => {
      host.once('state', resolve);
      emit(host, 'player:ready', { ready: false });
    });
    assert.equal(hostState.customQuestionsCount, 1);
    assert.ok(!JSON.stringify(hostState).includes('Segredo do Bruno'));

    // Payload com __proto__ é recusado.
    const polluted = await emit(guest, 'room:addCustomQuestion', JSON.parse('{"pergunta":"P?","resposta":"R","__proto__":{"x":1}}'));
    assert.equal(polluted.code, 'INVALID_PAYLOAD');

    // Texto demasiado longo é recusado.
    const tooLong = await emit(guest, 'room:addCustomQuestion', { pergunta: 'x'.repeat(241), resposta: 'R' });
    assert.equal(tooLong.ok, false);

    // O anfitrião não consegue remover a pergunta do Bruno.
    const room = srv.manager.get(created.code);
    const id = room.customQuestions[0].id;
    assert.equal((await emit(host, 'room:removeCustomQuestion', { questionId: id })).code, 'CUSTOM_NOT_FOUND');
    assert.equal((await emit(guest, 'room:removeCustomQuestion', { questionId: id })).ok, true);
    assert.equal(room.customQuestions.length, 0);
  } finally {
    host.close();
    guest.close();
    srv.close();
  }
});
