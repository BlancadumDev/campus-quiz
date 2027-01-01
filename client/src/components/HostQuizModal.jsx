import React, { useState } from 'react';
import { Play, Link as LinkIcon, Loader, X } from 'lucide-react';
import { api } from '../api.js';

export default function HostQuizModal({ quiz, onCancel, onHostLive, onCreateWaitingRoom }) {
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState('');

  const handleCreateWaitingRoom = async () => {
    setCreating(true);
    setError('');
    try {
      const result = await api.createWaitingRoom(quiz.id);
      onCreateWaitingRoom(result);
    } catch (err) {
      setError(err.message || 'No se pudo crear la sala de espera.');
      setCreating(false);
    }
  };

  return (
    <div style={{
      position: 'fixed',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      background: 'rgba(0,0,0,0.5)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: 1000,
    }}>
      <div className="card" style={{ maxWidth: 400, position: 'relative' }}>
        <button
          className="btn btn-ghost icon-btn"
          onClick={onCancel}
          style={{ position: 'absolute', top: 12, right: 12 }}
        >
          <X size={20} />
        </button>

        <h2 style={{ fontSize: 20, marginBottom: 12 }}>
          {quiz.title}
        </h2>
        <p style={{ color: '#64748b', marginBottom: 20, fontSize: 14 }}>
          ¿Cómo quieres iniciar este test?
        </p>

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
              fontSize: 13,
            }}
          >
            {error}
          </div>
        )}

        <button
          onClick={() => onHostLive(quiz.id)}
          className="btn btn-primary"
          style={{ width: '100%', marginBottom: 12, justifyContent: 'center' }}
        >
          <Play size={16} /> En vivo ahora
        </button>

        <button
          onClick={handleCreateWaitingRoom}
          disabled={creating}
          className="btn btn-secondary"
          style={{ width: '100%', justifyContent: 'center' }}
        >
          {creating ? (
            <>
              <Loader size={16} style={{ animation: 'spin 1s linear infinite' }} /> Creando...
            </>
          ) : (
            <>
              <LinkIcon size={16} /> Compartir enlace
            </>
          )}
        </button>
      </div>
    </div>
  );
}
