/**
 * Testes dos utilitários de movimento do cliente (prefers-reduced-motion e interpolação da contagem de pontos).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { prefersReducedMotion, scoreStepValue } from '../../client/src/motion.js';

test('prefersReducedMotion lê o estado do matchMedia e devolve false sem browser', () => {
  assert.equal(prefersReducedMotion(null), false);
  assert.equal(prefersReducedMotion(() => ({ matches: true })), true);
  assert.equal(prefersReducedMotion(() => ({ matches: false })), false);
});

test('scoreStepValue interpola suavemente entre o valor inicial e final e fixa nos extremos', () => {
  assert.equal(scoreStepValue(0, 5, 0), 0);
  assert.equal(scoreStepValue(0, 5, 1), 5);
  assert.equal(scoreStepValue(0, 5, 1.5), 5);
  assert.equal(scoreStepValue(3, 3, 0.5), 3);
  const mid = scoreStepValue(0, 10, 0.5);
  // Curva ease-out cúbica a 50% já passou de metade do caminho
  assert.ok(mid > 5 && mid < 10, 'esperado entre 6 e 9, obtido ' + mid);
});
