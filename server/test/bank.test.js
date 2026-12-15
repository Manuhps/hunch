/**
 * Teste do banco de perguntas real: tem de carregar, ter 150 perguntas com ids únicos e três pistas diferentes.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { loadBank } from '../src/game/questions.js';

const path = fileURLToPath(new URL('../data/perguntas.json', import.meta.url));

test('the real question bank is valid: 150 questions, unique ids, three hints each', () => {
  const bank = loadBank(path); // lança um erro se houver algum problema
  assert.equal(bank.length, 150);
  assert.equal(new Set(bank.map((q) => q.id)).size, 150);
  for (const q of bank) {
    assert.notEqual(q.pista1, q.pista2, 'question ' + q.id);
    assert.equal(typeof q.pista3, 'string', 'question ' + q.id + ' has a third hint');
    assert.ok(q.pista3.trim().length > 0, 'question ' + q.id);
    assert.ok(q.pista3 !== q.pista1 && q.pista3 !== q.pista2, 'question ' + q.id + ': pista3 is new');
  }
});
