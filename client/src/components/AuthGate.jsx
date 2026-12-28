import React, { useState } from 'react';
import { LogIn, UserPlus } from 'lucide-react';
import { api } from '../api.js';

export default function AuthGate({ onAuthenticated }) {
  const [mode, setMode] = useState('login'); // login | register
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res =
        mode === 'register'
          ? await api.register({ name, email, password })
          : await api.login({ email, password });
      onAuthenticated(res.user);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="container" style={{ maxWidth: 440, paddingTop: 48, paddingBottom: 48 }}>
      <div className="card" style={{ padding: 28 }}>
        <div style={{ textAlign: 'center', marginBottom: 20 }}>
          <div
            className="brand-badge"
            style={{ margin: '0 auto 12px', width: 48, height: 48, fontSize: 22 }}
          >
            Q
          </div>
          <h1 style={{ fontSize: 24, marginBottom: 4 }}>
            {mode === 'login' ? 'Acceso de anfitrión' : 'Crear cuenta'}
          </h1>
          <p style={{ color: '#64748b', fontSize: 13, margin: 0 }}>
            Los alumnos no necesitan cuenta: entran solo con PIN.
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
            <input
              className="input"
              type="password"
              placeholder="Mínimo 6 caracteres"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={6}
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
            />
          </div>

          {error && <div className="error-banner">{error}</div>}

          <button type="submit" className="btn btn-primary btn-lg" disabled={submitting}>
            {submitting
              ? 'Entrando...'
              : mode === 'login'
                ? 'Entrar a Mis Tests'
                : 'Crear cuenta y entrar'}
          </button>
        </form>
      </div>
    </div>
  );
}
