import React, { useEffect, useState } from 'react';
import { LayoutGrid, Play } from 'lucide-react';
import Home from './components/Home.jsx';
import SubjectManager from './components/SubjectManager.jsx';
import QuizEditor from './components/QuizEditor.jsx';
import HostGame from './components/HostGame.jsx';
import PlayerGame from './components/PlayerGame.jsx';

export default function App() {
  const [view, setView] = useState('home'); // home | manage | editor | host | player
  const [initialPin, setInitialPin] = useState('');
  const [editingQuiz, setEditingQuiz] = useState(null);
  const [activeSubjectId, setActiveSubjectId] = useState(null);
  const [hostingQuizId, setHostingQuizId] = useState(null);

  // Si alguien escanea el QR (?pin=123456), abrimos directo la pantalla de unirse
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const pinFromUrl = params.get('pin');
    if (pinFromUrl) {
      setInitialPin(pinFromUrl.replace(/\D/g, '').slice(0, 6));
      setView('home');
    }
  }, []);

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

  if (view === 'host' && hostingQuizId) {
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

          <nav style={{ display: 'flex', gap: 8 }}>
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

        {view === 'manage' && (
          <SubjectManager
            onCreateQuiz={handleCreateQuiz}
            onEditQuiz={handleEditQuiz}
            onHostQuiz={handleHostQuiz}
          />
        )}

        {view === 'editor' && (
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
