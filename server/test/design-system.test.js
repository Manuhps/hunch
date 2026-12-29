/**
 * Garante que as cores documentadas em docs/DESIGN_SYSTEM.md coincidem com
 * client/src/tokens.css. Se um token mudar de valor, o teste falha até a
 * documentação e a paleta serem atualizadas.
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

test('as cores documentadas em DESIGN_SYSTEM.md correspondem às de tokens.css', () => {
  const tokens = coresDosTokens(readFileSync(tokensPath, 'utf8'));
  const design = readFileSync(designPath, 'utf8');

  assert.ok(tokens.size >= 19, 'tokens.css deve declarar as cores da paleta Soft Dark v2');

  const emFalta = [];
  const diferentes = [];
  for (const [token, hex] of tokens) {
    if (!design.includes(token)) {
      emFalta.push(token);
      continue;
    }
    // A documentação cita o hex junto do token, em maiúsculas ou minúsculas.
    const perto = new RegExp(token.replace(/-/g, '\\-') + '[\\s\\S]{0,80}' + hex, 'i');
    const tambem = new RegExp(hex + '[\\s\\S]{0,80}' + token.replace(/-/g, '\\-'), 'i');
    if (!perto.test(design) && !tambem.test(design) && !design.toUpperCase().includes(hex)) {
      diferentes.push(token + ' deveria aparecer com ' + hex);
    } else if (!design.toUpperCase().includes(hex)) {
      diferentes.push(token + ' está documentado sem o valor ' + hex);
    }
  }

  assert.deepEqual(emFalta, [], 'tokens de cor em falta em docs/DESIGN_SYSTEM.md: ' + emFalta.join(', '));
  assert.deepEqual(diferentes, [], diferentes.join('; '));

  // Cada hex da documentação que se apresenta como cor da paleta tem de existir nos tokens.
  const hexDocumentados = [...design.matchAll(/#[0-9A-Fa-f]{6}/g)].map((m) => m[0].toUpperCase());
  const valores = new Set(tokens.values());
  const inventados = [...new Set(hexDocumentados)].filter((hex) => !valores.has(hex));
  assert.deepEqual(
    inventados,
    [],
    'docs/DESIGN_SYSTEM.md cita cores que não estão em tokens.css: ' + inventados.join(', '),
  );
});
