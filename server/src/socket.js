/**
 * Camada de rede: traduz os eventos do Socket.IO em chamadas às regras da sala (Room) e envia a cada
 * jogador apenas o estado que ele pode ver. A lógica do jogo não vive aqui.
 */
import { GameError, PHASES } from './game/Room.js';

const ID_PATTERN = /^[A-Za-z0-9_-]{8,64}$/;

/**
 * Liga o Socket.IO às salas e devolve uma função que pára o temporizador de contagem.
 */
export function registerSocketHandlers(io, manager) {
  // "CODIGO:playerId" para socket.id da ligação atual desse jogador. Serve para detetar quando o mesmo jogador
  // abre o jogo noutro separador e para não marcar como desligado quem já foi substituído por uma ligação nova.
  const sockets = new Map();
  const key = (code, playerId) => code + ':' + playerId;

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

  io.on('connection', (socket) => {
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
      socket.data = {};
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
      const left = detach();
      if (left && left.room !== room) {
        left.room.disconnect(left.playerId);
        broadcast(left.room);
      }
      const id = ID_PATTERN.test(playerId ?? '') ? playerId : crypto.randomUUID();
      const player = room.addPlayer({ id, name });
      const previous = sockets.get(key(room.code, player.id));
      if (previous && previous !== socket.id) io.to(previous).emit('replaced');
      sockets.set(key(room.code, player.id), socket.id);
      socket.data = { code: room.code, playerId: player.id };
      socket.join(room.code);
      return { room, result: { code: room.code, playerId: player.id } };
    }

    /**
     * Envolve um tratador de evento: executa-o, responde pelo ack e envia o novo estado da sala.
     * Os erros esperados do jogo (GameError) voltam como mensagem em pt-PT; os outros não são expostos.
     */
    function on(event, handler) {
      socket.on(event, (payload, ack) => {
        const reply = typeof ack === 'function' ? ack : () => {};
        try {
          const { room, result } = handler(payload && typeof payload === 'object' ? payload : {});
          reply({ ok: true, ...result });
          if (room) broadcast(room);
        } catch (err) {
          if (err instanceof GameError) {
            reply({ ok: false, code: err.code, error: err.message });
          } else {
            console.error('[socket] ' + event + ' failed:', err);
            reply({ ok: false, code: 'INTERNAL', error: 'Ocorreu um erro inesperado.' });
          }
        }
      });
    }

    // Criar sala: quem cria é o anfitrião.
    on('room:create', ({ name, playerId }) => attach(manager.create(), { name, playerId }));

    // Entrar numa sala pelo código (ou voltar a entrar depois de recarregar).
    on('room:join', ({ code, name, playerId }) => {
      const room = manager.get(code);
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
      const { room, playerId } = current();
      room.setReady(playerId, ready);
      return { room };
    });

    // O anfitrião escolhe ou altera o tema da sala no lobby.
    on('room:setTheme', ({ theme }) => {
      const { room, playerId } = current();
      room.setTheme(playerId, theme);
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
      const { room, playerId } = current();
      room.judge(playerId, correct === true, typeof answerSeq === 'number' ? answerSeq : undefined);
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

    // Voltar ao lobby depois do fim da partida.
    on('match:new', () => {
      const { room, playerId } = current();
      room.newMatch(playerId);
      return { room };
    });

    // Ligação perdida (rede, separador fechado, telemóvel bloqueado).
    socket.on('disconnect', () => {
      const left = detach();
      if (left) {
        left.room.disconnect(left.playerId);
        broadcast(left.room);
      }
    });
  });

  return () => clearInterval(ticker);
}
