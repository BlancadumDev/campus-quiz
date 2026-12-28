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

export default function AuthGate({ onAuthenticated, inviteRequired = false }) {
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
          <div
            className="brand-badge"
            style={{ margin: '0 auto 12px', width: 48, height: 48, fontSize: 22 }}
          >
            Q
          </div>
          <h1 style={{ fontSize: 24, marginBottom: 4 }}>
            {mode === 'login' ? 'Iniciar sesión' : 'Crear cuenta segura'}
          </h1>
          <p style={{ color: '#64748b', fontSize: 13, margin: 0 }}>
            Inicia sesión o regístrate para jugar, crear o importar tests.
          </p>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: 6,
            background: '#f1f5f9',
            padding: 4,
            borderRadius: 12,
            marginBottom: 18,
          }}
        >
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
