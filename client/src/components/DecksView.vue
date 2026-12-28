<!--
  Página /baralhos: criar, editar e apagar baralhos personalizados.
  O token de edição só aparece depois de criar; a lista local guarda-o neste dispositivo.
  Não liga ao Socket.IO, para um separador extra não tirar o jogador da sala.
-->
<script setup>
import LogoHunch from './LogoHunch.vue';
import { computed, onMounted, ref } from 'vue';
import { onLinkClick } from '../router.js';
import {
  DIFFICULTIES,
  copyText,
  createDeck,
  deleteDeck,
  emptyDeckDraft,
  emptyQuestion,
  forgetLocalDeck,
  isValidDeckCode,
  loadDeckEditor,
  probeDecksApi,
  readLocalDecks,
  rememberLocalDeck,
  updateDeck,
  validateDeckDraft,
} from '../decksApi.js';

const localDecks = ref([]);
const draft = ref(emptyDeckDraft());
const mode = ref('list'); // list | create | edit | created
const editingCode = ref('');
const editingToken = ref('');
const created = ref(null);
const error = ref('');
const notice = ref('');
const busy = ref(false);
const unavailable = ref(false);
const openCode = ref('');
const openToken = ref('');
const copiedField = ref('');
const deleteStep = ref(0);
const forgetCode = ref('');

const questionCount = computed(() => draft.value.questions.length);

/** Recarrega a lista deste dispositivo. */
function refreshLocal() {
  localDecks.value = readLocalDecks(window.localStorage);
}

/** Mostra um erro limpo e limpa o aviso de sucesso. */
function showError(message) {
  error.value = message;
  notice.value = '';
}

/** Fallback de cópia para HTTP simples ou browsers sem Clipboard API. */
function fallbackCopy(text) {
  const area = document.createElement('textarea');
  area.value = text;
  area.setAttribute('readonly', '');
  area.style.position = 'fixed';
  area.style.opacity = '0';
  document.body.appendChild(area);
  area.select();
  area.setSelectionRange(0, text.length);
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch {
    ok = false;
  }
  document.body.removeChild(area);
  return ok;
}

/** Copia código ou token e indica o resultado no próprio botão. */
async function copyField(field, text) {
  const ok = await copyText(text, {
    clipboard: navigator.clipboard,
    fallback: fallbackCopy,
  });
  if (ok) {
    copiedField.value = field;
    setTimeout(() => {
      if (copiedField.value === field) copiedField.value = '';
    }, 2000);
  } else {
    showError('Não foi possível copiar. Seleciona o texto e copia à mão.');
  }
}

/** Enche o formulário com o baralho devolvido pelo editor. */
function fillDraft(deck) {
  draft.value = {
    name: deck.name || '',
    questions: (deck.questions || []).map((question) => ({
      prompt: question.prompt || '',
      answer: question.answer || '',
      difficulty: question.difficulty || 'facil',
      hints: [question.hints?.[0] || '', question.hints?.[1] || '', question.hints?.[2] || ''],
    })),
  };
  if (draft.value.questions.length === 0) draft.value.questions = [emptyQuestion()];
}

function startCreate() {
  mode.value = 'create';
  draft.value = emptyDeckDraft();
  editingCode.value = '';
  editingToken.value = '';
  created.value = null;
  error.value = '';
  notice.value = '';
  deleteStep.value = 0;
}

function backToList() {
  mode.value = 'list';
  created.value = null;
  error.value = '';
  notice.value = '';
  deleteStep.value = 0;
  forgetCode.value = '';
  refreshLocal();
}

function addQuestion() {
  if (draft.value.questions.length >= 50) return;
  draft.value.questions.push(emptyQuestion());
}

function removeQuestion(index) {
  if (draft.value.questions.length <= 1) return;
  draft.value.questions.splice(index, 1);
}

/** Cria o baralho e mostra o código e o token uma única vez neste ecrã. */
async function submitCreate() {
  const checked = validateDeckDraft(draft.value);
  if (!checked.ok) {
    showError(checked.error);
    return;
  }
  busy.value = true;
  error.value = '';
  const res = await createDeck(checked.payload);
  busy.value = false;
  if (!res.ok) {
    if (res.status === 503) unavailable.value = true;
    showError(res.error);
    return;
  }
  rememberLocalDeck(window.localStorage, {
    code: res.code,
    name: res.name,
    editToken: res.editToken,
    questionCount: res.questionCount,
  });
  created.value = { code: res.code, name: res.name, editToken: res.editToken };
  mode.value = 'created';
  refreshLocal();
}

/** Abre o editor com o token guardado neste dispositivo. */
async function openFromList(item) {
  busy.value = true;
  error.value = '';
  const res = await loadDeckEditor(item.code, item.editToken);
  busy.value = false;
  if (!res.ok) {
    if (res.status === 503) unavailable.value = true;
    showError(res.error);
    return;
  }
  editingCode.value = item.code;
  editingToken.value = item.editToken;
  fillDraft(res);
  mode.value = 'edit';
  deleteStep.value = 0;
}

/** Abre noutro dispositivo: código no campo, token no campo, Bearer no pedido. */
async function openWithCredentials() {
  const code = openCode.value.trim();
  const token = openToken.value.trim();
  if (!isValidDeckCode(code)) {
    showError('O código do baralho não é válido.');
    return;
  }
  if (!token) {
    showError('Escreve o token de edição.');
    return;
  }
  busy.value = true;
  error.value = '';
  const res = await loadDeckEditor(code, token);
  busy.value = false;
  if (!res.ok) {
    if (res.status === 503) unavailable.value = true;
    showError(res.error);
    return;
  }
  rememberLocalDeck(window.localStorage, {
    code: res.code,
    name: res.name,
    editToken: token,
    questionCount: res.questionCount,
  });
  editingCode.value = res.code;
  editingToken.value = token;
  fillDraft(res);
  mode.value = 'edit';
  openToken.value = '';
  refreshLocal();
}

/** Grava as alterações do editor. */
async function submitEdit() {
  const checked = validateDeckDraft(draft.value);
  if (!checked.ok) {
    showError(checked.error);
    return;
  }
  busy.value = true;
  error.value = '';
  const res = await updateDeck(editingCode.value, editingToken.value, checked.payload);
  busy.value = false;
  if (!res.ok) {
    if (res.status === 503) unavailable.value = true;
    showError(res.error);
    return;
  }
  rememberLocalDeck(window.localStorage, {
    code: editingCode.value,
    name: res.name,
    editToken: editingToken.value,
    questionCount: res.questionCount,
  });
  notice.value = 'Baralho guardado.';
  refreshLocal();
}

/** Primeiro toque pede confirmação; o segundo apaga no servidor. Sem window.confirm. */
async function tapDelete() {
  if (deleteStep.value === 0) {
    deleteStep.value = 1;
    return;
  }
  busy.value = true;
  error.value = '';
  const res = await deleteDeck(editingCode.value, editingToken.value);
  busy.value = false;
  deleteStep.value = 0;
  if (!res.ok) {
    if (res.status === 503) unavailable.value = true;
    showError(res.error);
    return;
  }
  forgetLocalDeck(window.localStorage, editingCode.value);
  backToList();
  notice.value = 'Baralho apagado.';
}

/** Esquecer só tira da lista local; o baralho continua no servidor. */
function tapForget(code) {
  if (forgetCode.value !== code) {
    forgetCode.value = code;
    return;
  }
  forgetLocalDeck(window.localStorage, code);
  forgetCode.value = '';
  refreshLocal();
}

onMounted(async () => {
  refreshLocal();
  const probe = await probeDecksApi();
  // 400 significa que a API está ligada e só recusou o código de prova.
  if (probe.status === 503) {
    unavailable.value = true;
  }
});
</script>

<template>
  <article class="screen decks">
    <header class="info__head">
      <a href="/" class="info__back" @click="onLinkClick($event, '/')">Voltar ao jogo</a>
    </header>
    <LogoHunch />
    <h2>Baralhos</h2>
    <p class="muted">Cria um baralho para usares noutro dia. Não é preciso conta: o código e o token de edição identificam o baralho.</p>

    <p v-if="error" class="banner banner--error" @click="error = ''">{{ error }}</p>
    <p v-else-if="notice" class="banner banner--warn">{{ notice }}</p>
    <!-- 503: uma só mensagem. Se o banner de erro já a mostra, não se repete aqui. -->
    <p v-if="unavailable && !error" class="status">Os baralhos personalizados não estão disponíveis porque a base de dados não está ligada.</p>

    <!-- Depois de criar: código e token, com Copiar. O token só aparece neste passo. -->
    <template v-if="mode === 'created' && created">
      <h3>Baralho criado</h3>
      <p>Guarda o código e o token. O token só aparece uma vez. Sem ele não voltas a editar o baralho noutro dispositivo.</p>
      <p class="decks-secret">
        <span class="muted">Código</span>
        <strong class="code">{{ created.code }}</strong>
        <button type="button" class="btn btn--small" @click="copyField('code', created.code)">
          {{ copiedField === 'code' ? 'Código copiado' : 'Copiar código' }}
        </button>
      </p>
      <p class="decks-secret">
        <span class="muted">Token de edição</span>
        <strong class="decks-token">{{ created.editToken }}</strong>
        <button type="button" class="btn btn--small" @click="copyField('token', created.editToken)">
          {{ copiedField === 'token' ? 'Token copiado' : 'Copiar token' }}
        </button>
      </p>
      <button type="button" class="btn btn--primary" @click="openFromList({ code: created.code, editToken: created.editToken })">Editar este baralho</button>
      <button type="button" class="btn" @click="backToList">Voltar à lista</button>
    </template>

    <!-- Formulário de criação ou edição. Cada pergunta é um bloco simples, sem cartão dentro de cartão. -->
    <template v-else-if="mode === 'create' || mode === 'edit'">
      <h3>{{ mode === 'edit' ? 'Editar baralho' : 'Novo baralho' }}</h3>
      <p v-if="mode === 'edit'" class="muted">Código <strong class="code">{{ editingCode }}</strong></p>

      <label class="field">
        <span>Nome do baralho</span>
        <input v-model="draft.name" maxlength="60" autocomplete="off" placeholder="Ex.: Jantar de sábado" />
      </label>

      <section v-for="(question, index) in draft.questions" :key="index" class="decks-question">
        <h3>Pergunta {{ index + 1 }}</h3>
        <label class="field">
          <span>Pergunta</span>
          <textarea v-model="question.prompt" maxlength="240" rows="3" placeholder="O que vais perguntar"></textarea>
        </label>
        <label class="field">
          <span>Resposta</span>
          <input v-model="question.answer" maxlength="120" autocomplete="off" placeholder="Resposta certa" />
        </label>
        <fieldset class="decks-diff">
          <legend>Dificuldade</legend>
          <div class="decks-diff__row">
            <button
              v-for="option in DIFFICULTIES"
              :key="option.value"
              type="button"
              class="theme-chip"
              :class="{ 'theme-chip--active': question.difficulty === option.value }"
              @click="question.difficulty = option.value"
            >{{ option.label }}</button>
          </div>
        </fieldset>
        <label class="field">
          <span>Pista 1</span>
          <input v-model="question.hints[0]" maxlength="200" autocomplete="off" />
        </label>
        <label class="field">
          <span>Pista 2</span>
          <input v-model="question.hints[1]" maxlength="200" autocomplete="off" />
        </label>
        <label class="field">
          <span>Pista 3</span>
          <input v-model="question.hints[2]" maxlength="200" autocomplete="off" />
        </label>
        <button
          v-if="questionCount > 1"
          type="button"
          class="btn btn--ghost"
          @click="removeQuestion(index)"
        >Remover pergunta</button>
      </section>

      <button type="button" class="btn" :disabled="questionCount >= 50" @click="addQuestion">Adicionar pergunta</button>
      <button
        v-if="mode === 'create'"
        type="button"
        class="btn btn--primary"
        :disabled="busy || unavailable"
        @click="submitCreate"
      >Criar baralho</button>
      <button
        v-else
        type="button"
        class="btn btn--primary"
        :disabled="busy || unavailable"
        @click="submitEdit"
      >Guardar alterações</button>

      <button
        v-if="mode === 'edit'"
        type="button"
        class="btn"
        :class="{ 'btn--confirm': deleteStep === 1 }"
        :disabled="busy"
        @click="tapDelete"
      >{{ deleteStep === 1 ? 'Confirmar apagar' : 'Apagar baralho' }}</button>
      <button type="button" class="btn btn--ghost" @click="backToList">Cancelar</button>
    </template>

    <!-- Lista local, abrir com código e token, e criar. -->
    <template v-else>
      <button type="button" class="btn btn--primary" :disabled="unavailable" @click="startCreate">Criar baralho</button>

      <h3>Neste dispositivo</h3>
      <p v-if="localDecks.length === 0" class="muted">Ainda não há baralhos guardados neste browser.</p>
      <ul v-else class="list">
        <li v-for="item in localDecks" :key="item.code" class="list__item decks-item">
          <div class="decks-item__text">
            <strong>{{ item.name }}</strong>
            <span class="muted small">{{ item.code }} · {{ item.questionCount }} {{ item.questionCount === 1 ? 'pergunta' : 'perguntas' }}</span>
          </div>
          <div class="decks-item__actions">
            <button type="button" class="btn btn--small" :disabled="busy || unavailable" @click="openFromList(item)">Abrir</button>
            <button type="button" class="btn btn--small btn--ghost" @click="tapForget(item.code)">
              {{ forgetCode === item.code ? 'Confirmar esquecer' : 'Esquecer' }}
            </button>
          </div>
        </li>
      </ul>

      <h3>Abrir noutro dispositivo</h3>
      <p class="muted">O token vai só no pedido, nunca no endereço da página.</p>
      <label class="field">
        <span>Código do baralho</span>
        <input v-model="openCode" class="code-input" maxlength="16" autocapitalize="off" autocomplete="off" />
      </label>
      <label class="field">
        <span>Token de edição</span>
        <input v-model="openToken" type="password" maxlength="80" autocomplete="off" />
      </label>
      <button type="button" class="btn" :disabled="busy || unavailable" @click="openWithCredentials">Abrir para editar</button>
    </template>
  </article>
</template>
