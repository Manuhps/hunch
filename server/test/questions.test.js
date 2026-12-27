/**
 * Testes da validação do banco de perguntas, da escolha de perguntas sem repetir e da deteção de pistas que revelam a resposta.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hintRevealsAnswer, pickQuestions, randomItem, shuffle, validateBank } from '../src/game/questions.js';
import { makeBank, sequenceRng } from './helpers.js';

test('shuffle keeps every element and does not change the input', () => {
  const input = [1, 2, 3, 4, 5];
  const result = shuffle(input, sequenceRng([0.1, 0.7, 0.3, 0.9]));
  assert.deepEqual(input, [1, 2, 3, 4, 5]);
  assert.deepEqual([...result].sort(), [1, 2, 3, 4, 5]);
});

test('pickQuestions returns distinct questions and skips used ones while possible', () => {
  const bank = makeBank(10);
  const usedIds = new Set([1, 2, 3, 4, 5]);
  const picked = pickQuestions(bank, { count: 5, usedIds });
  assert.equal(new Set(picked.map((q) => q.id)).size, 5);
  assert.ok(picked.every((q) => !usedIds.has(q.id)));
});

test('pickQuestions falls back to used questions only when unused ones run out', () => {
  const bank = makeBank(6);
  const usedIds = new Set([1, 2, 3, 4]);
  const picked = pickQuestions(bank, { count: 4, usedIds });
  const ids = picked.map((q) => q.id);
  assert.equal(new Set(ids).size, 4);
  assert.ok(ids.includes(5) && ids.includes(6), 'both unused questions must be included');
});

test('pickQuestions never returns excluded questions', () => {
  const bank = makeBank(5);
  for (let i = 0; i < 50; i++) {
    const [q] = pickQuestions(bank, { count: 1, exclude: new Set([1, 2, 3, 4]) });
    assert.equal(q.id, 5);
  }
});

test('randomItem picks according to the rng and allows repeats', () => {
  const items = ['a', 'b', 'c'];
  assert.equal(randomItem(items, () => 0), 'a');
  assert.equal(randomItem(items, () => 0.99), 'c');
  assert.equal(randomItem(items, () => 0), 'a');
  assert.equal(randomItem([], () => 0), undefined);
});

test('hintRevealsAnswer ignores accents, case and the bracketed part of the answer', () => {
  assert.equal(hintRevealsAnswer('Fica perto de VENUS.', 'Vénus'), true);
  assert.equal(hintRevealsAnswer('É uma capital europeia.', 'Roma'), false);
  assert.equal(hintRevealsAnswer('Tem 28 dias.', '8'), false, 'whole words only');
  assert.equal(hintRevealsAnswer('Está no ouvido médio.', 'Estribo (no ouvido)'), false);
});

test('validateBank reports duplicates, empty fields and hints that give the answer away', () => {
  const bank = makeBank(3);
  bank[1].id = 1;
  bank[2].pista2 = '';
  bank[0].pista1 = 'É a Resposta 1, claro.';
  assert.throws(() => validateBank(bank), (err) => {
    assert.match(err.message, /id repetido: 1/);
    assert.match(err.message, /campo vazio "pista2"/);
    assert.match(err.message, /pista1 contém a resposta/);
    return true;
  });
});

test('validateBank rejects a difficulty outside facil, intermedia and dificil', () => {
  // As três dificuldades válidas passam.
  for (const dificuldade of ['facil', 'intermedia', 'dificil']) {
    const bank = makeBank(2);
    bank[0].dificuldade = dificuldade;
    assert.equal(validateBank(bank), bank);
  }
  // Um valor desconhecido, com acento ou com maiúsculas é recusado.
  for (const dificuldade of ['medio', 'fácil', 'Facil', 'muito dificil']) {
    const bank = makeBank(2);
    bank[1].dificuldade = dificuldade;
    assert.throws(() => validateBank(bank), /dificuldade inválida/, 'dificuldade: ' + dificuldade);
  }
});
