/**
 * Camada de rede: traduz os eventos do Socket.IO em chamadas às regras da sala (Room) e envia a cada
 * jogador apenas o estado que ele pode ver. Inclui validação estrita de payloads e proteção contra spam.
 */
import { GameError, PHASES } from './game/Room.js';
import {
  RateLimiter,
  assertRoomCode,
  assertString,
  clientIpFromRequest,
  sanitizePayload,
} from './security.js';

const ID_PATTERN = /^[A-Za-z0-9_-]{8,64}$/;

/**
 * Liga o Socket.IO às salas e devolve uma função que pára os temporizadores internos.
 */
export function registerSocketHandlers(io, manager, config = manager.config || {}) {
  // "CODIGO:playerId" para socket.id da ligação atual desse jogador. Serve para detetar quando o mesmo jogador
  // abre o jogo noutro separador e para não marcar como desligado quem já foi substituído por uma ligação nova.
  const sockets = new Map();
  const key = (code, playerId) => code + ':' + playerId;

  // Controlo de ligações simultâneas por IP e limitadores de taxa em memória.
  const connectionsByIp = new Map();
  const maxConns = config.maxConnectionsPerIp ?? 20;
  const createRoomLimiter = new RateLimiter({
    max: config.createRoomRateLimitMax ?? 10,
    windowMs: config.createRoomRateLimitWindowMs ?? 60_000,
  });
  const eventLimiter = new RateLimiter({
    max: config.socketEventRateLimitMax ?? 40,
    windowMs: config.socketEventRateLimitWindowMs ?? 10_000,
  });

  // Limita ligações simultâneas por IP antes de aceitar o socket.
  io.use((socket, next) => {
    if (!maxConns || maxConns <= 0) return next();
    const ip = clientIpFromRequest(socket.request);
    const active = connectionsByIp.get(ip) || 0;
    if (active >= maxConns) {
      return next(new Error('Demasiadas ligações simultâneas a partir desta rede.'));
    }
    connectionsByIp.set(ip, active + 1);
    socket.data._ip = ip;
    return next();
  });

  /** Envia a cada jogador ligado a sua própria vista da sala, para a resposta e as pistas nunca irem para os jogadores. */
  function broadcast(room) {
    for (const player of room.players.values()) {
      const socketId = sockets.get(key(room.code, player.id));
      if (socketId && player.connected) io.to(socketId).emit('state', room.viewFor(player.id));
    }
  }
  manager.onRoomChange = broadcast;

  // Contagem controlada pelo servidor: um sinal por segundo para as salas com pergunta em curso, para todos os ecrãs verem o mesmo tempo.
  const ticker = setInterval(() => {
    for (const room of manager.rooms.values()) {
      const timer = room.phase === PHASES.QUESTION ? room.timerInfo() : null;
      if (timer) io.to(room.code).emit('timer', timer);
    }
  }, 1000);
  ticker.unref?.();

  // Limpeza periódica dos baldes de rate limit expirados para não acumular memória.
  const limiterSweeper = setInterval(() => {
    createRoomLimiter.sweep();
    eventLimiter.sweep();
  }, 60_000);
  limiterSweeper.unref?.();

  io.on('connection', (socket) => {
    const ip = socket.data._ip || clientIpFromRequest(socket.request);

    /** Sala e jogador desta ligação; falha se a ligação ainda não entrou numa sala. */
    const current = () => {
      const { code, playerId } = socket.data;
      const room = code ? manager.get(code) : undefined;
      if (!room || !room.players.has(playerId)) throw new GameError('NOT_IN_ROOM', 'Não estás em nenhuma sala.');
      return { room, playerId };
    };

    /**
     * Desliga esta ligação da sala onde estava. Devolve a sala e o jogador só se esta era a ligação ativa
     * desse jogador, para que uma ligação antiga que feche não desligue a nova.
     */
    function detach() {
      const { code, playerId } = socket.data;
      if (!code) return null;
      socket.leave(code);
      socket.data.code = undefined;
      socket.data.playerId = undefined;
      const room = manager.get(code);
      if (room && sockets.get(key(code, playerId)) === socket.id) {
        sockets.delete(key(code, playerId));
        return { room, playerId };
      }
      return null;
    }

    /**
     * Liga esta ligação a uma sala, reaproveitando o playerId guardado no telemóvel para que voltar a entrar
     * depois de recarregar conte como o mesmo jogador. Avisa a ligação anterior se o mesmo jogador abriu noutro lado.
     */
    function attach(room, { name, playerId }) {
      const safeName = assertString(name, {
        maxLength: 60,
        required: true,
        code: 'INVALID_NAME',
        message: 'Escreve o teu nome.',
      });
      const safeId = assertString(playerId, { maxLength: 64, required: false });

      const left = detach();
      if (left && left.room !== room) {
        left.room.disconnect(left.playerId);
        broadcast(left.room);
      }
      const id = safeId && ID_PATTERN.test(safeId) ? safeId : crypto.randomUUID();
      const player = room.addPlayer({ id, name: safeName });
      const previous = sockets.get(key(room.code, player.id));
      if (previous && previous !== socket.id) io.to(previous).emit('replaced');
      sockets.set(key(room.code, player.id), socket.id);
      socket.data.code = room.code;
      socket.data.playerId = player.id;
      socket.join(room.code);
      return { room, result: { code: room.code, playerId: player.id } };
    }

    /**
     * Envolve um tratador de evento: aplica rate limit por socket, valida o payload, executa o tratador
     * e devolve apenas mensagens controladas em pt-PT em caso de erro.
     */
    function on(event, handler) {
      socket.on(event, (payload, ack) => {
        const reply = typeof ack === 'function' ? ack : () => {};
        try {
          if (!eventLimiter.hit(socket.id).allowed) {
            throw new GameError('RATE_LIMITED', 'Demasiados pedidos seguidos. Aguarda uns segundos.');
          }
          const safePayload = sanitizePayload(payload);
          const { room, result } = handler(safePayload);
          reply({ ok: true, ...result });
          if (room) broadcast(room);
        } catch (err) {
          if (err instanceof GameError) {
            reply({ ok: false, code: err.code, error: err.message });
          } else {
            // Regista apenas o evento e a mensagem sem despejar payloads nem dados do utilizador.
            console.error('[socket] ' + event + ' falhou:', err?.message || 'erro desconhecido');
            reply({ ok: false, code: 'INTERNAL', error: 'Ocorreu um erro inesperado.' });
          }
        }
      });
    }

    // Criar sala: quem cria é o anfitrião (sujeito a limite por IP para travar spam de salas).
    on('room:create', ({ name, playerId }) => {
      if (!createRoomLimiter.hit(ip).allowed) {
        throw new GameError('RATE_LIMITED', 'Criaste demasiadas salas num minuto. Aguarda um pouco.');
      }
      // Valida o nome antes de instanciar a sala para não deixar salas órfãs em memória.
      const safeName = assertString(name, {
        maxLength: 60,
        required: true,
        code: 'INVALID_NAME',
        message: 'Escreve o teu nome.',
      });
      return attach(manager.create(), { name: safeName, playerId });
    });

    // Entrar numa sala pelo código (ou voltar a entrar depois de recarregar).
    on('room:join', ({ code, name, playerId }) => {
      const safeCode = assertRoomCode(code);
      const room = manager.get(safeCode);
      if (!room) throw new GameError('ROOM_NOT_FOUND', 'Não existe nenhuma sala com esse código.');
      return attach(room, { name, playerId });
    });

    // Sair de propósito.
    on('room:leave', () => {
      const left = detach();
      if (left) left.room.leave(left.playerId);
      return { room: left?.room };
    });

    // Marcar ou desmarcar "Pronto" no lobby.
    on('player:ready', ({ ready }) => {
      if (typeof ready !== 'boolean') throw new GameError('INVALID_INPUT', 'Estado inválido.');
      const { room, playerId } = current();
      room.setReady(playerId, ready);
      return { room };
    });

    // O anfitrião escolhe ou altera o tema da sala no lobby.
    on('room:setTheme', ({ theme }) => {
      const safeTheme = assertString(theme, {
        maxLength: 40,
        required: true,
        code: 'INVALID_THEME',
        message: 'Tema inválido.',
      });
      const { room, playerId } = current();
      room.setTheme(playerId, safeTheme);
      return { room };
    });

    // O anfitrião escolhe a dificuldade das perguntas no lobby (todas, facil, intermedia ou dificil).
    on('room:setDifficulty', ({ difficulty }) => {
      const safeDifficulty = assertString(difficulty, {
        maxLength: 20,
        required: true,
        code: 'INVALID_DIFFICULTY',
        message: 'Dificuldade inválida.',
      });
      const { room, playerId } = current();
      // A sala confirma se quem pede é o anfitrião, se está no lobby e se há perguntas suficientes.
      room.setDifficulty(playerId, safeDifficulty);
      return { room };
    });

    // O anfitrião liga ou desliga as perguntas do grupo no lobby.
    on('room:setCustomQuestionsEnabled', ({ enabled }) => {
      const { room, playerId } = current();
      room.setCustomQuestionsEnabled(playerId, enabled);
      return { room };
    });

    // Um jogador adiciona uma pergunta do grupo (máximo 2 por jogador).
    on('room:addCustomQuestion', ({ pergunta, resposta, pista1, pista2, pista3 }) => {
      // Limites de tamanho antes de chegar à sala; a sala volta a validar o conteúdo.
      for (const [value, max] of [[pergunta, 240], [resposta, 120], [pista1, 200], [pista2, 200], [pista3, 200]]) {
        if (value !== undefined && value !== null) {
          assertString(value, { maxLength: max, code: 'INVALID_CUSTOM_QUESTION', message: 'Texto inválido ou demasiado longo.' });
        }
      }
      const { room, playerId } = current();
      room.addCustomQuestion(playerId, { pergunta, resposta, pista1, pista2, pista3 });
      return { room };
    });

    // Um jogador remove uma das suas próprias perguntas do grupo.
    on('room:removeCustomQuestion', ({ questionId }) => {
      const safeId = assertString(questionId, {
        maxLength: 40,
        required: true,
        code: 'CUSTOM_NOT_FOUND',
        message: 'Pergunta inválida.',
      });
      const { room, playerId } = current();
      room.removeCustomQuestion(playerId, safeId);
      return { room };
    });

    // O anfitrião escolhe o número de rondas da partida no lobby (6, 12 ou 18).
    on('set_rounds', ({ rounds }) => {
      if (typeof rounds !== 'number' || !Number.isInteger(rounds)) {
        throw new GameError('INVALID_ROUNDS', 'Escolhe 6, 12 ou 18 rondas.');
      }
      const { room, playerId } = current();
      room.setRounds(playerId, rounds);
      return { room };
    });

    // O apresentador troca a pergunta atual por outra do mesmo tema (máx. 1 vez por ronda).
    on('swap_question', () => {
      const { room, playerId } = current();
      room.swapQuestion(playerId);
      return { room };
    });

    // O anfitrião começa a partida.
    on('match:start', () => {
      const { room, playerId } = current();
      room.startMatch(playerId);
      return { room };
    });

    // O apresentador abre as respostas ("Iniciar resposta").
    on('buzz:open', () => {
      const { room, playerId } = current();
      room.openBuzz(playerId);
      return { room };
    });

    // Um jogador carregou no botão.
    on('buzz:press', () => {
      const { room, playerId } = current();
      // O Node trata os eventos um de cada vez, por isso a ordem de chegada decide quem foi o primeiro.
      const won = room.buzz(playerId);
      return { room: won ? room : null, result: { won } };
    });

    // O apresentador marca Correta ou Errada. O answerSeq identifica a resposta que ele viu.
    on('answer:judge', ({ correct, answerSeq }) => {
      if (typeof correct !== 'boolean') throw new GameError('INVALID_INPUT', 'Avaliação inválida.');
      const { room, playerId } = current();
      room.judge(playerId, correct, typeof answerSeq === 'number' ? answerSeq : undefined);
      return { room };
    });

    // Fechar a pergunta sem pontos.
    on('question:close', () => {
      const { room, playerId } = current();
      room.closeQuestion(playerId);
      return { room };
    });

    // Sortear outro apresentador quando o atual se desligou.
    on('round:redraw', () => {
      const { room, playerId } = current();
      room.redraw(playerId);
      return { room };
    });

    // O anfitrião expulsa um jogador: valida o id, avisa a ligação do expulso e tira-a da sala.
    on('room:kick', ({ targetId }) => {
      const safeTarget = assertString(targetId, {
        maxLength: 64,
        required: true,
        code: 'INVALID_INPUT',
        message: 'Jogador inválido.',
      });
      if (!ID_PATTERN.test(safeTarget)) throw new GameError('INVALID_INPUT', 'Jogador inválido.');
      const { room, playerId } = current();
      room.kickPlayer(playerId, safeTarget);
      const targetSocketId = sockets.get(key(room.code, safeTarget));
      sockets.delete(key(room.code, safeTarget));
      if (targetSocketId) {
        const target = io.sockets.sockets.get(targetSocketId);
        io.to(targetSocketId).emit('room:kicked', { message: 'Foste removido da sala pelo anfitrião.' });
        if (target) {
          target.leave(room.code);
          target.data.code = undefined;
          target.data.playerId = undefined;
        }
      }
      return { room };
    });

    // Voltar ao lobby depois do fim da partida.
    on('match:new', () => {
      const { room, playerId } = current();
      room.newMatch(playerId);
      return { room };
    });

    // Ligação perdida (rede, separador fechado, telemóvel bloqueado).
    socket.on('disconnect', () => {
      if (socket.data._ip) {
        const remaining = (connectionsByIp.get(socket.data._ip) || 1) - 1;
        if (remaining <= 0) connectionsByIp.delete(socket.data._ip);
        else connectionsByIp.set(socket.data._ip, remaining);
      }
      const left = detach();
      if (left) {
        left.room.disconnect(left.playerId);
        broadcast(left.room);
      }
    });
  });

  return () => {
    clearInterval(ticker);
    clearInterval(limiterSweeper);
  };
}
