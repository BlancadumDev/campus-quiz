import React, { useState, useEffect } from 'react';
import { AlertCircle, Loader } from 'lucide-react';
import { api } from '../api.js';
import WaitingRoom from './WaitingRoom.jsx';

export default function JoinWaitingRoom({ code: initialCode, onCancel }) {
  const [code, setCode] = useState(initialCode || '');
  const [session, setSession] = useState(null);
  const [quiz, setQuiz] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [joined, setJoined] = useState(false);

  const handleJoin = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const trimmedCode = code.trim().toUpperCase();

      // Get room info first
      const roomInfo = await api.getWaitingRoom(trimmedCode);

      // Get quiz info
      const quizInfo = await api.getQuiz(roomInfo.quizId);

      // Join the room
      const joinResult = await api.joinWaitingRoom(trimmedCode);

      setSession({ ...joinResult, code: trimmedCode });
      setQuiz(quizInfo);
      setJoined(true);
    } catch (err) {
      setError(err.message || 'No se pudo unir a la sala.');
    } finally {
      setLoading(false);
    }
  };

  if (joined && session) {
    return (
      <WaitingRoom
        code={session.code}
        quiz={quiz}
        onGameStarted={(gameCode) => {
          // Aquí iría la lógica para iniciar el juego
          console.log('Game started:', gameCode);
        }}
        onCancel={onCancel}
      />
    );
  }

  return (
    <div style={{ maxWidth: 400, margin: '0 auto' }}>
      <div className="card">
        <h2 style={{ fontSize: 24, marginBottom: 20 }}>Unirse a una sala</h2>

        <form onSubmit={handleJoin}>
          <div style={{ marginBottom: 20 }}>
            <label style={{ display: 'block', marginBottom: 8, fontWeight: 500 }}>
              Código de acceso
            </label>
            <input
              type="text"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="ej: ABC123"
              maxLength={6}
              style={{
                width: '100%',
                padding: '12px 16px',
                borderRadius: 8,
                border: '2px solid #e2e8f0',
                fontSize: 16,
                fontWeight: 'bold',
                letterSpacing: 2,
                textAlign: 'center',
                fontFamily: 'monospace',
              }}
              disabled={loading}
            />
            <p style={{ fontSize: 12, color: '#64748b', marginTop: 8 }}>
              El código de 6 caracteres que te compartió el anfitrión.
            </p>
          </div>

          {error && (
            <div
              style={{
                display: 'flex',
                gap: 8,
                padding: 12,
                background: '#fee2e2',
                border: '1px solid #fca5a5',
                borderRadius: 6,
                color: '#991b1b',
                marginBottom: 16,
                fontSize: 14,
              }}
            >
              <AlertCircle size={16} style={{ flexShrink: 0 }} />
              {error}
            </div>
          )}

          <button
            type="submit"
            className="btn btn-primary"
            style={{ width: '100%', marginBottom: 12 }}
            disabled={loading || !code.trim()}
          >
            {loading ? (
              <>
                <Loader size={16} style={{ animation: 'spin 1s linear infinite' }} /> Uniéndose...
              </>
            ) : (
              'Unirse a la sala'
            )}
          </button>

          <button
            type="button"
            className="btn btn-ghost"
            onClick={onCancel}
            style={{ width: '100%' }}
            disabled={loading}
          >
            Cancelar
          </button>
        </form>
      </div>
    </div>
  );
}
