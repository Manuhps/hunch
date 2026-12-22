/**
 * Testes de voltar à sala depois de recarregar a página, em qualquer fase, e do aviso de resposta errada (2 s).
 */
import { afterEach, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { PHASES } from '../src/game/Room.js';
import { fakeTime, makeRoom, startAndSkipDraw } from './helpers.js';

let time;
beforeEach(() => {
  time = fakeTime();
});
afterEach(() => time.restore());

/** Jogadores que não são o apresentador. */
const others = (room) => [...room.players.keys()].filter((id) => id !== room.presenterId);

/** Simula recarregar: o jogador perde a ligação e volta com o mesmo identificador e nome. */
function reload(room, id) {
  room.disconnect(id);
  return room.addPlayer({ id, name: room.players.get(id).name });
}

test('recarregar no lobby volta à mesma sala como o mesmo jogador', () => {
  const room = makeRoom();
  reload(room, 'bruno');
  assert.equal(room.phase, PHASES.LOBBY);
  assert.equal(room.players.get('bruno').connected, true);
  assert.equal(room.players.size, 3);
});

test('recarregar durante a pergunta mantém a fase, o papel e os pontos', () => {
  const room = makeRoom();
  startAndSkipDraw(room, time);
  const [p1] = others(room);
  room.openBuzz(room.presenterId);
  room.buzz(p1);
  room.judge(room.presenterId, true);
  time.advance(room.config.roundEndMs);
  if (room.phase === PHASES.DRAW) time.advance(room.config.drawMs);
  const scoreBefore = room.players.get(p1).score;
  assert.equal(scoreBefore, 1);

  // Jogador e apresentador recarregam durante a pergunta.
  for (const id of [p1, room.presenterId]) {
    const presenter = room.presenterId;
    reload(room, id);
    assert.equal(room.phase, PHASES.QUESTION);
    assert.equal(room.presenterId, presenter);
    assert.equal(room.players.get(id).connected, true);
    assert.equal(room.viewFor(id).isPresenter, id === presenter);
  }
  assert.equal(room.players.get(p1).score, 1);
});

test('recarregar enquanto se avalia mantém a resposta à espera do apresentador', () => {
  const room = makeRoom();
  startAndSkipDraw(room, time);
  const [p1] = others(room);
  room.openBuzz(room.presenterId);
  room.buzz(p1);
  reload(room, p1);
  assert.equal(room.question.buzzedBy, p1);
  reload(room, room.presenterId);
  // O apresentador voltou: a resposta fica à espera da avaliação e ainda pode ser avaliada.
  assert.equal(room.question.buzzedBy, p1);
  room.judge(room.presenterId, true);
  assert.equal(room.players.get(p1).score, 1);
});

test('recarregar no fim da partida mantém a classificação', () => {
  const room = makeRoom();
  room.startMatch(room.hostId);
  for (let i = 0; i < 20 && room.phase !== PHASES.FINISHED; i++) {
    if (room.phase === PHASES.DRAW) time.advance(room.config.drawMs);
    if (room.phase === PHASES.QUESTION) room.closeQuestion(room.presenterId);
    if (room.phase === PHASES.ROUND_END) time.advance(room.config.roundEndMs);
  }
  assert.equal(room.phase, PHASES.FINISHED);
  reload(room, 'carla');
  assert.equal(room.phase, PHASES.FINISHED);
  assert.equal(room.viewFor('carla').phase, PHASES.FINISHED);
});

test('depois de "Errada" os botões ficam fechados 2 s e depois reabrem', () => {
  const room = makeRoom();
  startAndSkipDraw(room, time);
  const [p1, p2] = others(room);
  room.openBuzz(room.presenterId);
  room.buzz(p1);
  room.judge(room.presenterId, false);
  assert.equal(room.question.buzzOpen, false);
  assert.equal(room.viewFor(p2).question.wrongBy, p1);
  assert.equal(room.buzz(p2), false);
  time.advance(1999);
  assert.equal(room.question.buzzOpen, false);
  time.advance(1);
  assert.equal(room.question.buzzOpen, true);
  assert.equal(room.viewFor(p2).question.wrongBy, null);
  assert.equal(room.buzz(p2), true);
});

test('fechar a pergunta durante o aviso de "Errada" não reabre os botões depois', () => {
  const room = makeRoom();
  startAndSkipDraw(room, time);
  const [p1] = others(room);
  room.openBuzz(room.presenterId);
  room.buzz(p1);
  room.judge(room.presenterId, false);
  room.closeQuestion(room.presenterId);
  time.advance(2000);
  assert.equal(room.phase, PHASES.ROUND_END);
});

test('regressão: RoundEndView usa r?.winnerId (sem referência a last.winnerId) e store protege pageshow/ROOM_KEY', async () => {
  const { readFileSync } = await import('node:fs');
  const roundEnd = readFileSync(new URL('../../client/src/components/RoundEndView.vue', import.meta.url), 'utf8');
  assert.doesNotMatch(roundEnd, /\blast\.winnerId\b/, 'RoundEndView não pode usar last.winnerId');
  assert.match(roundEnd, /r\?\.winnerId/, 'RoundEndView deve usar r?.winnerId');

  const storeSrc = readFileSync(new URL('../../client/src/store.js', import.meta.url), 'utf8');
  assert.match(storeSrc, /socket\.active/, 'reconnectIfNeeded deve verificar socket.active');
  assert.match(storeSrc, /if \(res\.code\) localStorage\.removeItem\(ROOM_KEY\)/, 'só apaga ROOM_KEY com erro explícito do servidor');
});
