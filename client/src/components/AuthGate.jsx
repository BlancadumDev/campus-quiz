import React, { useState } from 'react';
import { LogIn, UserPlus, Eye, EyeOff, CheckCircle2, Circle } from 'lucide-react';
import { api } from '../api.js';

function getPasswordChecks(pw) {
  return [
    { label: 'Mínimo 8 caracteres', ok: pw.length >= 8 },
    { label: 'Una mayúscula y una minúscula', ok: /[a-z]/.test(pw) && /[A-Z]/.test(pw) },
    { label: 'Al menos un número', ok: /[0-9]/.test(pw) },
    { label: 'Al menos un símbolo (!@#$%)', ok: /[^A-Za-z0-9]/.test(pw) },
  ];
}

export default function AuthGate({
  onAuthenticated,
  inviteRequired = false,
  googleEnabled = false,
  nextPath = '/tests',
}) {
  const [mode, setMode] = useState('login'); // login | register
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [website, setWebsite] = useState(''); // honeypot anti-bot
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const checks = getPasswordChecks(password);
  const allChecksOk = checks.every((c) => c.ok);
  const passwordsMatch = password === confirmPassword;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (mode === 'register') {
      if (!allChecksOk) {
        setError('La contraseña aún no cumple todos los requisitos de seguridad.');
        return;
      }
      if (!passwordsMatch) {
        setError('Las contraseñas no coinciden.');
        return;
      }
    }

    setSubmitting(true);
    try {
      const res =
        mode === 'register'
          ? await api.register({
              name,
              email,
              password,
              confirmPassword,
              inviteCode: inviteRequired ? inviteCode : undefined,
              website,
            })
          : await api.login({ email, password });
      onAuthenticated(res.user);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="container" style={{ maxWidth: 460, paddingTop: 44, paddingBottom: 48 }}>
      <div className="card" style={{ padding: 28 }}>
        <div style={{ textAlign: 'center', marginBottom: 20 }}>
          <img
            src="/brand/campusquiz-icono-claro.svg"
            alt="CampusQuiz"
            className="logo-light"
            style={{
              margin: '0 auto 12px',
              width: 52,
              height: 52,
              borderRadius: 14,
              display: 'block',
            }}
          />
          <img
            src="/brand/campusquiz-icono-oscuro.svg"
            alt="CampusQuiz"
            className="logo-dark"
            style={{
              margin: '0 auto 12px',
              width: 52,
              height: 52,
              borderRadius: 14,
              display: 'block',
            }}
          />
          <h1 style={{ fontSize: 24, marginBottom: 4 }}>
            {mode === 'login' ? 'Iniciar sesión' : 'Crear cuenta segura'}
          </h1>
          <p style={{ color: '#64748b', fontSize: 13, margin: 0 }}>
            Inicia sesión o regístrate para jugar, crear o importar tests.
          </p>
        </div>

        <div className="auth-tabs">
          <button
            type="button"
            className={`btn btn-sm ${mode === 'login' ? 'btn-primary' : 'btn-ghost'}`}
            onClick={() => {
              setMode('login');
              setError('');
            }}
          >
            <LogIn size={14} /> Iniciar sesión
          </button>
          <button
            type="button"
            className={`btn btn-sm ${mode === 'register' ? 'btn-primary' : 'btn-ghost'}`}
            onClick={() => {
              setMode('register');
              setError('');
            }}
          >
            <UserPlus size={14} /> Registrarse
          </button>
        </div>

        {googleEnabled && (
          <>
            <a
              href={`/api/auth/google?next=${encodeURIComponent(nextPath || '/tests')}`}
              className="btn btn-secondary btn-lg"
              style={{ width: '100%', marginBottom: 14, gap: 10 }}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
                <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z" />
                <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z" />
                <path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z" />
                <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z" />
              </svg>
              Continuar con Google
            </a>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                marginBottom: 14,
                fontSize: 12,
                color: '#94a3b8',
              }}
            >
              <span style={{ flex: 1, height: 1, background: '#e2e8f0' }} />
              <span>o con tu email</span>
              <span style={{ flex: 1, height: 1, background: '#e2e8f0' }} />
            </div>
          </>
        )}

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {/* Honeypot oculto para frenar bots */}
          <div style={{ position: 'absolute', left: -9999, opacity: 0 }} aria-hidden="true">
            <input
              type="text"
              tabIndex={-1}
              autoComplete="off"
              value={website}
              onChange={(e) => setWebsite(e.target.value)}
            />
          </div>

          {mode === 'register' && (
            <div className="field">
              <label>Nombre</label>
              <input
                className="input"
                type="text"
                placeholder="Ej. Blanca"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                minLength={2}
                maxLength={60}
              />
            </div>
          )}

          <div className="field">
            <label>Email</label>
            <input
              className="input"
              type="email"
              placeholder="tu@email.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoComplete="email"
            />
          </div>

          <div className="field">
            <label>Contraseña</label>
            <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
              <input
                className="input"
                style={{ width: '100%', paddingRight: 40 }}
                type={showPassword ? 'text' : 'password'}
                placeholder={mode === 'register' ? 'Mín. 8 chars, Aa, 1, !' : 'Tu contraseña'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={mode === 'register' ? 8 : 1}
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              />
              <button
                type="button"
                className="btn btn-ghost icon-btn"
                style={{ position: 'absolute', right: 6 }}
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Ocultar contraseña' : 'Ver contraseña'}
              >
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>

          {mode === 'register' && (
            <>
              <div
                style={{
                  background: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  borderRadius: 10,
                  padding: '10px 12px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                }}
              >
                {checks.map((c) => (
                  <div
                    key={c.label}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 7,
                      fontSize: 12,
                      color: c.ok ? '#15803d' : '#64748b',
                      fontWeight: c.ok ? 600 : 500,
                    }}
                  >
                    {c.ok ? <CheckCircle2 size={14} /> : <Circle size={14} />}
                    <span>{c.label}</span>
                  </div>
                ))}
              </div>

              <div className="field">
                <label>Confirmar contraseña</label>
                <input
                  className="input"
                  type={showPassword ? 'text' : 'password'}
                  placeholder="Repite la contraseña"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required
                  autoComplete="new-password"
                />
                {confirmPassword && !passwordsMatch && (
                  <span style={{ fontSize: 12, color: '#dc2626', fontWeight: 500 }}>
                    Las contraseñas no coinciden.
                  </span>
                )}
              </div>

              {inviteRequired && (
                <div className="field">
                  <label>Código de invitación</label>
                  <input
                    className="input"
                    type="text"
                    placeholder="Solicita el código al administrador"
                    value={inviteCode}
                    onChange={(e) => setInviteCode(e.target.value)}
                    required
                  />
                </div>
              )}
            </>
          )}

          {error && <div className="error-banner">{error}</div>}

          <button type="submit" className="btn btn-primary btn-lg" disabled={submitting}>
            {submitting
              ? 'Verificando...'
              : mode === 'login'
                ? 'Entrar a Mis Tests'
                : 'Crear cuenta y entrar'}
          </button>
        </form>
      </div>
    </div>
  );
}
