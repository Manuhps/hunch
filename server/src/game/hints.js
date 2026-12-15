/**
 * Checks for the three hints of each question.
 *
 * The hints are "relative": they narrow the answer down without telling a new
 * fact. Hint 1 is vague (continent, century, type), hint 2 is tighter
 * (neighbour, decade, interval) and hint 3 is almost there (first letter,
 * number of letters, narrow interval). Everything that can be computed from
 * the stored answer (letters, word counts, intervals, parity, last digit) is
 * checked here, so a wrong hint stops the server from starting.
 */

const STOPWORDS = new Set([
  'de', 'da', 'do', 'das', 'dos', 'e', 'o', 'a', 'os', 'as', 'um', 'uma', 'em', 'no', 'na', 'nos', 'nas',
  'ou', 'com', 'por', 'para', 'sem', 'que', 'ao',
]);

const NUMBER_WORDS = {
  0: 'zero', 1: 'um', 2: 'dois', 3: 'tres', 4: 'quatro', 5: 'cinco', 6: 'seis', 7: 'sete', 8: 'oito', 9: 'nove',
  10: 'dez', 11: 'onze', 12: 'doze', 13: 'treze', 14: 'catorze', 15: 'quinze', 16: 'dezasseis', 17: 'dezassete',
  18: 'dezoito', 19: 'dezanove', 20: 'vinte',
};

// "250 000" (groups of three) or a plain number, optionally negative.
const NUM = String.raw`-?\d{1,3}(?: \d{3})+|-?\d+`;

const toNumber = (text) => Number(text.replace(/ /g, ''));

/** Lowercase, no accents. */
export function norm(text) {
  return String(text).normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

/** Words and numbers of a text, normalised. */
export function tokens(text) {
  return norm(text).match(/[\p{L}\p{N}]+/gu) ?? [];
}

/**
 * The main accepted form of an answer, as written: without the text in
 * brackets and without alternative titles after " - ". The letter and word
 * hints are computed from this form.
 */
export function mainForm(answer) {
  return String(answer)
    .normalize('NFC')
    .replace(/\([^)]*\)/g, ' ')
    .split(/\s+-\s+/)[0]
    .replace(/\s+/g, ' ')
    .trim();
}

/** Words of the main form that contain at least one letter. */
export function mainWords(answer) {
  return mainForm(answer).split(' ').filter((w) => /\p{L}/u.test(w));
}

export function letterCount(word) {
  return [...word.matchAll(/\p{L}/gu)].length;
}

/** Numeric answers such as "206", "-40 graus" or "Cerca de 300 000 km/s". */
export function numericAnswer(answer) {
  const m = String(answer).trim().match(/^(?:cerca de\s+)?(-?\d(?:[\d ]*\d)?)(?:\s+(\S.*))?$/i);
  if (!m) return null;
  return { value: toNumber(m[1]), unit: m[2] ?? '' };
}

function numbersIn(hint) {
  return [...hint.matchAll(new RegExp(NUM, 'g'))].map((m) => toNumber(m[0]));
}

const ROMAN = { I: 1, V: 5, X: 10, L: 50, C: 100 };
function romanToNumber(text) {
  let total = 0;
  for (let i = 0; i < text.length; i++) {
    const v = ROMAN[text[i]];
    total += v < (ROMAN[text[i + 1]] ?? 0) ? -v : v;
  }
  return total;
}

/**
 * What a hint says about a number: an interval, a digit count, parity and
 * last digit. Fields stay null when the hint says nothing about them.
 */
export function hintConstraints(hint) {
  let lo = -Infinity;
  let hi = Infinity;
  let hasRange = false;
  const tighten = (a, b) => {
    lo = Math.max(lo, a);
    hi = Math.min(hi, b);
    hasRange = true;
  };
  const first = (re) => hint.match(new RegExp(re, 'i'));

  let m = first('entre (' + NUM + ') e (' + NUM + ')');
  if (m) tighten(toNumber(m[1]), toNumber(m[2]));
  m = first('maior do que (' + NUM + ')');
  if (m) tighten(toNumber(m[1]) + 1, Infinity);
  m = first('menor do que (' + NUM + ')');
  if (m) tighten(-Infinity, toNumber(m[1]) - 1);
  m = first('depois de (' + NUM + ')');
  if (m) tighten(toNumber(m[1]) + 1, Infinity);
  m = first('antes de (' + NUM + ')');
  if (m) tighten(-Infinity, toNumber(m[1]) - 1);
  m = first('menos de (' + NUM + ')');
  if (m) tighten(-Infinity, toNumber(m[1]) - 1);
  m = first('século ([IVXLC]+)');
  if (m && m[1] === m[1].toUpperCase()) {
    const c = romanToNumber(m[1]);
    tighten((c - 1) * 100 + 1, c * 100);
  }
  m = first('década de (\\d{4})');
  if (m) tighten(Number(m[1]), Number(m[1]) + 9);
  const words = tokens(hint);
  if (words.includes('negativo')) tighten(-Infinity, -1);

  const digitsMatch = first('(\\d+) algarismos?');
  const digits = digitsMatch ? Number(digitsMatch[1]) : null;
  let parity = null;
  if (words.includes('impar')) parity = 'odd';
  else if (words.includes('par')) parity = 'even';
  const lastMatch = first('termina em (\\d)');
  const lastDigit = lastMatch ? Number(lastMatch[1]) : null;

  let width = null;
  if (hasRange) width = hi - lo;
  else if (digits !== null) width = 10 ** digits - (digits === 1 ? 0 : 10 ** (digits - 1));
  return { lo, hi, hasRange, digits, parity, lastDigit, width };
}

/** True when the hint contains the answer, or a word or number of it. */
export function hintLeaks(hint, answer) {
  const numeric = numericAnswer(answer);
  if (numeric) {
    const abs = Math.abs(numeric.value);
    if (numbersIn(hint).some((n) => Math.abs(n) === abs)) return true;
    const word = NUMBER_WORDS[abs];
    return Boolean(word && tokens(hint).includes(word));
  }
  let banned = tokens(answer).filter((t) => !STOPWORDS.has(t));
  if (banned.length === 0) banned = tokens(answer);
  const single = banned.length === 1;
  const inHint = new Set(tokens(hint));
  return banned.some((t) => (t.length >= 3 || /^\d{2,}$/.test(t) || single) && inHint.has(t));
}

/** Everything a hint says about the answer that can be computed, and is wrong. */
export function hintFalseClaims(hint, answer) {
  const problems = [];
  const numeric = numericAnswer(answer);
  if (numeric) {
    const abs = Math.abs(numeric.value);
    const c = hintConstraints(hint);
    if (c.hasRange && !(numeric.value >= c.lo && numeric.value <= c.hi)) problems.push('o intervalo não inclui ' + numeric.value);
    if (c.digits !== null && String(abs).length !== c.digits) problems.push('o número de algarismos não é ' + c.digits);
    if (c.parity === 'odd' && abs % 2 !== 1) problems.push('a resposta não é ímpar');
    if (c.parity === 'even' && abs % 2 !== 0) problems.push('a resposta não é par');
    if (c.lastDigit !== null && abs % 10 !== c.lastDigit) problems.push('o último algarismo não é ' + c.lastDigit);
    return problems;
  }

  const main = mainForm(answer);
  const words = mainWords(answer);
  const compact = (text) => norm(text).replace(/[^\p{L}\p{N}]/gu, '');
  const start = hint.match(/começa por «([^»]+)»/i);
  if (start && !compact(main).startsWith(compact(start[1]))) problems.push('não começa por «' + start[1] + '»');
  const total = hint.match(/tem (\d+) letras/i);
  if (total) {
    const n = words.reduce((sum, w) => sum + letterCount(w), 0);
    if (n !== Number(total[1])) problems.push('tem ' + n + ' letras e não ' + total[1]);
  }
  const wordCount = hint.match(/tem (\d+) palavras/i);
  if (wordCount && words.length !== Number(wordCount[1])) problems.push('tem ' + words.length + ' palavras e não ' + wordCount[1]);
  const list = hint.match(/\(([^)]*\bletras?\b[^)]*)\)/);
  if (list) {
    const said = (list[1].match(/\d+/g) ?? []).map(Number);
    const real = words.map(letterCount);
    if (said.join(',') !== real.join(',')) problems.push('as letras por palavra são ' + real.join(', ') + ' e não ' + said.join(', '));
  }
  return problems;
}

const LETTER_HINT = /começa por «|\bletras?\b|\bpalavras\b/i;

/**
 * Style rules of the hints: progressive, relative, no dashes, no emoji.
 * Returns a list of problems (empty when the question is fine).
 */
export function hintStyleProblems(q) {
  const problems = [];
  const hints = [q.pista1, q.pista2, q.pista3];
  hints.forEach((hint, i) => {
    const label = q.id + ': a pista' + (i + 1);
    if (/[\u2014\u2013]/.test(hint)) problems.push(label + ' tem um travessão');
    if (/\p{Extended_Pictographic}/u.test(hint)) problems.push(label + ' tem emoji');
    if (i < 2 && LETTER_HINT.test(hint)) problems.push(label + ' dá letras ou palavras: isso é para a pista 3');
  });

  const numeric = numericAnswer(q.resposta);
  const c3 = hintConstraints(q.pista3);
  const verifiable = /começa por «/i.test(q.pista3) || /tem \d+ letras/i.test(q.pista3) || c3.hasRange || c3.lastDigit !== null;
  if (!verifiable) problems.push(q.id + ': a pista3 devia dar a primeira letra, o tamanho ou um intervalo apertado');

  if (numeric) {
    const widths = hints.map((h) => hintConstraints(h).width);
    if (widths.some((w) => w === null)) {
      problems.push(q.id + ': todas as pistas de um número precisam de um intervalo ou do número de algarismos');
    } else if (!(widths[0] > widths[1] && widths[1] > widths[2])) {
      problems.push(q.id + ': cada pista tem de ser mais apertada do que a anterior');
    }
  }
  return problems;
}
