/**
 * Testes do gestor de salas: códigos, pesquisa sem distinguir maiúsculas e limpeza de salas vazias.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RoomManager } from '../src/game/RoomManager.js';
import { makeBank, TEST_CONFIG } from './helpers.js';

test('room codes are 4 easy-to-read characters and unique', () => {
  const manager = new RoomManager({ bank: makeBank(), config: TEST_CONFIG });
  const codes = new Set();
  for (let i = 0; i < 200; i++) codes.add(manager.create().code);
  assert.equal(codes.size, 200);
  for (const code of codes) assert.match(code, /^[A-HJ-NP-Z2-9]{4}$/);
});

test('rooms are found case-insensitively', () => {
  const manager = new RoomManager({ bank: makeBank(), config: TEST_CONFIG });
  const room = manager.create();
  assert.equal(manager.get(room.code.toLowerCase()), room);
});

test('empty rooms are removed after roomTtlMs, rooms with players are kept', () => {
  let now = 0;
  const manager = new RoomManager({ bank: makeBank(), config: TEST_CONFIG, now: () => now });
  const empty = manager.create();
  const busy = manager.create();
  busy.addPlayer({ id: 'ana-1234', name: 'Ana' });

  manager.sweep();
  now += TEST_CONFIG.roomTtlMs - 1;
  manager.sweep();
  assert.ok(manager.get(empty.code), 'not yet');
  now += 1;
  manager.sweep();
  assert.equal(manager.get(empty.code), undefined);
  assert.ok(manager.get(busy.code));
});
