/**
 * Testes das regras da sala: lobby, sorteio do apresentador, botão, avaliação, tentativas seguidas, pistas,
 * contagem dos 3 s para responder e progressão da partida. Usam um relógio falso para controlar o tempo.
 */
import { afterEach, beforeEach, describe, test } from 'node:test';
import { loadConfig } from '../src/config.js';
import assert from 'node:assert/strict';
import { GameError, PHASES } from '../src/game/Room.js';
import { fakeTime, makeBank, makeRoom, sequenceRng, startAndSkipDraw } from './helpers.js';

let time;
beforeEach(() => {
  time = fakeTime();
});
afterEach(() => time.restore());

/** Qualquer jogador ligado que não seja o apresentador. */
const nonPresenters = (room) => room.connectedPlayers().map((p) => p.id).filter((id) => id !== room.presenterId);

describe('players and lobby', () => {
  test('the first player is the host and names must be unique', () => {
    const room = makeRoom({ players: ['Ana'], time });
    assert.equal(room.hostId, 'ana');
    assert.throws(() => room.addPlayer({ id: 'other', name: 'ana' }), { code: 'NAME_TAKEN' });
    assert.throws(() => room.addPlayer({ id: 'x', name: '   ' }), { code: 'NAME_REQUIRED' });
  });

  test('the match only starts with at least 2 ready players, and only by the host', () => {
    const room = makeRoom({ players: ['Ana'], time });
    room.addPlayer({ id: 'bruno', name: 'Bruno' });
    assert.equal(room.canStart(), false);
    assert.throws(() => room.startMatch('ana'), { code: 'NOT_ENOUGH_PLAYERS' });
    room.setReady('bruno', true);
    assert.equal(room.canStart(), true);
    assert.throws(() => room.startMatch('bruno'), { code: 'NOT_HOST' });
    room.startMatch('ana');
    assert.equal(room.phase, PHASES.DRAW);
  });

  test('a player who reconnects (same id, or same name) keeps their score', () => {
    const room = makeRoom({ time });
    room.players.get('bruno').score = 2;
    room.disconnect('bruno');
    assert.equal(room.players.get('bruno').connected, false);
    room.addPlayer({ id: 'bruno', name: 'Bruno' });
    assert.equal(room.players.get('bruno').connected, true);

    room.disconnect('bruno');
    const back = room.addPlayer({ id: 'new-device-id', name: 'bruno' });
    assert.equal(back.id, 'bruno');
    assert.equal(back.score, 2);
  });

  test('the host role moves to another player when the host disconnects', () => {
    const room = makeRoom({ time });
    room.disconnect('ana');
    assert.equal(room.hostId, 'bruno');
  });
});

describe('presenter draw', () => {
  test('the presenter is drawn at random among connected players, and can repeat', () => {
    const room = makeRoom({ rng: () => 0, time });
    room.disconnect('ana');
    startAndSkipDraw(room, time);
    assert.equal(room.presenterId, 'bruno', 'disconnected players are not drawn');
    assert.equal(room.phase, PHASES.QUESTION);
  });

  test('every round draws again, but fairly: whoever presented already is not drawn again while others have not', () => {
    const room = makeRoom({ rng: () => 0, time });
    startAndSkipDraw(room, time);
    const first = room.presenterId;
    room.closeQuestion(first);
    time.advance(room.config.roundEndMs);
    time.advance(room.config.drawMs);
    assert.equal(room.round, 2);
    // Sorteio justo: com o rng sempre a 0, o apresentador anterior não sai outra vez enquanto houver outros por apresentar.
    assert.notEqual(room.presenterId, first);
  });

  test('the draw phase lasts drawMs before the question appears', () => {
    const room = makeRoom({ time });
    room.startMatch('ana');
    time.advance(room.config.drawMs - 1);
    assert.equal(room.phase, PHASES.DRAW);
    time.advance(1);
    assert.equal(room.phase, PHASES.QUESTION);
  });
});

describe('buzzing', () => {
  test('nobody can buzz before the presenter opens, and the presenter cannot buzz', () => {
    const room = makeRoom({ time });
    startAndSkipDraw(room, time);
    const [p1] = nonPresenters(room);
    assert.equal(room.buzz(p1), false);
    room.openBuzz(room.presenterId);
    assert.equal(room.buzz(room.presenterId), false);
  });

  test('the first buzz wins and locks everyone else', () => {
    const room = makeRoom({ players: ['Ana', 'Bruno', 'Carla', 'Duarte'], time });
    startAndSkipDraw(room, time);
    const [p1, p2, p3] = nonPresenters(room);
    room.openBuzz(room.presenterId);
    assert.equal(room.buzz(p2), true);
    assert.equal(room.buzz(p1), false);
    assert.equal(room.buzz(p3), false);
    assert.equal(room.question.buzzedBy, p2);
    assert.equal(room.viewFor(p1).question.buzzedByName, room.players.get(p2).name);
  });

  test('only the presenter can open buzzing or judge', () => {
    const room = makeRoom({ time });
    startAndSkipDraw(room, time);
    const [p1] = nonPresenters(room);
    assert.throws(() => room.openBuzz(p1), { code: 'NOT_PRESENTER' });
    room.openBuzz(room.presenterId);
    room.buzz(p1);
    assert.throws(() => room.judge(p1, true), { code: 'NOT_PRESENTER' });
  });
});

describe('answers and scoring', () => {
  test('a correct answer gives +1, ends the round and the next round starts with a new draw', () => {
    const room = makeRoom({ time });
    startAndSkipDraw(room, time);
    const [p1] = nonPresenters(room);
    room.openBuzz(room.presenterId);
    room.buzz(p1);
    room.judge(room.presenterId, true);
    assert.equal(room.players.get(p1).score, 1);
    assert.equal(room.phase, PHASES.ROUND_END);
    assert.equal(room.lastResult.winnerId, p1);
    assert.equal(room.ranking()[0].id, p1);

    const draws = room.drawCount;
    time.advance(room.config.roundEndMs);
    assert.equal(room.round, 2);
    assert.equal(room.phase, PHASES.DRAW);
    assert.equal(room.drawCount, draws + 1);
  });

  test('a wrong answer reopens buzzing and gives no points', () => {
    const room = makeRoom({ time });
    startAndSkipDraw(room, time);
    const [p1, p2] = nonPresenters(room);
    room.openBuzz(room.presenterId);
    room.buzz(p1);
    room.judge(room.presenterId, false);
    time.advance(2000); // espera o aviso de "Errada" (2 s) até os botões reabrirem
    assert.equal(room.players.get(p1).score, 0);
    assert.equal(room.question.buzzOpen, true);
    assert.equal(room.question.buzzedBy, null);
    assert.equal(room.buzz(p2), true);
  });

  test('after 3 consecutive wrong attempts a player is blocked for the rest of the question', () => {
    // Só é possível errar 3 vezes seguidas quando mais ninguém pode tentar (aqui o outro jogador está desligado).
    const room = makeRoom({ time });
    startAndSkipDraw(room, time);
    const [p1, p2] = nonPresenters(room);
    const p2Name = room.players.get(p2).name;
    room.disconnect(p2);
    room.openBuzz(room.presenterId);
    for (let i = 0; i < 3; i++) {
      assert.equal(room.buzz(p1), true, 'attempt ' + (i + 1));
      room.judge(room.presenterId, false);
      time.advance(2000); // espera o aviso de "Errada" (2 s) até os botões reabrirem
    }
    assert.equal(room.buzz(p1), false);
    assert.equal(room.viewFor(p1).question.youBlocked, true);
    const row = room.viewFor(room.presenterId).question.attempts.find((a) => a.id === p1);
    assert.deepEqual({ total: row.total, blocked: row.blocked }, { total: 3, blocked: true });
    room.addPlayer({ id: p2, name: p2Name });
    assert.equal(room.buzz(p2), true, 'others can still answer');
  });

  test('another player answering in between resets the consecutive count', () => {
    const room = makeRoom({ time });
    startAndSkipDraw(room, time);
    const [p1, p2] = nonPresenters(room);
    room.openBuzz(room.presenterId);
    const wrong = (id) => {
      assert.equal(room.buzz(id), true);
      room.judge(room.presenterId, false);
      time.advance(2000); // espera o aviso de "Errada" (2 s) até os botões reabrirem
    };
    wrong(p1);
    // Regra da mesma ronda: quem acabou de errar espera que outro jogador tente primeiro.
    assert.equal(room.buzz(p1), false);
    assert.equal(room.viewFor(p1).question.youWaitingTurn, true);
    wrong(p2);
    wrong(p1);
    assert.equal(room.question.blocked.has(p1), false);
    assert.equal(room.question.attempts.get(p1), 2);
  });

  test('the block only lasts for that question', () => {
    const room = makeRoom({ rng: () => 0, time });
    startAndSkipDraw(room, time);
    // O rng a 0 sorteia a Ana; a Carla erra 3 vezes com o Bruno desligado (único a poder tentar).
    const p1 = 'carla';
    room.disconnect('bruno');
    room.openBuzz(room.presenterId);
    for (let i = 0; i < 3; i++) {
      room.buzz(p1);
      room.judge(room.presenterId, false);
      time.advance(2000); // espera o aviso de "Errada" (2 s) até os botões reabrirem
    }
    assert.equal(room.question.blocked.has(p1), true);
    room.addPlayer({ id: 'bruno', name: 'Bruno' });
    room.closeQuestion(room.presenterId);
    time.advance(room.config.roundEndMs);
    time.advance(room.config.drawMs);
    // Sorteio justo: na ronda 2 apresenta o Bruno, e a Carla volta a poder carregar.
    assert.equal(room.presenterId, 'bruno');
    room.openBuzz(room.presenterId);
    assert.equal(room.buzz(p1), true);
  });

  test('closing the question gives no points; only the presenter can close it', () => {
    const room = makeRoom({ time });
    startAndSkipDraw(room, time);
    const [p1] = nonPresenters(room);
    assert.throws(() => room.closeQuestion(p1), { code: 'NOT_PRESENTER' });
    room.closeQuestion(room.presenterId);
    assert.equal(room.lastResult.reason, 'closed');
    assert.ok(room.ranking().every((p) => p.score === 0));
  });
});

describe('timer and hints', () => {
  test('hint 3 comes hint3Ms after hint 2, and the delay is configurable', () => {
    assert.equal(loadConfig({}).hint3Ms, 30_000);
    assert.equal(loadConfig({ HINT3_MS: '45000' }).hint3Ms, 45_000);
    const room = makeRoom({ time, config: { hint3Ms: 45_000 } });
    startAndSkipDraw(room, time);
    room.openBuzz(room.presenterId);
    time.advance(60_000); // pista 2 aos 60 s
    assert.equal(room.question.hintsUnlocked, 2);
    time.advance(44_999);
    assert.equal(room.question.hintsUnlocked, 2);
    time.advance(1);
    assert.equal(room.question.hintsUnlocked, 3);
  });

  test('closing the question after hint 2 but before 90 s cancels hint 3', () => {
    const room = makeRoom({ time });
    startAndSkipDraw(room, time);
    room.openBuzz(room.presenterId);
    time.advance(70_000); // entre a pista 2 (60 s) e a pista 3 (90 s)
    assert.equal(room.question.hintsUnlocked, 2);
    room.closeQuestion(room.presenterId);
    time.advance(60_000);
    assert.notEqual(room.phase, PHASES.QUESTION);
  });

  test('hint 1 unlocks 30 s after buzzing opens, hint 2 at 60 s and hint 3 at 90 s, only for the presenter', () => {
    const room = makeRoom({ time });
    startAndSkipDraw(room, time);
    const [p1] = nonPresenters(room);

    time.advance(120_000);
    assert.equal(room.question.hintsUnlocked, 0, 'the countdown only starts with "Iniciar resposta"');
    assert.equal(room.timerInfo(), null);

    room.openBuzz(room.presenterId);
    time.advance(29_999); // pista 1 aos 30 s
    assert.equal(room.question.hintsUnlocked, 0);
    assert.equal(room.timerInfo().nextHintInMs, 1);

    time.advance(1);
    assert.equal(room.question.hintsUnlocked, 1);
    assert.equal(room.viewFor(room.presenterId).question.hints.length, 1);
    assert.equal(room.viewFor(p1).question.hints, undefined, 'players never get the hint text');
    assert.equal(room.viewFor(p1).question.hintsUnlocked, 1);

    time.advance(29_999);
    assert.equal(room.question.hintsUnlocked, 1);
    time.advance(1);
    assert.equal(room.question.hintsUnlocked, 2);
    assert.equal(room.viewFor(room.presenterId).question.hints.length, 2);
    assert.equal(room.timerInfo().nextHint, 3);
    assert.equal(room.timerInfo().nextHintInMs, 30_000, 'hint 3 is announced after hint 2');

    time.advance(29_999);
    assert.equal(room.question.hintsUnlocked, 2);
    assert.equal(room.timerInfo().nextHintInMs, 1);
    time.advance(1);
    assert.equal(room.question.hintsUnlocked, 3);
    const presenterHints = room.viewFor(room.presenterId).question.hints;
    assert.equal(presenterHints.length, 3);
    assert.equal(presenterHints[2], room.question.data.pista3);
    assert.equal(room.viewFor(p1).question.hints, undefined, 'players never get the hint text');
    assert.equal(room.viewFor(p1).question.hintsUnlocked, 3);
    assert.equal(room.timerInfo().nextHintInMs, null);

    time.advance(10 * 60_000);
    assert.equal(room.question.hintsUnlocked, 3);
    assert.equal(room.phase, PHASES.QUESTION, 'no limit after hint 3: the presenter decides when to close');
  });

  test('the countdown keeps running through wrong answers and does not restart', () => {
    const room = makeRoom({ time });
    startAndSkipDraw(room, time);
    const [p1] = nonPresenters(room);
    room.openBuzz(room.presenterId);
    time.advance(20_000);
    room.buzz(p1);
    room.judge(room.presenterId, false);
    time.advance(2000); // espera o aviso de "Errada" (2 s) até os botões reabrirem
    time.advance(10_000); // 32 s no total: só a pista 1 (30 s) já saiu
    assert.equal(room.question.hintsUnlocked, 1);
  });

  test('a correct answer before 30 s cancels the hints', () => {
    const changes = [];
    const room = makeRoom({ time });
    room.onChange = () => changes.push(room.phase);
    startAndSkipDraw(room, time);
    const [p1] = nonPresenters(room);
    room.openBuzz(room.presenterId);
    room.buzz(p1);
    room.judge(room.presenterId, true);
    room.config = { ...room.config, roundEndMs: 10 * 60_000 }; // mantém o ecrã de fim de ronda
    time.advance(120_000);
    assert.equal(room.question.hintsUnlocked, 0);
  });
});

describe('match progression', () => {
  function playRound(room, winner) {
    time.advance(room.config.drawMs);
    room.openBuzz(room.presenterId);
    const id = winner ?? nonPresenters(room)[0];
    room.buzz(id);
    room.judge(room.presenterId, true);
    time.advance(room.config.roundEndMs);
  }

  test('a match has 5 rounds of one question each, all different, then the podium', () => {
    const room = makeRoom({ time });
    room.startMatch('ana');
    const questions = [];
    for (let r = 1; r <= 5; r++) {
      assert.equal(room.round, r);
      questions.push(room.question.data.id);
      playRound(room);
    }
    assert.equal(room.phase, PHASES.FINISHED);
    assert.equal(new Set(questions).size, 5);
    const total = room.ranking().reduce((sum, p) => sum + p.score, 0);
    assert.equal(total, 5);
  });

  test('"Nova partida" resets the ranking and the next match avoids questions already played', () => {
    const room = makeRoom({ time });
    room.startMatch('ana');
    const first = new Set();
    for (let r = 0; r < 5; r++) {
      first.add(room.question.data.id);
      playRound(room);
    }
    assert.throws(() => room.newMatch('bruno'), { code: 'NOT_HOST' });
    room.newMatch('ana');
    assert.equal(room.phase, PHASES.LOBBY);
    assert.ok(room.ranking().every((p) => p.score === 0));

    room.startMatch('ana');
    for (let r = 0; r < 5; r++) {
      assert.equal(first.has(room.question.data.id), false);
      playRound(room);
    }
  });

  test('questions start repeating only after the whole bank was used, never within a match', () => {
    const room = makeRoom({ time, bank: makeBank(7) });
    const seen = [];
    for (let match = 0; match < 3; match++) {
      room.startMatch('ana');
      const ids = new Set();
      for (let r = 0; r < 5; r++) {
        ids.add(room.question.data.id);
        seen.push(room.question.data.id);
        playRound(room);
      }
      assert.equal(ids.size, 5, 'no repeats within match ' + (match + 1));
      room.newMatch('ana');
    }
    assert.equal(new Set(seen.slice(0, 7)).size, 7, 'the first 7 questions are all different');
  });
});

describe('presenter disconnects', () => {
  test('if the presenter drops, anyone can re-draw and a new question is used', () => {
    const room = makeRoom({ rng: sequenceRng([0, 0.5, 0.9, 0.2]), time });
    startAndSkipDraw(room, time);
    const oldPresenter = room.presenterId;
    const oldQuestion = room.question.data.id;
    const [p1] = nonPresenters(room);

    assert.throws(() => room.redraw(p1), { code: 'PRESENTER_HERE' });
    room.disconnect(oldPresenter);
    assert.equal(room.viewFor(p1).presenterAway, true);
    room.redraw(p1);
    assert.notEqual(room.presenterId, oldPresenter);
    assert.notEqual(room.question.data.id, oldQuestion);
    assert.equal(room.round, 1, 'still the same round');
  });

  test('the host can close the question for an absent presenter', () => {
    const room = makeRoom({ time });
    startAndSkipDraw(room, time);
    if (room.presenterId === room.hostId) room.hostId = nonPresenters(room)[0];
    room.disconnect(room.presenterId);
    room.closeQuestion(room.hostId);
    assert.equal(room.phase, PHASES.ROUND_END);
  });
});

test('errors are GameError instances with a pt-PT message', () => {
  const room = makeRoom({ time });
  try {
    room.startMatch('bruno');
    assert.fail('should throw');
  } catch (err) {
    assert.ok(err instanceof GameError);
    assert.match(err.message, /anfitrião/);
  }
});

describe('answer countdown (3 s to answer, then awaiting judgement)', () => {
  function setup() {
    const room = makeRoom({ time });
    startAndSkipDraw(room, time);
    room.openBuzz(room.presenterId);
    return room;
  }
  const attemptsOf = (room, id) => room.question.attempts.get(id) ?? 0;
  const awaiting = (room, id) => room.viewFor(id).question.awaitingJudgement;

  test('answerMs defaults to 3000 and the countdown is exposed while someone answers', () => {
    assert.equal(loadConfig({}).answerMs, 3000);
    assert.equal(loadConfig({ ANSWER_MS: '5000' }).answerMs, 5000);
    const room = setup();
    const [p1] = nonPresenters(room);
    assert.equal(room.timerInfo().answerRemainingMs, null);
    room.buzz(p1);
    assert.equal(awaiting(room, p1), false);
    assert.equal(room.viewFor(p1).question.answerRemainingMs, 3000);
    time.advance(1000);
    assert.equal(room.timerInfo().answerRemainingMs, 2000);
    assert.equal(room.viewFor(room.presenterId).question.answerRemainingMs, 2000);
  });

  test('after answerMs without a mark nothing is marked wrong: the answer waits for the presenter', () => {
    const changes = [];
    const room = setup();
    room.onChange = () => changes.push(true);
    const [p1, p2] = nonPresenters(room);
    room.buzz(p1);
    time.advance(room.config.answerMs - 1);
    assert.equal(awaiting(room, p1), false, 'still inside the 3 s');
    time.advance(1);
    assert.equal(awaiting(room, p1), true);
    assert.equal(awaiting(room, room.presenterId), true);
    assert.equal(room.question.buzzedBy, p1, 'the answerer keeps the answer');
    assert.equal(room.question.buzzOpen, false, 'buzzing stays closed');
    assert.equal(attemptsOf(room, p1), 0, 'no attempt is used');
    assert.equal(room.question.streak.count, 0);
    assert.equal(room.players.get(p1).score, 0);
    assert.equal(room.viewFor(p2).question.answerRemainingMs, null, 'the 3 s countdown is over');
    assert.equal(changes.length, 1, 'clients are notified');
    assert.equal(room.buzz(p1), false);
    assert.equal(room.buzz(p2), false, 'nobody else can buzz while awaiting judgement');
    time.advance(60_000);
    assert.equal(awaiting(room, p1), true, 'no time limit for the judgement');
    assert.equal(room.question.buzzedBy, p1);
    assert.equal(attemptsOf(room, p1), 0);
  });

  test('Errada after the 3 s uses an attempt and reopens buzzing; Correta gives the point', () => {
    const room = setup();
    const [p1, p2] = nonPresenters(room);
    room.buzz(p1);
    time.advance(room.config.answerMs + 5000);
    room.judge(room.presenterId, false, room.question.answerSeq);
    time.advance(2000); // espera o aviso de "Errada" (2 s) até os botões reabrirem
    assert.equal(attemptsOf(room, p1), 1);
    assert.equal(room.question.buzzOpen, true);
    assert.equal(room.question.buzzedBy, null);
    assert.equal(awaiting(room, p1), false);

    assert.equal(room.buzz(p2), true);
    assert.equal(awaiting(room, p2), false, 'a new answer starts with its own 3 s');
    time.advance(room.config.answerMs + 1000);
    room.judge(room.presenterId, true, room.question.answerSeq);
    assert.equal(room.players.get(p2).score, 1);
    assert.equal(room.lastResult.reason, 'correct');
    assert.equal(room.lastResult.winnerId, p2);
  });

  test('a presenter mark within answerMs still works (correct or wrong) and cancels the countdown', () => {
    const room = setup();
    const [p1, p2] = nonPresenters(room);
    room.buzz(p1);
    time.advance(2000);
    room.judge(room.presenterId, false);
    time.advance(2000); // espera o aviso de "Errada" (2 s) até os botões reabrirem
    assert.equal(attemptsOf(room, p1), 1);
    assert.equal(room.question.buzzOpen, true);
    time.advance(10_000);
    assert.equal(attemptsOf(room, p1), 1, 'the old countdown does not fire later');
    assert.equal(room.question.buzzOpen, true);

    room.buzz(p2);
    time.advance(2999);
    room.judge(room.presenterId, true);
    time.advance(10_000);
    assert.equal(room.players.get(p2).score, 1);
    assert.equal(room.lastResult.reason, 'correct');
  });

  test('the question timer and the hints keep running while awaiting judgement', () => {
    const room = setup();
    const [p1] = nonPresenters(room);
    room.buzz(p1);
    time.advance(room.config.answerMs);
    assert.equal(awaiting(room, p1), true);
    time.advance(room.config.hint1Ms);
    assert.ok(room.question.hintsUnlocked >= 1, 'hints keep unlocking');
    assert.equal(awaiting(room, p1), true);
  });

  test('3 consecutive wrong answers block the player; waiting past 3 s does not count', () => {
    const room = setup();
    const [p1, p2] = nonPresenters(room);
    // O outro jogador está desligado, por isso o p1 é o único que pode tentar e pode errar 3 vezes seguidas.
    const p2Name = room.players.get(p2).name;
    room.disconnect(p2);
    for (let i = 0; i < 3; i++) {
      assert.equal(room.buzz(p1), true);
      time.advance(room.config.answerMs + 1000);
      assert.equal(room.question.blocked.has(p1), false);
      room.judge(room.presenterId, false);
      time.advance(2000); // espera o aviso de "Errada" (2 s) até os botões reabrirem
    }
    assert.equal(attemptsOf(room, p1), 3);
    assert.equal(room.question.blocked.has(p1), true);
    assert.equal(room.buzz(p1), false);
    room.addPlayer({ id: p2, name: p2Name });
    assert.equal(room.buzz(p2), true);
  });

  test('closing the question while awaiting judgement ends the round without points', () => {
    const room = setup();
    const [p1] = nonPresenters(room);
    room.buzz(p1);
    time.advance(room.config.answerMs);
    room.closeQuestion(room.presenterId);
    assert.equal(room.phase, PHASES.ROUND_END);
    assert.equal(room.lastResult.reason, 'closed');
    assert.equal(attemptsOf(room, p1), 0);
    time.advance(10_000);
    assert.equal(room.round, 2);
  });

  test('closing the question while someone answers cancels the countdown', () => {
    const room = setup();
    const [p1] = nonPresenters(room);
    room.buzz(p1);
    room.closeQuestion(room.presenterId);
    assert.equal(room.answerTimer, null);
    time.advance(10_000); // long past answerMs: nothing fires late
    assert.equal(room.lastResult.reason, 'closed');
    assert.equal(room.round, 2);
  });

  test('a late mark for an answer that already ended is rejected (answerSeq)', () => {
    const room = setup();
    const [p1, p2] = nonPresenters(room);
    room.buzz(p1);
    const seq = room.viewFor(room.presenterId).question.answerSeq;
    time.advance(room.config.answerMs + 1000);
    // A resposta continua à espera: uma marcação com o mesmo seq é aceite.
    room.judge(room.presenterId, false, seq);
    time.advance(2000); // espera o aviso de "Errada" (2 s) até os botões reabrirem
    assert.equal(attemptsOf(room, p1), 1);
    assert.throws(() => room.judge(room.presenterId, false, seq), { code: 'NO_BUZZ' });

    room.buzz(p2);
    assert.notEqual(room.question.answerSeq, seq);
    assert.throws(() => room.judge(room.presenterId, true, seq), { code: 'STALE_ANSWER' });
    assert.throws(() => room.judge(room.presenterId, false, seq), { code: 'STALE_ANSWER' });
    assert.equal(room.question.buzzedBy, p2, 'p2 is still answering');
    assert.equal(room.players.get(p2).score, 0);
    assert.equal(attemptsOf(room, p2), 0);

    room.judge(room.presenterId, true, room.question.answerSeq);
    assert.equal(room.players.get(p2).score, 1);
  });

  test('if the presenter drops during the 3 s the countdown stops, and on return the answer awaits judgement (no new 3 s)', () => {
    const room = setup();
    const presenter = room.presenterId;
    const [p1] = nonPresenters(room);
    room.buzz(p1);
    time.advance(1000);
    room.disconnect(presenter);
    time.advance(10_000);
    assert.equal(room.question.buzzedBy, p1);
    assert.equal(awaiting(room, p1), false);
    assert.equal(room.viewFor(p1).question.answerRemainingMs, null);

    room.addPlayer({ id: presenter, name: room.players.get(presenter).name });
    assert.equal(awaiting(room, p1), true);
    assert.equal(room.viewFor(p1).question.answerRemainingMs, null, 'no fresh countdown');
    assert.equal(room.answerTimer, null);
    time.advance(60_000);
    assert.equal(room.question.buzzedBy, p1);
    room.judge(room.presenterId, true, room.question.answerSeq);
    assert.equal(room.players.get(p1).score, 1);
  });

  test('if the presenter drops while awaiting judgement, coming back keeps it awaiting judgement', () => {
    const room = setup();
    const presenter = room.presenterId;
    const [p1] = nonPresenters(room);
    room.buzz(p1);
    time.advance(room.config.answerMs);
    assert.equal(awaiting(room, p1), true);
    room.disconnect(presenter);
    assert.equal(awaiting(room, p1), true);
    room.addPlayer({ id: presenter, name: room.players.get(presenter).name });
    assert.equal(awaiting(room, p1), true);
    assert.equal(room.viewFor(p1).question.answerRemainingMs, null);
    assert.equal(room.answerTimer, null);
    room.judge(room.presenterId, false, room.question.answerSeq);
    time.advance(2000); // espera o aviso de "Errada" (2 s) até os botões reabrirem
    assert.equal(attemptsOf(room, p1), 1);
    assert.equal(room.question.buzzOpen, true);
  });

  test('re-drawing the presenter and destroying the room cancel the countdown', () => {
    const room = setup();
    const [p1] = nonPresenters(room);
    room.buzz(p1);
    room.disconnect(room.presenterId);
    room.redraw(p1);
    assert.equal(room.answerTimer, null);
    time.advance(room.config.drawMs);
    time.advance(10_000);
    assert.equal(room.phase, PHASES.QUESTION);
    assert.equal(room.question.buzzedBy, null);
    assert.equal(room.question.awaitingJudgement, false);

    room.destroy();
    assert.equal(room.timers.size, 0);

    const room2 = setup();
    room2.buzz(nonPresenters(room2)[0]);
    time.advance(room2.config.answerMs);
    room2.destroy();
    assert.equal(room2.timers.size, 0);
    assert.equal(room2.answerTimer, null);
  });
});

describe('hint times in the state', () => {
  test('viewFor exposes when each hint unlocks (30, 60 and 90 s with the test config)', () => {
    const room = makeRoom({ time });
    startAndSkipDraw(room, time);
    const c = room.config;
    assert.deepEqual(room.viewFor(room.presenterId).hintAtMs, [c.hint1Ms, c.hint1Ms + c.hint2Ms, c.hint1Ms + c.hint2Ms + c.hint3Ms]);
  });
});

describe('round history (score sheet)', () => {
  test('records who won each round, with closed rounds without a winner, and resets with a new match', () => {
    const room = makeRoom({ time });
    startAndSkipDraw(room, time);
    assert.deepEqual(room.viewFor(room.presenterId).roundHistory, []);
    room.openBuzz(room.presenterId);
    const [p1] = nonPresenters(room);
    room.buzz(p1);
    room.judge(room.presenterId, true);
    assert.deepEqual(room.viewFor(p1).roundHistory, [{ round: 1, winnerId: p1, reason: 'correct' }]);

    time.advance(room.config.roundEndMs);
    time.advance(room.config.drawMs);
    room.closeQuestion(room.presenterId);
    assert.deepEqual(room.viewFor(p1).roundHistory, [
      { round: 1, winnerId: p1, reason: 'correct' },
      { round: 2, winnerId: null, reason: 'closed' },
    ]);
    // só de leitura: alterar a cópia não altera a sala
    room.viewFor(p1).roundHistory.pop();
    assert.equal(room.history.length, 2);
  });
});
