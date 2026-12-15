/**
 * Testes da regra do pódio da folha de pontos (função pura do cliente).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { podiumLevel } from '../../client/src/podium.js';

test('com 5 ou mais jogadores, as posições 1 a 3 ficam no pódio', () => {
  assert.equal(podiumLevel(1, 6, 5), 'win');
  assert.equal(podiumLevel(2, 6, 4), 'podium');
  assert.equal(podiumLevel(3, 5, 3), 'podium');
  assert.equal(podiumLevel(4, 6, 2), null);
});

test('com 4 ou menos jogadores, só o 1.º fica destacado', () => {
  assert.equal(podiumLevel(1, 4, 3), 'win');
  assert.equal(podiumLevel(2, 4, 2), null);
  assert.equal(podiumLevel(3, 3, 1), null);
});

test('os empates contam pela posição: 1, 1, 3 ficam todos no pódio', () => {
  assert.equal(podiumLevel(1, 5, 4), 'win');
  assert.equal(podiumLevel(1, 5, 4), 'win');
  assert.equal(podiumLevel(3, 5, 2), 'podium');
  // empate no 3.º lugar: posições 1, 2, 3, 3
  assert.equal(podiumLevel(3, 6, 1), 'podium');
});

test('sem pontos não há pódio', () => {
  assert.equal(podiumLevel(1, 6, 0), null);
});
