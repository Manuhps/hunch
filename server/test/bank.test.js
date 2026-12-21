/**
 * Teste do banco de perguntas real: tem de carregar, ter 241 perguntas com ids únicos,
 * três pistas diferentes e pelo menos 15 perguntas em cada um dos 13 temas.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { loadBank } from '../src/game/questions.js';

const path = fileURLToPath(new URL('../data/perguntas.json', import.meta.url));

test('the real question bank is valid: 241 questions, unique ids, three hints each and >= 15 per theme', () => {
  const bank = loadBank(path); // lança um erro se houver algum problema
  assert.equal(bank.length, 241);
  assert.equal(new Set(bank.map((q) => q.id)).size, 241);
  const counts = new Map();
  for (const q of bank) {
    counts.set(q.tema, (counts.get(q.tema) ?? 0) + 1);
    assert.notEqual(q.pista1, q.pista2, 'question ' + q.id);
    assert.equal(typeof q.pista3, 'string', 'question ' + q.id + ' has a third hint');
    assert.ok(q.pista3.trim().length > 0, 'question ' + q.id);
    assert.ok(q.pista3 !== q.pista1 && q.pista3 !== q.pista2, 'question ' + q.id + ': pista3 is new');
  }
  assert.equal(counts.size, 13, 'devem existir 13 categorias');
  for (const [tema, count] of counts) {
    assert.ok(count >= 15, 'tema "' + tema + '" precisa de pelo menos 15 perguntas (tem ' + count + ')');
  }
});
