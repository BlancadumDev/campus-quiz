import React, { useEffect, useState } from 'react';
import { UserPlus, Users, Check, X, Trash2, Clock } from 'lucide-react';
import { api } from '../api.js';

const AVATAR_BG = ['#4f46e5', '#0284c7', '#059669', '#d97706', '#db2777', '#7c3aed', '#dc2626'];

function getAvatarColor(str = '') {
  let sum = 0;
  for (let i = 0; i < str.length; i += 1) sum += str.charCodeAt(i);
  return AVATAR_BG[sum % AVATAR_BG.length];
}

function getInitials(name = '?') {
  return String(name)
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('') || '?';
}

export default function FriendsPage() {
  const [data, setData] = useState({ friends: [], incoming: [], outgoing: [] });
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadFriends = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.listFriends();
      setData({
        friends: res.friends || [],
        incoming: res.incoming || [],
        outgoing: res.outgoing || [],
      });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadFriends();
  }, []);

  const handleSendRequest = async (e) => {
    e.preventDefault();
    if (!email.trim()) return;
    setSubmitting(true);
    setError('');
    setNotice('');
    try {
      const res = await api.sendFriendRequest(email.trim());
      setEmail('');
      setNotice(`Solicitud enviada a ${res.target?.name || 'tu amigo'}.`);
      await loadFriends();
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleRespond = async (requestId, action) => {
    setError('');
    setNotice('');
    try {
      await api.respondFriendRequest(requestId, action);
      setNotice(action === 'accept' ? '¡Amigo añadido!' : 'Solicitud rechazada.');
      await loadFriends();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleRemove = async (friend) => {
    if (!window.confirm(`¿Eliminar a ${friend.name} de tu lista de amigos?`)) return;
    setError('');
    setNotice('');
    try {
      await api.removeFriend(friend.id);
      setNotice(`${friend.name} ya no está en tu lista de amigos.`);
      await loadFriends();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="container-narrow" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div>
        <h1 style={{ fontSize: 28, letterSpacing: '-0.02em' }}>Amigos</h1>
        <p style={{ color: '#64748b', margin: '4px 0 0', fontSize: 14 }}>
          Añade a tus compañeros de clase por email para gestionar tu círculo de CampusQuiz.
        </p>
      </div>

      {/* Formulario añadir amigo */}
      <form className="card" onSubmit={handleSendRequest}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
          <UserPlus size={18} color="#4f46e5" />
          <strong style={{ fontSize: 16 }}>Añadir amigo</strong>
        </div>

        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <input
            className="input"
            type="email"
            placeholder="email-de-tu-amigo@ejemplo.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            style={{ flex: 1, minWidth: 220 }}
            required
          />
          <button type="submit" className="btn btn-primary" disabled={submitting}>
            <UserPlus size={16} /> {submitting ? 'Enviando...' : 'Enviar solicitud'}
          </button>
        </div>
      </form>

      {notice && (
        <div
          style={{
            padding: '12px 16px',
            borderRadius: 12,
            background: '#dcfce7',
            border: '1px solid #86efac',
            color: '#166534',
            fontSize: 14,
            fontWeight: 600,
          }}
        >
          {notice}
        </div>
      )}

      {error && <div className="error-banner">{error}</div>}

      {/* Solicitudes recibidas */}
      {data.incoming.length > 0 && (
        <section className="card">
          <strong style={{ fontSize: 15, display: 'block', marginBottom: 12 }}>
            Solicitudes recibidas ({data.incoming.length})
          </strong>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {data.incoming.map((item) => (
              <div
                key={item.id}
                className="card-subtle"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                  flexWrap: 'wrap',
                  padding: '12px 14px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                  <span
                    className="brand-badge"
                    style={{
                      width: 36,
                      height: 36,
                      fontSize: 13,
                      borderRadius: 999,
                      background: getAvatarColor(item.user.email),
                      boxShadow: 'none',
                      flexShrink: 0,
                    }}
                  >
                    {getInitials(item.user.name)}
                  </span>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 700, fontSize: 14 }}>{item.user.name}</div>
                    <div style={{ fontSize: 12, color: '#64748b', wordBreak: 'break-all' }}>
                      {item.user.email}
                    </div>
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => handleRespond(item.id, 'accept')}
                  >
                    <Check size={14} /> Aceptar
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => handleRespond(item.id, 'reject')}
                  >
                    <X size={14} /> Rechazar
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Mis amigos */}
      <section className="card">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
          <Users size={18} color="#4f46e5" />
          <strong style={{ fontSize: 16 }}>Mis amigos ({data.friends.length})</strong>
        </div>

        {loading ? (
          <p style={{ margin: 0, fontSize: 14, color: '#64748b' }}>Cargando...</p>
        ) : data.friends.length === 0 ? (
          <p style={{ margin: 0, fontSize: 14, color: '#64748b' }}>
            Aún no tienes amigos añadidos. Escribe arriba el email de un compañero registrado para
            enviarle una solicitud.
          </p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {data.friends.map((f) => (
              <div
                key={f.id}
                className="card-subtle"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                  padding: '12px 14px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                  <span
                    className="brand-badge"
                    style={{
                      width: 36,
                      height: 36,
                      fontSize: 13,
                      borderRadius: 999,
                      background: getAvatarColor(f.email),
                      boxShadow: 'none',
                      flexShrink: 0,
                    }}
                  >
                    {getInitials(f.name)}
                  </span>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 700, fontSize: 14 }}>{f.name}</div>
                    <div style={{ fontSize: 12, color: '#64748b', wordBreak: 'break-all' }}>
                      {f.email}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  className="btn btn-ghost icon-btn"
                  title={`Eliminar a ${f.name}`}
                  onClick={() => handleRemove(f)}
                >
                  <Trash2 size={15} />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Solicitudes enviadas */}
      {data.outgoing.length > 0 && (
        <section className="card">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
            <Clock size={16} color="#64748b" />
            <strong style={{ fontSize: 15 }}>Solicitudes enviadas ({data.outgoing.length})</strong>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {data.outgoing.map((item) => (
              <div
                key={item.id}
                className="card-subtle"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 10,
                  padding: '10px 14px',
                }}
              >
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 600, fontSize: 14 }}>{item.user.name}</div>
                  <div style={{ fontSize: 12, color: '#64748b', wordBreak: 'break-all' }}>
                    {item.user.email}
                  </div>
                </div>
                <span className="badge" style={{ background: '#fef3c7', color: '#92400e', flexShrink: 0 }}>
                  Pendiente
                </span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
