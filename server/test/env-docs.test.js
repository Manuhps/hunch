/**
 * Garante que cada variável de ambiente lida pela configuração do servidor
 * (server/src/config.js) está documentada no .env.example e no README.md.
 * Também confirma que DATABASE_URL fica comentada no .env.example, para copiar
 * o ficheiro não ativar uma ligação a uma base inexistente.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { loadConfig } from '../src/config.js';

const envExamplePath = fileURLToPath(new URL('../../.env.example', import.meta.url));
const readmePath = fileURLToPath(new URL('../../README.md', import.meta.url));

/** Nomes de variáveis no estilo ENV_VAR (maiúsculas, dígitos e underscores). */
const ENV_NAME = /^[A-Z][A-Z0-9_]*$/;

/**
 * Corre loadConfig com um Proxy e devolve os nomes das variáveis de ambiente que leu.
 * Assim o teste acompanha o código real, sem uma lista escrita à mão.
 */
function envVarsReadByConfig() {
  const names = new Set();
  const env = new Proxy(
    {},
    {
      get(_target, prop) {
        if (typeof prop === 'string' && ENV_NAME.test(prop)) names.add(prop);
        return undefined;
      },
    },
  );
  loadConfig(env);
  return [...names].sort();
}

/** Verdadeiro se o .env.example declara a variável, ativa ou comentada (`NOME=` ou `# NOME=`). */
function documentedInEnvExample(name, text) {
  return new RegExp('(?:^|\\n)\\s*#?\\s*' + name + '=', 'm').test(text);
}

/** Verdadeiro se o README cita a variável entre crases, como na tabela de configuração. */
function documentedInReadme(name, text) {
  return text.includes('`' + name + '`');
}

test('cada variável lida por loadConfig está documentada no .env.example e no README', () => {
  const names = envVarsReadByConfig();
  assert.ok(names.length > 0, 'loadConfig deve ler pelo menos uma variável de ambiente');
  // Confirma que o Proxy apanha as leituras conhecidas, incluindo as que não passam por readNumber.
  for (const required of ['PORT', 'ROUNDS', 'DATABASE_URL', 'DATABASE_SSL']) {
    assert.ok(names.includes(required), 'loadConfig deve ler ' + required);
  }

  const envExample = readFileSync(envExamplePath, 'utf8');
  const readme = readFileSync(readmePath, 'utf8');
  const missingExample = names.filter((name) => !documentedInEnvExample(name, envExample));
  const missingReadme = names.filter((name) => !documentedInReadme(name, readme));

  assert.deepEqual(
    missingExample,
    [],
    'variáveis lidas pela configuração em falta no .env.example: ' + missingExample.join(', '),
  );
  assert.deepEqual(
    missingReadme,
    [],
    'variáveis lidas pela configuração em falta no README: ' + missingReadme.join(', '),
  );
});

test('DATABASE_URL fica comentada no .env.example para não ativar uma base inexistente', () => {
  const envExample = readFileSync(envExamplePath, 'utf8');
  assert.match(envExample, /^#\s*DATABASE_URL=/m, 'DATABASE_URL deve estar comentada no .env.example');
  assert.doesNotMatch(
    envExample,
    /^DATABASE_URL=/m,
    'DATABASE_URL não pode estar ativa no .env.example: copiar o ficheiro tentaria ligar a uma base',
  );
});
