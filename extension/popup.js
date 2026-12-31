const DEFAULT_SERVER_URL = 'https://quiz.82.70.94.32.sslip.io';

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

function showStatus(elId, message, isError = false) {
  const el = document.getElementById(elId);
  el.textContent = message;
  el.className = `status ${isError ? 'err' : 'ok'}`;
  el.hidden = false;
}

function normalizeUrl(url) {
  return String(url || DEFAULT_SERVER_URL).trim().replace(/\/+$/, '') || DEFAULT_SERVER_URL;
}

function stripMarkdownFences(raw) {
  const trimmed = String(raw || '').trim();
  const match = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return match ? match[1].trim() : trimmed;
}

async function getSettings() {
  return new Promise((resolve) => {
    chrome.storage.sync.get({ serverUrl: DEFAULT_SERVER_URL, apiToken: '' }, resolve);
  });
}

async function saveSettings(serverUrl, apiToken) {
  return new Promise((resolve) => {
    chrome.storage.sync.set({ serverUrl: normalizeUrl(serverUrl), apiToken: String(apiToken || '').trim() }, resolve);
  });
}

async function openServerPath(path) {
  const { serverUrl } = await getSettings();
  chrome.tabs.create({ url: `${normalizeUrl(serverUrl)}${path}` });
}

// Tabs
for (const tab of document.querySelectorAll('.tab')) {
  tab.addEventListener('click', () => {
    document.querySelectorAll('.tab').forEach((t) => t.classList.remove('active'));
    document.querySelectorAll('.panel').forEach((p) => p.classList.remove('active'));
    tab.classList.add('active');
    document.getElementById(`tab-${tab.dataset.tab}`).classList.add('active');
  });
}

// Quick links
document.getElementById('open-tests').addEventListener('click', () => openServerPath('/tests'));
document.getElementById('open-guide').addEventListener('click', () => openServerPath('/guia'));
document.getElementById('open-home').addEventListener('click', () => openServerPath('/'));

// Load saved settings
getSettings().then(({ serverUrl, apiToken }) => {
  document.getElementById('server-url').value = serverUrl;
  document.getElementById('api-token').value = apiToken;
});

// Save settings
document.getElementById('btn-save-settings').addEventListener('click', async () => {
  const serverUrl = document.getElementById('server-url').value;
  const apiToken = document.getElementById('api-token').value;
  await saveSettings(serverUrl, apiToken);
  showStatus('settings-status', 'Ajustes guardados correctamente.');
});

// Test connection
document.getElementById('btn-test-conn').addEventListener('click', async () => {
  const serverUrl = normalizeUrl(document.getElementById('server-url').value);
  const apiToken = document.getElementById('api-token').value.trim();
  if (!apiToken) {
    showStatus('settings-status', 'Introduce primero tu API Token (cq_...).', true);
    return;
  }
  try {
    const res = await fetch(`${serverUrl}/api/subjects`, {
      headers: { Authorization: `Bearer ${apiToken}` },
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `Error ${res.status}`);
    showStatus('settings-status', `Conectado. ${Array.isArray(data) ? data.length : 0} asignaturas encontradas.`);
  } catch (err) {
    showStatus('settings-status', `No se pudo conectar: ${err.message}`, true);
  }
});

// Import JSON
document.getElementById('btn-import').addEventListener('click', async () => {
  const btn = document.getElementById('btn-import');
  const raw = document.getElementById('json-input').value;
  const overrideSubject = document.getElementById('override-subject').value.trim();
  const overrideEac = document.getElementById('override-eac').value.trim();
  const { serverUrl, apiToken } = await getSettings();

  if (!apiToken) {
    showStatus('import-status', 'Configura tu API Token en la pestaña Ajustes.', true);
    return;
  }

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
    const res = await fetch(`${normalizeUrl(serverUrl)}/api/quizzes/import`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiToken}`,
      },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `Error ${res.status}`);

    document.getElementById('json-input').value = '';
    const count = data.importedCount || 1;
    showStatus(
      'import-status',
      count === 1 ? 'Test importado correctamente en CampusQuiz.' : `${count} tests importados correctamente.`
    );
  } catch (err) {
    showStatus('import-status', err.message, true);
  } finally {
    btn.disabled = false;
    btn.textContent = 'Subir a CampusQuiz';
  }
});

// Prompt copy
document.getElementById('btn-copy-prompt').addEventListener('click', async () => {
  await navigator.clipboard.writeText(`${AI_PROMPT}[PEGA AQUÍ TU TEMARIO O PREGUNTAS]`);
  showStatus('prompt-status', 'Prompt copiado al portapapeles.');
});

document.getElementById('btn-copy-with-selection').addEventListener('click', async () => {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id) throw new Error('No hay pestaña activa.');
    const [{ result: selectedText }] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: () => window.getSelection()?.toString() || '',
    });
    const text = String(selectedText || '').trim();
    if (!text) {
      showStatus('prompt-status', 'No hay texto seleccionado en esta pestaña.', true);
      return;
    }
    await navigator.clipboard.writeText(`${AI_PROMPT}${text}`);
    showStatus('prompt-status', `Prompt + ${text.length} caracteres copiados.`);
  } catch (err) {
    showStatus('prompt-status', `No se pudo leer la selección: ${err.message}`, true);
  }
});
