/**
 * Estado partilhado da app no telemóvel e ligação ao servidor por Socket.IO.
 * O servidor é a autoridade: o telemóvel só mostra o estado que recebe e envia ações.
 * O identificador do jogador, o nome e a sala ficam no localStorage para voltar a entrar depois de recarregar.
 */
import { reactive } from 'vue';
import { io } from 'socket.io-client';

// Chaves do localStorage.
const ID_KEY = 'hunch.playerId';
const NAME_KEY = 'hunch.name';
const ROOM_KEY = 'hunch.room';

/** Lê o código de sala do link de convite (?sala=XXXX), mantendo-o mesmo após passar pela introdução. */
function initialInviteCode() {
  const raw = new URLSearchParams(location.search).get('sala') || '';
  const clean = raw.trim().toUpperCase();
  return /^[A-Z0-9]{4,8}$/.test(clean) ? clean : '';
}

/**
 * crypto.randomUUID só existe em HTTPS ou localhost e, na rede local, o jogo corre em HTTP
 * simples, por isso o identificador é construído com getRandomValues.
 */
function newId() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

/** Identificador deste telemóvel, criado uma vez e guardado para o servidor reconhecer o jogador quando volta. */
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
  everConnected: false, // verdadeiro depois da primeira ligação; o ecrã de entrada só aparece no arranque
  connectFailed: false, // a primeira ligação falhou (servidor em baixo ou sem rede)
  state: null, // a sala tal como este jogador a vê (enviada pelo servidor)
  timer: null, // sinais de contagem enviados pelo servidor
  error: '',
  savedName: localStorage.getItem(NAME_KEY) || '',
  // Verdadeiro enquanto se tenta voltar a uma sala guardada depois de recarregar; o ecrã de entrada é saltado se a volta resultar.
  rejoining: Boolean(localStorage.getItem(ROOM_KEY) && localStorage.getItem(NAME_KEY)),
  rejoinChecked: false,
  // Código vindo de ?sala=XXXX guardado no arranque para pré-preencher o ecrã inicial.
  pendingRoomCode: initialInviteCode(),
});

// Nas páginas de informação (/regras, /privacidade, /termos) e em /baralhos não se liga ao servidor:
// se ligasse com o mesmo identificador, o separador do jogo receberia «replaced» e o jogador sairia da sala.
// O pop-up das regras não muda de URL, por isso a ligação da sala mantém-se.
const INFO_PATHS = ['/regras', '/privacidade', '/termos', '/baralhos'];
const onInfoPage = () => INFO_PATHS.includes(location.pathname.replace(/\/+$/, '') || '/');
const socket = io({ autoConnect: !onInfoPage() });

/**
 * Envia um evento e espera a resposta do servidor. Se não houver resposta em 8 s, mostra um erro de ligação
 * em vez de deixar o botão sem reação.
 */
function request(event, payload = {}) {
  return new Promise((resolve) => {
    socket.timeout(8000).emit(event, payload, (err, res) => {
      if (err) res = { ok: false, error: 'Sem resposta do servidor. Verifica a ligação.' };
      store.error = res.ok ? '' : res.error;
      resolve(res);
    });
  });
}

/** Guarda a sala e o nome para voltar a entrar automaticamente. */
function remember(code, name) {
  localStorage.setItem(ROOM_KEY, code);
  localStorage.setItem(NAME_KEY, name);
  store.savedName = name;
}

socket.on('connect', async () => {
  store.connected = true;
  store.everConnected = true;
  store.connectFailed = false;
  // Depois de recarregar ou de perder a ligação, volta à mesma sala como o mesmo jogador.
  const code = localStorage.getItem(ROOM_KEY);
  const name = localStorage.getItem(NAME_KEY);
  // Abrir um link de convite para outra sala não deve levar de volta à sala antiga.
  const linkCode = (new URLSearchParams(location.search).get('sala') || '').toUpperCase();
  if (code && linkCode && linkCode !== code) {
    localStorage.removeItem(ROOM_KEY);
    return;
  }
  if (code && name) {
    const res = await request('room:join', { code, name, playerId: storedPlayerId() });
    if (!res.ok) {
      // Só esquece a sala se o servidor a recusou explicitamente (ex.: sala já expirou); numa falha
      // transitória de rede mantém o código guardado para tentar de novo ao reconectar.
      if (res.code) localStorage.removeItem(ROOM_KEY);
      store.state = null;
    }
  }
  // A tentativa de voltar à sala terminou (com ou sem sucesso).
  store.rejoining = false;
  store.rejoinChecked = true;
});
// Falha ao ligar antes de haver qualquer ligação: mostra a opção de tentar de novo no ecrã de entrada.
socket.on('connect_error', () => {
  if (!store.everConnected) store.connectFailed = true;
});

socket.on('disconnect', () => {
  store.connected = false;
});
// Estado completo da sala, enviado sempre que algo muda.
socket.on('state', (state) => {
  store.state = state;
  if (state.phase !== 'question') store.timer = null;
  else if (state.timer) store.timer = state.timer;
});
// Sinal de contagem, uma vez por segundo.
socket.on('timer', (timer) => {
  store.timer = timer;
});
// O mesmo jogador abriu o jogo noutro separador ou dispositivo: esta ligação deixa de ser a ativa.
socket.on('replaced', () => {
  store.state = null;
  store.error = 'Abriste o jogo noutro separador ou dispositivo.';
});

// O anfitrião expulsou este jogador: esquece a sala (para não voltar a entrar ao recarregar) e volta ao início.
socket.on('room:kicked', (payload) => {
  localStorage.removeItem(ROOM_KEY);
  store.state = null;
  store.timer = null;
  store.error = typeof payload?.message === 'string' ? payload.message.slice(0, 120) : 'Foste removido da sala pelo anfitrião.';
  history.replaceState(null, '', '/');
});

/** Ações que os ecrãs podem pedir ao servidor. */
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
  /** Sai da sala e esquece-a, para não voltar a entrar ao recarregar. */
  async leaveRoom() {
    localStorage.removeItem(ROOM_KEY);
    await request('room:leave');
    store.state = null;
    history.replaceState(null, '', '/');
  },
  setReady: (ready) => request('player:ready', { ready }),
  // Só o anfitrião pode mudar o tema na sala de espera.
  setTheme: (theme) => request('room:setTheme', { theme }),
  // Pede ao servidor para mudar a dificuldade (só o anfitrião, só no lobby).
  setDifficulty: (difficulty) => request('room:setDifficulty', { difficulty }),
  // Perguntas do grupo: ligar/desligar (anfitrião), adicionar e remover as próprias perguntas.
  setCustomQuestionsEnabled: (enabled) => request('room:setCustomQuestionsEnabled', { enabled }),
  addCustomQuestion: (question) => request('room:addCustomQuestion', question),
  removeCustomQuestion: (questionId) => request('room:removeCustomQuestion', { questionId }),
  // Só o anfitrião pode mudar o número de rondas na sala de espera (6, 12 ou 18).
  setRounds: (rounds) => request('set_rounds', { rounds }),
  // Só o apresentador pode trocar a pergunta atual (no máximo 1 vez por ronda).
  swapQuestion: () => request('swap_question'),
  startMatch: () => request('match:start'),
  openBuzz: () => request('buzz:open'),
  buzz: () => request('buzz:press'),
  // O answerSeq permite ao servidor recusar uma marcação de uma resposta que já terminou e foi substituída por outra.
  judge: (correct) => request('answer:judge', { correct, answerSeq: store.state?.question?.answerSeq }),
  closeQuestion: () => request('question:close'),
  redraw: () => request('round:redraw'),
  newMatch: () => request('match:new'),
  // Só o anfitrião: expulsa outro jogador (o servidor valida tudo).
  kickPlayer: (targetId) => request('room:kick', { targetId }),
};

/** Link de convite que abre a app com o código da sala já preenchido. */
export function shareLink(code) {
  return location.origin + '/?sala=' + code;
}

/** Tenta ligar outra vez depois de uma falha na primeira ligação. */
export function retryConnection() {
  store.connectFailed = false;
  socket.connect();
}

/**
 * Voltar atrás no browser (ou o gesto de voltar no iPhone) pode restaurar a página inicial a partir da cache
 * (bfcache), tal como ficou ao sair para as Regras, Termos, Privacidade ou Baralhos. A ligação pode ter sido fechada
 * entretanto e o ecrã de entrada ficava à espera para sempre. Por isso, quando a página volta a aparecer e não é
 * uma página de informação, volta a ligar se estiver desligada. Nas páginas de informação continua sem ligar,
 * para não tirar o jogador da sala noutro separador.
 */
function reconnectIfNeeded() {
  // Se o socket já está ligado ou a estabelecer ligação (socket.active), não interrompe o handshake.
  if (onInfoPage() || socket.connected || socket.active) return;
  store.connectFailed = false;
  socket.connect();
}
window.addEventListener('pageshow', reconnectIfNeeded);
window.addEventListener('popstate', reconnectIfNeeded);
