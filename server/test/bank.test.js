import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { loadBank } from '../src/game/questions.js';

const path = fileURLToPath(new URL('../data/perguntas.json', import.meta.url));

test('the real question bank is valid: 150 questions, unique ids, two hints each', () => {
  const bank = loadBank(path); // throws on any problem
  assert.equal(bank.length, 150);
  assert.equal(new Set(bank.map((q) => q.id)).size, 150);
  for (const q of bank) {
    assert.notEqual(q.pista1, q.pista2, 'question ' + q.id);
  }
});
