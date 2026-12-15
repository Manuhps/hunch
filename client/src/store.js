import { reactive } from 'vue';
import { io } from 'socket.io-client';

const ID_KEY = 'quizBuzzer.playerId';
const NAME_KEY = 'quizBuzzer.name';
const ROOM_KEY = 'quizBuzzer.room';

/**
 * crypto.randomUUID only exists on HTTPS or localhost, and on the local network
 * the game runs over plain HTTP, so build the id from getRandomValues instead.
 */
function newId() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function storedPlayerId() {
  let id = localStorage.getItem(ID_KEY);
  if (!id) {
    id = newId();
    localStorage.setItem(ID_KEY, id);
  }
  return id;
}

export const store = reactive({
  connected: false,
  state: null, // the room as this player sees it (sent by the server)
  timer: null, // countdown ticks from the server
  error: '',
  savedName: localStorage.getItem(NAME_KEY) || '',
});

const socket = io();

function request(event, payload = {}) {
  return new Promise((resolve) => {
    socket.timeout(8000).emit(event, payload, (err, res) => {
      if (err) res = { ok: false, error: 'Sem resposta do servidor. Verifica a ligação.' };
      store.error = res.ok ? '' : res.error;
      resolve(res);
    });
  });
}

function remember(code, name) {
  localStorage.setItem(ROOM_KEY, code);
  localStorage.setItem(NAME_KEY, name);
  store.savedName = name;
}

socket.on('connect', async () => {
  store.connected = true;
  // After a reload or a dropped connection, go back into the same room as the same player.
  const code = localStorage.getItem(ROOM_KEY);
  const name = localStorage.getItem(NAME_KEY);
  // Opening an invite link for a different room should not throw you back into the old one.
  const linkCode = (new URLSearchParams(location.search).get('sala') || '').toUpperCase();
  if (code && linkCode && linkCode !== code) {
    localStorage.removeItem(ROOM_KEY);
    return;
  }
  if (code && name) {
    const res = await request('room:join', { code, name, playerId: storedPlayerId() });
    if (!res.ok) {
      localStorage.removeItem(ROOM_KEY);
      store.state = null;
    }
  }
});
socket.on('disconnect', () => {
  store.connected = false;
});
socket.on('state', (state) => {
  store.state = state;
  if (state.phase !== 'question') store.timer = null;
  else if (state.timer) store.timer = state.timer;
});
socket.on('timer', (timer) => {
  store.timer = timer;
});
socket.on('replaced', () => {
  store.state = null;
  store.error = 'Abriste o jogo noutro separador ou dispositivo.';
});

export const actions = {
  async createRoom(name) {
    const res = await request('room:create', { name, playerId: storedPlayerId() });
    if (res.ok) remember(res.code, name);
    return res;
  },
  async joinRoom(code, name) {
    const res = await request('room:join', { code, name, playerId: storedPlayerId() });
    if (res.ok) remember(res.code, name);
    return res;
  },
  async leaveRoom() {
    localStorage.removeItem(ROOM_KEY);
    await request('room:leave');
    store.state = null;
    history.replaceState(null, '', '/');
  },
  setReady: (ready) => request('player:ready', { ready }),
  startMatch: () => request('match:start'),
  openBuzz: () => request('buzz:open'),
  buzz: () => request('buzz:press'),
  // answerSeq lets the server reject a mark that arrives after that answer already ended (timeout).
  judge: (correct) => request('answer:judge', { correct, answerSeq: store.state?.question?.answerSeq }),
  closeQuestion: () => request('question:close'),
  redraw: () => request('round:redraw'),
  newMatch: () => request('match:new'),
};

export function shareLink(code) {
  return location.origin + '/?sala=' + code;
}
