/**
 * Banco de perguntas: leitura, validação e escolha de perguntas sem repetir. Um banco inválido faz o
 * servidor falhar logo ao arrancar, em vez de falhar a meio de uma partida.
 */
import { readFileSync } from 'node:fs';
import { hintFalseClaims, hintLeaks, hintStyleProblems } from './hints.js';

/** Campos obrigatórios de cada pergunta, incluindo as três pistas. */
const REQUIRED_FIELDS = ['pergunta', 'resposta', 'tema', 'dificuldade', 'pista1', 'pista2', 'pista3'];

/** Valores de dificuldade aceites no banco (os mesmos que a base de dados aceita em questions.difficulty). */
export const ALLOWED_DIFFICULTIES = Object.freeze(['facil', 'intermedia', 'dificil']);

/** Minúsculas e sem acentos, para "Vénus" e "venus" serem iguais. */
export function normalize(text) {
  return String(text)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

/** O núcleo de uma resposta: sem o texto entre parênteses e sem o artigo inicial. */
export function answerCore(answer) {
  return normalize(answer)
    .replace(/\(.*?\)/g, '')
    .replace(/^(o|a|os|as)\s+/, '')
    .trim();
}

/** Verdadeiro quando a pista contém a resposta como palavra ou expressão inteira (não como parte de outra palavra). */
export function hintRevealsAnswer(hint, answer) {
  const core = answerCore(answer);
  if (!core) return false;
  const escaped = core.replace(/[.*+?^$\{}()|[\]\\]/g, '\\$&');
  return new RegExp('(^|[^\\p{L}\\p{N}])' + escaped + '($|[^\\p{L}\\p{N}])', 'u').test(normalize(hint));
}

/**
 * Verifica ids, campos obrigatórios, pistas repetidas, pistas que revelam a resposta e afirmações falsas
 * nas pistas. Lança um erro com todos os problemas encontrados, para um banco estragado falhar logo ao arrancar.
 */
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
    // A dificuldade tem de ser exatamente um dos valores permitidos (um campo vazio já é assinalado acima).
    if (typeof q.dificuldade === 'string' && q.dificuldade.trim() !== '' && !ALLOWED_DIFFICULTIES.includes(q.dificuldade)) {
      problems.push(q.id + ': dificuldade inválida "' + q.dificuldade + '"');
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
   * O banco real também tem de seguir o estilo das pistas: da mais vaga para a mais forte, relativas,
 * e com todas as afirmações que se conseguem calcular verificadas.
 */
export function validateHintStyle(bank) {
  const problems = bank.flatMap((q) => hintStyleProblems(q));
  if (problems.length) throw new Error('Pistas fora do estilo:\n' + problems.join('\n'));
  return bank;
}

/** Lê o ficheiro JSON do banco e valida-o (estrutura e estilo das pistas). */
export function loadBank(path) {
  return validateHintStyle(validateBank(JSON.parse(readFileSync(path, 'utf8'))));
}

/** Baralha uma cópia pelo método de Fisher e Yates. rng devolve um número em [0, 1). */
export function shuffle(items, rng = Math.random) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Escolhe "count" perguntas distintas. As perguntas cujo id está em usedIds só são usadas quando já não
 * há suficientes por usar; os ids em exclude nunca são usados.
 */
export function pickQuestions(bank, { count, usedIds = new Set(), exclude = new Set(), rng = Math.random }) {
  const allowed = bank.filter((q) => !exclude.has(q.id));
  const unused = allowed.filter((q) => !usedIds.has(q.id));
  if (unused.length >= count) return shuffle(unused, rng).slice(0, count);
  const used = allowed.filter((q) => usedIds.has(q.id));
  return [...shuffle(unused, rng), ...shuffle(used, rng)].slice(0, count);
}

/** Escolha aleatória uniforme, por exemplo para o sorteio do apresentador. Pode repetir entre rondas. */
export function randomItem(items, rng = Math.random) {
  if (items.length === 0) return undefined;
  return items[Math.floor(rng() * items.length)];
}

/** Dificuldade por omissão: junta perguntas de todas as dificuldades. */
export const DIFFICULTY_ALL = 'todas';

/** Valores aceites para a dificuldade escolhida no lobby. */
export const ALLOWED_DIFFICULTY_CHOICES = Object.freeze([DIFFICULTY_ALL, ...ALLOWED_DIFFICULTIES]);

/** Nome da dificuldade escolhida para mostrar na interface. */
export function difficultyChoiceLabel(difficulty) {
  const labels = { todas: 'Todas', facil: 'Fácil', intermedia: 'Intermédia', dificil: 'Difícil' };
  return labels[difficulty] ?? 'Todas';
}

/**
 * Filtra o banco pela dificuldade escolhida. Para "todas" (ou sem valor), devolve o banco recebido.
 */
export function filterBankByDifficulty(bank, difficulty) {
  if (!difficulty || difficulty === DIFFICULTY_ALL) return bank;
  return bank.filter((q) => q.dificuldade === difficulty);
}

/** Filtra o banco pelo tema e pela dificuldade escolhidos. */
export function filterBank(bank, theme, difficulty) {
  return filterBankByDifficulty(filterBankByTheme(bank, theme), difficulty);
}

/** Tema por omissão: junta todas as perguntas do banco. */
export const DEFAULT_THEME = 'geral';

/**
 * Formata o nome de um tema para mostrar na interface (primeira letra maiúscula em pt-PT).
 * Ex.: "ciência" -> "Ciência", "Portugal" -> "Portugal", "geral" -> "Geral".
 */
export function themeLabel(theme) {
  const clean = String(theme ?? '').trim();
  if (!clean) return 'Geral';
  return clean.charAt(0).toLocaleUpperCase('pt-PT') + clean.slice(1);
}

/**
 * Devolve os temas jogáveis a partir do banco de perguntas: "Geral" primeiro, seguido das categorias
 * ordenadas alfabeticamente em pt-PT que tenham pelo menos minQuestions perguntas.
 */
export function listThemes(bank, minQuestions = 1) {
  const counts = new Map();
  for (const q of bank) {
    counts.set(q.tema, (counts.get(q.tema) ?? 0) + 1);
  }
  const categories = [...counts.entries()]
    .filter(([, count]) => count >= minQuestions)
    .map(([id, count]) => ({ id, label: themeLabel(id), count }))
    .sort((a, b) => a.label.localeCompare(b.label, 'pt'));
  return [{ id: DEFAULT_THEME, label: themeLabel(DEFAULT_THEME), count: bank.length }, ...categories];
}

/**
 * Filtra o banco pelo tema escolhido. Para "geral", devolve todas as perguntas.
 */
export function filterBankByTheme(bank, theme) {
  if (!theme || theme === DEFAULT_THEME) return bank;
  return bank.filter((q) => q.tema === theme);
}
