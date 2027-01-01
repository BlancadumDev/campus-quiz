import React, { useCallback, useEffect, useState } from 'react';
import { LayoutGrid, Play, LogOut, LogIn, BookOpen, Menu, X, Users, Sun, Moon, Share2, BarChart3 } from 'lucide-react';
import Home from './components/Home.jsx';
import SubjectManager from './components/SubjectManager.jsx';
import QuizEditor from './components/QuizEditor.jsx';
import HostGame from './components/HostGame.jsx';
import PlayerGame from './components/PlayerGame.jsx';
import SoloGame from './components/SoloGame.jsx';
import AuthGate from './components/AuthGate.jsx';
import ReadmeGuide from './components/ReadmeGuide.jsx';
import FriendsPage from './components/FriendsPage.jsx';
import DashboardPage from './components/DashboardPage.jsx';
import LegalPage from './components/LegalPage.jsx';
import JoinWaitingRoom from './components/JoinWaitingRoom.jsx';
import { api } from './api.js';

function parseRoute(pathname, search) {
  const path = (pathname || '/').replace(/\/+$/, '') || '/';
  const params = new URLSearchParams(search || '');
  const pin = (params.get('pin') || '').replace(/\D/g, '').slice(0, 6);

  if (path === '/guia' || path === '/readme') return { view: 'guide', pin };
  if (path === '/privacidad' || path === '/privacy') return { view: 'privacy', pin };
  if (path === '/condiciones' || path === '/terminos' || path === '/terms') return { view: 'terms', pin };
  if (path === '/entrar' || path === '/login' || path === '/registro') return { view: 'login', pin };
  if (path === '/tests') return { view: 'manage', pin };
  if (path === '/tests/nuevo') return { view: 'editor', quizId: null, pin };
  if (path === '/amigos') return { view: 'friends', pin };
  if (path === '/panel' || path === '/dashboard' || path === '/estadisticas') return { view: 'dashboard', pin };
  if (path === '/jugar') return { view: 'player', pin };

  const editMatch = path.match(/^\/tests\/([^/]+)\/editar$/);
  if (editMatch) return { view: 'editor', quizId: decodeURIComponent(editMatch[1]), pin };

  const hostMatch = path.match(/^\/en-vivo\/([^/]+)$/);
  if (hostMatch) return { view: 'host', quizId: decodeURIComponent(hostMatch[1]), pin };

  const soloMatch = path.match(/^\/practicar\/([^/]+)$/);
  if (soloMatch) return { view: 'solo', quizId: decodeURIComponent(soloMatch[1]), pin };

  const joinMatch = path.match(/^\/join\/([^/]+)$/);
  if (joinMatch) return { view: 'joinWaiting', code: decodeURIComponent(joinMatch[1]), pin };

  return { view: 'home', pin };
}

export default function App() {
  const initialRoute = parseRoute(window.location.pathname, window.location.search);

  const [view, setView] = useState(initialRoute.view);
  const [initialPin, setInitialPin] = useState(initialRoute.pin);
  const [editingQuiz, setEditingQuiz] = useState(null);
  const [pendingQuizId, setPendingQuizId] = useState(initialRoute.quizId || null);
  const [activeSubjectId, setActiveSubjectId] = useState(null);
  const [hostingQuizId, setHostingQuizId] = useState(
    initialRoute.view === 'host' ? initialRoute.quizId : null
  );
  const [soloQuiz, setSoloQuiz] = useState(null);
  const [pendingRedirect, setPendingRedirect] = useState(null);
  const [waitingRoomCode, setWaitingRoomCode] = useState(initialRoute.code || null);

  const [authChecked, setAuthChecked] = useState(false);
  const [authMode, setAuthMode] = useState('local');
  const [inviteRequired, setInviteRequired] = useState(false);
  const [googleEnabled, setGoogleEnabled] = useState(false);
  const [user, setUser] = useState(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [theme, setTheme] = useState(() => {
    try {
      const saved = localStorage.getItem('campusquiz_theme');
      if (saved === 'dark' || saved === 'light') return saved;
      return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    try {
      localStorage.setItem('campusquiz_theme', theme);
    } catch {
      // ignore storage errors
    }
  }, [theme]);

  const handleShareApp = async () => {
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
    navigator.clipboard?.writeText(url).catch(() => {});
  };

  const toggleTheme = () => setTheme((t) => (t === 'dark' ? 'light' : 'dark'));

  const navigate = useCallback((path, { replace = false } = {}) => {
    setMenuOpen(false);
    const url = new URL(path, window.location.origin);
    if (replace) {
      window.history.replaceState({}, '', url.pathname + url.search);
    } else if (window.location.pathname + window.location.search !== url.pathname + url.search) {
      window.history.pushState({}, '', url.pathname + url.search);
    }

    const next = parseRoute(url.pathname, url.search);
    setView(next.view);
    if (next.pin) setInitialPin(next.pin);
    if (next.view === 'host') setHostingQuizId(next.quizId || null);
    if (next.view === 'editor' || next.view === 'solo') setPendingQuizId(next.quizId || null);
    if (next.view === 'joinWaiting') setWaitingRoomCode(next.code || null);
  }, []);

  // Soporte para botones Atrás / Adelante del navegador
  useEffect(() => {
    const onPopState = () => {
      const next = parseRoute(window.location.pathname, window.location.search);
      setView(next.view);
      setInitialPin(next.pin);
      if (next.view === 'host') setHostingQuizId(next.quizId || null);
      if (next.view === 'editor' || next.view === 'solo') setPendingQuizId(next.quizId || null);
      if (next.view === 'joinWaiting') setWaitingRoomCode(next.code || null);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    api
      .me()
      .then((res) => {
        setAuthMode(res.authMode || 'local');
        setInviteRequired(Boolean(res.inviteRequired));
        setGoogleEnabled(Boolean(res.googleEnabled));
        setUser(res.user || null);
      })
      .catch((err) => {
        if (err?.data?.authMode) setAuthMode(err.data.authMode);
        setInviteRequired(Boolean(err?.data?.inviteRequired));
        setGoogleEnabled(Boolean(err?.data?.googleEnabled));
        setUser(null);
      })
      .finally(() => {
        setAuthChecked(true);
      });
  }, []);

  const needsAuth = authMode !== 'open' && !user;

  // Si alguien entra directo por URL a /tests/:id/editar o /practicar/:id, cargamos el test
  useEffect(() => {
    if (!authChecked || needsAuth || !pendingQuizId) return;
    if (view === 'editor' && editingQuiz?.id !== pendingQuizId) {
      api
        .getQuiz(pendingQuizId)
        .then((q) => setEditingQuiz(q))
        .catch(() => navigate('/tests', { replace: true }));
    } else if (view === 'solo' && soloQuiz?.id !== pendingQuizId) {
      api
        .getQuiz(pendingQuizId)
        .then((q) => setSoloQuiz(q))
        .catch(() => navigate('/tests', { replace: true }));
    }
  }, [authChecked, needsAuth, pendingQuizId, view, editingQuiz, soloQuiz, navigate]);

  const handleLogout = async () => {
    await api.logout().catch(() => {});
    setUser(null);
    setSoloQuiz(null);
    setEditingQuiz(null);
    setHostingQuizId(null);
    navigate('/');
  };

  const handleJoinFromHome = (pin) => {
    setInitialPin(pin);
    const target = `/jugar?pin=${encodeURIComponent(pin)}`;
    if (needsAuth) setPendingRedirect(target);
    navigate(target);
  };

  const handleOpenManage = () => {
    if (needsAuth) setPendingRedirect('/tests');
    navigate('/tests');
  };

  const handleHostQuiz = (quizId) => {
    setHostingQuizId(quizId);
    navigate(`/en-vivo/${encodeURIComponent(quizId)}`);
  };

  const handleSoloQuiz = (quiz) => {
    setSoloQuiz(quiz);
    setPendingQuizId(quiz.id);
    navigate(`/practicar/${encodeURIComponent(quiz.id)}`);
  };

  const handleCreateQuiz = (subjectId) => {
    setActiveSubjectId(subjectId || null);
    setEditingQuiz(null);
    setPendingQuizId(null);
    navigate('/tests/nuevo');
  };

  const handleEditQuiz = (quiz) => {
    setActiveSubjectId(quiz.subjectId);
    setEditingQuiz(quiz);
    setPendingQuizId(quiz.id);
    navigate(`/tests/${encodeURIComponent(quiz.id)}/editar`);
  };

  const requiresLoginForView =
    view === 'manage' ||
    view === 'editor' ||
    view === 'host' ||
    view === 'player' ||
    view === 'solo' ||
    view === 'friends' ||
    view === 'login';

  if (view === 'host' && hostingQuizId && !needsAuth) {
    return (
      <HostGame
        quizId={hostingQuizId}
        defaultName={user?.name || ''}
        onExit={() => {
          setHostingQuizId(null);
          navigate('/tests');
        }}
      />
    );
  }

  if (view === 'solo' && soloQuiz && !needsAuth) {
    return (
      <SoloGame
        quiz={soloQuiz}
        onExit={() => {
          setSoloQuiz(null);
          setPendingQuizId(null);
          navigate('/tests');
        }}
      />
    );
  }

  if (view === 'player' && !needsAuth) {
    return (
      <PlayerGame
        initialPin={initialPin}
        defaultName={user?.name || ''}
        onExit={() => navigate('/')}
      />
    );
  }

  if (view === 'joinWaiting' && waitingRoomCode && !needsAuth) {
    return (
      <JoinWaitingRoom
        code={waitingRoomCode}
        onCancel={() => navigate('/')}
      />
    );
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-inner">
          <button className="brand" onClick={() => navigate('/')}>
            <img
              src="/brand/campusquiz-icono-claro.svg"
              alt="CampusQuiz"
              className="brand-badge logo-light"
              style={{ objectFit: 'cover', background: 'transparent', padding: 0 }}
            />
            <img
              src="/brand/campusquiz-icono-oscuro.svg"
              alt="CampusQuiz"
              className="brand-badge logo-dark"
              style={{ objectFit: 'cover', background: 'transparent', padding: 0 }}
            />
            <span className="brand-text">CampusQuiz</span>
            <span className="brand-pill">BETA</span>
          </button>

          <button
            type="button"
            className="btn btn-ghost icon-btn topbar-menu-btn"
            onClick={() => setMenuOpen((v) => !v)}
            aria-label={menuOpen ? 'Cerrar menú' : 'Abrir menú'}
            aria-expanded={menuOpen}
          >
            {menuOpen ? <X size={20} /> : <Menu size={20} />}
          </button>

          <nav className={`topbar-nav${menuOpen ? ' open' : ''}`}>
            <button
              className={`btn btn-sm ${view === 'home' ? 'btn-primary' : 'btn-ghost'}`}
              onClick={() => navigate('/')}
            >
              <Play size={15} /> Unirse
            </button>
            <button
              className={`btn btn-sm ${view === 'guide' ? 'btn-primary' : 'btn-ghost'}`}
              onClick={() => navigate('/guia')}
            >
              <BookOpen size={15} /> Guía
            </button>
            <button
              className={`btn btn-sm ${view === 'manage' || view === 'editor' ? 'btn-primary' : 'btn-ghost'}`}
              onClick={handleOpenManage}
            >
              <LayoutGrid size={15} /> Mis Tests
            </button>
            {user && authMode !== 'open' && (
              <>
                <button
                  className={`btn btn-sm ${view === 'dashboard' ? 'btn-primary' : 'btn-ghost'}`}
                  onClick={() => navigate('/panel')}
                >
                  <BarChart3 size={15} /> Panel
                </button>
                <button
                  className={`btn btn-sm ${view === 'friends' ? 'btn-primary' : 'btn-ghost'}`}
                  onClick={() => navigate('/amigos')}
                >
                  <Users size={15} /> Amigos
                </button>
              </>
            )}
            {authMode !== 'open' && !user && authChecked && (
              <button
                className={`btn btn-sm ${view === 'login' ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => navigate('/entrar')}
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
            <button
              type="button"
              className="btn btn-sm btn-ghost"
              onClick={toggleTheme}
              title={theme === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
              aria-label={theme === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
            >
              {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
            </button>
          </nav>
        </div>
      </header>

      <main style={{ flex: 1 }}>
        {view === 'home' && (
          <Home
            initialPin={initialPin}
            isAuthenticated={Boolean(user) || authMode === 'open'}
            onJoin={handleJoinFromHome}
            onManage={handleOpenManage}
            onGuide={() => navigate('/guia')}
          />
        )}

        {view === 'guide' && (
          <ReadmeGuide onGoHome={() => navigate('/')} onGoManage={handleOpenManage} />
        )}

        {(view === 'privacy' || view === 'terms') && (
          <LegalPage type={view} onBack={() => navigate('/')} />
        )}

        {requiresLoginForView && needsAuth && authChecked && (
          <AuthGate
            inviteRequired={inviteRequired}
            googleEnabled={googleEnabled}
            nextPath={
              pendingRedirect ||
              (view !== 'login' ? window.location.pathname + window.location.search : '/tests')
            }
            onAuthenticated={(loggedUser) => {
              setUser(loggedUser);
              const nextPath =
                pendingRedirect ||
                (view !== 'login' ? window.location.pathname + window.location.search : '/tests');
              setPendingRedirect(null);
              navigate(nextPath, { replace: true });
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
            onSoloQuiz={handleSoloQuiz}
          />
        )}

        {view === 'friends' && !needsAuth && (
          <FriendsPage
            user={user}
            onViewFriendTests={() => navigate('/tests')}
          />
        )}

        {view === 'dashboard' && !needsAuth && (
          <DashboardPage
            onGoTests={() => navigate('/tests')}
            onGoFriends={() => navigate('/amigos')}
          />
        )}

        {view === 'editor' && !needsAuth && (
          <QuizEditor
            key={editingQuiz?.id || 'new'}
            quiz={editingQuiz}
            defaultSubjectId={activeSubjectId}
            onCancel={() => navigate('/tests')}
            onSaved={() => navigate('/tests')}
          />
        )}
      </main>

      <footer
        className="site-footer"
        style={{
          borderTop: '1px solid var(--border)',
          background: 'rgba(255, 255, 255, 0.72)',
          padding: '14px 20px',
          fontSize: 12.5,
          color: '#64748b',
        }}
      >
        <div
          style={{
            maxWidth: 1180,
            margin: '0 auto',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 10,
          }}
        >
          <span>CampusQuiz</span>
          <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', alignItems: 'center' }}>
            <button
              type="button"
              onClick={handleShareApp}
              style={{
                border: 'none',
                background: 'none',
                color: '#475569',
                cursor: 'pointer',
                padding: 0,
                fontSize: 12.5,
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
              }}
            >
              <Share2 size={13} /> Compartir
            </button>
            <button
              type="button"
              onClick={() => navigate('/guia')}
              style={{ border: 'none', background: 'none', color: '#475569', cursor: 'pointer', padding: 0, fontSize: 12.5 }}
            >
              Guía
            </button>
            <button
              type="button"
              onClick={() => navigate('/privacidad')}
              style={{ border: 'none', background: 'none', color: '#475569', cursor: 'pointer', padding: 0, fontSize: 12.5 }}
            >
              Privacidad
            </button>
            <button
              type="button"
              onClick={() => navigate('/condiciones')}
              style={{ border: 'none', background: 'none', color: '#475569', cursor: 'pointer', padding: 0, fontSize: 12.5 }}
            >
              Condiciones del Servicio
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
// Test webhook
