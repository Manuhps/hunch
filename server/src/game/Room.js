/**
 * Regras de uma sala do Hunch, sem rede: jogadores, lobby, sorteio do apresentador, botão de resposta,
 * avaliação, tentativas seguidas, pistas e progressão das rondas. As ações lançam GameError quando não
 * são permitidas. As mudanças feitas por temporizadores (fim do sorteio, pistas, ronda seguinte) chamam
 * onChange para a camada de rede as enviar aos jogadores.
 */
import {
  ALLOWED_DIFFICULTY_CHOICES,
  DEFAULT_THEME,
  DIFFICULTY_ALL,
  difficultyChoiceLabel,
  filterBank,
  filterBankByTheme,
  listThemes,
  pickQuestions,
  randomItem,
  shuffle,
  themeLabel,
} from './questions.js';

/** Fases da sala, pela ordem em que acontecem numa partida. */
export const PHASES = Object.freeze({
  LOBBY: 'lobby',
  DRAW: 'draw',
  QUESTION: 'question',
  ROUND_END: 'roundEnd',
  FINISHED: 'finished',
});

/** Erro esperado, mostrado ao utilizador (mensagem em pt-PT). */
export class GameError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

const MAX_NAME_LENGTH = 20;

/** Limites das perguntas do grupo escritas no lobby. */
export const CUSTOM_QUESTION_LIMITS = Object.freeze({
  perPlayer: 2,
  pergunta: 240,
  resposta: 120,
  pista: 200,
});

/** Valores permitidos para o número de rondas configurável no lobby. */
export const ALLOWED_ROUNDS = Object.freeze([6, 12, 18]);

/**
 * Sugere o número de rondas consoante o tamanho do grupo:
 * 2 a 5 jogadores -> 6 rondas; 6 a 10 -> 12 rondas; 11 a 16 -> 18 rondas.
 */
export function suggestedRounds(playerCount) {
  if (playerCount <= 5) return 6;
  if (playerCount <= 10) return 12;
  return 18;
}

  /**
 * rng e now podem ser substituídos nos testes (sorteio previsível e relógio falso). Cada sala guarda o seu
 * estado só em memória.
 */
/**
 * Número máximo de trocas de pergunta por partida, conforme o número de rondas.
 * Até 6 rondas: 1 troca; até 12 rondas: 2 trocas; acima disso (18): 3 trocas.
 */
export function maxSwapsForRounds(totalRounds) {
  if (totalRounds <= 6) return 1;
  if (totalRounds <= 12) return 2;
  return 3;
}

export class Room {
  constructor({ code, bank, config, rng = Math.random, now = Date.now, onChange = () => {} }) {
    this.code = code;
    this.bank = bank;
    this.config = config;
    this.rng = rng;
    this.now = now;
    this.onChange = onChange;

    this.players = new Map(); // id -> { id, name, ready, connected, score, joinedAt }
    this.hostId = null;
    this.phase = PHASES.LOBBY;
    this.theme = DEFAULT_THEME; // tema escolhido pelo anfitrião ('geral' por omissão)
    this.difficulty = DIFFICULTY_ALL; // dificuldade escolhida pelo anfitrião ('todas' por omissão)
    // Perguntas do grupo: vivem só na memória da sala e desaparecem quando a sala é apagada.
    this.customQuestionsEnabled = false;
    this.customQuestions = []; // { id, authorId, pergunta, resposta, pista1, pista2, pista3, isCustom, tema, dificuldade }
    this.customQuestionSeq = 0;
    this.matchPlan = []; // plano das rondas desta partida: perguntas do grupo e do banco oficial, baralhadas
    this.round = 0;
    // Número de rondas da partida: começa no valor da config e ajusta automaticamente no lobby se autoRounds estiver ativo.
    this.totalRounds = this.config.autoRounds ? suggestedRounds(0) : this.config.rounds;
    this.roundsManual = false;
    this.swapsUsed = 0; // trocas de pergunta já gastas nesta partida (orçamento 1/2/3)
    this.playedThemes = new Set(); // temas (exceto 'geral') de partidas já terminadas nesta sala
    this.drawCount = 0; // número de sorteios feitos; o ecrã do sorteio recomeça a animação quando muda
    this.usedQuestionIds = new Set(); // perguntas já usadas em todas as partidas desta sala
    this.matchQuestionIds = new Set(); // perguntas já usadas só nesta partida
    this.presenterId = null;
    this.presenterCounts = new Map(); // playerId -> vezes que já apresentou nesta partida (sorteio justo)
    this.lastPresenterId = null; // apresentador da ronda anterior, para evitar repetir logo a seguir
    this.kickedIds = new Set(); // jogadores expulsos pelo anfitrião: não podem voltar a entrar nesta sala
    this.question = null; // estado da ronda atual, ver _startRound
    this.lastResult = null;
    this.history = []; // { round, winnerId, reason } de cada ronda terminada desta partida (folha de pontos)
    this.timers = new Set();
    this.answerTimer = null; // temporizador dos 3 s para responder (também guardado em this.timers)
    this.answerSeq = 0; // aumenta em cada vitória no botão, para detetar uma avaliação atrasada
  }

  // ---------- players ----------

  /**
   * Entra na sala ou volta a entrar. Um jogador que regressa mantém os pontos. Se o nome for igual ao de um
   * jogador desligado, é tratado como esse jogador a voltar (o telemóvel pode ter perdido o identificador).
   */
  addPlayer({ id, name }) {
    const cleanName = String(name ?? '').trim().replace(/\s+/g, ' ').slice(0, MAX_NAME_LENGTH);
    if (!cleanName) throw new GameError('NAME_REQUIRED', 'Escreve o teu nome.');

    // Quem foi expulso pelo anfitrião não volta a entrar com o mesmo identificador.
    if (this.kickedIds.has(id)) {
      throw new GameError('KICKED', 'Foste removido desta sala pelo anfitrião.');
    }
    let player = this.players.get(id);
    if (!player) {
      // Mesmo nome de um jogador desligado: trata-se como esse jogador a voltar.
      const sameName = [...this.players.values()].find((p) => p.name.toLowerCase() === cleanName.toLowerCase());
      if (sameName && sameName.connected) {
        throw new GameError('NAME_TAKEN', 'Já há alguém com esse nome nesta sala.');
      }
      player = sameName;
    }

    if (player) {
      const wasConnected = player.connected;
      player.connected = true;
      // O apresentador voltou enquanto alguém estava a responder: não há novos 3 s, a resposta passa
      // logo a "à espera da avaliação", para ele só ter de avaliar.
      if (!wasConnected && player.id === this.presenterId && this.phase === PHASES.QUESTION && this.question?.buzzedBy) {
        this.question.awaitingJudgement = true;
      }
    } else {
      const maxPlayers = this.config.maxPlayers ?? 16;
      if (maxPlayers > 0 && this.players.size >= maxPlayers) {
        throw new GameError('ROOM_FULL', 'Esta sala já atingiu o limite de ' + maxPlayers + ' jogadores.');
      }
      player = { id, name: cleanName, ready: false, connected: true, score: 0, joinedAt: this.now() };
      this.players.set(id, player);
    }
    // Se não há anfitrião ligado, quem entra (ou volta) passa a ser o anfitrião.
    if (!this.hostId || !this.players.get(this.hostId)?.connected) this.hostId = player.id;
    this._syncAutoRounds();
    return player;
  }

  /** Perda de ligação: o jogador fica guardado (com os pontos) para poder voltar. */
  disconnect(playerId) {
    const player = this.players.get(playerId);
    if (!player) return;
    player.connected = false;
    // Ninguém pode avaliar enquanto o apresentador está ausente: pára a contagem dos 3 s.
    if (playerId === this.presenterId && this.phase === PHASES.QUESTION && this.question?.buzzedBy) {
      this._stopAnswerTimer();
    }
    if (this.hostId === playerId) {
      const next = this.connectedPlayers()[0];
      if (next) this.hostId = next.id;
    }
    this._syncAutoRounds();
  }

  /** Saída de propósito: no lobby o jogador é removido; durante a partida fica guardado para a classificação. */
  leave(playerId) {
    if (this.phase === PHASES.LOBBY) {
      this.players.delete(playerId);
      // Quem sai do lobby leva as suas perguntas do grupo.
      this.customQuestions = this.customQuestions.filter((q) => q.authorId !== playerId);
      if (this.hostId === playerId) this.hostId = this.connectedPlayers()[0]?.id ?? null;
      this._syncAutoRounds();
    } else {
      this.disconnect(playerId);
    }
  }

  /** Jogadores ligados, por ordem de entrada (a ordem usada para escolher o anfitrião seguinte). */
  connectedPlayers() {
    return [...this.players.values()].filter((p) => p.connected).sort((a, b) => a.joinedAt - b.joinedAt);
  }

  /** Marca "Pronto" no lobby; o anfitrião só pode começar quando houver jogadores prontos suficientes. */
  setReady(playerId, ready) {
    this._requirePlayer(playerId);
    if (this.phase !== PHASES.LOBBY) throw new GameError('WRONG_PHASE', 'A partida já começou.');
    this.players.get(playerId).ready = Boolean(ready);
  }

  readyCount() {
    return this.connectedPlayers().filter((p) => p.ready).length;
  }

  /** Verdadeiro se a partida pode começar: no lobby e com jogadores prontos suficientes (2 por omissão). */
  canStart() {
    return this.phase === PHASES.LOBBY && this.readyCount() >= this.config.minPlayers;
  }

  /** Atualiza o número de rondas sugerido enquanto a sala está no lobby e o anfitrião não escolheu manualmente. */
  _syncAutoRounds() {
    if (this.phase !== PHASES.LOBBY || !this.config.autoRounds || this.roundsManual) return;
    this.totalRounds = suggestedRounds(this.connectedPlayers().length);
    // As rondas podem subir com mais jogadores: se a dificuldade deixar de chegar, volta a 'todas'.
    this._resetDifficultyIfUnavailable();
  }

  /**
   * Altera o número de rondas da partida (6, 12 ou 18). Só o anfitrião, apenas na sala de espera.
   */
  setRounds(requesterId, rounds) {
    this._requireHost(requesterId);
    if (this.phase !== PHASES.LOBBY) {
      throw new GameError('WRONG_PHASE', 'Só podes mudar o número de rondas na sala de espera.');
    }
    if (!Number.isInteger(rounds) || !ALLOWED_ROUNDS.includes(rounds)) {
      throw new GameError('INVALID_ROUNDS', 'Escolhe 6, 12 ou 18 rondas.');
    }
    this.totalRounds = rounds;
    this.roundsManual = true;
    // Mais rondas podem exigir mais perguntas do que a dificuldade escolhida tem.
    this._resetDifficultyIfUnavailable();
  }

  /** Lista de temas válidos para esta sala (exige pelo menos minPerTheme perguntas, no máximo 15). */
  availableThemes() {
    return listThemes(this.bank, Math.min(this.totalRounds, 15));
  }

  /**
   * Altera o tema da sala. Só o anfitrião pode mudar o tema, apenas no lobby (entre partidas),
   * e o valor é validado contra a lista real de categorias do banco.
   */
  setTheme(requesterId, theme) {
    this._requireHost(requesterId);
    if (this.phase !== PHASES.LOBBY) {
      throw new GameError('WRONG_PHASE', 'Só podes mudar o tema na sala de espera.');
    }
    if (typeof theme !== 'string') {
      throw new GameError('INVALID_THEME', 'Escolhe um tema válido.');
    }
    const clean = theme.trim();
    const match = this.availableThemes().find((t) => t.id === clean);
    if (!match) {
      throw new GameError('INVALID_THEME', 'Esse tema não existe ou não tem perguntas suficientes.');
    }
    this.theme = match.id;
    // O novo tema pode não ter perguntas suficientes na dificuldade escolhida.
    this._resetDifficultyIfUnavailable();
  }

  /** Mínimo de perguntas exigido para uma escolha ser jogável: igual ao dos temas (rondas, no máximo 15). */
  _requiredQuestions() {
    return Math.min(this.totalRounds, 15);
  }

  /**
   * Opções de dificuldade para o tema e as rondas atuais: para cada uma ('todas', 'facil', 'intermedia',
   * 'dificil'), quantas perguntas existem e se chega para jogar (count >= mínimo exigido).
   */
  availableDifficulties() {
    const pool = filterBankByTheme(this.bank, this.theme);
    const required = this._requiredQuestions();
    return ALLOWED_DIFFICULTY_CHOICES.map((id) => {
      const count = filterBank(pool, null, id).length;
      return { id, label: difficultyChoiceLabel(id), count, available: count >= required };
    });
  }

  /** Repõe a dificuldade em 'todas' quando a escolha atual já não tem perguntas suficientes. */
  _resetDifficultyIfUnavailable() {
    if (this.difficulty === DIFFICULTY_ALL) return;
    const current = this.availableDifficulties().find((d) => d.id === this.difficulty);
    if (!current || !current.available) this.difficulty = DIFFICULTY_ALL;
  }

  /**
   * Altera a dificuldade da sala. Só o anfitrião, apenas no lobby, e só para uma opção com perguntas
   * suficientes para o tema e as rondas atuais.
   */
  setDifficulty(requesterId, difficulty) {
    this._requireHost(requesterId);
    if (this.phase !== PHASES.LOBBY) {
      throw new GameError('WRONG_PHASE', 'Só podes mudar a dificuldade na sala de espera.');
    }
    if (typeof difficulty !== 'string') {
      throw new GameError('INVALID_DIFFICULTY', 'Escolhe uma dificuldade válida.');
    }
    const clean = difficulty.trim();
    const match = this.availableDifficulties().find((d) => d.id === clean);
    if (!match) {
      throw new GameError('INVALID_DIFFICULTY', 'Escolhe uma dificuldade válida.');
    }
    if (!match.available) {
      throw new GameError(
        'DIFFICULTY_UNAVAILABLE',
        'Não há perguntas suficientes nesta dificuldade para o tema e as rondas escolhidos.',
      );
    }
    this.difficulty = match.id;
  }

  /**
   * Liga ou desliga as perguntas do grupo. Só o anfitrião, apenas no lobby.
   * As perguntas já escritas ficam guardadas se for desligado, mas só contam quando está ligado.
   */
  setCustomQuestionsEnabled(requesterId, enabled) {
    this._requireHost(requesterId);
    if (this.phase !== PHASES.LOBBY) {
      throw new GameError('WRONG_PHASE', 'Só podes mudar as perguntas do grupo na sala de espera.');
    }
    if (typeof enabled !== 'boolean') {
      throw new GameError('INVALID_INPUT', 'Valor inválido para as perguntas do grupo.');
    }
    this.customQuestionsEnabled = enabled;
  }

  /** Limpa e valida um texto das perguntas do grupo; os opcionais podem ficar vazios. */
  _cleanCustomText(value, { max, required, label }) {
    if (value === undefined || value === null) value = '';
    if (typeof value !== 'string') {
      throw new GameError('INVALID_CUSTOM_QUESTION', label + ' inválida.');
    }
    const clean = value.trim().replace(/\s+/g, ' ');
    if (required && clean === '') {
      throw new GameError('INVALID_CUSTOM_QUESTION', 'Escreve ' + label + '.');
    }
    if (clean.length > max) {
      throw new GameError('INVALID_CUSTOM_QUESTION', label + ' demasiado longa (máximo ' + max + ' caracteres).');
    }
    return clean;
  }

  /** Adiciona uma pergunta do grupo escrita por um jogador. Máximo de 2 por jogador, só no lobby e com o modo ligado. */
  addCustomQuestion(playerId, input = {}) {
    this._requirePlayer(playerId);
    if (this.phase !== PHASES.LOBBY) {
      throw new GameError('WRONG_PHASE', 'Só podes adicionar perguntas do grupo na sala de espera.');
    }
    if (!this.customQuestionsEnabled) {
      throw new GameError('CUSTOM_DISABLED', 'As perguntas do grupo não estão ativas.');
    }
    const mine = this.customQuestions.filter((q) => q.authorId === playerId);
    if (mine.length >= CUSTOM_QUESTION_LIMITS.perPlayer) {
      throw new GameError('CUSTOM_LIMIT', 'Já escreveste o máximo de ' + CUSTOM_QUESTION_LIMITS.perPlayer + ' perguntas.');
    }
    const pergunta = this._cleanCustomText(input.pergunta, { max: CUSTOM_QUESTION_LIMITS.pergunta, required: true, label: 'a pergunta' });
    const resposta = this._cleanCustomText(input.resposta, { max: CUSTOM_QUESTION_LIMITS.resposta, required: true, label: 'a resposta' });
    // Pistas opcionais: ficam pela ordem em que foram escritas, sem deixar buracos.
    const hints = ['pista1', 'pista2', 'pista3']
      .map((field, i) => this._cleanCustomText(input[field], { max: CUSTOM_QUESTION_LIMITS.pista, required: false, label: 'a pista ' + (i + 1) }))
      .filter((text) => text !== '');
    this.customQuestionSeq += 1;
    const question = {
      id: 'grupo-' + this.customQuestionSeq,
      authorId: playerId,
      pergunta,
      resposta,
      pista1: hints[0] ?? '',
      pista2: hints[1] ?? '',
      pista3: hints[2] ?? '',
      isCustom: true,
      tema: 'grupo',
      dificuldade: null,
    };
    this.customQuestions.push(question);
    return question;
  }

  /** Remove uma pergunta do grupo. Cada jogador só pode remover as suas próprias perguntas, e só no lobby. */
  removeCustomQuestion(playerId, questionId) {
    this._requirePlayer(playerId);
    if (this.phase !== PHASES.LOBBY) {
      throw new GameError('WRONG_PHASE', 'Só podes remover perguntas do grupo na sala de espera.');
    }
    const index = this.customQuestions.findIndex((q) => q.id === questionId && q.authorId === playerId);
    if (index === -1) {
      throw new GameError('CUSTOM_NOT_FOUND', 'Essa pergunta não existe ou não é tua.');
    }
    this.customQuestions.splice(index, 1);
  }

  /** Verdadeiro se o autor ainda está na sala e ligado. */
  _authorPresent(authorId) {
    return Boolean(this.players.get(authorId)?.connected);
  }

  /** Perguntas do grupo que podem ser jogadas: modo ligado e autor presente na sala. */
  _playableCustomQuestions() {
    if (!this.customQuestionsEnabled) return [];
    return this.customQuestions.filter((q) => this.players.has(q.authorId) && this._authorPresent(q.authorId));
  }

  /**
   * Monta o plano das rondas da partida. Sem perguntas do grupo, fica vazio e o jogo escolhe como antes.
   * Com perguntas do grupo: se houver mais do que rondas, escolhe primeiro uma de cada autor (baralhado)
   * e só depois as segundas; se houver menos, completa com o banco oficial (tema e dificuldade escolhidos).
   * No fim baralha a ordem, para as perguntas do grupo não ficarem todas seguidas.
   */
  _buildMatchPlan() {
    this.matchPlan = [];
    const custom = this._playableCustomQuestions();
    if (custom.length === 0) return;

    let chosen;
    if (custom.length > this.totalRounds) {
      const byAuthor = new Map();
      for (const q of custom) {
        if (!byAuthor.has(q.authorId)) byAuthor.set(q.authorId, []);
        byAuthor.get(q.authorId).push(q);
      }
      const groups = shuffle([...byAuthor.values()].map((list) => shuffle(list, this.rng)), this.rng);
      const firsts = groups.map((list) => list[0]);
      const seconds = shuffle(groups.flatMap((list) => list.slice(1)), this.rng);
      chosen = [...firsts, ...seconds].slice(0, this.totalRounds);
    } else {
      chosen = [...custom];
    }

    const plan = chosen.map((question) => ({ question, custom: true }));
    // Completa com perguntas oficiais distintas, sem repetir as já usadas na sala enquanto possível.
    const missing = this.totalRounds - plan.length;
    if (missing > 0) {
      const pool = filterBank(this.bank, this.theme, this.difficulty);
      const officials = pickQuestions(pool, { count: missing, usedIds: this.usedQuestionIds, rng: this.rng });
      for (const question of officials) {
        this.usedQuestionIds.add(question.id);
        this.matchQuestionIds.add(question.id);
        plan.push({ question, custom: false });
      }
    }
    this.matchPlan = shuffle(plan, this.rng);
  }

  /** Próxima pergunta do plano; null quando o plano não existe ou já foi todo usado. */
  _nextPlannedQuestion() {
    while (this.matchPlan.length > 0) {
      const item = this.matchPlan.shift();
      // Pergunta do grupo cujo autor já não está presente: descarta e passa à seguinte do plano.
      if (item.custom && !this._authorPresent(item.question.authorId)) continue;
      return item.question;
    }
    return null;
  }

  // ---------- match flow ----------

  /** Começa a partida: só o anfitrião, e só com jogadores prontos suficientes. Reinicia pontos e histórico. */
  startMatch(requesterId) {
    this._requireHost(requesterId);
    if (this.phase !== PHASES.LOBBY) throw new GameError('WRONG_PHASE', 'A partida já começou.');
    if (!this.canStart()) {
      throw new GameError('NOT_ENOUGH_PLAYERS', 'São precisos pelo menos ' + this.config.minPlayers + ' jogadores prontos.');
    }
    for (const p of this.players.values()) p.score = 0;
    this.round = 0;
    this.history = [];
    this.matchQuestionIds = new Set();
    this.swapsUsed = 0; // cada partida começa com o orçamento de trocas completo
    this.presenterCounts = new Map(); // contagem de apresentações recomeça em cada partida
    this.lastPresenterId = null;
    this.lastResult = null;
    // Proteção final: nunca começar uma partida com menos perguntas do que o mínimo exigido.
    this._resetDifficultyIfUnavailable();
    // Prepara a mistura de perguntas do grupo com o banco oficial (vazio se o modo estiver desligado).
    this._buildMatchPlan();
    this._nextRound();
  }

  /** Passa à ronda seguinte ou termina a partida quando já se jogaram todas (5 por omissão). */
  _nextRound() {
    this._clearTimers();
    if (this.round >= this.totalRounds) {
      this._finish();
      return;
    }
    this.round += 1;
    this._startRound(this._takeQuestion());
  }

  /**
   * Uma pergunta do tema escolhido ainda não usada nesta partida, evitando também, enquanto possível,
   * as de partidas anteriores na mesma sala.
   */
  _takeQuestion({ officialOnly = false } = {}) {
    // Pergunta do grupo planeada para esta ronda, se houver e se não for preciso uma oficial (troca ou novo sorteio).
    if (!officialOnly) {
      const planned = this._nextPlannedQuestion();
      if (planned) return planned;
    }
    // Perguntas do tema e da dificuldade escolhidos (usado nas rondas, nas trocas e no novo sorteio).
    const pool = filterBank(this.bank, this.theme, this.difficulty);
    const [question] = pickQuestions(pool, {
      count: 1,
      usedIds: this.usedQuestionIds,
      exclude: this.matchQuestionIds,
      rng: this.rng,
    });
    this.matchQuestionIds.add(question.id);
    this.usedQuestionIds.add(question.id);
    // Quando todas as perguntas deste tema já foram usadas, limpa apenas os ids deste tema para recomeçar,
    // mantendo excluídas as perguntas já usadas na partida atual e preservando o histórico dos outros temas.
    if (pool.every((q) => this.usedQuestionIds.has(q.id))) {
      for (const q of pool) {
        if (!this.matchQuestionIds.has(q.id)) this.usedQuestionIds.delete(q.id);
      }
    }
    return question;
  }

  /**
   * Começa uma ronda: sorteia o apresentador ao acaso entre os jogadores ligados (pode repetir entre rondas)
   * e mostra o sorteio durante drawMs antes de passar à pergunta.
   */
  _startRound(question) {
    const candidates = this.connectedPlayers();
    if (candidates.length === 0) {
      this.phase = PHASES.LOBBY;
      return;
    }
    // Pergunta do grupo: o autor apresenta sempre essa ronda e não pode carregar no botão.
    if (question.isCustom && this._authorPresent(question.authorId)) {
      this.presenterId = question.authorId;
      this.lastPresenterId = question.authorId;
    } else {
      this.presenterId = this._pickPresenter(candidates);
    }
    this.drawCount += 1;
    this.phase = PHASES.DRAW;
    this.question = {
      data: question,
      buzzOpen: false,
      buzzedBy: null,
      startedAt: null, // quando as respostas abriram pela primeira vez (início da contagem das pistas)
      hintsUnlocked: 0,
      attempts: new Map(), // playerId para total de tentativas nesta pergunta
      streak: { playerId: null, count: 0 }, // respostas erradas seguidas do mesmo jogador
      blocked: new Set(),
      wrongBy: null, // jogador cuja resposta foi dada como errada, durante o aviso de 2 s
      answerSeq: 0, // identificador da vitória no botão atual (ou da última)
      answerStartedAt: null, // quando começou a contagem dos 3 s atual
      awaitingJudgement: false, // os 3 s para responder acabaram: à espera que o apresentador avalie
      swapped: false, // verdadeiro depois de o apresentador usar a única troca permitida nesta ronda
    };
    this._stopAnswerTimer();
    this._schedule(this.config.drawMs, () => {
      // O autor da pergunta do grupo saiu durante o sorteio: descarta-a e usa uma pergunta oficial.
      if (this.question?.data?.isCustom && !this._authorPresent(this.question.data.authorId)) {
        this._startRound(this._takeQuestion({ officialOnly: true }));
        this.onChange();
        return;
      }
      this.phase = PHASES.QUESTION;
      this.onChange();
    });
  }

  /**
   * Se a ronda atual é uma pergunta do grupo cujo autor já não está presente (saiu ou foi expulso),
   * substitui-a por uma pergunta oficial com apresentador escolhido pela rotação justa.
   */
  _replaceCustomIfAuthorGone() {
    if (this.phase !== PHASES.DRAW && this.phase !== PHASES.QUESTION) return false;
    const data = this.question?.data;
    if (!data?.isCustom || this._authorPresent(data.authorId)) return false;
    this._clearTimers();
    this._startRound(this._takeQuestion({ officialOnly: true }));
    return true;
  }

  /**
   * Sorteio justo do apresentador: escolhe ao acaso só entre quem apresentou menos vezes nesta partida
   * e, havendo empate, evita repetir o apresentador da ronda anterior. Assim, com 6 jogadores e 6 rondas,
   * todos apresentam 1 vez; com 4 jogadores e 6 rondas, ninguém apresenta 3 vezes.
   */
  _pickPresenter(candidates) {
    // Quem entrou a meio começa no mínimo atual, para ter a sua vez sem desequilibrar os outros.
    const known = candidates.filter((p) => this.presenterCounts.has(p.id)).map((p) => this.presenterCounts.get(p.id));
    const floor = known.length ? Math.min(...known) : 0;
    for (const p of candidates) {
      if (!this.presenterCounts.has(p.id)) this.presenterCounts.set(p.id, floor);
    }
    const min = Math.min(...candidates.map((p) => this.presenterCounts.get(p.id)));
    let pool = candidates.filter((p) => this.presenterCounts.get(p.id) === min);
    // Só evita o apresentador anterior se houver outra opção empatada.
    if (pool.length > 1) pool = pool.filter((p) => p.id !== this.lastPresenterId);
    const chosen = randomItem(pool, this.rng).id;
    this.presenterCounts.set(chosen, this.presenterCounts.get(chosen) + 1);
    this.lastPresenterId = chosen;
    return chosen;
  }

  /**
   * Verdadeiro se, além de playerId, há outro jogador que ainda pode carregar nesta ronda
   * (ligado, não é o apresentador e não está bloqueado). Serve para a regra de não responder duas vezes
   * seguidas não deixar a ronda presa quando só resta quem acabou de errar.
   */
  _othersCanBuzz(playerId) {
    const q = this.question;
    return this.connectedPlayers().some((p) => p.id !== playerId && p.id !== this.presenterId && !q.blocked.has(p.id));
  }

  /** Verdadeiro se este jogador errou a última resposta e tem de esperar que outro jogador tente primeiro. */
  _mustWaitTurn(playerId) {
    const q = this.question;
    return Boolean(q && q.lastWrongBy === playerId && this._othersCanBuzz(playerId));
  }

  /**
   * O apresentador abre as respostas. Só a primeira vez inicia a contagem das pistas: se as respostas
   * reabrirem depois de uma Errada, o tempo das pistas continua a contar desde o início.
   */
  openBuzz(requesterId) {
    this._requirePresenter(requesterId);
    this._requirePhase(PHASES.QUESTION);
    const q = this.question;
    if (q.buzzOpen || q.buzzedBy) throw new GameError('ALREADY_OPEN', 'As respostas já estão abertas.');
    q.buzzOpen = true;
    if (q.startedAt === null) {
      q.startedAt = this.now();
      this._schedule(this.config.hint1Ms, () => this._unlockHint(1));
      this._schedule(this.config.hint1Ms + this.config.hint2Ms, () => this._unlockHint(2));
      this._schedule(this.config.hint1Ms + this.config.hint2Ms + this.config.hint3Ms, () => this._unlockHint(3));
    }
  }

  /** Desbloqueia a pista n (por omissão 1 aos 10 s, 2 aos 15 s, 3 aos 20 s). As pistas só são enviadas ao apresentador. */
  _unlockHint(n) {
    if (this.phase !== PHASES.QUESTION || !this.question) return;
    this.question.hintsUnlocked = Math.max(this.question.hintsUnlocked, n);
    this.onChange();
  }

  /**
   * Devolve true se este jogador ganhou o botão. O servidor chama isto pela ordem de chegada, por isso o
   * primeiro a chegar ganha. O apresentador, quem está bloqueado e quem carrega com o botão fechado não ganham.
   */
  buzz(playerId) {
    this._requirePlayer(playerId);
    if (this.phase !== PHASES.QUESTION) return false;
    const q = this.question;
    if (!q.buzzOpen || q.buzzedBy) return false;
    if (playerId === this.presenterId) return false;
    if (q.blocked.has(playerId)) return false;
    // Na mesma ronda, quem acabou de errar não pode carregar logo a seguir: outro jogador tenta primeiro.
    if (this._mustWaitTurn(playerId)) return false;
    // Outro jogador carregou: quem errou antes já pode voltar a tentar depois desta resposta.
    if (q.lastWrongBy && q.lastWrongBy !== playerId) q.lastWrongBy = null;
    q.buzzedBy = playerId;
    q.buzzOpen = false;
    q.answerSeq = ++this.answerSeq;
    this._startAnswerTimer();
    return true;
  }

  /**
   * O apresentador avalia a resposta atual, dentro dos 3 s ou depois deles, sem limite de tempo.
   * `answerSeq` (opcional) é o número da resposta que o apresentador viu: se essa resposta já terminou e
   * entretanto outro jogador carregou, a marcação atrasada é recusada para não avaliar a resposta errada.
   */
  judge(requesterId, correct, answerSeq) {
    this._requirePresenter(requesterId);
    this._requirePhase(PHASES.QUESTION);
    const q = this.question;
    const playerId = q.buzzedBy;
    if (!playerId) throw new GameError('NO_BUZZ', 'Ainda ninguém carregou no botão.');
    if (answerSeq !== undefined && answerSeq !== null && answerSeq !== q.answerSeq) {
      throw new GameError('STALE_ANSWER', 'Essa resposta já terminou.');
    }
    this._stopAnswerTimer();

    q.attempts.set(playerId, (q.attempts.get(playerId) ?? 0) + 1);

    if (correct) {
      const player = this.players.get(playerId);
      if (player) player.score += 1;
      this._endRound('correct', playerId);
      return;
    }

    // Tentativas seguidas: se o mesmo jogador erra outra vez, a contagem sobe; se outro jogador respondeu
    // entretanto, a contagem recomeça em 1 para quem errou agora. À 3.ª seguida o jogador fica bloqueado.
    q.streak = q.streak.playerId === playerId
      ? { playerId, count: q.streak.count + 1 }
      : { playerId, count: 1 };
    if (q.streak.count >= this.config.maxConsecutiveAttempts) q.blocked.add(playerId);

    // Resposta errada: mostra-se o aviso "Errada" durante wrongFeedbackMs (2 s) com os botões fechados,
    // para ninguém carregar enquanto o aviso aparece; depois os botões reabrem para quem não está bloqueado.
    q.buzzedBy = null;
    q.buzzOpen = false;
    q.wrongBy = playerId;
    q.lastWrongBy = playerId; // fica à espera que outro jogador tente antes de poder carregar outra vez
    this._schedule(this.config.wrongFeedbackMs, () => {
      // Se a pergunta já acabou entretanto, não há nada a reabrir.
      if (this.phase !== PHASES.QUESTION || this.question !== q || !q.wrongBy) return;
      q.wrongBy = null;
      q.buzzOpen = true;
      this.onChange();
    });
  }

  /**
   * Os 3 s para responder acabaram. Nada é dado como errado: a resposta continua à espera do
   * apresentador, que avalia sem limite de tempo. O botão continua fechado para os outros.
   */
  _answerTimeEnded() {
    this.answerTimer = null;
    const q = this.question;
    if (this.phase !== PHASES.QUESTION || !q || !q.buzzedBy || q.answerStartedAt === null) return;
    q.answerStartedAt = null;
    q.awaitingJudgement = true;
    this.onChange();
  }

  /** Inicia os 3 s para responder (ANSWER_MS). */
  _startAnswerTimer() {
    this._stopAnswerTimer();
    const q = this.question;
    // Ninguém pode avaliar enquanto o apresentador está ausente, por isso não se inicia a contagem.
    if (!this.players.get(this.presenterId)?.connected) return;
    q.answerStartedAt = this.now();
    q.awaitingJudgement = false;
    const handle = setTimeout(() => {
      this.timers.delete(handle);
      if (this.answerTimer === handle) this._answerTimeEnded();
    }, this.config.answerMs);
    this.answerTimer = handle;
    this.timers.add(handle);
  }

  /** Pára a contagem dos 3 s, sem mexer no estado de "à espera da avaliação". */
  _stopAnswerTimer() {
    if (this.answerTimer !== null) {
      clearTimeout(this.answerTimer);
      this.timers.delete(this.answerTimer);
      this.answerTimer = null;
    }
    if (this.question) this.question.answerStartedAt = null;
  }

  /**
   * Troca a pergunta atual por outra do mesmo tema (no máximo 1 vez por ronda).
   * Só o apresentador atual pode trocar, durante a pergunta e enquanto ninguém carregou no botão.
   */
  swapQuestion(requesterId) {
    this._requirePresenter(requesterId);
    this._requirePhase(PHASES.QUESTION);
    const q = this.question;
    if (q.swapped) {
      throw new GameError('ALREADY_SWAPPED', 'Já trocaste a pergunta nesta ronda.');
    }
    // Orçamento de trocas por partida: 6 rondas -> 1, 12 -> 2, 18 -> 3.
    if (this.swapsLeft() <= 0) {
      throw new GameError('NO_SWAPS_LEFT', 'Já não há trocas de pergunta disponíveis nesta partida.');
    }
    if (q.buzzedBy || q.awaitingJudgement || q.wrongBy) {
      throw new GameError('CANNOT_SWAP_NOW', 'Não podes trocar a pergunta enquanto há uma resposta em curso.');
    }
    this._clearTimers();
    // A substituta vem sempre do banco oficial: assim ninguém joga contra uma pergunta do grupo escrita por si.
    const nextQuestion = this._takeQuestion({ officialOnly: true });
    this.swapsUsed += 1; // gasta uma troca do orçamento da partida
    this.question = {
      data: nextQuestion,
      buzzOpen: false,
      buzzedBy: null,
      startedAt: null,
      hintsUnlocked: 0,
      attempts: new Map(),
      streak: { playerId: null, count: 0 },
      blocked: new Set(),
      wrongBy: null,
      answerSeq: 0,
      answerStartedAt: null,
      awaitingJudgement: false,
      swapped: true,
    };
  }

  /** Trocas de pergunta que ainda restam nesta partida (nunca negativo). */
  swapsLeft() {
    return Math.max(0, maxSwapsForRounds(this.totalRounds) - this.swapsUsed);
  }

  /** Fecha a pergunta sem pontos. O anfitrião também o pode fazer se o apresentador se desligou. */
  closeQuestion(requesterId) {
    this._requirePlayer(requesterId);
    if (this.phase !== PHASES.QUESTION && this.phase !== PHASES.DRAW) {
      throw new GameError('WRONG_PHASE', 'Não há nenhuma pergunta aberta.');
    }
    const isPresenter = requesterId === this.presenterId;
    const hostStandIn = requesterId === this.hostId && this.presenterAway();
    if (!isPresenter && !hostStandIn) throw new GameError('NOT_PRESENTER', 'Só o apresentador pode fazer isso.');
    this._endRound('closed', null);
  }

  /**
   * Termina a ronda ('correct' com vencedor, ou 'closed' sem pontos), guarda o resultado e regista-o no
   * histórico da partida. Depois de roundEndMs (6 s) passa à ronda seguinte.
   */
  _endRound(reason, winnerId) {
    this._clearTimers();
    const q = this.question;
    this.lastResult = {
      reason,
      winnerId,
      questionId: q.data.id,
      pergunta: q.data.pergunta,
      resposta: q.data.resposta,
    };
    this.history.push({ round: this.round, winnerId, reason });
    this.phase = PHASES.ROUND_END;
    this.question = { ...q, buzzOpen: false };
    this._schedule(this.config.roundEndMs, () => {
      this._nextRound();
      this.onChange();
    });
  }

  /**
   * O anfitrião expulsa um jogador. O jogador sai da sala (e dos pontos) e não pode voltar a entrar
   * com o mesmo identificador. Se estava a responder, o botão reabre para os outros; se era o apresentador,
   * sorteia-se outro com uma pergunta nova; se ficarem menos jogadores do que o mínimo, volta-se ao lobby.
   */
  kickPlayer(requesterId, targetId) {
    this._requireHost(requesterId);
    if (requesterId === targetId) throw new GameError('CANNOT_KICK_SELF', 'Não te podes expulsar a ti próprio.');
    if (!this.players.has(targetId)) throw new GameError('PLAYER_NOT_FOUND', 'Esse jogador já não está na sala.');

    this.players.delete(targetId);
    this.presenterCounts.delete(targetId);
    this.kickedIds.add(targetId);
    if (this.lastPresenterId === targetId) this.lastPresenterId = null;

    const inRound = this.phase === PHASES.DRAW || this.phase === PHASES.QUESTION || this.phase === PHASES.ROUND_END;
    if (inRound && this.connectedPlayers().length < this.config.minPlayers) {
      // Já não há jogadores suficientes para continuar: volta ao lobby com os pontos a zero.
      this._resetToLobby();
    } else if ((this.phase === PHASES.DRAW || this.phase === PHASES.QUESTION) && targetId === this.presenterId) {
      // O apresentador já viu a resposta: novo sorteio com uma pergunta nova, na mesma ronda.
      // Se era uma pergunta do grupo, a substituta é oficial.
      this._clearTimers();
      this._startRound(this._takeQuestion({ officialOnly: Boolean(this.question?.data?.isCustom) }));
    } else if (this._replaceCustomIfAuthorGone()) {
      // O autor de uma pergunta do grupo ainda por jogar nesta ronda foi expulso: passa a uma pergunta oficial.
    } else if (this.phase === PHASES.QUESTION && this.question) {
      const q = this.question;
      q.blocked.delete(targetId);
      q.attempts.delete(targetId);
      if (q.lastWrongBy === targetId) q.lastWrongBy = null;
      if (q.streak.playerId === targetId) q.streak = { playerId: null, count: 0 };
      if (q.buzzedBy === targetId) {
        // Estava a responder: pára os 3 s e reabre os botões para os outros.
        this._stopAnswerTimer();
        q.buzzedBy = null;
        q.awaitingJudgement = false;
        q.buzzOpen = true;
      }
      if (q.wrongBy === targetId) {
        // Estava no aviso "Errada": reabre já, o temporizador do aviso deixa de ter efeito.
        q.wrongBy = null;
        q.buzzOpen = true;
      }
    }
    this._syncAutoRounds();
    return true;
  }

  /** Volta ao lobby a meio de uma partida (por exemplo, sem jogadores suficientes depois de uma expulsão). */
  _resetToLobby() {
    this._clearTimers();
    this.phase = PHASES.LOBBY;
    this.round = 0;
    this.history = [];
    this.lastResult = null;
    this.presenterId = null;
    this.question = null;
    this.swapsUsed = 0;
    for (const p of this.players.values()) {
      p.score = 0;
      p.ready = false;
    }
  }

  /** Verdadeiro se o apresentador da ronda atual está desligado. */
  presenterAway() {
    if (this.phase !== PHASES.DRAW && this.phase !== PHASES.QUESTION) return false;
    return !this.players.get(this.presenterId)?.connected;
  }

  /**
   * Sorteia outro apresentador quando o atual se desligou. Usa-se uma pergunta nova porque o
   * apresentador antigo já viu a resposta.
   */
  redraw(requesterId) {
    this._requirePlayer(requesterId);
    if (!this.presenterAway()) throw new GameError('PRESENTER_HERE', 'O apresentador continua ligado.');
    this._clearTimers();
    // Se a ronda era uma pergunta do grupo, a substituta é oficial, para o autor não jogar contra a sua pergunta.
    this._startRound(this._takeQuestion({ officialOnly: Boolean(this.question?.data?.isCustom) }));
  }

  /** Fim da partida: passa à folha de pontos. */
  _finish() {
    this.phase = PHASES.FINISHED;
    // Regista o tema jogado para o lobby o marcar discretamente na próxima partida ('geral' não conta).
    if (this.theme !== DEFAULT_THEME) this.playedThemes.add(this.theme);
    this.presenterId = null;
    this.question = null;
  }

  /** Volta ao lobby para uma nova partida, com os pontos e o histórico a zero. Só o anfitrião. */
  newMatch(requesterId) {
    this._requireHost(requesterId);
    this._requirePhase(PHASES.FINISHED);
    this.phase = PHASES.LOBBY;
    this.round = 0;
    this.history = [];
    this.lastResult = null;
    this.swapsUsed = 0; // nova partida, orçamento de trocas reposto
    for (const p of this.players.values()) p.score = 0;
  }

  // ---------- read models ----------

  /** Classificação por pontos (do maior para o menor) e, em caso de empate, por nome. */
  ranking() {
    return [...this.players.values()]
      .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name, 'pt'))
      .map(({ id, name, score, connected }) => ({ id, name, score, connected }));
  }

  /** Tempo decorrido desde que as respostas abriram, pistas já dadas e tempo até à próxima pista. */
  timerInfo() {
    const q = this.question;
    if (!q || q.startedAt === null || this.phase !== PHASES.QUESTION) return null;
    const elapsedMs = this.now() - q.startedAt;
    const hint1At = this.config.hint1Ms;
    const hint2At = this.config.hint1Ms + this.config.hint2Ms;
    const hint3At = hint2At + this.config.hint3Ms;
    let nextHintInMs = null;
    if (q.hintsUnlocked < 1) nextHintInMs = Math.max(0, hint1At - elapsedMs);
    else if (q.hintsUnlocked < 2) nextHintInMs = Math.max(0, hint2At - elapsedMs);
    else if (q.hintsUnlocked < 3) nextHintInMs = Math.max(0, hint3At - elapsedMs);
    return {
      elapsedMs,
      hintsUnlocked: q.hintsUnlocked,
      nextHint: q.hintsUnlocked + 1,
      nextHintInMs,
      // Contagem dos 3 s enquanto alguém está a responder (null nos outros casos).
      answerMs: this.config.answerMs,
      answerRemainingMs: this._answerRemainingMs(),
    };
  }

  /** Milissegundos que faltam dos 3 s para responder, ou null se não há contagem a correr. */
  _answerRemainingMs() {
    const q = this.question;
    if (!q || !q.buzzedBy || q.answerStartedAt === null || this.phase !== PHASES.QUESTION) return null;
    return Math.max(0, this.config.answerMs - (this.now() - q.answerStartedAt));
  }

  /** O estado que um jogador pode ver: só o apresentador recebe a resposta e as pistas, para não haver fuga. */
  viewFor(playerId) {
    const name = (id) => this.players.get(id)?.name ?? null;
    const q = this.question;
    const isPresenter = playerId === this.presenterId && (this.phase === PHASES.DRAW || this.phase === PHASES.QUESTION);
    const inRound = this.phase === PHASES.DRAW || this.phase === PHASES.QUESTION;

    let question = null;
    if (q && (inRound || this.phase === PHASES.ROUND_END)) {
      question = {
        tema: q.data.tema,
        temaLabel: themeLabel(q.data.tema),
        dificuldade: q.data.dificuldade,
        buzzOpen: q.buzzOpen,
        buzzedBy: q.buzzedBy,
        buzzedByName: name(q.buzzedBy),
        hintsUnlocked: q.hintsUnlocked,
        started: q.startedAt !== null,
        attempts: [...this.players.values()]
          .filter((p) => p.id !== this.presenterId)
          .map((p) => ({
            id: p.id,
            name: p.name,
            total: q.attempts.get(p.id) ?? 0,
            consecutive: q.streak.playerId === p.id ? q.streak.count : 0,
            blocked: q.blocked.has(p.id),
          })),
        youBlocked: q.blocked.has(playerId),
        // Errou a última resposta e tem de esperar que outro jogador tente (regra da mesma ronda).
        youWaitingTurn: !q.blocked.has(playerId) && this._mustWaitTurn(playerId),
        answerSeq: q.answerSeq,
        answerMs: this.config.answerMs,
        answerRemainingMs: this._answerRemainingMs(),
        awaitingJudgement: Boolean(q.buzzedBy) && q.awaitingJudgement,
        // Aviso de resposta errada: quem errou e o nome, ou null fora desses 2 s.
        wrongBy: q.wrongBy ?? null,
        wrongByName: q.wrongBy ? name(q.wrongBy) : null,
      };
      if (isPresenter) {
        Object.assign(question, {
          id: q.data.id,
          pergunta: q.data.pergunta,
          resposta: q.data.resposta,
          // Só as pistas desbloqueadas que têm texto: perguntas do grupo podem ter menos de 3 pistas.
          hints: [q.data.pista1, q.data.pista2, q.data.pista3]
            .slice(0, q.hintsUnlocked)
            .filter((hint) => typeof hint === 'string' && hint.trim() !== ''),
          hintCount: [q.data.pista1, q.data.pista2, q.data.pista3].filter((hint) => typeof hint === 'string' && hint.trim() !== '')
            .length,
          isCustom: Boolean(q.data.isCustom),
          swapsLeft: this.swapsLeft(),
          canSwap: this.phase === PHASES.QUESTION && this.swapsLeft() > 0 && !q.swapped && !q.buzzedBy && !q.awaitingJudgement && !q.wrongBy,
        });
      }
    }

    const lastResult = this.lastResult && this.phase === PHASES.ROUND_END
      ? { ...this.lastResult, winnerName: name(this.lastResult.winnerId) }
      : null;

    return {
      code: this.code,
      phase: this.phase,
      you: playerId,
      hostId: this.hostId,
      isHost: playerId === this.hostId,
      isPresenter,
      players: this.connectedPlayers().map(({ id, name: n, ready, score }) => ({ id, name: n, ready, score })),
      ranking: this.ranking(),
      readyCount: this.readyCount(),
      minPlayers: this.config.minPlayers,
      maxPlayers: this.config.maxPlayers ?? 16,
      canStart: this.canStart(),
      theme: this.theme,
      themeLabel: themeLabel(this.theme),
      themes: this.availableThemes(),
      playedThemes: [...this.playedThemes], // temas já jogados nesta sala
      difficulty: this.difficulty,
      difficultyLabel: difficultyChoiceLabel(this.difficulty),
      availableDifficulties: this.availableDifficulties(),
      // Perguntas do grupo: só o total e as perguntas do próprio jogador. Nunca as dos outros.
      customQuestionsEnabled: this.customQuestionsEnabled,
      customQuestionsCount: this._playableCustomQuestions().length,
      myCustomQuestions: this.customQuestions
        .filter((q) => q.authorId === playerId)
        .map(({ id, pergunta, resposta, pista1, pista2, pista3 }) => ({ id, pergunta, resposta, pista1, pista2, pista3 })),
      customQuestionLimits: CUSTOM_QUESTION_LIMITS,

      round: this.round,
      totalRounds: this.totalRounds,
      allowedRounds: ALLOWED_ROUNDS,
      maxConsecutiveAttempts: this.config.maxConsecutiveAttempts,
      drawCount: this.drawCount,
      drawMs: this.config.drawMs,
      hintAtMs: [
        this.config.hint1Ms,
        this.config.hint1Ms + this.config.hint2Ms,
        this.config.hint1Ms + this.config.hint2Ms + this.config.hint3Ms,
      ],
      presenterId: inRound || this.phase === PHASES.ROUND_END ? this.presenterId : null,
      presenterName: inRound || this.phase === PHASES.ROUND_END ? name(this.presenterId) : null,
      presenterAway: this.presenterAway(),
      question,
      timer: this.timerInfo(),
      lastResult,
      // Histórico só de leitura da partida: quem ganhou cada ronda terminada (para a folha de pontos).
      roundHistory: this.history.map((h) => ({ ...h })),
    };
  }

  /** Liberta os temporizadores quando a sala é apagada. */
  destroy() {
    this._clearTimers();
  }

  // ---------- helpers ----------

  /** Agenda uma mudança e guarda o temporizador para poder ser cancelado. */
  _schedule(ms, fn) {
    const handle = setTimeout(() => {
      this.timers.delete(handle);
      fn();
    }, ms);
    this.timers.add(handle);
  }

  // Também limpa a contagem dos 3 s: usado quando a ronda acaba, a pergunta muda, o apresentador é
  // sorteado de novo e quando a sala é destruída.
  _clearTimers() {
    for (const handle of this.timers) clearTimeout(handle);
    this.timers.clear();
    this.answerTimer = null;
    if (this.question) this.question.answerStartedAt = null;
  }

  _requirePlayer(playerId) {
    if (!this.players.has(playerId)) throw new GameError('NOT_IN_ROOM', 'Não estás nesta sala.');
  }

  _requireHost(playerId) {
    this._requirePlayer(playerId);
    if (playerId !== this.hostId) throw new GameError('NOT_HOST', 'Só o anfitrião da sala pode fazer isso.');
  }

  _requirePresenter(playerId) {
    this._requirePlayer(playerId);
    if (playerId !== this.presenterId) throw new GameError('NOT_PRESENTER', 'Só o apresentador pode fazer isso.');
  }

  _requirePhase(phase) {
    if (this.phase !== phase) throw new GameError('WRONG_PHASE', 'Agora não é possível fazer isso.');
  }
}
