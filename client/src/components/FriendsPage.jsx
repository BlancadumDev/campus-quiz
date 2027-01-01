import React, { useEffect, useState } from 'react';
import { UserPlus, Users, Check, X, Trash2, Clock, Link2, Copy, MessageCircle, RefreshCw, Trophy, Share2 } from 'lucide-react';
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

export default function FriendsPage({ user, onViewFriendTests }) {
  const [data, setData] = useState({ friends: [], incoming: [], outgoing: [], inviteCode: '', me: null });
  const [email, setEmail] = useState('');
  const [guestName, setGuestName] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedMessage, setCopiedMessage] = useState(false);
  const [rotatingLink, setRotatingLink] = useState(false);
  const [rankingTab, setRankingTab] = useState('solo'); // 'solo' | 'group'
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
        inviteCode: res.inviteCode || '',
        me: res.me || null,
      });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const inviteCode = params.get('invitar');
    if (inviteCode) {
      // Limpiamos el parámetro de la URL para no repetir la petición al recargar
      window.history.replaceState({}, '', window.location.pathname);
      api
        .acceptFriendInvite(inviteCode)
        .then((res) => {
          const name = res.friend?.name || 'tu amigo';
          const bonus = res.bonusAwarded > 0 ? ` ¡+${res.bonusAwarded} pts para ambos!` : '';
          setNotice(
            res.alreadyFriends
              ? `Ya eras amigo/a de ${name}.`
              : `¡Ahora ${name} y tú sois amigos!${bonus}`
          );
        })
        .catch((err) => {
          setError(err.message);
        })
        .finally(() => {
          loadFriends();
        });
    } else {
      loadFriends();
    }
  }, []);

  const inviteUrl = data.inviteCode
    ? `${window.location.origin}/amigos?invitar=${encodeURIComponent(data.inviteCode)}`
    : '';
  const inviterName = user?.name?.trim() || 'Tu amigo/a';
  const cleanGuestName = guestName.trim();
  const inviteMessage = inviteUrl
    ? `${
        cleanGuestName ? `Hola, ${cleanGuestName},` : '¡Hola!'
      } ${inviterName} te invita a participar en CampusQuiz para estudiar juntos. ¿A qué estás esperando? Regístrate y compite!\n\n${inviteUrl}`
    : '';
  const whatsappUrl = inviteMessage
    ? `https://wa.me/?text=${encodeURIComponent(inviteMessage)}`
    : '#';

  const handleCopyLink = () => {
    if (!inviteUrl) return;
    navigator.clipboard?.writeText(inviteUrl).then(() => {
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 1800);
    });
  };

  const handleCopyMessage = () => {
    if (!inviteMessage) return;
    navigator.clipboard?.writeText(inviteMessage).then(() => {
      setCopiedMessage(true);
      setTimeout(() => setCopiedMessage(false), 1800);
    });
  };

  const handleNativeShare = async () => {
    if (!inviteUrl) return;
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'CampusQuiz',
          text: inviteMessage,
        });
        return;
      } catch (err) {
        if (err?.name === 'AbortError') return;
      }
    }
    handleCopyMessage();
  };

  const handleRotateLink = async () => {
    if (!window.confirm('¿Generar un enlace nuevo? El enlace anterior dejará de funcionar.')) return;
    setRotatingLink(true);
    setError('');
    try {
      const res = await api.rotateFriendInvite();
      setData((prev) => ({ ...prev, inviteCode: res.inviteCode || '' }));
      setNotice('Enlace de invitación regenerado.');
    } catch (err) {
      setError(err.message);
    } finally {
      setRotatingLink(false);
    }
  };

  const handleSendRequest = async (e) => {
    e.preventDefault();
    if (!email.trim()) return;
    setSubmitting(true);
    setError('');
    setNotice('');
    try {
      const res = await api.sendFriendRequest(email.trim());
      setEmail('');
      if (res.autoAccepted) {
        const bonus = res.bonusAwarded > 0 ? ` ¡+${res.bonusAwarded} pts para ambos!` : '';
        setNotice(
          `¡${res.target?.name || 'Tu amigo'} ya te había enviado una solicitud, así que ahora sois amigos!${bonus}`
        );
      } else {
        setNotice(`Solicitud enviada a ${res.target?.name || 'tu amigo'}.`);
      }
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
      const res = await api.respondFriendRequest(requestId, action);
      const bonus = res.bonusAwarded > 0 ? ` ¡+${res.bonusAwarded} pts para ambos!` : '';
      setNotice(action === 'accept' ? `¡Amigo añadido!${bonus}` : 'Solicitud rechazada.');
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

      {/* Invitar con enlace / WhatsApp */}
      {inviteUrl && (
        <section className="card" style={{ border: '1.5px solid #bbf7d0', background: '#f0fdf4' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Link2 size={18} color="#16a34a" />
              <strong style={{ fontSize: 16 }}>Invitar por WhatsApp o enlace</strong>
            </div>
            <span className="badge" style={{ background: '#dcfce7', color: '#166534' }}>
              +20 pts por amigo nuevo
            </span>
          </div>
          <p style={{ margin: '0 0 12px', fontSize: 13.5, color: '#166534', lineHeight: 1.45 }}>
            Escribe opcionalmente el nombre de tu amigo para personalizar el mensaje. Al abrir el
            enlace e iniciar sesión se añadirá directamente a tu lista.
          </p>
          <div className="field" style={{ marginBottom: 10 }}>
            <label style={{ color: '#166534' }}>Nombre del invitado (opcional)</label>
            <input
              className="input"
              type="text"
              placeholder="Ej. Carlos"
              value={guestName}
              onChange={(e) => setGuestName(e.target.value)}
            />
          </div>
          <div
            style={{
              background: '#fff',
              border: '1px solid #bbf7d0',
              padding: '10px 12px',
              borderRadius: 10,
              fontSize: 13,
              lineHeight: 1.5,
              whiteSpace: 'pre-wrap',
              wordBreak: 'break-word',
              marginBottom: 12,
              color: '#0f172a',
            }}
          >
            {inviteMessage}
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-primary"
              onClick={handleNativeShare}
            >
              <Share2 size={16} /> Compartir
            </button>
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn"
              style={{ background: '#16a34a', color: '#fff' }}
            >
              <MessageCircle size={16} /> Enviar por WhatsApp
            </a>
            <button type="button" className="btn btn-secondary" onClick={handleCopyMessage}>
              {copiedMessage ? <Check size={15} /> : <Copy size={15} />}
              {copiedMessage ? '¡Mensaje copiado!' : 'Copiar mensaje'}
            </button>
            <button type="button" className="btn btn-secondary" onClick={handleCopyLink}>
              {copiedLink ? <Check size={15} /> : <Link2 size={15} />}
              {copiedLink ? '¡Copiado!' : 'Solo enlace'}
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={handleRotateLink}
              disabled={rotatingLink}
              title="Invalidar enlace anterior y generar uno nuevo"
            >
              <RefreshCw size={15} /> Regenerar
            </button>
          </div>
        </section>
      )}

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

      {/* Dos Rankings: Individual vs Grupal */}
      <section className="card">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', marginBottom: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Trophy size={18} color="#d97706" />
            <strong style={{ fontSize: 16 }}>Rankings</strong>
          </div>
          {data.me && (
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <span
                className="badge"
                style={{
                  background: '#eef2ff',
                  color: '#4338ca',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                  padding: '4px 10px',
                }}
              >
                Individual: {(data.me.soloScore || 0).toLocaleString('es-ES')} pts
              </span>
              <span
                className="badge"
                style={{
                  background: '#ecfdf5',
                  color: '#047857',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                  padding: '4px 10px',
                }}
              >
                Grupal: {(data.me.groupScore || 0).toLocaleString('es-ES')} pts
              </span>
            </div>
          )}
        </div>

        <div className="auth-tabs" style={{ marginBottom: 14, maxWidth: 380 }}>
          <button
            type="button"
            className={`auth-tab ${rankingTab === 'solo' ? 'active' : ''}`}
            onClick={() => setRankingTab('solo')}
          >
            Ranking Individual
          </button>
          <button
            type="button"
            className={`auth-tab ${rankingTab === 'group' ? 'active' : ''}`}
            onClick={() => setRankingTab('group')}
          >
            Ranking Grupal
          </button>
        </div>

        {loading ? (
          <p style={{ margin: 0, fontSize: 14, color: '#64748b' }}>Cargando...</p>
        ) : (() => {
          const isGroup = rankingTab === 'group';
          const scoreKey = isGroup ? 'groupScore' : 'soloScore';
          const gamesKey = isGroup ? 'groupGames' : 'soloGames';
          const participants = [
            ...(data.me ? [{ ...data.me, isMe: true }] : []),
            ...data.friends.map((f) => ({ ...f, isMe: false })),
          ].sort(
            (a, b) =>
              (Number(b[scoreKey]) || 0) - (Number(a[scoreKey]) || 0) ||
              String(a.name || '').localeCompare(String(b.name || ''))
          );

          if (participants.length === 0) {
            return (
              <p style={{ margin: 0, fontSize: 14, color: '#64748b' }}>
                Aún no hay puntuaciones registradas.
              </p>
            );
          }

          return (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {participants.map((p, idx) => (
                <div
                  key={p.id}
                  className="card-subtle"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 12,
                    padding: '12px 14px',
                    flexWrap: 'wrap',
                    border: p.isMe ? '1.5px solid #2F5BFF' : undefined,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                    <span
                      style={{
                        fontSize: 12,
                        fontWeight: 800,
                        color: idx === 0 ? '#d97706' : '#64748b',
                        width: 24,
                        textAlign: 'center',
                        flexShrink: 0,
                      }}
                    >
                      #{idx + 1}
                    </span>
                    <span
                      className="brand-badge"
                      style={{
                        width: 36,
                        height: 36,
                        fontSize: 13,
                        borderRadius: 999,
                        background: getAvatarColor(p.email),
                        boxShadow: 'none',
                        flexShrink: 0,
                      }}
                    >
                      {getInitials(p.name)}
                    </span>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontWeight: 700, fontSize: 14, display: 'flex', alignItems: 'center', gap: 6 }}>
                        {!p.isMe && onViewFriendTests ? (
                          <button
                            type="button"
                            className="btn btn-ghost"
                            style={{
                              padding: 0,
                              height: 'auto',
                              fontSize: 14,
                              fontWeight: 700,
                              color: 'inherit',
                              textDecoration: 'underline',
                              cursor: 'pointer',
                            }}
                            onClick={() => onViewFriendTests(p)}
                            title={`Ver tests de ${p.name}`}
                          >
                            {p.name}
                          </button>
                        ) : (
                          <span>{p.name}</span>
                        )}
                        {p.isMe && (
                          <span className="badge" style={{ fontSize: 10, padding: '1px 6px', background: '#dbeafe', color: '#1d4ed8' }}>
                            Tú
                          </span>
                        )}
                      </div>
                      <div style={{ fontSize: 12, color: '#64748b', wordBreak: 'break-all' }}>
                        {p.email}
                      </div>
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <div style={{ textAlign: 'right' }}>
                      <div
                        style={{
                          fontWeight: 800,
                          fontSize: 14,
                          color: isGroup ? '#047857' : '#312e81',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 4,
                        }}
                      >
                        <Trophy size={13} color="#d97706" /> {(Number(p[scoreKey]) || 0).toLocaleString('es-ES')} pts
                      </div>
                      <div style={{ fontSize: 11, color: '#64748b' }}>
                        {Number(p[gamesKey]) || 0} {Number(p[gamesKey]) === 1 ? 'partida' : 'partidas'}
                      </div>
                    </div>
                    {!p.isMe && (
                      <button
                        type="button"
                        className="btn btn-ghost icon-btn"
                        title={`Eliminar a ${p.name}`}
                        onClick={() => handleRemove(p)}
                      >
                        <Trash2 size={15} />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          );
        })()}
        <p style={{ margin: '12px 0 0', fontSize: 12, color: '#64748b' }}>
          Escala equilibrada: hasta <strong>100 pts</strong> por pregunta (+ bonus de racha de <strong>+5 a +25</strong>). Añadir un amigo suma <strong>+20 pts</strong> una única vez por pareja.
        </p>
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
