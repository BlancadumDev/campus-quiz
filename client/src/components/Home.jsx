import React, { useEffect, useState } from 'react';
import { BookOpen, QrCode, Trophy, ArrowRight, Sparkles, Share2, Check } from 'lucide-react';

export default function Home({ initialPin = '', isAuthenticated = false, onJoin, onManage, onGuide }) {
  const [pin, setPin] = useState(initialPin);
  const [error, setError] = useState('');
  const [shared, setShared] = useState(false);

  const handleShare = async () => {
    const url = window.location.origin;
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'CampusQuiz',
          text: '¡Estudia y compite conmigo en CampusQuiz!',
          url,
        });
        return;
      } catch (err) {
        if (err?.name === 'AbortError') return;
      }
    }
    await navigator.clipboard?.writeText(url).then(() => {
      setShared(true);
      setTimeout(() => setShared(false), 1800);
    });
  };

  useEffect(() => {
    if (initialPin) setPin(initialPin);
  }, [initialPin]);

  const handleSubmit = (e) => {
    e.preventDefault();
    const cleaned = pin.replace(/\D/g, '');
    if (cleaned.length < 4) {
      setError('Introduce el código PIN de la pantalla del anfitrión.');
      return;
    }
    setError('');
    onJoin(cleaned);
  };

  return (
    <div className="container">
      <section className="hero">
        <div>
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              background: 'rgba(255,255,255,0.14)',
              padding: '6px 12px',
              borderRadius: 999,
              fontSize: 13,
              fontWeight: 600,
              marginBottom: 16,
            }}
          >
            <Sparkles size={14} /> Listo para clase o con amigos
          </div>
          <h1>Tests grupales en tiempo real para tu asignatura</h1>
          <p>
            Organiza tus preguntas por asignatura, proyecta el código QR en clase y compite con tus
            compañeros desde el móvil. Pensado hoy para usarlo al instante y listo mañana para
            integrarse en tu campus.
          </p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
            <button className="btn btn-lg" style={{ background: '#fff', color: '#312e81' }} onClick={onManage}>
              Crear o lanzar un test <ArrowRight size={18} />
            </button>
            <button
              type="button"
              className="btn btn-lg"
              style={{ background: 'rgba(255,255,255,0.16)', color: '#fff', border: '1px solid rgba(255,255,255,0.28)' }}
              onClick={onGuide}
            >
              Ver guía paso a paso
            </button>
            <button
              type="button"
              className="btn btn-lg"
              style={{ background: 'rgba(255,255,255,0.16)', color: '#fff', border: '1px solid rgba(255,255,255,0.28)' }}
              onClick={handleShare}
              title="Compartir CampusQuiz"
              aria-label="Compartir CampusQuiz"
            >
              {shared ? <Check size={18} /> : <Share2 size={18} />}
              {shared ? '¡Enlace copiado!' : 'Compartir'}
            </button>
          </div>
        </div>

        <form className="join-box" onSubmit={handleSubmit}>
          <h2 style={{ fontSize: 22, marginBottom: 6 }}>Unirse a una partida</h2>
          <p style={{ color: '#64748b', fontSize: 14, margin: '0 0 18px' }}>
            Introduce el PIN de 6 dígitos que aparece en la pantalla del anfitrión.
          </p>

          <div className="field" style={{ marginBottom: 14 }}>
            <input
              type="text"
              inputMode="numeric"
              maxLength={6}
              placeholder="123456"
              className="input pin-input"
              value={pin}
              onChange={(e) => {
                setPin(e.target.value.replace(/\D/g, '').slice(0, 6));
                if (error) setError('');
              }}
              autoFocus={Boolean(initialPin)}
            />
          </div>

          {error && (
            <div className="error-banner" style={{ marginBottom: 12 }}>
              {error}
            </div>
          )}

          <button type="submit" className="btn btn-primary btn-lg" style={{ width: '100%' }}>
            Entrar al juego
          </button>
          {!isAuthenticated && (
            <p style={{ margin: '10px 0 0', fontSize: 12, color: '#64748b', textAlign: 'center' }}>
              Para jugar necesitarás iniciar sesión o crear una cuenta.
            </p>
          )}
        </form>
      </section>

      <section className="feature-grid">
        <div className="feature-card">
          <div className="feature-icon">
            <BookOpen size={20} />
          </div>
          <h3 style={{ fontSize: 17, marginBottom: 6 }}>Por asignaturas</h3>
          <p style={{ color: '#64748b', fontSize: 14, margin: 0, lineHeight: 1.5 }}>
            Agrupa cada test en su asignatura y edita preguntas, tiempos y respuestas en segundos.
          </p>
        </div>

        <div className="feature-card">
          <div className="feature-icon" style={{ background: '#e0f2fe', color: '#0284c7' }}>
            <QrCode size={20} />
          </div>
          <h3 style={{ fontSize: 17, marginBottom: 6 }}>Acceso con QR o PIN</h3>
          <p style={{ color: '#64748b', fontSize: 14, margin: 0, lineHeight: 1.5 }}>
            Tus compañeros escanean el código con la cámara del móvil y entran directamente a la sala.
          </p>
        </div>

        <div className="feature-card">
          <div className="feature-icon" style={{ background: '#fef3c7', color: '#d97706' }}>
            <Trophy size={20} />
          </div>
          <h3 style={{ fontSize: 17, marginBottom: 6 }}>Podio y rapidez</h3>
          <p style={{ color: '#64748b', fontSize: 14, margin: 0, lineHeight: 1.5 }}>
            Puntuación en vivo por acierto, velocidad y racha, con gráfico de respuestas tras cada pregunta.
          </p>
        </div>
      </section>
    </div>
  );
}
