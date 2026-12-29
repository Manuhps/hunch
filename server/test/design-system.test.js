/**
 * Garante que a tabela de cores de docs/DESIGN_SYSTEM.md coincide, linha a linha,
 * com os tokens --color-* de client/src/tokens.css. Um hex solto no documento
 * não chega: o token e o valor têm de estar na mesma linha da tabela.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const tokensPath = fileURLToPath(new URL('../../client/src/tokens.css', import.meta.url));
const designPath = fileURLToPath(new URL('../../docs/DESIGN_SYSTEM.md', import.meta.url));

/** Lê os tokens --color-* e o valor hexadecimal de tokens.css. */
function coresDosTokens(css) {
  const cores = new Map();
  const re = /--(color-[a-z0-9-]+)\s*:\s*(#[0-9a-fA-F]{6})\s*;/g;
  let match;
  while ((match = re.exec(css))) {
    cores.set('--' + match[1], match[2].toUpperCase());
  }
  return cores;
}

/**
 * Lê a tabela de cores: coluna Token e coluna Cor, na mesma linha.
 * O token tem de ser o nome completo, para `--color-text` não casar com `--color-text-2`.
 */
function coresDaTabela(markdown) {
  const linhas = markdown.split(/\r?\n/);
  const inicio = linhas.findIndex((linha) => /^\|\s*Papel\s*\|\s*Token\s*\|\s*Cor\s*\|/.test(linha));
  assert.notEqual(inicio, -1, 'docs/DESIGN_SYSTEM.md deve ter a tabela | Papel | Token | Cor |');

  const cores = new Map();
  for (let i = inicio + 1; i < linhas.length; i += 1) {
    const linha = linhas[i].trim();
    if (!linha.startsWith('|')) break;
    if (/^\|\s*-+/.test(linha)) continue;

    const celulas = linha.split('|').slice(1, -1).map((celula) => celula.trim());
    assert.ok(celulas.length >= 3, 'linha incompleta na tabela de cores: ' + linha);

    const token = celulas[1].replace(/`/g, '');
    const hex = celulas[2].replace(/`/g, '').toUpperCase();
    assert.match(token, /^--color-[a-z0-9-]+$/, 'token inválido na tabela de cores: ' + celulas[1]);
    assert.match(hex, /^#[0-9A-F]{6}$/, 'hex inválido na tabela de cores: ' + celulas[2]);
    assert.equal(cores.has(token), false, 'token repetido na tabela de cores: ' + token);
    cores.set(token, hex);
  }
  return cores;
}

test('a tabela de cores de DESIGN_SYSTEM.md coincide com tokens.css, token a token', () => {
  const tokens = coresDosTokens(readFileSync(tokensPath, 'utf8'));
  const tabela = coresDaTabela(readFileSync(designPath, 'utf8'));

  assert.ok(tokens.size >= 19, 'tokens.css deve declarar as cores da paleta Soft Dark v2');

  const emFalta = [];
  const diferentes = [];
  for (const [token, hex] of tokens) {
    if (!tabela.has(token)) {
      emFalta.push(token);
      continue;
    }
    if (tabela.get(token) !== hex) {
      diferentes.push(token + ' na tabela é ' + tabela.get(token) + ', em tokens.css é ' + hex);
    }
  }

  const inventados = [...tabela.keys()].filter((token) => !tokens.has(token));

  assert.deepEqual(emFalta, [], 'tokens de cor em falta na tabela de docs/DESIGN_SYSTEM.md: ' + emFalta.join(', '));
  assert.deepEqual(diferentes, [], diferentes.join('; '));
  assert.deepEqual(
    inventados,
    [],
    'a tabela de docs/DESIGN_SYSTEM.md cita tokens que não estão em tokens.css: ' + inventados.join(', '),
  );
});
