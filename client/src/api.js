async function request(path, options = {}) {
  const res = await fetch(`/api${path}`, {
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `Error ${res.status}`);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

export const api = {
  getNetworkInfo: () => request('/network-info'),
  me: () => request('/auth/me'),
  login: (body) => request('/auth/login', { method: 'POST', body: JSON.stringify(body) }),
  register: (body) => request('/auth/register', { method: 'POST', body: JSON.stringify(body) }),
  logout: () => request('/auth/logout', { method: 'POST' }),
  rotateApiToken: () => request('/auth/token/rotate', { method: 'POST' }),
  listSubjects: () => request('/subjects'),
  createSubject: (body) => request('/subjects', { method: 'POST', body: JSON.stringify(body) }),
  updateSubject: (id, body) =>
    request(`/subjects/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  reorderSubjects: (orderedIds) =>
    request('/subjects/reorder', { method: 'PUT', body: JSON.stringify({ orderedIds }) }),
  deleteSubject: (id) => request(`/subjects/${id}`, { method: 'DELETE' }),
  listQuizzes: (subjectId) =>
    request(subjectId ? `/quizzes?subjectId=${encodeURIComponent(subjectId)}` : '/quizzes'),
  listFriendPublicQuizzes: (subjectId) =>
    request(subjectId ? `/quizzes/public/friends?subjectId=${encodeURIComponent(subjectId)}` : '/quizzes/public/friends'),
  getQuiz: (id) => request(`/quizzes/${id}`),
  createQuiz: (body) => request('/quizzes', { method: 'POST', body: JSON.stringify(body) }),
  importQuizzes: (body) => request('/quizzes/import', { method: 'POST', body: JSON.stringify(body) }),
  mixQuizzes: (body) => request('/quizzes/mix', { method: 'POST', body: JSON.stringify(body) }),
  updateQuiz: (id, body) =>
    request(`/quizzes/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  deleteQuiz: (id) => request(`/quizzes/${id}`, { method: 'DELETE' }),
  listFriends: () => request('/friends'),
  getDashboard: () => request('/friends/dashboard'),
  recordMyScore: (score, mode = 'solo', details = {}) =>
    request('/friends/score', {
      method: 'POST',
      body: JSON.stringify({ score, mode, ...details }),
    }),
  rotateFriendInvite: () => request('/friends/invite/rotate', { method: 'POST' }),
  acceptFriendInvite: (code) =>
    request('/friends/invite/accept', { method: 'POST', body: JSON.stringify({ code }) }),
  sendFriendRequest: (email) =>
    request('/friends/request', { method: 'POST', body: JSON.stringify({ email }) }),
  respondFriendRequest: (id, action) =>
    request(`/friends/requests/${id}/respond`, { method: 'POST', body: JSON.stringify({ action }) }),
  removeFriend: (friendId) => request(`/friends/${friendId}`, { method: 'DELETE' }),
  createWaitingRoom: (quizId) =>
    request('/waiting-rooms', { method: 'POST', body: JSON.stringify({ quizId }) }),
  getWaitingRoom: (code) => request(`/waiting-rooms/${code}`),
  joinWaitingRoom: (code) => request(`/waiting-rooms/${code}/join`, { method: 'POST' }),
  markReady: (code) => request(`/waiting-rooms/${code}/ready`, { method: 'POST' }),
  markNotReady: (code) => request(`/waiting-rooms/${code}/not-ready`, { method: 'POST' }),
  getWaitingRoomStatus: (code) => request(`/waiting-rooms/${code}/status`),
};
