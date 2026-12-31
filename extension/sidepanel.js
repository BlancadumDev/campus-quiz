const DEFAULT_SERVER_URL = 'https://quiz.82.70.94.32.sslip.io';
const OPT_COLORS = ['#e21b3c', '#1368ce', '#d89e00', '#26890c'];
const OPT_SHAPES = ['▲', '◆', '●', '■'];

const AI_PROMPT = `Convierte el siguiente temario / documento en un test de opción múltiple para importar en CampusQuiz.

Devuélveme ÚNICAMENTE un JSON válido (sin texto antes ni después) con este formato exacto:

{
  "subjectName": "Nombre de la asignatura (ej. Digitalización)",
  "eac": "EAC1",
  "title": "Título del test",
  "questions": [
    {
      "category": "EAC1",
      "text": "Enunciado de la pregunta",
      "options": ["Opción A", "Opción B", "Opción C", "Opción D"],
      "correctIndex": 0,
      "explanation": "Por qué es correcta, en 1 o 2 frases",
      "timeLimit": 20,
      "points": 1000
    }
  ]
}

Reglas:
1. Exactamente 4 opciones por pregunta.
2. "correctIndex": 0=A, 1=B, 2=C, 3=D.
3. Solo preguntas tipo test (sin preguntas de desarrollo).
4. Si incluye clave de respuestas, respétala exactamente.
5. "explanation": explica por qué es correcta sin citar letras (A, B, C, D), porque el orden puede cambiar.

Contenido:
`;

let state = {
  serverUrl: DEFAULT_SERVER_URL,
  apiToken: '',
  theme: 'light',
  quizzes: [],
  me: null,
  inviteCode: '',
  solo: null,
  soloTimer: null,
};

function showStatus(id, msg, isErr = false) {
  const el = document.getElementById(id);
  el.textContent = msg;
  el.className = `sp-status ${isErr ? 'err' : 'ok'}`;
  el.hidden = false;
}

function hideStatus(id) {
  document.getElementById(id).hidden = true;
}

function normalizeUrl(url) {
  return String(url || DEFAULT_SERVER_URL).trim().replace(/\/+$/, '') || DEFAULT_SERVER_URL;
}

function stripMarkdownFences(raw) {
  const trimmed = String(raw || '').trim();
  const match = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return match ? match[1].trim() : trimmed;
}

function applyTheme(theme) {
  state.theme = theme === 'dark' ? 'dark' : 'light';
  document.documentElement.setAttribute('data-theme', state.theme);
  document.getElementById('btn-theme').textContent = state.theme === 'dark' ? '☀️' : '🌙';
}

function switchTab(name) {
  document.querySelectorAll('.sp-tab').forEach((t) => t.classList.toggle('active', t.dataset.tab === name));
  document.querySelectorAll('.sp-panel').forEach((p) => p.classList.toggle('active', p.id === `tab-${name}`));
}

async function apiFetch(path, options = {}) {
  if (!state.apiToken) throw new Error('Configura tu API Token en Ajustes.');
  const res = await fetch(`${normalizeUrl(state.serverUrl)}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${state.apiToken}`,
      ...(options.headers || {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Error ${res.status}`);
  return data;
}

// Tabs
document.querySelectorAll('.sp-tab').forEach((tab) => {
  tab.addEventListener('click', () => switchTab(tab.dataset.tab));
});

// Header actions
document.getElementById('btn-theme').addEventListener('click', async () => {
  const next = state.theme === 'dark' ? 'light' : 'dark';
  applyTheme(next);
  await chrome.storage.sync.set({ theme: next });
});
document.getElementById('btn-refresh').addEventListener('click', () => loadAllData());
document.getElementById('btn-open-web').addEventListener('click', () => {
  chrome.tabs.create({ url: `${normalizeUrl(state.serverUrl)}/tests` });
});
document.querySelectorAll('[data-open]').forEach((btn) => {
  btn.addEventListener('click', () => {
    chrome.tabs.create({ url: `${normalizeUrl(state.serverUrl)}${btn.dataset.open}` });
  });
});

// Settings
document.getElementById('btn-save-settings').addEventListener('click', async () => {
  state.serverUrl = normalizeUrl(document.getElementById('server-url').value);
  state.apiToken = document.getElementById('api-token').value.trim();
  await chrome.storage.sync.set({ serverUrl: state.serverUrl, apiToken: state.apiToken });
  showStatus('settings-status', 'Ajustes guardados.');
  loadAllData();
});

document.getElementById('btn-test-conn').addEventListener('click', async () => {
  state.serverUrl = normalizeUrl(document.getElementById('server-url').value);
  state.apiToken = document.getElementById('api-token').value.trim();
  try {
    const subjects = await apiFetch('/api/subjects');
    showStatus('settings-status', `Conectado. ${subjects.length} asignaturas.`);
  } catch (err) {
    showStatus('settings-status', err.message, true);
  }
});

// Import JSON
document.getElementById('btn-import').addEventListener('click', async () => {
  const btn = document.getElementById('btn-import');
  const raw = document.getElementById('json-input').value;
  const overrideSubject = document.getElementById('override-subject').value.trim();
  const overrideEac = document.getElementById('override-eac').value.trim();

  let parsed;
  try {
    parsed = JSON.parse(stripMarkdownFences(raw));
  } catch {
    showStatus('import-status', 'El texto pegado no es un JSON válido.', true);
    return;
  }

  const payload = Array.isArray(parsed) ? { quizzes: parsed } : { ...parsed };
  if (overrideSubject) payload.subjectName = overrideSubject;
  if (overrideEac) payload.eac = overrideEac;

  btn.disabled = true;
  btn.textContent = 'Subiendo...';
  try {
    const data = await apiFetch('/api/quizzes/import', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    document.getElementById('json-input').value = '';
    const count = data.importedCount || 1;
    showStatus('import-status', count === 1 ? 'Test importado correctamente.' : `${count} tests importados.`);
    loadAllData();
  } catch (err) {
    showStatus('import-status', err.message, true);
  } finally {
    btn.disabled = false;
    btn.textContent = 'Subir a CampusQuiz';
  }
});

// Prompt IA
document.getElementById('btn-capture-selection').addEventListener('click', async () => {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id) throw new Error('No hay pestaña activa.');
    const [{ result }] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: () => window.getSelection()?.toString() || '',
    });
    const text = String(result || '').trim();
    if (!text) {
      showStatus('prompt-status', 'No hay texto seleccionado en la pestaña actual.', true);
      return;
    }
    document.getElementById('selection-box').value = text;
    showStatus('prompt-status', `Selección capturada (${text.length} caracteres).`);
  } catch (err) {
    showStatus('prompt-status', err.message, true);
  }
});

document.getElementById('btn-copy-prompt').addEventListener('click', async () => {
  const content = document.getElementById('selection-box').value.trim() || '[PEGA AQUÍ TU TEMARIO]';
  await navigator.clipboard.writeText(`${AI_PROMPT}${content}`);
  showStatus('prompt-status', 'Prompt copiado al portapapeles.');
});

// Friends invite
document.getElementById('btn-whatsapp-invite').addEventListener('click', () => {
  if (!state.inviteCode) return;
  const url = `${normalizeUrl(state.serverUrl)}/amigos?invitar=${encodeURIComponent(state.inviteCode)}`;
  const msg = `¡Hola! ${state.me?.name || 'Tu amigo/a'} te invita a participar en CampusQuiz para estudiar juntos. ¿A qué estás esperando? Regístrate y compite!\n\n${url}`;
  chrome.tabs.create({ url: `https://wa.me/?text=${encodeURIComponent(msg)}` });
});

document.getElementById('btn-copy-invite').addEventListener('click', async () => {
  if (!state.inviteCode) return;
  const url = `${normalizeUrl(state.serverUrl)}/amigos?invitar=${encodeURIComponent(state.inviteCode)}`;
  const msg = `¡Hola! ${state.me?.name || 'Tu amigo/a'} te invita a participar en CampusQuiz para estudiar juntos. ¿A qué estás esperando? Regístrate y compite!\n\n${url}`;
  await navigator.clipboard.writeText(msg);
  showStatus('friends-status', 'Mensaje de invitación copiado.');
});

// Render tests
function renderTests() {
  const container = document.getElementById('tests-container');
  container.innerHTML = '';
  if (!state.apiToken) {
    showStatus('tests-status', 'Configura tu API Token en la pestaña Ajustes para ver tus tests.', true);
    return;
  }
  hideStatus('tests-status');
  if (state.quizzes.length === 0) {
    container.innerHTML = '<div class="sp-hint">Aún no tienes tests. Importa uno en la pestaña Importar.</div>';
    return;
  }

  for (const quiz of state.quizzes) {
    const card = document.createElement('div');
    card.className = 'sp-card';

    const title = document.createElement('div');
    title.className = 'sp-card-title';
    title.textContent = quiz.title;

    const meta = document.createElement('div');
    meta.className = 'sp-meta';
    const subj = document.createElement('span');
    subj.className = 'sp-badge';
    subj.textContent = quiz.subject?.name || 'Sin asignatura';
    meta.appendChild(subj);

    const count = document.createElement('span');
    count.className = 'sp-badge';
    count.textContent = `${quiz.questions?.length || 0} preg.`;
    meta.appendChild(count);

    const cats = Array.from(new Set((quiz.questions || []).map((q) => (q.category || '').trim()).filter(Boolean)));
    for (const c of cats) {
      const b = document.createElement('span');
      b.className = 'sp-badge';
      b.textContent = c;
      meta.appendChild(b);
    }

    const actions = document.createElement('div');
    actions.className = 'sp-row-2';
    const btnSolo = document.createElement('button');
    btnSolo.className = 'sp-btn sp-btn-secondary sp-btn-sm';
    btnSolo.textContent = 'Practicar';
    btnSolo.addEventListener('click', () => startSolo(quiz));

    const btnLive = document.createElement('button');
    btnLive.className = 'sp-btn sp-btn-primary sp-btn-sm';
    btnLive.textContent = 'En vivo';
    btnLive.addEventListener('click', () => {
      chrome.tabs.create({ url: `${normalizeUrl(state.serverUrl)}/en-vivo/${encodeURIComponent(quiz.id)}` });
    });

    actions.append(btnSolo, btnLive);
    card.append(title, meta, actions);
    container.appendChild(card);
  }
}

// Mini Solo mode inside Side Panel
function stopSoloTimer() {
  if (state.soloTimer) {
    clearInterval(state.soloTimer);
    state.soloTimer = null;
  }
}

function exitSolo() {
  stopSoloTimer();
  state.solo = null;
  document.getElementById('solo-view').hidden = true;
  document.getElementById('tests-list-view').hidden = false;
}

document.getElementById('solo-exit').addEventListener('click', exitSolo);
document.getElementById('solo-next').addEventListener('click', () => {
  if (!state.solo) return;
  if (state.solo.idx + 1 >= state.solo.quiz.questions.length) {
    const finalScore = state.solo.score;
    const correct = state.solo.correct;
    const total = state.solo.quiz.questions.length;
    apiFetch('/api/friends/score', { method: 'POST', body: JSON.stringify({ score: finalScore }) })
      .then(() => loadAllData())
      .catch(() => {});
    document.getElementById('solo-question-box').textContent = `¡Terminado! ${correct}/${total} aciertos · ${finalScore} pts`;
    document.getElementById('solo-options').innerHTML = '';
    document.getElementById('solo-feedback').hidden = true;
    document.getElementById('solo-time-bar').style.width = '100%';
    return;
  }
  state.solo.idx += 1;
  renderSoloQuestion();
});

function startSolo(quiz) {
  if (!quiz.questions?.length) return;
  state.solo = { quiz, idx: 0, score: 0, correct: 0, answered: false };
  document.getElementById('tests-list-view').hidden = true;
  document.getElementById('solo-view').hidden = false;
  renderSoloQuestion();
}

function renderSoloQuestion() {
  stopSoloTimer();
  const s = state.solo;
  const q = s.quiz.questions[s.idx];
  const limit = Number(q.timeLimit) || 20;
  const startedAt = Date.now();
  s.answered = false;

  document.getElementById('solo-progress').textContent = `${s.idx + 1}/${s.quiz.questions.length}`;
  document.getElementById('solo-score').textContent = `${s.score} pts`;
  document.getElementById('solo-question-box').textContent = q.text;
  document.getElementById('solo-feedback').hidden = true;

  const bar = document.getElementById('solo-time-bar');
  bar.style.width = '100%';
  bar.classList.remove('urgent');

  const optsEl = document.getElementById('solo-options');
  optsEl.innerHTML = '';
  q.options.forEach((opt, i) => {
    const btn = document.createElement('button');
    btn.className = 'sp-opt-btn';
    btn.style.background = OPT_COLORS[i] || '#4f46e5';
    btn.textContent = `${OPT_SHAPES[i] || '•'} ${opt}`;
    btn.addEventListener('click', () => finishSoloQuestion(i, startedAt, limit));
    optsEl.appendChild(btn);
  });

  state.soloTimer = setInterval(() => {
    const elapsed = (Date.now() - startedAt) / 1000;
    const pct = Math.max(0, 100 - (elapsed / limit) * 100);
    bar.style.width = `${pct}%`;
    if (limit - elapsed <= 5) bar.classList.add('urgent');
    if (elapsed >= limit) finishSoloQuestion(null, startedAt, limit);
  }, 150);
}

function finishSoloQuestion(selectedIdx, startedAt, limit) {
  const s = state.solo;
  if (!s || s.answered) return;
  s.answered = true;
  stopSoloTimer();

  const q = s.quiz.questions[s.idx];
  const ok = selectedIdx === q.correctIndex;
  const elapsedMs = Date.now() - startedAt;
  const ratio = Math.max(0, Math.min(1, 1 - elapsedMs / (limit * 1000)));
  let earned = 0;
  if (ok) {
    earned = Math.round((Number(q.points) || 1000) * (0.5 + 0.5 * ratio));
    s.score += earned;
    s.correct += 1;
  }

  document.getElementById('solo-score').textContent = `${s.score} pts`;
  const buttons = document.querySelectorAll('#solo-options .sp-opt-btn');
  buttons.forEach((b, i) => {
    b.disabled = true;
    if (i === q.correctIndex) b.classList.add('correct');
    else if (i !== selectedIdx) b.classList.add('dimmed');
  });

  const fb = document.getElementById('solo-feedback');
  document.getElementById('solo-feedback-text').textContent = ok
    ? `¡Correcto! +${earned} pts`
    : selectedIdx === null
      ? `Tiempo agotado. Correcta: ${OPT_SHAPES[q.correctIndex]} ${q.options[q.correctIndex]}`
      : `Incorrecto. Correcta: ${OPT_SHAPES[q.correctIndex]} ${q.options[q.correctIndex]}`;
  if (q.explanation) {
    document.getElementById('solo-feedback-text').textContent += ` · ${q.explanation}`;
  }
  document.getElementById('solo-next').textContent =
    s.idx + 1 >= s.quiz.questions.length ? 'Ver resultado' : 'Siguiente →';
  fb.hidden = false;
}

// Render friends
function renderFriends(data) {
  const container = document.getElementById('friends-container');
  container.innerHTML = '';
  state.me = data.me || null;
  state.inviteCode = data.inviteCode || '';

  const scorePill = document.getElementById('sp-score-pill');
  if (state.me) {
    scorePill.textContent = `${(state.me.totalScore || 0).toLocaleString('es-ES')} pts`;
  }

  document.getElementById('friends-invite-card').hidden = !state.inviteCode;

  if (!data.friends?.length) {
    container.innerHTML = '<div class="sp-hint">Aún no tienes amigos añadidos. Usa el botón de WhatsApp arriba (+20 pts).</div>';
    return;
  }

  data.friends.forEach((f, idx) => {
    const row = document.createElement('div');
    row.className = 'sp-card sp-friend-row';
    const left = document.createElement('div');
    left.innerHTML = `<div class="sp-card-title">#${idx + 1} ${escapeHtml(f.name)}</div><div class="sp-meta">${f.gamesPlayed || 0} partidas</div>`;
    const right = document.createElement('div');
    right.className = 'sp-badge';
    right.textContent = `${(f.totalScore || 0).toLocaleString('es-ES')} pts`;
    row.append(left, right);
    container.appendChild(row);
  });
}

function escapeHtml(str) {
  return String(str || '').replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[ch]);
}

async function loadAllData() {
  if (!state.apiToken) {
    renderTests();
    return;
  }
  try {
    const [quizzes, friends] = await Promise.all([
      apiFetch('/api/quizzes'),
      apiFetch('/api/friends'),
    ]);
    state.quizzes = Array.isArray(quizzes) ? quizzes : [];
    renderTests();
    renderFriends(friends);
    hideStatus('friends-status');
  } catch (err) {
    showStatus('tests-status', err.message, true);
  }
}

// Check pending selection sent from right-click context menu
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes.pendingSelection?.newValue) {
    document.getElementById('selection-box').value = changes.pendingSelection.newValue;
    switchTab('prompt');
    showStatus('prompt-status', 'Selección recibida desde el clic derecho.');
    chrome.storage.local.remove('pendingSelection');
  }
});

// Init
chrome.storage.sync.get({ serverUrl: DEFAULT_SERVER_URL, apiToken: '', theme: 'light' }, async (saved) => {
  state.serverUrl = normalizeUrl(saved.serverUrl);
  state.apiToken = String(saved.apiToken || '').trim();
  applyTheme(saved.theme);
  document.getElementById('server-url').value = state.serverUrl;
  document.getElementById('api-token').value = state.apiToken;

  const localData = await chrome.storage.local.get(['pendingSelection']);
  if (localData.pendingSelection) {
    document.getElementById('selection-box').value = localData.pendingSelection;
    switchTab('prompt');
    await chrome.storage.local.remove('pendingSelection');
  }

  loadAllData();
});
