/**
 * Cliente HTTP e regras do ecrã /baralhos.
 * O token de edição vai só no cabeçalho Authorization: Bearer, nunca na URL.
 * A lista local fica no localStorage, com try/catch porque o armazenamento pode falhar.
 */

export const DECKS_STORAGE_KEY = 'hunch.decks';

export const DECK_LIMITS = {
  nameMin: 1,
  nameMax: 60,
  questionsMin: 1,
  questionsMax: 50,
  promptMin: 1,
  promptMax: 240,
  answerMin: 1,
  answerMax: 120,
  hintsCount: 3,
  hintMin: 1,
  hintMax: 200,
};

export const DIFFICULTIES = [
  { value: 'facil', label: 'Fácil' },
  { value: 'intermedia', label: 'Intermédia' },
  { value: 'dificil', label: 'Difícil' },
];

const DIFFICULTY_VALUES = new Set(DIFFICULTIES.map((item) => item.value));

/** Código público aceite pela API (o mesmo formato do servidor). */
export const DECK_CODE_PATTERN = /^[A-Za-z0-9_-]{6,16}$/;

/** Mensagens limpas em pt-PT para os estados HTTP pedidos. */
export const DECK_ERROR_MESSAGES = {
  400: 'O pedido não é válido. Confirma os campos e tenta novamente.',
  413: 'O pedido é demasiado grande.',
  429: 'Demasiados pedidos. Aguarda uns segundos e tenta novamente.',
  503: 'Os baralhos personalizados não estão disponíveis porque a base de dados não está ligada.',
};

/** Pergunta vazia, com 3 pistas, pronta para o formulário. */
export function emptyQuestion() {
  return { prompt: '', answer: '', difficulty: 'facil', hints: ['', '', ''] };
}

/** Rascunho inicial de um baralho novo, com uma pergunta. */
export function emptyDeckDraft() {
  return { name: '', questions: [emptyQuestion()] };
}

/** Corta espaços e devolve texto, ou string vazia se o valor não for texto. */
function trimmed(value) {
  return typeof value === 'string' ? value.trim() : '';
}

/**
 * Valida o rascunho no cliente, com os mesmos limites do servidor.
 * Devolve { ok: true, payload } ou { ok: false, error }.
 */
export function validateDeckDraft(draft) {
  const name = trimmed(draft?.name);
  if (name.length < DECK_LIMITS.nameMin || name.length > DECK_LIMITS.nameMax) {
    return { ok: false, error: 'O nome do baralho tem de ter entre 1 e 60 caracteres.' };
  }
  const questions = Array.isArray(draft?.questions) ? draft.questions : [];
  if (questions.length < DECK_LIMITS.questionsMin || questions.length > DECK_LIMITS.questionsMax) {
    return { ok: false, error: 'O baralho tem de ter entre 1 e 50 perguntas.' };
  }

  const cleanQuestions = [];
  for (let i = 0; i < questions.length; i++) {
    const n = i + 1;
    const question = questions[i] || {};
    const prompt = trimmed(question.prompt);
    if (prompt.length < DECK_LIMITS.promptMin || prompt.length > DECK_LIMITS.promptMax) {
      return { ok: false, error: 'A pergunta ' + n + ' tem de ter entre 1 e 240 caracteres.' };
    }
    const answer = trimmed(question.answer);
    if (answer.length < DECK_LIMITS.answerMin || answer.length > DECK_LIMITS.answerMax) {
      return { ok: false, error: 'A resposta da pergunta ' + n + ' tem de ter entre 1 e 120 caracteres.' };
    }
    if (!DIFFICULTY_VALUES.has(question.difficulty)) {
      return { ok: false, error: 'A dificuldade da pergunta ' + n + ' tem de ser Fácil, Intermédia ou Difícil.' };
    }
    const hints = Array.isArray(question.hints) ? question.hints : [];
    if (hints.length !== DECK_LIMITS.hintsCount) {
      return { ok: false, error: 'A pergunta ' + n + ' tem de ter exatamente 3 pistas.' };
    }
    const cleanHints = [];
    for (let h = 0; h < DECK_LIMITS.hintsCount; h++) {
      const hint = trimmed(hints[h]);
      if (hint.length < DECK_LIMITS.hintMin || hint.length > DECK_LIMITS.hintMax) {
        return { ok: false, error: 'A pista ' + (h + 1) + ' da pergunta ' + n + ' tem de ter entre 1 e 200 caracteres.' };
      }
      cleanHints.push(hint);
    }
    cleanQuestions.push({ prompt, answer, difficulty: question.difficulty, hints: cleanHints });
  }

  return { ok: true, payload: { name, questions: cleanQuestions } };
}

/** Verdadeiro se o código tem o formato aceite. */
export function isValidDeckCode(code) {
  return typeof code === 'string' && DECK_CODE_PATTERN.test(code);
}

/**
 * Mensagem para o utilizador a partir do estado HTTP e do corpo JSON.
 * 400, 413, 429 e 503 têm texto fixo em pt-PT; os outros usam o erro do servidor se existir.
 */
export function messageForDeckError(status, body) {
  if (status === 503) return DECK_ERROR_MESSAGES[503];
  if (status === 413) return DECK_ERROR_MESSAGES[413];
  if (status === 429) return DECK_ERROR_MESSAGES[429];
  if (status === 400) {
    const serverText = typeof body?.error === 'string' ? body.error.trim() : '';
    return serverText || DECK_ERROR_MESSAGES[400];
  }
  if (typeof body?.error === 'string' && body.error.trim()) return body.error.trim();
  if (status === 401) return 'É preciso o token de edição.';
  if (status === 403) return 'O token de edição não é válido.';
  if (status === 404) return 'Não existe nenhum baralho com esse código.';
  return 'Não foi possível concluir o pedido.';
}

/** Cabeçalhos com Bearer. O token nunca entra no caminho nem na query. */
export function bearerHeaders(token, extra = {}) {
  return { ...extra, Authorization: 'Bearer ' + token };
}

/** Caminho do editor, só com o código. */
export function editorPath(code) {
  return '/api/decks/' + encodeURIComponent(code) + '/editor';
}

/** Caminho de um baralho, só com o código. */
export function deckPath(code) {
  return '/api/decks/' + encodeURIComponent(code);
}

/**
 * Lê a lista local. Qualquer falha do localStorage ou JSON inválido devolve lista vazia.
 * Cada entrada guarda código, nome e token, para abrir o editor neste dispositivo.
 */
export function readLocalDecks(storage) {
  try {
    const raw = storage?.getItem(DECKS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item) => item && isValidDeckCode(item.code) && typeof item.editToken === 'string' && item.editToken)
      .map((item) => ({
        code: item.code,
        name: typeof item.name === 'string' ? item.name : item.code,
        editToken: item.editToken,
        questionCount: Number.isFinite(item.questionCount) ? item.questionCount : 0,
      }));
  } catch {
    return [];
  }
}

/** Grava a lista local. Falhas do armazenamento são ignoradas, para o ecrã continuar utilizável. */
export function writeLocalDecks(storage, decks) {
  try {
    storage?.setItem(DECKS_STORAGE_KEY, JSON.stringify(decks));
    return true;
  } catch {
    return false;
  }
}

/** Acrescenta ou atualiza um baralho na lista local, pelo código. */
export function rememberLocalDeck(storage, entry) {
  const list = readLocalDecks(storage).filter((item) => item.code !== entry.code);
  list.unshift({
    code: entry.code,
    name: entry.name,
    editToken: entry.editToken,
    questionCount: entry.questionCount ?? 0,
  });
  writeLocalDecks(storage, list);
  return list;
}

/** Tira o baralho só da lista local. O baralho no servidor não é apagado. */
export function forgetLocalDeck(storage, code) {
  const list = readLocalDecks(storage).filter((item) => item.code !== code);
  writeLocalDecks(storage, list);
  return list;
}

/**
 * Copia texto: tenta a Clipboard API e, se falhar ou não existir, usa o fallback.
 * O fallback recebe o texto e devolve verdadeiro se conseguiu copiar.
 */
export async function copyText(text, { clipboard, fallback } = {}) {
  if (clipboard && typeof clipboard.writeText === 'function') {
    try {
      await clipboard.writeText(text);
      return true;
    } catch {
      // Sem permissão ou em HTTP simples: segue para o fallback.
    }
  }
  if (typeof fallback === 'function') {
    try {
      return Boolean(fallback(text));
    } catch {
      return false;
    }
  }
  return false;
}

/** Lê JSON com segurança; corpo vazio ou inválido devolve objeto vazio. */
async function readJson(res) {
  try {
    return await res.json();
  } catch {
    return {};
  }
}

/** Pedido JSON à API de baralhos. credentials omitidos: não há cookies de sessão. */
async function decksFetch(path, { method = 'GET', token, body } = {}) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) Object.assign(headers, bearerHeaders(token));
  let res;
  try {
    res = await fetch(path, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    return { ok: false, status: 0, error: 'Sem ligação ao servidor. Verifica a rede e tenta novamente.' };
  }
  const data = await readJson(res);
  if (!res.ok || data.ok === false) {
    return {
      ok: false,
      status: res.status,
      code: data.code,
      error: messageForDeckError(res.status, data),
    };
  }
  return { ok: true, status: res.status, ...data };
}

/** Cria um baralho. O editToken só vem nesta resposta. */
export function createDeck(payload) {
  return decksFetch('/api/decks', { method: 'POST', body: payload });
}

/** Lê o baralho completo para edição. Token só no cabeçalho. */
export function loadDeckEditor(code, token) {
  return decksFetch(editorPath(code), { method: 'GET', token });
}

/** Substitui nome e perguntas. Token só no cabeçalho. */
export function updateDeck(code, token, payload) {
  return decksFetch(deckPath(code), { method: 'PUT', token, body: payload });
}

/** Apaga o baralho no servidor. Token só no cabeçalho. */
export function deleteDeck(code, token) {
  return decksFetch(deckPath(code), { method: 'DELETE', token });
}

/**
 * Confirma se a API de baralhos está disponível.
 * Sem pool, qualquer pedido a /api/decks responde 503 antes de validar o código.
 */
export function probeDecksApi() {
  return decksFetch('/api/decks/probe000');
}
