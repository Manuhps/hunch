import { readFileSync } from 'node:fs';
import { hintFalseClaims, hintLeaks, hintStyleProblems } from './hints.js';

const REQUIRED_FIELDS = ['pergunta', 'resposta', 'tema', 'dificuldade', 'pista1', 'pista2', 'pista3'];

/** Lowercase and strip accents, so "Vénus" and "venus" compare equal. */
export function normalize(text) {
  return String(text)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

/** The core of an answer: without the text in brackets and without a leading article. */
export function answerCore(answer) {
  return normalize(answer)
    .replace(/\(.*?\)/g, '')
    .replace(/^(o|a|os|as)\s+/, '')
    .trim();
}

/** True when the hint contains the answer as a whole word or phrase. */
export function hintRevealsAnswer(hint, answer) {
  const core = answerCore(answer);
  if (!core) return false;
  const escaped = core.replace(/[.*+?^$\{}()|[\]\\]/g, '\\$&');
  return new RegExp('(^|[^\\p{L}\\p{N}])' + escaped + '($|[^\\p{L}\\p{N}])', 'u').test(normalize(hint));
}

/** Throws with every problem found, so a broken question bank fails fast at startup. */
export function validateBank(bank) {
  const problems = [];
  if (!Array.isArray(bank) || bank.length === 0) {
    throw new Error('O banco de perguntas tem de ser uma lista não vazia.');
  }
  const ids = new Set();
  for (const q of bank) {
    if (!Number.isInteger(q.id)) problems.push('Pergunta sem id numérico: ' + JSON.stringify(q).slice(0, 60));
    if (ids.has(q.id)) problems.push('id repetido: ' + q.id);
    ids.add(q.id);
    for (const field of REQUIRED_FIELDS) {
      if (typeof q[field] !== 'string' || q[field].trim() === '') problems.push(q.id + ': campo vazio "' + field + '"');
    }
    const hints = ['pista1', 'pista2', 'pista3'];
    for (let i = 0; i < hints.length; i++) {
      for (let j = i + 1; j < hints.length; j++) {
        if (q[hints[i]] && q[hints[i]] === q[hints[j]]) problems.push(q.id + ': ' + hints[i] + ' igual à ' + hints[j]);
      }
    }
    for (const field of ['pista1', 'pista2', 'pista3']) {
      if (!q[field] || !q.resposta) continue;
      if (hintRevealsAnswer(q[field], q.resposta) || hintLeaks(q[field], q.resposta)) {
        problems.push(q.id + ': a ' + field + ' contém a resposta');
      }
      for (const wrong of hintFalseClaims(q[field], q.resposta)) {
        problems.push(q.id + ': a ' + field + ' diz algo falso (' + wrong + ')');
      }
    }
  }
  if (problems.length) throw new Error('Banco de perguntas inválido:\n' + problems.join('\n'));
  return bank;
}

/**
 * The real question bank must also follow the style of the hints: from vague
 * to strong, relative, and with every claim that can be computed checked.
 */
export function validateHintStyle(bank) {
  const problems = bank.flatMap((q) => hintStyleProblems(q));
  if (problems.length) throw new Error('Pistas fora do estilo:\n' + problems.join('\n'));
  return bank;
}

export function loadBank(path) {
  return validateHintStyle(validateBank(JSON.parse(readFileSync(path, 'utf8'))));
}

/** Fisher–Yates shuffle on a copy. rng returns a number in [0, 1). */
export function shuffle(items, rng = Math.random) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Picks "count" distinct questions. Questions whose id is in usedIds are only
 * used when there are not enough unused ones left; ids in exclude are never used.
 */
export function pickQuestions(bank, { count, usedIds = new Set(), exclude = new Set(), rng = Math.random }) {
  const allowed = bank.filter((q) => !exclude.has(q.id));
  const unused = allowed.filter((q) => !usedIds.has(q.id));
  if (unused.length >= count) return shuffle(unused, rng).slice(0, count);
  const used = allowed.filter((q) => usedIds.has(q.id));
  return [...shuffle(unused, rng), ...shuffle(used, rng)].slice(0, count);
}

/** Uniform random pick, e.g. for the presenter draw. Repeats across rounds are allowed. */
export function randomItem(items, rng = Math.random) {
  if (items.length === 0) return undefined;
  return items[Math.floor(rng() * items.length)];
}
