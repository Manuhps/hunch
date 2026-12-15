import { mock } from 'node:test';
import { Room } from '../src/game/Room.js';

export const TEST_CONFIG = Object.freeze({
  rounds: 5,
  minPlayers: 2,
  maxConsecutiveAttempts: 3,
  hint1Ms: 60_000,
  hint2Ms: 30_000,
  hint3Ms: 30_000,
  drawMs: 3_000,
  answerMs: 3_000,
  roundEndMs: 5_000,
  roomTtlMs: 60_000,
});

export function makeBank(size = 20) {
  return Array.from({ length: size }, (_, i) => ({
    id: i + 1,
    pergunta: 'Pergunta ' + (i + 1) + '?',
    resposta: 'Resposta ' + (i + 1),
    tema: 'teste',
    dificuldade: 'facil',
    pista1: 'Primeira pista ' + (i + 1),
    pista2: 'Segunda pista ' + (i + 1),
    pista3: 'Terceira pista ' + (i + 1),
  }));
}

/** rng that returns the given values in a loop. */
export function sequenceRng(values) {
  let i = 0;
  return () => values[i++ % values.length];
}

/** Fake setTimeout plus a matching clock for Room.now(). Call restore() in afterEach. */
export function fakeTime() {
  let current = 1_000_000;
  mock.timers.enable({ apis: ['setTimeout'] });
  return {
    now: () => current,
    advance(ms) {
      current += ms;
      mock.timers.tick(ms);
    },
    restore: () => mock.timers.reset(),
  };
}

/** A room with the given players, all connected and ready. */
export function makeRoom({ players = ['Ana', 'Bruno', 'Carla'], config = {}, rng = Math.random, bank = makeBank(), time } = {}) {
  const room = new Room({ code: 'TEST', bank, config: { ...TEST_CONFIG, ...config }, rng, now: time?.now });
  for (const name of players) {
    const id = name.toLowerCase();
    room.addPlayer({ id, name });
    room.setReady(id, true);
  }
  return room;
}

/** Starts the match and skips the draw animation so the round is in the question phase. */
export function startAndSkipDraw(room, time) {
  room.startMatch(room.hostId);
  time.advance(room.config.drawMs);
}
