import { GameError, PHASES } from './game/Room.js';

const ID_PATTERN = /^[A-Za-z0-9_-]{8,64}$/;

/**
 * Socket.IO wiring: translates events into Room calls and sends each player
 * their own view of the room after every change.
 */
export function registerSocketHandlers(io, manager) {
  // "CODE:playerId" -> socket.id of that player's current connection
  const sockets = new Map();
  const key = (code, playerId) => code + ':' + playerId;

  function broadcast(room) {
    for (const player of room.players.values()) {
      const socketId = sockets.get(key(room.code, player.id));
      if (socketId && player.connected) io.to(socketId).emit('state', room.viewFor(player.id));
    }
  }
  manager.onRoomChange = broadcast;

  // Server-driven countdown: one tick per second to rooms with a running question.
  const ticker = setInterval(() => {
    for (const room of manager.rooms.values()) {
      const timer = room.phase === PHASES.QUESTION ? room.timerInfo() : null;
      if (timer) io.to(room.code).emit('timer', timer);
    }
  }, 1000);
  ticker.unref?.();

  io.on('connection', (socket) => {
    const current = () => {
      const { code, playerId } = socket.data;
      const room = code ? manager.get(code) : undefined;
      if (!room || !room.players.has(playerId)) throw new GameError('NOT_IN_ROOM', 'Não estás em nenhuma sala.');
      return { room, playerId };
    };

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

    /** Wraps a handler: runs it, replies through the ack and broadcasts the room. */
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

    on('room:create', ({ name, playerId }) => attach(manager.create(), { name, playerId }));

    on('room:join', ({ code, name, playerId }) => {
      const room = manager.get(code);
      if (!room) throw new GameError('ROOM_NOT_FOUND', 'Não existe nenhuma sala com esse código.');
      return attach(room, { name, playerId });
    });

    on('room:leave', () => {
      const left = detach();
      if (left) left.room.leave(left.playerId);
      return { room: left?.room };
    });

    on('player:ready', ({ ready }) => {
      const { room, playerId } = current();
      room.setReady(playerId, ready);
      return { room };
    });

    on('match:start', () => {
      const { room, playerId } = current();
      room.startMatch(playerId);
      return { room };
    });

    on('buzz:open', () => {
      const { room, playerId } = current();
      room.openBuzz(playerId);
      return { room };
    });

    on('buzz:press', () => {
      const { room, playerId } = current();
      // Node handles socket events one at a time, so arrival order decides who was first.
      const won = room.buzz(playerId);
      return { room: won ? room : null, result: { won } };
    });

    on('answer:judge', ({ correct, answerSeq }) => {
      const { room, playerId } = current();
      room.judge(playerId, correct === true, typeof answerSeq === 'number' ? answerSeq : undefined);
      return { room };
    });

    on('question:close', () => {
      const { room, playerId } = current();
      room.closeQuestion(playerId);
      return { room };
    });

    on('round:redraw', () => {
      const { room, playerId } = current();
      room.redraw(playerId);
      return { room };
    });

    on('match:new', () => {
      const { room, playerId } = current();
      room.newMatch(playerId);
      return { room };
    });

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
