import { pickQuestions, randomItem } from './questions.js';

export const PHASES = Object.freeze({
  LOBBY: 'lobby',
  DRAW: 'draw',
  QUESTION: 'question',
  ROUND_END: 'roundEnd',
  FINISHED: 'finished',
});

/** An expected, user-facing error (message in pt-PT). */
export class GameError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

const MAX_NAME_LENGTH = 20;

/**
 * All the rules of one room, with no networking. Actions throw GameError when
 * they are not allowed. Timer-driven changes (draw reveal, hints, next round)
 * call onChange so the transport layer can broadcast them.
 */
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
    this.round = 0;
    this.drawCount = 0;
    this.usedQuestionIds = new Set(); // across matches in this room
    this.matchQuestionIds = new Set(); // this match only
    this.presenterId = null;
    this.question = null; // state of the current round, see _startRound
    this.lastResult = null;
    this.history = []; // { round, winnerId, reason } of every finished round of this match
    this.timers = new Set();
    this.answerTimer = null; // handle of the answer countdown (also kept in this.timers)
    this.answerSeq = 0; // increments on every buzz win, so a late judgement can be detected
  }

  // ---------- players ----------

  addPlayer({ id, name }) {
    const cleanName = String(name ?? '').trim().replace(/\s+/g, ' ').slice(0, MAX_NAME_LENGTH);
    if (!cleanName) throw new GameError('NAME_REQUIRED', 'Escreve o teu nome.');

    let player = this.players.get(id);
    if (!player) {
      // Same name as a disconnected player: treat it as that player coming back.
      const sameName = [...this.players.values()].find((p) => p.name.toLowerCase() === cleanName.toLowerCase());
      if (sameName && sameName.connected) {
        throw new GameError('NAME_TAKEN', 'Já há alguém com esse nome nesta sala.');
      }
      player = sameName;
    }

    if (player) {
      const wasConnected = player.connected;
      player.connected = true;
      // The presenter came back while someone was answering: no new 3 s, the answer
      // goes straight to awaiting judgement so the presenter just judges it.
      if (!wasConnected && player.id === this.presenterId && this.phase === PHASES.QUESTION && this.question?.buzzedBy) {
        this.question.awaitingJudgement = true;
      }
    } else {
      player = { id, name: cleanName, ready: false, connected: true, score: 0, joinedAt: this.now() };
      this.players.set(id, player);
    }
    if (!this.hostId || !this.players.get(this.hostId)?.connected) this.hostId = player.id;
    return player;
  }

  disconnect(playerId) {
    const player = this.players.get(playerId);
    if (!player) return;
    player.connected = false;
    // Nobody can judge while the presenter is away: stop the answer countdown.
    if (playerId === this.presenterId && this.phase === PHASES.QUESTION && this.question?.buzzedBy) {
      this._stopAnswerTimer();
    }
    if (this.hostId === playerId) {
      const next = this.connectedPlayers()[0];
      if (next) this.hostId = next.id;
    }
  }

  /** Leaving on purpose: in the lobby the player is removed, during a match kept for the ranking. */
  leave(playerId) {
    if (this.phase === PHASES.LOBBY) {
      this.players.delete(playerId);
      if (this.hostId === playerId) this.hostId = this.connectedPlayers()[0]?.id ?? null;
    } else {
      this.disconnect(playerId);
    }
  }

  connectedPlayers() {
    return [...this.players.values()].filter((p) => p.connected).sort((a, b) => a.joinedAt - b.joinedAt);
  }

  setReady(playerId, ready) {
    this._requirePlayer(playerId);
    if (this.phase !== PHASES.LOBBY) throw new GameError('WRONG_PHASE', 'A partida já começou.');
    this.players.get(playerId).ready = Boolean(ready);
  }

  readyCount() {
    return this.connectedPlayers().filter((p) => p.ready).length;
  }

  canStart() {
    return this.phase === PHASES.LOBBY && this.readyCount() >= this.config.minPlayers;
  }

  // ---------- match flow ----------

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
    this.lastResult = null;
    this._nextRound();
  }

  _nextRound() {
    this._clearTimers();
    if (this.round >= this.config.rounds) {
      this._finish();
      return;
    }
    this.round += 1;
    this._startRound(this._takeQuestion());
  }

  /** One unused question for this match, also avoiding questions used in earlier matches while possible. */
  _takeQuestion() {
    const [question] = pickQuestions(this.bank, {
      count: 1,
      usedIds: this.usedQuestionIds,
      exclude: this.matchQuestionIds,
      rng: this.rng,
    });
    this.matchQuestionIds.add(question.id);
    this.usedQuestionIds.add(question.id);
    if (this.usedQuestionIds.size >= this.bank.length) {
      // Whole bank used: start over, but keep this match's questions excluded.
      this.usedQuestionIds = new Set(this.matchQuestionIds);
    }
    return question;
  }

  _startRound(question) {
    const candidates = this.connectedPlayers();
    if (candidates.length === 0) {
      this.phase = PHASES.LOBBY;
      return;
    }
    this.presenterId = randomItem(candidates, this.rng).id;
    this.drawCount += 1;
    this.phase = PHASES.DRAW;
    this.question = {
      data: question,
      buzzOpen: false,
      buzzedBy: null,
      startedAt: null, // when buzzing first opened (starts the hint countdown)
      hintsUnlocked: 0,
      attempts: new Map(), // playerId -> total attempts on this question
      streak: { playerId: null, count: 0 }, // consecutive wrong attempts by one player
      blocked: new Set(),
      answerSeq: 0, // id of the current (or latest) buzz win
      answerStartedAt: null, // when the current answer countdown started
      awaitingJudgement: false, // the 3 s to answer ran out: waiting for the presenter to judge
    };
    this._stopAnswerTimer();
    this._schedule(this.config.drawMs, () => {
      this.phase = PHASES.QUESTION;
      this.onChange();
    });
  }

  /** Presenter opens buzzing. The first time also starts the hint countdown. */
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

  _unlockHint(n) {
    if (this.phase !== PHASES.QUESTION || !this.question) return;
    this.question.hintsUnlocked = Math.max(this.question.hintsUnlocked, n);
    this.onChange();
  }

  /** Returns true if this player won the buzz. The server calls this in arrival order. */
  buzz(playerId) {
    this._requirePlayer(playerId);
    if (this.phase !== PHASES.QUESTION) return false;
    const q = this.question;
    if (!q.buzzOpen || q.buzzedBy) return false;
    if (playerId === this.presenterId) return false;
    if (q.blocked.has(playerId)) return false;
    q.buzzedBy = playerId;
    q.buzzOpen = false;
    q.answerSeq = ++this.answerSeq;
    this._startAnswerTimer();
    return true;
  }

  /**
   * Presenter marks the current answer. `answerSeq` (optional) is the buzz the
   * presenter saw: if that answer already ended and someone else buzzed
   * meanwhile, the late mark is rejected.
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

    q.streak = q.streak.playerId === playerId
      ? { playerId, count: q.streak.count + 1 }
      : { playerId, count: 1 };
    if (q.streak.count >= this.config.maxConsecutiveAttempts) q.blocked.add(playerId);

    // Wrong answer: buzzing reopens straight away for whoever is not blocked.
    q.buzzedBy = null;
    q.buzzOpen = true;
  }

  /**
   * The 3 s to answer ran out. Nothing is marked wrong: the answer keeps
   * waiting for the presenter, who judges with no time limit.
   */
  _answerTimeEnded() {
    this.answerTimer = null;
    const q = this.question;
    if (this.phase !== PHASES.QUESTION || !q || !q.buzzedBy || q.answerStartedAt === null) return;
    q.answerStartedAt = null;
    q.awaitingJudgement = true;
    this.onChange();
  }

  _startAnswerTimer() {
    this._stopAnswerTimer();
    const q = this.question;
    // Nobody can judge while the presenter is away.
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

  _stopAnswerTimer() {
    if (this.answerTimer !== null) {
      clearTimeout(this.answerTimer);
      this.timers.delete(this.answerTimer);
      this.answerTimer = null;
    }
    if (this.question) this.question.answerStartedAt = null;
  }

  /** Close the question without points. The host can do it too if the presenter dropped. */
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

  presenterAway() {
    if (this.phase !== PHASES.DRAW && this.phase !== PHASES.QUESTION) return false;
    return !this.players.get(this.presenterId)?.connected;
  }

  /**
   * Re-draw the presenter when the current one dropped. A new question is used
   * because the old presenter has already seen the answer.
   */
  redraw(requesterId) {
    this._requirePlayer(requesterId);
    if (!this.presenterAway()) throw new GameError('PRESENTER_HERE', 'O apresentador continua ligado.');
    this._clearTimers();
    this._startRound(this._takeQuestion());
  }

  _finish() {
    this.phase = PHASES.FINISHED;
    this.presenterId = null;
    this.question = null;
  }

  newMatch(requesterId) {
    this._requireHost(requesterId);
    this._requirePhase(PHASES.FINISHED);
    this.phase = PHASES.LOBBY;
    this.round = 0;
    this.history = [];
    this.lastResult = null;
    for (const p of this.players.values()) p.score = 0;
  }

  // ---------- read models ----------

  ranking() {
    return [...this.players.values()]
      .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name, 'pt'))
      .map(({ id, name, score, connected }) => ({ id, name, score, connected }));
  }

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
      // Answer countdown while someone is answering (null otherwise).
      answerMs: this.config.answerMs,
      answerRemainingMs: this._answerRemainingMs(),
    };
  }

  _answerRemainingMs() {
    const q = this.question;
    if (!q || !q.buzzedBy || q.answerStartedAt === null || this.phase !== PHASES.QUESTION) return null;
    return Math.max(0, this.config.answerMs - (this.now() - q.answerStartedAt));
  }

  /** The state one player is allowed to see (only the presenter gets the answer and hints). */
  viewFor(playerId) {
    const name = (id) => this.players.get(id)?.name ?? null;
    const q = this.question;
    const isPresenter = playerId === this.presenterId && (this.phase === PHASES.DRAW || this.phase === PHASES.QUESTION);
    const inRound = this.phase === PHASES.DRAW || this.phase === PHASES.QUESTION;

    let question = null;
    if (q && (inRound || this.phase === PHASES.ROUND_END)) {
      question = {
        tema: q.data.tema,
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
        answerSeq: q.answerSeq,
        answerMs: this.config.answerMs,
        answerRemainingMs: this._answerRemainingMs(),
        awaitingJudgement: Boolean(q.buzzedBy) && q.awaitingJudgement,
      };
      if (isPresenter) {
        Object.assign(question, {
          id: q.data.id,
          pergunta: q.data.pergunta,
          resposta: q.data.resposta,
          hints: [q.data.pista1, q.data.pista2, q.data.pista3].slice(0, q.hintsUnlocked),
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
      canStart: this.canStart(),
      round: this.round,
      totalRounds: this.config.rounds,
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
      // Read-only history of the match: who won each finished round (for the score sheet).
      roundHistory: this.history.map((h) => ({ ...h })),
    };
  }

  destroy() {
    this._clearTimers();
  }

  // ---------- helpers ----------

  _schedule(ms, fn) {
    const handle = setTimeout(() => {
      this.timers.delete(handle);
      fn();
    }, ms);
    this.timers.add(handle);
  }

  // Also clears the answer countdown: used when the round ends, the question
  // changes, the presenter is re-drawn and when the room is destroyed.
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
