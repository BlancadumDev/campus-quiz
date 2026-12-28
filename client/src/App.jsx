import React, { useEffect, useState } from 'react';
import { LayoutGrid, Play, LogOut, LogIn } from 'lucide-react';
import Home from './components/Home.jsx';
import SubjectManager from './components/SubjectManager.jsx';
import QuizEditor from './components/QuizEditor.jsx';
import HostGame from './components/HostGame.jsx';
import PlayerGame from './components/PlayerGame.jsx';
import AuthGate from './components/AuthGate.jsx';
import { api } from './api.js';

export default function App() {
  const [view, setView] = useState('home'); // home | manage | editor | host | player
  const [initialPin, setInitialPin] = useState('');
  const [editingQuiz, setEditingQuiz] = useState(null);
  const [activeSubjectId, setActiveSubjectId] = useState(null);
  const [hostingQuizId, setHostingQuizId] = useState(null);

  const [authChecked, setAuthChecked] = useState(false);
  const [authMode, setAuthMode] = useState('local');
  const [inviteRequired, setInviteRequired] = useState(false);
  const [user, setUser] = useState(null);

  // Si alguien escanea el QR (?pin=123456), abrimos directo la pantalla de unirse
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const pinFromUrl = params.get('pin');
    if (pinFromUrl) {
      setInitialPin(pinFromUrl.replace(/\D/g, '').slice(0, 6));
      setView('home');
    }
  }, []);

  useEffect(() => {
    api
      .me()
      .then((res) => {
        setAuthMode(res.authMode || 'local');
        setInviteRequired(Boolean(res.inviteRequired));
        setUser(res.user || null);
      })
      .catch((err) => {
        if (err?.data?.authMode) setAuthMode(err.data.authMode);
        setInviteRequired(Boolean(err?.data?.inviteRequired));
        setUser(null);
      })
      .finally(() => {
        setAuthChecked(true);
      });
  }, []);

  const handleLogout = async () => {
    await api.logout().catch(() => {});
    setUser(null);
    setView('home');
  };

  const handleJoinFromHome = (pin) => {
    setInitialPin(pin);
    setView('player');
  };

  const handleHostQuiz = (quizId) => {
    setHostingQuizId(quizId);
    setView('host');
  };

  const handleCreateQuiz = (subjectId) => {
    setActiveSubjectId(subjectId || null);
    setEditingQuiz(null);
    setView('editor');
  };

  const handleEditQuiz = (quiz) => {
    setActiveSubjectId(quiz.subjectId);
    setEditingQuiz(quiz);
    setView('editor');
  };

  const needsAuth = authMode !== 'open' && !user;

  if (view === 'host' && hostingQuizId && !needsAuth) {
    return (
      <HostGame
        quizId={hostingQuizId}
        onExit={() => {
          setHostingQuizId(null);
          setView('manage');
        }}
      />
    );
  }

  if (view === 'player') {
    return (
      <PlayerGame
        initialPin={initialPin}
        onExit={() => {
          window.history.replaceState({}, '', window.location.pathname);
          setView('home');
        }}
      />
    );
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-inner">
          <button className="brand" onClick={() => setView('home')}>
            <span className="brand-badge">Q</span>
            <span className="brand-text">CampusQuiz</span>
            <span className="brand-pill">BETA</span>
          </button>

          <nav style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <button
              className={`btn btn-sm ${view === 'home' ? 'btn-primary' : 'btn-ghost'}`}
              onClick={() => setView('home')}
            >
              <Play size={15} /> Unirse
            </button>
            <button
              className={`btn btn-sm ${view === 'manage' || view === 'editor' ? 'btn-primary' : 'btn-ghost'}`}
              onClick={() => setView('manage')}
            >
              <LayoutGrid size={15} /> Mis Tests
            </button>
            {authMode !== 'open' && !user && authChecked && (
              <button
                className="btn btn-sm btn-secondary"
                onClick={() => setView('manage')}
              >
                <LogIn size={14} /> Entrar / Registrarse
              </button>
            )}
            {user && authMode !== 'open' && (
              <button
                className="btn btn-sm btn-ghost"
                onClick={handleLogout}
                title={`Cerrar sesión (${user.email})`}
              >
                <LogOut size={14} /> {user.name}
              </button>
            )}
          </nav>
        </div>
      </header>

      <main style={{ flex: 1 }}>
        {view === 'home' && (
          <Home
            initialPin={initialPin}
            onJoin={handleJoinFromHome}
            onManage={() => setView('manage')}
          />
        )}

        {(view === 'manage' || view === 'editor' || view === 'host') && needsAuth && authChecked && (
          <AuthGate
            inviteRequired={inviteRequired}
            onAuthenticated={(loggedUser) => {
              setUser(loggedUser);
              setView('manage');
            }}
          />
        )}

        {view === 'manage' && !needsAuth && (
          <SubjectManager
            user={user}
            onUserUpdated={setUser}
            onCreateQuiz={handleCreateQuiz}
            onEditQuiz={handleEditQuiz}
            onHostQuiz={handleHostQuiz}
          />
        )}

        {view === 'editor' && !needsAuth && (
          <QuizEditor
            quiz={editingQuiz}
            defaultSubjectId={activeSubjectId}
            onCancel={() => setView('manage')}
            onSaved={() => setView('manage')}
          />
        )}
      </main>
    </div>
  );
}
