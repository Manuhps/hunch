/**
 * Verificações das três pistas de cada pergunta.
 *
 * As pistas são "relativas": estreitam a resposta sem dizer um facto novo.
 * A pista 1 é vaga (continente, século, tipo), a pista 2 é mais apertada
 * (vizinho, década, intervalo) e a pista 3 está quase lá (primeira letra,
 * número de letras, intervalo curto). Tudo o que se consegue calcular a partir
 * da resposta guardada (letras, número de palavras, intervalos, paridade, último algarismo)
 * é verificado aqui, por isso uma pista errada impede o servidor de arrancar.
 */

/** Palavras sem valor para identificar a resposta: não contam como fuga da resposta. */
const STOPWORDS = new Set([
  'de', 'da', 'do', 'das', 'dos', 'e', 'o', 'a', 'os', 'as', 'um', 'uma', 'em', 'no', 'na', 'nos', 'nas',
  'ou', 'com', 'por', 'para', 'sem', 'que', 'ao',
]);

/** Números pequenos por extenso, para detetar uma pista que diga o número por palavras. */
const NUMBER_WORDS = {
  0: 'zero', 1: 'um', 2: 'dois', 3: 'tres', 4: 'quatro', 5: 'cinco', 6: 'seis', 7: 'sete', 8: 'oito', 9: 'nove',
  10: 'dez', 11: 'onze', 12: 'doze', 13: 'treze', 14: 'catorze', 15: 'quinze', 16: 'dezasseis', 17: 'dezassete',
  18: 'dezoito', 19: 'dezanove', 20: 'vinte',
};

// "250 000" (grupos de três) ou um número simples, com ou sem sinal negativo.
const NUM = String.raw`-?\d{1,3}(?: \d{3})+|-?\d+`;

const toNumber = (text) => Number(text.replace(/ /g, ''));

/** Minúsculas, sem acentos. */
export function norm(text) {
  return String(text).normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

/** Palavras e números de um texto, normalizados. */
export function tokens(text) {
  return norm(text).match(/[\p{L}\p{N}]+/gu) ?? [];
}

/**
 * A forma principal aceite de uma resposta, tal como está escrita: sem o texto entre
 * parênteses e sem títulos alternativos depois de " - ". As pistas de letras e de palavras
 * são calculadas a partir desta forma.
 */
export function mainForm(answer) {
  return String(answer)
    .normalize('NFC')
    .replace(/\([^)]*\)/g, ' ')
    .split(/\s+-\s+/)[0]
    .replace(/\s+/g, ' ')
    .trim();
}

/** Palavras da forma principal que têm pelo menos uma letra (os números, como em "Apollo 11", ficam de fora). */
export function mainWords(answer) {
  return mainForm(answer).split(' ').filter((w) => /\p{L}/u.test(w));
}

/** Número de letras de uma palavra: os acentos contam e o hífen não. */
export function letterCount(word) {
  return [...word.matchAll(/\p{L}/gu)].length;
}

/** Respostas numéricas como "206", "-40 graus" ou "Cerca de 300 000 km/s". */
export function numericAnswer(answer) {
  const m = String(answer).trim().match(/^(?:cerca de\s+)?(-?\d(?:[\d ]*\d)?)(?:\s+(\S.*))?$/i);
  if (!m) return null;
  return { value: toNumber(m[1]), unit: m[2] ?? '' };
}

/** Todos os números que aparecem numa pista. */
function numbersIn(hint) {
  return [...hint.matchAll(new RegExp(NUM, 'g'))].map((m) => toNumber(m[0]));
}

const ROMAN = { I: 1, V: 5, X: 10, L: 50, C: 100 };
/** Converte um número romano (séculos) num número. */
function romanToNumber(text) {
  let total = 0;
  for (let i = 0; i < text.length; i++) {
    const v = ROMAN[text[i]];
    total += v < (ROMAN[text[i + 1]] ?? 0) ? -v : v;
  }
  return total;
}

/**
 * O que uma pista diz sobre um número: um intervalo, o número de algarismos, a paridade e
 * o último algarismo. Os campos ficam a null quando a pista não diz nada sobre eles.
 * A largura (width) serve para confirmar que cada pista é mais apertada do que a anterior.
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

/** Verdadeiro quando a pista contém a resposta, ou uma palavra ou número dela. */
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

/** Tudo o que uma pista diz sobre a resposta que se consegue calcular e está errado. */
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

/** Pistas que falam de letras ou palavras: só são permitidas na pista 3. */
const LETTER_HINT = /começa por «|\bletras?\b|\bpalavras\b/i;

/**
 * Regras de estilo das pistas: progressivas, relativas, sem travessões e sem emoji.
 * Devolve a lista de problemas (vazia quando a pergunta está bem).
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
