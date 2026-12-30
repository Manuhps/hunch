/**
 * Testes da interface do apresentador no cliente:
 * - o lembrete e «Iniciar resposta» vêm logo a seguir à pergunta e à resposta;
 * - o tempo e as pistas vêm depois das ações;
 * - Correta, Errada, Trocar e Fechar continuam no ecrã;
 * - o cartão da pergunta não corta o texto nem ganha scroll próprio;
 * - o estilo morto .hint--locked já não está no CSS;
 * - o ecrã dos outros jogadores não ganha estes controlos.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const presenterView = readFileSync(new URL('../../client/src/components/PresenterView.vue', import.meta.url), 'utf8');
const playerView = readFileSync(new URL('../../client/src/components/PlayerView.vue', import.meta.url), 'utf8');
const styleCss = readFileSync(new URL('../../client/src/style.css', import.meta.url), 'utf8');

test('PresenterView: o lembrete e «Iniciar resposta» vêm logo a seguir à pergunta, antes do tempo e das pistas', () => {
  const template = presenterView.slice(presenterView.indexOf('<template>'));
  const questionAt = template.indexOf('class="question"');
  const answerAt = template.indexOf('class="answer"');
  const reminderAt = template.indexOf('Lê a pergunta em voz alta antes de carregar.');
  const startAt = template.indexOf('>Iniciar resposta</button>');
  const timeAt = template.indexOf('<TimeBar');
  const hintsAt = template.indexOf('class="hints"');
  assert.ok(questionAt >= 0, 'a pergunta tem de estar no ecrã do apresentador');
  assert.ok(answerAt > questionAt, 'a resposta deve vir depois da pergunta');
  assert.ok(reminderAt > answerAt, 'o lembrete deve vir logo a seguir à resposta');
  assert.ok(startAt > reminderAt, '«Iniciar resposta» deve vir junto do lembrete');
  assert.ok(timeAt > startAt, 'a barra de tempo deve vir depois de «Iniciar resposta»');
  assert.ok(hintsAt > timeAt, 'as pistas devem continuar depois da barra de tempo');
});

test('PresenterView: Correta, Errada, Trocar pergunta e Fechar pergunta continuam junto das ações', () => {
  const template = presenterView.slice(presenterView.indexOf('<template>'));
  const actionsAt = template.indexOf('class="presenter-actions"');
  const startAt = template.indexOf('>Iniciar resposta</button>');
  const corretaAt = template.indexOf('>Correta<');
  const erradaAt = template.indexOf('<span>Errada</span>');
  const swapAt = template.indexOf('Trocar pergunta (');
  const closeAt = template.indexOf('>Fechar pergunta</button>');
  const countdownAt = template.indexOf('<AnswerCountdown');
  assert.ok(actionsAt >= 0, 'o bloco de ações tem de existir');
  assert.ok(countdownAt > actionsAt, 'a contagem dos 3 s deve ficar no bloco de ações');
  assert.ok(startAt > actionsAt, '«Iniciar resposta» deve ficar no bloco de ações');
  assert.ok(corretaAt > actionsAt && erradaAt > actionsAt, 'a avaliação deve ficar no bloco de ações');
  assert.ok(swapAt > actionsAt && closeAt > swapAt, 'Trocar pergunta e Fechar pergunta devem continuar no bloco de ações');
  assert.match(presenterView, /v-if="q.awaitingJudgement" class="ban-first"/);
});

test('PresenterView: a pergunta e a resposta ficam inteiras, sem scroll no cartão', () => {
  assert.match(presenterView, /class="hints-locked muted small"/);
  assert.match(presenterView, /P\{\{ slot \+ 1 \}\} aos \{\{ unlockAt\(slot\) \}\}/);
  assert.match(styleCss, /\.hints-locked\b/);
  // As pistas fechadas passaram a uma linha compacta; o cartão .hint--locked já não é usado.
  assert.doesNotMatch(styleCss, /\.hint--locked\b/);
  assert.match(styleCss, /\.presenter-read\b/);
  assert.match(styleCss, /\.presenter-actions\b/);
  assert.doesNotMatch(styleCss, /\.presenter \.card\s*\{[^}]*overflow-y:\s*auto/);
  assert.doesNotMatch(styleCss, /\.presenter \.card\s*\{[^}]*max-height:/);
  assert.doesNotMatch(styleCss, /\.presenter-dock\b/);
});

test('PlayerView: o ecrã de quem responde não mostra o lembrete nem «Iniciar resposta»', () => {
  assert.doesNotMatch(playerView, /Lê a pergunta em voz alta antes de carregar/);
  assert.doesNotMatch(playerView, /Iniciar resposta/);
  assert.doesNotMatch(playerView, /hints-locked/);
  assert.doesNotMatch(playerView, /presenter-actions/);
  assert.doesNotMatch(playerView, /presenter-dock/);
  assert.match(playerView, /Aguarda/);
  assert.match(playerView, /class="buzzer"/);
});
