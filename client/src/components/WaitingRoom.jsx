import React, { useEffect, useState } from 'react';
import { Copy, CheckCircle2, Clock, Users, AlertCircle } from 'lucide-react';
import { api } from '../api.js';

export default function WaitingRoom({ code, quiz, onGameStarted, onCancel }) {
  const [participants, setParticipants] = useState([]);
  const [allReady, setAllReady] = useState(false);
  const [userReady, setUserReady] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

  const joinLink = `${window.location.origin}/join/${code}`;

  const loadStatus = async () => {
    try {
      const status = await api.getWaitingRoomStatus(code);
      setParticipants(status.participants);
      setAllReady(status.allReady);
      setLoading(false);

      if (status.allReady && status.participants.length > 0) {
        setTimeout(() => onGameStarted(code), 1500);
      }
    } catch (err) {
      setError(err.message);
      setLoading(false);
    }
  };

  useEffect(() => {
    loadStatus();
    const interval = setInterval(loadStatus, 1000);
    return () => clearInterval(interval);
  }, [code]);

  const handleToggleReady = async () => {
    try {
      if (userReady) {
        await api.markNotReady(code);
        setUserReady(false);
      } else {
        await api.markReady(code);
        setUserReady(true);
      }
      loadStatus();
    } catch (err) {
      setError(err.message);
    }
  };

  const copyToClipboard = (text) => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  if (loading) {
    return (
      <div className="card" style={{ textAlign: 'center', padding: 40 }}>
        Cargando sala de espera...
      </div>
    );
  }

  return (
    <div style={{ maxWidth: 500, margin: '0 auto' }}>
      <div className="card" style={{ marginBottom: 20 }}>
        <h2 style={{ fontSize: 24, marginBottom: 16 }}>Sala de espera</h2>
        <p style={{ color: '#64748b', marginBottom: 20 }}>
          {quiz?.title}
        </p>

        <div style={{ background: '#f8fafc', padding: 16, borderRadius: 8, marginBottom: 20 }}>
          <p style={{ fontSize: 12, color: '#64748b', marginBottom: 8 }}>Código de acceso:</p>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <code
              style={{
                fontSize: 20,
                fontWeight: 'bold',
                color: '#0f172a',
                letterSpacing: 2,
                flex: 1,
              }}
            >
              {code}
            </code>
            <button
              className="btn btn-secondary btn-sm"
              onClick={() => copyToClipboard(code)}
              title="Copiar código"
            >
              <Copy size={14} /> {copied ? 'Copiado' : 'Copiar'}
            </button>
          </div>
        </div>

        <div style={{ background: '#f8fafc', padding: 16, borderRadius: 8, marginBottom: 20 }}>
          <p style={{ fontSize: 12, color: '#64748b', marginBottom: 8 }}>Link para compartir:</p>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <input
              type="text"
              value={joinLink}
              readOnly
              style={{
                flex: 1,
                padding: '8px 12px',
                borderRadius: 6,
                border: '1px solid #e2e8f0',
                fontSize: 12,
                fontFamily: 'monospace',
              }}
            />
            <button
              className="btn btn-secondary btn-sm"
              onClick={() => copyToClipboard(joinLink)}
              title="Copiar link"
            >
              <Copy size={14} />
            </button>
          </div>
        </div>

        <div style={{ marginBottom: 20 }}>
          <h3 style={{ fontSize: 16, marginBottom: 12 }}>
            <Users size={18} style={{ display: 'inline', marginRight: 8, verticalAlign: 'middle' }} />
            Participantes ({participants.length})
          </h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {participants.map((p) => (
              <div
                key={p.userId}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  padding: 12,
                  background: p.ready ? '#dcfce7' : '#f1f5f9',
                  borderRadius: 6,
                  border: `1px solid ${p.ready ? '#86efac' : '#cbd5e1'}`,
                }}
              >
                <span style={{ fontWeight: 500 }}>
                  {p.name}
                  {p.isHost && (
                    <span
                      style={{
                        marginLeft: 8,
                        fontSize: 12,
                        color: '#64748b',
                        fontWeight: 'normal',
                      }}
                    >
                      (Host)
                    </span>
                  )}
                </span>
                {p.ready ? (
                  <span style={{ color: '#16a34a', display: 'flex', alignItems: 'center', gap: 4 }}>
                    <CheckCircle2 size={16} /> Listo
                  </span>
                ) : (
                  <span style={{ color: '#64748b', display: 'flex', alignItems: 'center', gap: 4 }}>
                    <Clock size={16} /> Esperando
                  </span>
                )}
              </div>
            ))}
          </div>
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

        {allReady ? (
          <div
            style={{
              display: 'flex',
              gap: 8,
              padding: 12,
              background: '#dcfce7',
              border: '1px solid #86efac',
              borderRadius: 6,
              color: '#166534',
              marginBottom: 16,
              fontSize: 14,
              justifyContent: 'center',
              fontWeight: 500,
            }}
          >
            <CheckCircle2 size={16} /> ¡Todos listos! Iniciando en 1 segundo...
          </div>
        ) : (
          <button
            className={userReady ? 'btn btn-secondary' : 'btn btn-primary'}
            onClick={handleToggleReady}
            style={{ width: '100%', marginBottom: 12 }}
          >
            {userReady ? '✓ Listo - Haz clic para cambiar' : 'Estoy listo'}
          </button>
        )}

        <button
          className="btn btn-ghost"
          onClick={onCancel}
          style={{ width: '100%' }}
        >
          Cancelar
        </button>
      </div>
    </div>
  );
}
