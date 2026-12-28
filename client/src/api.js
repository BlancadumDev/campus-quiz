async function request(path, options = {}) {
  const res = await fetch(`/api${path}`, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Error ${res.status}`);
  }
  return data;
}

export const api = {
  getNetworkInfo: () => request('/network-info'),
  listSubjects: () => request('/subjects'),
  createSubject: (body) => request('/subjects', { method: 'POST', body: JSON.stringify(body) }),
  updateSubject: (id, body) =>
    request(`/subjects/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  deleteSubject: (id) => request(`/subjects/${id}`, { method: 'DELETE' }),
  listQuizzes: (subjectId) =>
    request(subjectId ? `/quizzes?subjectId=${encodeURIComponent(subjectId)}` : '/quizzes'),
  getQuiz: (id) => request(`/quizzes/${id}`),
  createQuiz: (body) => request('/quizzes', { method: 'POST', body: JSON.stringify(body) }),
  importQuizzes: (body) => request('/quizzes/import', { method: 'POST', body: JSON.stringify(body) }),
  updateQuiz: (id, body) =>
    request(`/quizzes/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  deleteQuiz: (id) => request(`/quizzes/${id}`, { method: 'DELETE' }),
};
