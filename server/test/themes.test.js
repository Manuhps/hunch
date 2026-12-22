/**
 * Testes da funcionalidade "Jogar por temas":
 * - validação dos 13 temas do banco real (>= 25 perguntas cada e pistas válidas);
 * - seleção de tema pelo anfitrião e rejeição para não-anfitrião;
 * - rejeição de temas inválidos, inputs maliciosos e mudanças a meio do jogo;
 * - filtragem de perguntas por tema durante a partida e mudança de tema entre partidas.
 */
import { afterEach, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { PHASES } from '../src/game/Room.js';
import { DEFAULT_THEME, listThemes, loadBank } from '../src/game/questions.js';
import { fakeTime, makeRoom, startAndSkipDraw } from './helpers.js';

const realBankPath = fileURLToPath(new URL('../data/perguntas.json', import.meta.url));

/** Cria um banco de teste com vários temas e contagens controladas. */
function makeThemedBank(spec) {
  const bank = [];
  let id = 1;
  for (const [tema, count] of Object.entries(spec)) {
    for (let i = 0; i < count; i++) {
      bank.push({
        id,
        pergunta: 'Pergunta ' + tema + ' ' + id + '?',
        resposta: 'Resposta ' + id,
        tema,
        dificuldade: 'facil',
        pista1: 'Primeira pista ' + id,
        pista2: 'Segunda pista ' + id,
        pista3: 'Terceira pista ' + id,
      });
      id += 1;
    }
  }
  return bank;
}

describe('jogar por temas', () => {
  let time;
  beforeEach(() => {
    time = fakeTime();
  });
  afterEach(() => time.restore());

  test('todos os 13 temas do banco real têm >= 25 perguntas válidas e passam a validação de pistas', () => {
    const bank = loadBank(realBankPath);
    const themes = listThemes(bank, 5);
    // "Geral" + 13 categorias
    assert.equal(themes.length, 14);
    assert.equal(themes[0].id, DEFAULT_THEME);
    assert.equal(themes[0].label, 'Geral');
    assert.equal(themes[0].count, bank.length);
    for (const t of themes.slice(1)) {
      assert.ok(t.count >= 25, 'tema ' + t.id + ' tem ' + t.count);
      // A etiqueta começa por maiúscula
      assert.equal(t.label[0], t.label[0].toLocaleUpperCase('pt-PT'));
    }
  });

  test('o anfitrião pode mudar o tema no lobby e os outros jogadores não podem', () => {
    const bank = makeThemedBank({ cinema: 6, geografia: 6, Portugal: 5 });
    const room = makeRoom({ bank, time });

    assert.equal(room.theme, DEFAULT_THEME);
    assert.equal(room.viewFor('ana').theme, 'geral');
    assert.equal(room.viewFor('ana').themeLabel, 'Geral');

    // O anfitrião (ana) escolhe cinema
    room.setTheme('ana', 'cinema');
    assert.equal(room.theme, 'cinema');
    assert.equal(room.viewFor('bruno').theme, 'cinema');
    assert.equal(room.viewFor('bruno').themeLabel, 'Cinema');

    // Outro jogador (bruno) tenta mudar: recusado
    assert.throws(() => room.setTheme('bruno', 'geografia'), { code: 'NOT_HOST' });
    assert.equal(room.theme, 'cinema');
  });

  test('rejeita temas inválidos, categorias com poucas perguntas e inputs maliciosos', () => {
    const bank = makeThemedBank({ cinema: 6, raro: 3 });
    const room = makeRoom({ bank, time });

    // "raro" tem menos de 5 perguntas, por isso não entra nos temas disponíveis
    const ids = room.availableThemes().map((t) => t.id);
    assert.ok(ids.includes('cinema'));
    assert.ok(!ids.includes('raro'));

    assert.throws(() => room.setTheme('ana', 'raro'), { code: 'INVALID_THEME' });
    assert.throws(() => room.setTheme('ana', 'nao-existe'), { code: 'INVALID_THEME' });
    assert.throws(() => room.setTheme('ana', '<script>alert(1)</script>'), { code: 'INVALID_THEME' });
    assert.throws(() => room.setTheme('ana', '__proto__'), { code: 'INVALID_THEME' });
    assert.throws(() => room.setTheme('ana', null), { code: 'INVALID_THEME' });
    assert.throws(() => room.setTheme('ana', 123), { code: 'INVALID_THEME' });
    assert.equal(room.theme, DEFAULT_THEME);
  });

  test('não permite mudar o tema a meio de uma partida', () => {
    const bank = makeThemedBank({ cinema: 6, geografia: 6 });
    const room = makeRoom({ bank, time });

    // Em draw
    room.startMatch('ana');
    assert.equal(room.phase, PHASES.DRAW);
    assert.throws(() => room.setTheme('ana', 'cinema'), { code: 'WRONG_PHASE' });

    // Em question
    time.advance(room.config.drawMs);
    assert.equal(room.phase, PHASES.QUESTION);
    assert.throws(() => room.setTheme('ana', 'cinema'), { code: 'WRONG_PHASE' });

    // Em roundEnd
    room.closeQuestion(room.presenterId);
    assert.equal(room.phase, PHASES.ROUND_END);
    assert.throws(() => room.setTheme('ana', 'cinema'), { code: 'WRONG_PHASE' });
  });

  test('uma partida com tema específico devolve apenas perguntas desse tema e sem repetir', () => {
    const bank = makeThemedBank({ cinema: 6, geografia: 6, tecnologia: 6 });
    const room = makeRoom({ bank, time });
    room.setTheme('ana', 'cinema');

    room.startMatch('ana');
    const seenIds = new Set();
    for (let r = 0; r < room.config.rounds; r++) {
      time.advance(room.config.drawMs);
      assert.equal(room.phase, PHASES.QUESTION);
      assert.equal(room.question.data.tema, 'cinema');
      assert.equal(room.viewFor(room.presenterId).question.temaLabel, 'Cinema');
      seenIds.add(room.question.data.id);
      room.closeQuestion(room.presenterId);
      time.advance(room.config.roundEndMs);
    }
    assert.equal(seenIds.size, room.config.rounds);
    assert.equal(room.phase, PHASES.FINISHED);
  });

  test('permite mudar de tema entre partidas na mesma sala e joga com perguntas do novo tema', () => {
    const bank = makeThemedBank({ cinema: 5, Portugal: 5 });
    const room = makeRoom({ bank, time });

    // 1.ª partida em cinema
    room.setTheme('ana', 'cinema');
    room.startMatch('ana');
    for (let r = 0; r < room.config.rounds; r++) {
      time.advance(room.config.drawMs);
      assert.equal(room.question.data.tema, 'cinema');
      room.closeQuestion(room.presenterId);
      time.advance(room.config.roundEndMs);
    }
    assert.equal(room.phase, PHASES.FINISHED);
    // Ainda em FINISHED não pode mudar o tema
    assert.throws(() => room.setTheme('ana', 'Portugal'), { code: 'WRONG_PHASE' });

    // Nova partida -> volta ao lobby e muda para Portugal
    room.newMatch('ana');
    assert.equal(room.phase, PHASES.LOBBY);
    room.setTheme('ana', 'Portugal');
    assert.equal(room.theme, 'Portugal');

    room.startMatch('ana');
    for (let r = 0; r < room.config.rounds; r++) {
      time.advance(room.config.drawMs);
      assert.equal(room.question.data.tema, 'Portugal');
      room.closeQuestion(room.presenterId);
      time.advance(room.config.roundEndMs);
    }
    assert.equal(room.phase, PHASES.FINISHED);
  });
});
