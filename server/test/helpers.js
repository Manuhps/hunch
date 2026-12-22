/**
 * Ajudas para os testes: configuração de teste, banco de perguntas falso, gerador aleatório previsível,
 * relógio falso e criação de salas com jogadores.
 */
import { mock } from 'node:test';
import { Room } from '../src/game/Room.js';

/** Configuração usada nos testes, com os mesmos valores do jogo real. */
export const TEST_CONFIG = Object.freeze({
  rounds: 5,
  minPlayers: 2,
  maxConsecutiveAttempts: 3,
  hint1Ms: 30_000, // pista 1 aos 30 s, 2 aos 60 s e 3 aos 90 s
  hint2Ms: 30_000,
  hint3Ms: 30_000,
  drawMs: 3_000,
  answerMs: 3_000,
  roundEndMs: 5_000,
  wrongFeedbackMs: 2_000,
  roomTtlMs: 60_000,
});

/** Banco de perguntas falso, com respostas e pistas previsíveis. */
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

/** Gerador aleatório que devolve os valores dados, em ciclo, para o sorteio ser previsível. */
export function sequenceRng(values) {
  let i = 0;
  return () => values[i++ % values.length];
}

/** setTimeout falso e um relógio correspondente para Room.now(). Chamar restore() no afterEach. */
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

/** Uma sala com os jogadores indicados, todos ligados e prontos. */
export function makeRoom({ players = ['Ana', 'Bruno', 'Carla'], config = {}, rng = Math.random, bank = makeBank(), time } = {}) {
  const room = new Room({ code: 'TEST', bank, config: { ...TEST_CONFIG, ...config }, rng, now: time?.now });
  for (const name of players) {
    const id = name.toLowerCase();
    room.addPlayer({ id, name });
    room.setReady(id, true);
  }
  return room;
}

/** Começa a partida e salta a animação do sorteio, para a ronda ficar na fase da pergunta. */
export function startAndSkipDraw(room, time) {
  room.startMatch(room.hostId);
  time.advance(room.config.drawMs);
}
