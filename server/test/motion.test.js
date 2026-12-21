/**
 * Testes dos utilitários de movimento do cliente (prefers-reduced-motion e interpolação da contagem de pontos).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decodeTextFrame, prefersReducedMotion, scoreStepValue } from '../../client/src/motion.js';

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

test('decodeTextFrame: progresso 1 devolve o texto final e progresso 0 baralha tudo', () => {
  assert.equal(decodeTextFrame('Hunch', 1), 'Hunch');
  assert.equal(decodeTextFrame('Hunch', 2), 'Hunch');
  const f = decodeTextFrame('Hunch', 0, { tick: 3 });
  assert.equal(f.length, 5);
  assert.match(f, /^[A-Z][a-z]{4}$/);
});

test('decodeTextFrame: a meio revela da esquerda para a direita e mantém espaços e comprimento', () => {
  const f = decodeTextFrame('Ab cd', 0.4, { tick: 1 });
  assert.equal(f.length, 5);
  assert.equal(f.slice(0, 2), 'Ab');
  assert.equal(f[2], ' ');
  assert.match(f.slice(3), /^[a-z]{2}$/);
});

test('decodeTextFrame: dígitos rodam só entre 0 e 9 e revelam primeiro o primeiro dígito', () => {
  for (let tick = 0; tick < 20; tick++) assert.match(decodeTextFrame('03', 0, { tick }), /^[0-9]{2}$/);
  const meio = decodeTextFrame('03', 0.5, { tick: 7 });
  assert.equal(meio[0], '0');
  assert.match(meio[1], /[0-9]/);
  // Determinístico: o mesmo passo dá sempre o mesmo resultado
  assert.equal(decodeTextFrame('Hunch', 0.2, { tick: 4 }), decodeTextFrame('Hunch', 0.2, { tick: 4 }));
});
