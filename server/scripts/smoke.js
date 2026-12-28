/**
 * Teste de fumo de ponta a ponta: arranca o servidor real com tempos curtos e joga uma
 * partida completa com 4 telemóveis simulados (socket.io-client).
 *
 *   npm run smoke            (a partir da raiz do projeto)
 */
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { io } from 'socket.io-client';
import { loadBank } from '../src/game/questions.js';

const PORT = 4000 + Math.floor(Math.random() * 1000);
const URL_BASE = 'http://localhost:' + PORT;
const TIMERS = { HINT1_MS: 1200, HINT2_MS: 800, HINT3_MS: 800, DRAW_MS: 300, ROUND_END_MS: 300, ANSWER_MS: 1500 };

// O número esperado vem do banco real, para o smoke acompanhar o JSON sem um total fixo.
const bankPath = fileURLToPath(new URL('../data/perguntas.json', import.meta.url));
const expectedQuestions = loadBank(bankPath).length;
// Com 4 jogadores, as rondas sugeridas são 6 (o Hunch usa 6, 12 ou 18).
const expectedRounds = 6;
// Respostas certas: rondas 1, 2, 3, 5 e 6. A ronda 4 é fechada sem pontos.
const expectedCorrectAnswers = expectedRounds - 1;

const serverEntry = fileURLToPath(new URL('../src/index.js', import.meta.url));
const server = spawn(process.execPath, [serverEntry], {
  env: {
    ...process.env,
    PORT: String(PORT),
    // Isola o smoke do ambiente: sem DATABASE_URL o servidor lê o JSON, mesmo no CI com PostgreSQL.
    DATABASE_URL: '',
    ...Object.fromEntries(Object.entries(TIMERS).map(([k, v]) => [k, String(v)])),
  },
  stdio: ['ignore', 'pipe', 'inherit'],
});

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const step = (msg) => console.log('  [ok] ' + msg);

/** One simulated phone. */
class Phone {
  constructor(name) {
    this.name = name;
    this.playerId = 'smoke-' + name.toLowerCase() + '-' + Math.random().toString(36).slice(2, 8);
    this.state = null;
    this.timer = null;
    this.connect();
  }

  connect() {
    this.socket = io(URL_BASE, { transports: ['websocket'], forceNew: true });
    this.socket.on('state', (s) => (this.state = s));
    this.socket.on('timer', (t) => (this.timer = t));
    return new Promise((resolve) => this.socket.once('connect', resolve));
  }

  send(event, payload = {}) {
    return new Promise((resolve) => this.socket.emit(event, payload, resolve));
  }

  async must(event, payload) {
    const res = await this.send(event, payload);
    assert.equal(res.ok, true, this.name + ' ' + event + ': ' + res.error);
    return res;
  }

  async waitFor(predicate, label, timeoutMs = 5000) {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
      if (this.state && predicate(this.state)) return this.state;
      await sleep(20);
    }
    throw new Error(this.name + ': timed out waiting for ' + label + ' (phase=' + this.state?.phase + ')');
  }
}

async function waitForServer() {
  for (let i = 0; i < 100; i++) {
    try {
      const res = await fetch(URL_BASE + '/api/health');
      if (res.ok) return res.json();
    } catch {
      // not up yet
    }
    await sleep(100);
  }
  throw new Error('server did not start');
}

async function main() {
  const health = await waitForServer();
  assert.equal(health.questions, expectedQuestions);
  assert.equal(health.bankSource, 'json');
  step('servidor arrancou com ' + expectedQuestions + ' perguntas (JSON, sem DATABASE_URL)');

  const page = await fetch(URL_BASE + '/');
  if (page.ok && (page.headers.get('content-type') || '').includes('text/html')) {
    step('o servidor serve a app Vue compilada em /');
    // Recarregar /baralhos tem de devolver a mesma app, como /regras.
    const decksPage = await fetch(URL_BASE + '/baralhos');
    assert.equal(decksPage.ok, true);
    assert.match(decksPage.headers.get('content-type') || '', /html/);
    step('o servidor serve a página /baralhos');
  } else console.log('  - client/dist não existe (corre npm run build para testar também a página)');

  const names = ['Ana', 'Bruno', 'Carla', 'Duarte'];
  const phones = names.map((n) => new Phone(n));
  await Promise.all(phones.map((p) => new Promise((r) => (p.socket.connected ? r() : p.socket.once('connect', r)))));
  const [ana, ...others] = phones;
  const byId = (id) => phones.find((p) => p.playerId === id);

  // Unknown room code gives a friendly error.
  const bad = await ana.send('room:join', { code: 'ZZZZ', name: 'Ana', playerId: ana.playerId });
  assert.equal(bad.ok, false);
  step('código de sala inválido é rejeitado: "' + bad.error + '"');

  const { code } = await ana.must('room:create', { name: 'Ana', playerId: ana.playerId });
  for (const p of others) await p.must('room:join', { code: code.toLowerCase(), name: p.name, playerId: p.playerId });
  const dup = await new Phone('Intruso').send('room:join', { code, name: 'ana', playerId: 'smoke-intruso-123456' });
  assert.equal(dup.ok, false);
  await ana.waitFor((s) => s.players.length === 4, '4 players');
  assert.equal(ana.state.totalRounds, expectedRounds, '4 jogadores sugerem 6 rondas');
  step('sala ' + code + ' criada, 3 jogadores entraram pelo código; nome repetido rejeitado');

  // Not enough ready players yet.
  await ana.must('player:ready', { ready: true });
  const early = await ana.send('match:start');
  assert.equal(early.ok, false);
  for (const p of others) await p.must('player:ready', { ready: true });
  const notHost = await phones[1].send('match:start');
  assert.equal(notHost.ok, false);
  await ana.waitFor((s) => s.canStart, 'canStart');
  await ana.must('match:start');
  await ana.waitFor((s) => s.totalRounds === expectedRounds && (s.phase === 'draw' || s.phase === 'question'), 'partida com 6 rondas');
  assert.equal(ana.state.totalRounds, expectedRounds);
  step('só o anfitrião pode começar, e só com 2+ prontos; a partida tem ' + expectedRounds + ' rondas');

  const questionIds = new Set();
  let blockedChecked = false;
  let hintsChecked = false;
  let redrawChecked = false;
  let rejoinChecked = false;
  let awaitJudgementChecked = false;

  for (let round = 1; round <= expectedRounds; round++) {
    await ana.waitFor((s) => s.phase === 'draw' && s.round === round || s.phase === 'question' && s.round === round, 'round ' + round);
    assert.equal(ana.state.round, round);
    assert.equal(ana.state.totalRounds, expectedRounds);
    await ana.waitFor((s) => s.phase === 'question', 'question phase');
    assert.equal(ana.state.round, round);
    let presenter = byId(ana.state.presenterId);
    await presenter.waitFor((s) => s.isPresenter && s.question?.pergunta, 'presenter view');

    // O apresentador desliga-se a meio da ronda 2: os outros sorteiam outro.
    if (round === 2 && !redrawChecked) {
      const gone = presenter;
      const oldQuestion = gone.state.question.id;
      gone.socket.disconnect();
      const watcher = phones.find((p) => p !== gone);
      await watcher.waitFor((s) => s.presenterAway, 'presenterAway');
      await watcher.must('round:redraw');
      await watcher.waitFor((s) => s.phase === 'question' && !s.presenterAway, 'new presenter');
      presenter = byId(watcher.state.presenterId);
      assert.notEqual(presenter, gone);
      await presenter.waitFor((s) => s.isPresenter && s.question?.pergunta, 'new presenter view');
      assert.notEqual(presenter.state.question.id, oldQuestion);
      step('ronda 2: apresentador desligou-se, novo sorteio com pergunta nova');

      // O jogador que saiu recarrega (novo socket, mesmo playerId) e volta à mesma sala.
      await gone.connect();
      const back = await gone.must('room:join', { code, name: gone.name, playerId: gone.playerId });
      assert.equal(back.playerId, gone.playerId);
      await gone.waitFor((s) => s.phase === 'question' && s.round === 2, 'rejoined state');
      rejoinChecked = true;
      redrawChecked = true;
      step(gone.name + ' voltou a entrar com o mesmo id e continua na partida');
    }

    questionIds.add(presenter.state.question.id);
    const players = phones.filter((p) => p !== presenter);
    for (const p of players) await p.waitFor((s) => s.question && s.question.pergunta === undefined, 'no answer leak');
    assert.equal(players[0].state.question.resposta, undefined);

    // Os botões ficam bloqueados até o apresentador abrir.
    const tooSoon = await players[0].send('buzz:press');
    assert.equal(tooSoon.won, false);

    await presenter.must('buzz:open');

    if (round === 1) {
      // Everybody buzzes at once: exactly one wins.
      const results = await Promise.all(players.map((p) => p.send('buzz:press')));
      assert.equal(results.filter((r) => r.won).length, 1);
      const first = players[results.findIndex((r) => r.won)];
      await first.waitFor((s) => s.question.buzzedBy === first.playerId, 'first buzz state');
      for (const p of players) if (p !== first) await p.waitFor((s) => s.question.buzzedByName === first.name, 'sees who buzzed');
      step('ronda 1: 3 jogadores carregam ao mesmo tempo, só um ganha (' + first.name + ')');

      // Três respostas erradas seguidas bloqueiam o jogador. Com as regras atuais, quem errou
      // espera que outro tente primeiro; só consegue as 3 seguidas se mais ninguém puder carregar.
      await presenter.must('answer:judge', { correct: false });
      await presenter.waitFor((s) => s.question.buzzOpen, 'reopened');
      assert.equal((await first.send('buzz:press')).won, false);
      await first.waitFor((s) => s.question.youWaitingTurn === true, 'waiting turn');
      const waitingOthers = players.filter((p) => p !== first);
      for (const p of waitingOthers) p.socket.disconnect();
      await presenter.waitFor((s) => s.players.length === 2, 'só restam o apresentador e quem errou');
      for (let i = 0; i < 2; i++) {
        await presenter.waitFor((s) => s.question.buzzOpen, 'reopened');
        assert.equal((await first.send('buzz:press')).won, true);
        await presenter.waitFor((s) => s.question.buzzedBy === first.playerId, 'buzz registered');
        await presenter.must('answer:judge', { correct: false });
      }
      await first.waitFor((s) => s.question.youBlocked, 'blocked');
      assert.equal((await first.send('buzz:press')).won, false);
      const row = presenter.state.question.attempts.find((a) => a.id === first.playerId);
      assert.equal(row.total, 3);
      blockedChecked = true;
      step('"Errada" reabre os botões; à 3.ª resposta errada seguida ' + first.name + ' fica com o botão bloqueado');

      // Os outros voltam com o mesmo id, para as pistas e o resto da ronda terem os 4 jogadores.
      for (const p of waitingOthers) {
        await p.connect();
        await p.must('room:join', { code, name: p.name, playerId: p.playerId });
        await p.waitFor((s) => s.phase === 'question' && s.round === 1, 'voltou à ronda 1');
      }
      await presenter.waitFor((s) => s.players.length === 4, 'os 4 jogadores outra vez ligados');

      // As pistas aparecem só no telemóvel do apresentador (tempos encurtados).
      await presenter.waitFor((s) => s.question.hints?.length >= 1, 'hint 1', 3000);
      const other = players.find((p) => p !== first);
      assert.equal(other.state.question.hints, undefined);
      for (let i = 0; i < 75 && !(presenter.timer && presenter.timer.hintsUnlocked >= 1); i++) await sleep(20);
      assert.ok(presenter.timer && presenter.timer.hintsUnlocked >= 1, 'countdown ticks reach the phones');
      await presenter.waitFor((s) => s.question.hints?.length >= 2, 'hint 2', 3000);
      await presenter.waitFor((s) => s.question.hints?.length >= 3, 'hint 3', 3000);
      assert.equal(other.state.question.hints, undefined);
      hintsChecked = true;
      step('pista 1 aos ' + TIMERS.HINT1_MS + ' ms, pista 2 ' + TIMERS.HINT2_MS + ' ms depois e pista 3 mais ' + TIMERS.HINT3_MS + ' ms depois, só no ecrã do apresentador');

      // Depois de "Errada" os botões só reabrem passados 2 s (aviso de resposta errada).
      await presenter.waitFor((s) => s.question.buzzOpen, 'reopened after wrong feedback');
      assert.equal((await other.send('buzz:press')).won, true);
      await presenter.waitFor((s) => s.question.buzzedBy === other.playerId, 'other buzz');
      await presenter.must('answer:judge', { correct: true });
      await other.waitFor((s) => s.phase === 'roundEnd' && s.lastResult.winnerId === other.playerId, 'round end');
      assert.equal(other.state.ranking.find((r) => r.id === other.playerId).score, 1);
      step('"Correta" dá +1 a ' + other.name + ' e a classificação atualiza');
      continue;
    }

    if (round === 4) {
      await presenter.must('question:close');
      await presenter.waitFor((s) => s.phase === 'roundEnd' && s.lastResult.reason === 'closed', 'closed');
      step('ronda 4: "Fechar pergunta" termina sem pontos');
      continue;
    }

    const winner = players[round % players.length];
    assert.equal((await winner.send('buzz:press')).won, true);
    await presenter.waitFor((s) => s.question.buzzedBy === winner.playerId, 'buzz');
    if (round === 3) {
      // Os 3 s (aqui 1,5 s) acabam: nada é dado como errado, a resposta fica à espera do apresentador.
      await presenter.waitFor((s) => s.question.awaitingJudgement === true, 'awaiting judgement', 4000);
      for (const p of phones) await p.waitFor((s) => s.question.awaitingJudgement === true, 'awaiting judgement seen');
      assert.equal(presenter.state.question.buzzedBy, winner.playerId);
      assert.equal(presenter.state.question.buzzOpen, false);
      assert.equal(presenter.state.question.attempts.find((a) => a.id === winner.playerId).total, 0);
      const others = players.filter((p) => p !== winner);
      assert.equal((await others[0].send('buzz:press')).won, false);
      await sleep(300);
      assert.equal(presenter.state.question.buzzedBy, winner.playerId, 'still waiting, no automatic Errada');
      awaitJudgementChecked = true;
      step('ronda 3: o tempo de resposta acaba e a resposta fica à espera da avaliação do apresentador');
    }
    await presenter.must('answer:judge', { correct: true });
    await presenter.waitFor((s) => s.phase === 'roundEnd', 'round end');
    step('ronda ' + round + ': ' + winner.name + ' acertou (apresentador: ' + presenter.name + ')');
  }

  await ana.waitFor((s) => s.phase === 'finished', 'podium');
  assert.equal(ana.state.round, expectedRounds);
  assert.equal(ana.state.totalRounds, expectedRounds);
  const ranking = ana.state.ranking;
  const total = ranking.reduce((sum, p) => sum + p.score, 0);
  assert.equal(total, expectedCorrectAnswers, expectedCorrectAnswers + ' correct answers (round 4 was closed)');
  assert.equal(questionIds.size, expectedRounds, expectedRounds + ' different questions');
  step('pódio: ' + ranking.map((p) => p.name + ' ' + p.score).join(', ') + ' (' + expectedRounds + ' perguntas diferentes)');

  // O anfitrião pode ter mudado se o anfitrião original se desligou durante a partida.
  await byId(ana.state.hostId).must('match:new');
  await ana.waitFor((s) => s.phase === 'lobby' && s.ranking.every((p) => p.score === 0), 'new match lobby');
  step('"Nova partida" volta ao lobby com a classificação a zero');

  assert.ok(blockedChecked && hintsChecked && redrawChecked && rejoinChecked && awaitJudgementChecked);
  for (const p of phones) p.socket.disconnect();
  console.log('\nSmoke test OK');
}

main()
  .catch((err) => {
    console.error('\nSmoke test FALHOU:', err);
    process.exitCode = 1;
  })
  .finally(() => {
    server.kill();
    setTimeout(() => process.exit(), 200);
  });
