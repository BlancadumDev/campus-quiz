import { randomUUID } from 'node:crypto';

function generateSessionCode() {
  return Math.random().toString(36).substring(2, 8).toUpperCase();
}

export class WaitingRoomRepository {
  constructor() {
    this.sessions = new Map(); // code -> session
  }

  createSession(quizId, hostUserId, hostName) {
    const code = generateSessionCode();
    const sessionId = randomUUID();

    const session = {
      id: sessionId,
      code,
      quizId,
      hostUserId,
      createdAt: Date.now(),
      expiresAt: Date.now() + 30 * 60 * 1000, // 30 min expiry
      participants: [
        {
          userId: hostUserId,
          name: hostName,
          email: null,
          ready: false,
          joinedAt: Date.now(),
          isHost: true,
        },
      ],
      status: 'waiting', // waiting | started | finished
    };

    this.sessions.set(code, session);
    return {
      code,
      link: `/join/${code}`,
    };
  }

  getSession(code) {
    const session = this.sessions.get(code);
    if (!session) return null;

    // Check expiry
    if (session.expiresAt < Date.now()) {
      this.sessions.delete(code);
      return null;
    }

    return session;
  }

  joinSession(code, userId, name, email) {
    const session = this.getSession(code);
    if (!session) return { error: 'Código no válido o sesión expirada.' };

    // Check if already in session
    if (session.participants.some((p) => p.userId === userId)) {
      return { error: 'Ya estás en esta sesión.' };
    }

    session.participants.push({
      userId,
      name,
      email,
      ready: false,
      joinedAt: Date.now(),
      isHost: false,
    });

    return { ok: true, session };
  }

  markReady(code, userId) {
    const session = this.getSession(code);
    if (!session) return { error: 'Sesión no encontrada.' };

    const participant = session.participants.find((p) => p.userId === userId);
    if (!participant) return { error: 'No eres parte de esta sesión.' };

    participant.ready = true;

    // Check if all are ready
    const allReady = session.participants.every((p) => p.ready);
    if (allReady && session.participants.length > 0) {
      session.status = 'started';
      return { ok: true, allReady: true, session };
    }

    return { ok: true, allReady: false, session };
  }

  markNotReady(code, userId) {
    const session = this.getSession(code);
    if (!session) return { error: 'Sesión no encontrada.' };

    const participant = session.participants.find((p) => p.userId === userId);
    if (!participant) return { error: 'No eres parte de esta sesión.' };

    participant.ready = false;
    return { ok: true, session };
  }

  getSessionStatus(code) {
    const session = this.getSession(code);
    if (!session) return null;

    return {
      status: session.status,
      quizId: session.quizId,
      participants: session.participants.map((p) => ({
        userId: p.userId,
        name: p.name,
        ready: p.ready,
        isHost: p.isHost,
      })),
      allReady: session.participants.every((p) => p.ready) && session.participants.length > 0,
    };
  }

  closeSession(code) {
    this.sessions.delete(code);
  }

  cleanup() {
    const now = Date.now();
    for (const [code, session] of this.sessions) {
      if (session.expiresAt < now) {
        this.sessions.delete(code);
      }
    }
  }
}

export const waitingRoomRepository = new WaitingRoomRepository();

// Cleanup expired sessions every 5 minutes
setInterval(() => {
  waitingRoomRepository.cleanup();
}, 5 * 60 * 1000);
