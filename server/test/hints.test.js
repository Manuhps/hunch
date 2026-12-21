/**
 * Testes das verificações das pistas: fugas da resposta, afirmações falsas (letras, palavras, intervalos) e regras de estilo.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import {
  mainForm,
  mainWords,
  numericAnswer,
  hintConstraints,
  hintLeaks,
  hintFalseClaims,
  hintStyleProblems,
} from '../src/game/hints.js';
import { validateBank, validateHintStyle } from '../src/game/questions.js';

const bankPath = fileURLToPath(new URL('../data/perguntas.json', import.meta.url));
const q = (extra) => ({
  id: 1, pergunta: 'P?', resposta: 'Camberra', tema: 't', dificuldade: 'facil',
  pista1: 'Fica na Oceânia.', pista2: 'Fica no interior do país.', pista3: 'Começa por «C» e tem 8 letras.',
  ...extra,
});

test('mainForm drops brackets and alternative titles, and keeps the article', () => {
  assert.equal(mainForm('Up - Altamente! (Up)'), 'Up');
  assert.equal(mainForm('A pele'), 'A pele');
  assert.equal(mainForm('Tungsténio (ou volfrâmio)'), 'Tungsténio');
  assert.deepEqual(mainWords('Apollo 11'), ['Apollo']);
});

test('numericAnswer reads plain, negative and "cerca de" numbers', () => {
  assert.deepEqual(numericAnswer('206'), { value: 206, unit: '' });
  assert.deepEqual(numericAnswer('-40 graus'), { value: -40, unit: 'graus' });
  assert.deepEqual(numericAnswer('Cerca de 300 000 km/s'), { value: 300000, unit: 'km/s' });
  assert.equal(numericAnswer('Apollo 11'), null);
  assert.equal(numericAnswer('Camberra'), null);
});

test('hintConstraints understands intervals, digits, parity and last digit', () => {
  assert.deepEqual(
    { lo: 200, hi: 250, width: 50 },
    (({ lo, hi, width }) => ({ lo, hi, width }))(hintConstraints('Está entre 200 e 250.')),
  );
  const open = hintConstraints('Está depois de 1986 e antes de 1990 e termina em 9.');
  assert.equal(open.lo, 1987);
  assert.equal(open.hi, 1989);
  assert.equal(open.lastDigit, 9);
  assert.equal(hintConstraints('Tem 3 algarismos.').digits, 3);
  assert.equal(hintConstraints('É ímpar e está entre 2 e 4.').parity, 'odd');
  assert.equal(hintConstraints('É par e está entre 5 e 7.').parity, 'even');
  assert.equal(hintConstraints('Está entre 250 000 e 350 000 km/s.').lo, 250000);
  assert.equal(hintConstraints('É um ano do século XX.').lo, 1901);
  assert.equal(hintConstraints('É um ano da década de 1980.').hi, 1989);
  assert.equal(hintConstraints('É um número negativo.').hi, -1);
});

test('hintLeaks catches the answer, a word of it, or the number', () => {
  assert.equal(hintLeaks('Fica na Oceânia.', 'Camberra'), false);
  assert.equal(hintLeaks('A capital é Camberra.', 'Camberra'), true);
  assert.equal(hintLeaks('Chama-se oceano grande.', 'Oceano Pacífico'), true);
  assert.equal(hintLeaks('Tem 2 palavras e começa por «O».', 'Oceano Pacífico'), false);
  assert.equal(hintLeaks('Fica a norte do Douro.', 'Douro'), true);
  assert.equal(hintLeaks('Está entre 200 e 250.', '206'), false);
  assert.equal(hintLeaks('Termina em 206.', '206'), true);
  assert.equal(hintLeaks('Está entre 205 e 210 e termina em 6.', '206'), false);
  assert.equal(hintLeaks('Está entre 1987 e 1989.', '1989'), true);
  assert.equal(hintLeaks('Tem três lados.', '3'), true);
  assert.equal(hintLeaks('Tem 28 dias.', '8'), false);
  assert.equal(hintLeaks('Varia com o dia.', 'Dia da Terra'), true);
  assert.equal(hintLeaks('Fica em um país.', 'O País de Gales'), true);
  assert.equal(hintLeaks('A flor é lilás.', 'A pele'), false);
});

test('hintFalseClaims checks first letter, letter and word counts, lists and numbers', () => {
  assert.deepEqual(hintFalseClaims('Começa por «C» e tem 8 letras.', 'Camberra'), []);
  assert.equal(hintFalseClaims('Começa por «D» e tem 8 letras.', 'Camberra').length, 1);
  assert.equal(hintFalseClaims('Começa por «C» e tem 7 letras.', 'Camberra').length, 1);
  // os acentos são letras; a verificação da primeira letra ignora os acentos
  assert.deepEqual(hintFalseClaims('Começa por «M» e tem 8 letras.', 'Mercúrio'), []);
  assert.deepEqual(hintFalseClaims('Começa por «A» e tem 6 letras.', 'África'), []);
  assert.deepEqual(hintFalseClaims('Começa por «E» e tem 7 letras.', 'Estribo (no ouvido)'), []);
  assert.equal(hintFalseClaims('Começa por «E» e tem 12 letras.', 'Estribo (no ouvido)').length, 1);
  assert.deepEqual(hintFalseClaims('Tem 2 palavras (6 e 8 letras) e começa por «O».', 'Oceano Pacífico'), []);
  assert.equal(hintFalseClaims('Tem 2 palavras (8 e 6 letras) e começa por «O».', 'Oceano Pacífico').length, 1);
  assert.equal(hintFalseClaims('Tem 3 palavras e começa por «O».', 'Oceano Pacífico').length, 1);
  assert.deepEqual(hintFalseClaims('Tem 2 palavras (1 letra e 4 letras) e começa por «A».', 'A pele'), []);
  assert.deepEqual(hintFalseClaims('Tem 2 palavras (3 e 10 letras, sem contar o hífen).', 'Tim Berners-Lee'), []);
  assert.deepEqual(hintFalseClaims('Começa por «A» e tem 6 letras, seguidas de um número.', 'Apollo 11'), []);
  assert.deepEqual(hintFalseClaims('Está entre 205 e 210 e termina em 6.', '206'), []);
  assert.equal(hintFalseClaims('Está entre 207 e 210.', '206').length, 1);
  assert.equal(hintFalseClaims('Tem 4 algarismos.', '206').length, 1);
  assert.equal(hintFalseClaims('Termina em 7.', '206').length, 1);
  assert.equal(hintFalseClaims('É ímpar e está entre 2 e 4.', '4').length, 1);
  assert.deepEqual(hintFalseClaims('Está entre 295 000 e 305 000 km/s.', 'Cerca de 300 000 km/s'), []);
  assert.equal(hintFalseClaims('Está entre -39 e -30.', '-40 graus').length, 1);
  assert.equal(hintFalseClaims('É um ano da década de 1980.', '1990').length, 1);
  assert.equal(hintFalseClaims('É um ano do século XIX.', '1901').length, 1);
});

test('validateBank rejects hints with a leak or a false claim', () => {
  assert.throws(() => validateBank([q({ pista1: 'Fica na Oceânia, a capital é Camberra.' })]), /pista1 contém a resposta/);
  assert.throws(() => validateBank([q({ pista3: 'Começa por «D» e tem 8 letras.' })]), /pista3 diz algo falso.*não começa por/);
  assert.throws(() => validateBank([q({ pista3: 'Começa por «C» e tem 9 letras.' })]), /pista3 diz algo falso.*tem 8 letras/);
  assert.doesNotThrow(() => validateBank([q()]));
});

test('hintStyleProblems enforces the style of the hints', () => {
  assert.deepEqual(hintStyleProblems(q()), []);
  assert.match(hintStyleProblems(q({ pista1: 'Começa por «C».' })).join('|'), /isso é para a pista 3/);
  assert.match(hintStyleProblems(q({ pista2: 'Tem 8 letras.' })).join('|'), /isso é para a pista 3/);
  assert.match(hintStyleProblems(q({ pista1: 'Fica na Oceânia \u2014 a sul.' })).join('|'), /travessão/);
  assert.match(hintStyleProblems(q({ pista2: 'Fica no sul \u{1F600}.' })).join('|'), /emoji/);
  assert.match(hintStyleProblems(q({ pista3: 'Fica no interior do país.' })).join('|'), /pista3 devia dar/);
});

test('numeric hints must narrow down strictly', () => {
  const n = (extra) => q({ resposta: '206', pista1: 'Tem 3 algarismos.', pista2: 'Está entre 200 e 250.', pista3: 'Está entre 205 e 210 e termina em 6.', ...extra });
  assert.deepEqual(hintStyleProblems(n()), []);
  assert.match(hintStyleProblems(n({ pista2: 'Está entre 0 e 1000.' })).join('|'), /mais apertada/);
  assert.match(hintStyleProblems(n({ pista3: 'Está entre 200 e 250.' })).join('|'), /mais apertada/);
  assert.match(hintStyleProblems(n({ pista1: 'É grande.' })).join('|'), /intervalo ou do número de algarismos/);
});

test('validateHintStyle throws with every problem listed', () => {
  assert.doesNotThrow(() => validateHintStyle([q()]));
  assert.throws(() => validateHintStyle([q({ pista1: 'Tem 8 letras.' }), q({ id: 2, pista3: 'Vazia de dados.' })]), /Pistas fora do estilo[\s\S]*1:[\s\S]*2:/);
});

test('every hint in the real bank is true, narrower than the one before, and has no leak', () => {
  const bank = JSON.parse(readFileSync(bankPath, 'utf8'));
  assert.equal(bank.length, 241);
  const bad = [];
  for (const item of bank) {
    for (const f of ['pista1', 'pista2', 'pista3']) {
      if (hintLeaks(item[f], item.resposta)) bad.push(item.id + ' ' + f + ' leak');
      for (const w of hintFalseClaims(item[f], item.resposta)) bad.push(item.id + ' ' + f + ' ' + w);
    }
    bad.push(...hintStyleProblems(item));
  }
  assert.deepEqual(bad, []);
});

test('in the real bank, pista3 always gives the first letter, the size or a narrow interval', () => {
  const bank = JSON.parse(readFileSync(bankPath, 'utf8'));
  for (const item of bank) {
    const c = hintConstraints(item.pista3);
    const ok = /começa por «/i.test(item.pista3) || c.hasRange || c.lastDigit !== null;
    assert.ok(ok, 'question ' + item.id);
  }
});
