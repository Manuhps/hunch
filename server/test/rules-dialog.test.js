/**
 * Testes do pop-up das regras: ciclo do foco e clique simples no link.
 * As funções vivem no cliente (rulesFocus.js) e são testadas aqui como o motion.js.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isPlainLeftClick, wrapFocusIndex } from '../../client/src/rulesFocus.js';

test('wrapFocusIndex: Tab no último volta ao primeiro e Shift+Tab no primeiro vai ao último', () => {
  assert.equal(wrapFocusIndex(2, 3, false), 0);
  assert.equal(wrapFocusIndex(0, 3, true), 2);
  assert.equal(wrapFocusIndex(0, 3, false), 1);
  assert.equal(wrapFocusIndex(1, 3, true), 0);
});

test('wrapFocusIndex: sem controlos devolve -1; foco fora do painel entra no primeiro ou no último', () => {
  assert.equal(wrapFocusIndex(0, 0, false), -1);
  assert.equal(wrapFocusIndex(-1, 4, false), 0);
  assert.equal(wrapFocusIndex(-1, 4, true), 3);
});

test('isPlainLeftClick: só o clique esquerdo sem modificadores abre o pop-up', () => {
  assert.equal(isPlainLeftClick({ button: 0 }), true);
  assert.equal(isPlainLeftClick({ button: 0, metaKey: true }), false);
  assert.equal(isPlainLeftClick({ button: 0, ctrlKey: true }), false);
  assert.equal(isPlainLeftClick({ button: 0, shiftKey: true }), false);
  assert.equal(isPlainLeftClick({ button: 0, altKey: true }), false);
  assert.equal(isPlainLeftClick({ button: 1 }), false);
  assert.equal(isPlainLeftClick({ button: 0, defaultPrevented: true }), false);
  assert.equal(isPlainLeftClick(null), false);
});
