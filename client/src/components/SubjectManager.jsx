import React, { useEffect, useRef, useState } from 'react';
import {
  Plus,
  Play,
  Pencil,
  Trash2,
  Clock,
  HelpCircle,
  Upload,
  Download,
  KeyRound,
  Shuffle,
  User,
  Users,
  Globe,
  Share2,
  Check,
} from 'lucide-react';
import { api } from '../api.js';
import SubjectSidebar from './manager/SubjectSidebar.jsx';
import MixQuizModal from './manager/MixQuizModal.jsx';
import ApiTokenPanel from './manager/ApiTokenPanel.jsx';
import FriendPublicQuizzes from './FriendPublicQuizzes.jsx';
import HostQuizModal from './HostQuizModal.jsx';

export default function SubjectManager({
  user,
  onUserUpdated,
  onCreateQuiz,
  onEditQuiz,
  onHostQuiz,
  onSoloQuiz,
}) {
  const fileInputRef = useRef(null);
  const [subjects, setSubjects] = useState([]);
  const [quizzes, setQuizzes] = useState([]);
  const [selectedSubjectId, setSelectedSubjectId] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [importing, setImporting] = useState(false);
  const [showApiPanel, setShowApiPanel] = useState(false);
  const [showMixModal, setShowMixModal] = useState(false);
  const [viewMode, setViewMode] = useState('my-quizzes'); // 'my-quizzes' | 'friend-public'
  const [showHostModal, setShowHostModal] = useState(false);
  const [pendingHostQuiz, setPendingHostQuiz] = useState(null);
  const [copiedQuizId, setCopiedQuizId] = useState(null);

  const loadData = async () => {
    setLoading(true);
    setError('');
    try {
      const [subjList, quizList] = await Promise.all([api.listSubjects(), api.listQuizzes()]);
      setSubjects(subjList);
      setQuizzes(quizList);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleCreateSubject = async (body) => {
    try {
      const created = await api.createSubject(body);
      setSubjects((prev) => [...prev, created]);
      setSelectedSubjectId(created.id);
      return true;
    } catch (err) {
      setError(err.message);
      return false;
    }
  };

  const handleDeleteSubject = async (subject) => {
    if (
      !window.confirm(
        `¿Eliminar la asignatura "${subject.name}" y sus ${subject.quizCount} tests asociados?`
      )
    ) {
      return;
    }
    try {
      await api.deleteSubject(subject.id);
      if (selectedSubjectId === subject.id) setSelectedSubjectId('all');
      await loadData();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleReorderSubjects = async (nextOrder) => {
    const previous = subjects;
    setSubjects(nextOrder);
    try {
      const updated = await api.reorderSubjects(nextOrder.map((s) => s.id));
      setSubjects(updated);
    } catch (err) {
      setSubjects(previous);
      setError(err.message);
    }
  };

  const handleDeleteQuiz = async (quiz) => {
    if (!window.confirm(`¿Eliminar el test "${quiz.title}"?`)) return;
    try {
      await api.deleteQuiz(quiz.id);
      await loadData();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setImporting(true);
    setError('');
    setNotice('');
    try {
      const parsed = JSON.parse(await file.text());
      const fallbackSubjectId = selectedSubjectId !== 'all' ? selectedSubjectId : undefined;
      const payload = Array.isArray(parsed)
        ? { subjectId: fallbackSubjectId, quizzes: parsed }
        : { ...(fallbackSubjectId ? { subjectId: fallbackSubjectId } : {}), ...parsed };

      const res = await api.importQuizzes(payload);
      await loadData();
      const count = res.importedCount || 0;
      const warn = res.errors?.length ? ` (${res.errors.length} omitido/s)` : '';
      setNotice(
        count === 1
          ? `Test importado correctamente${warn}.`
          : `Se han importado ${count} tests correctamente${warn}.`
      );
    } catch (err) {
      setError(err instanceof SyntaxError ? 'El archivo no es un JSON válido.' : err.message);
    } finally {
      setImporting(false);
    }
  };

  const handleDownloadTemplate = () => {
    const selected = subjects.find((s) => s.id === selectedSubjectId);
    const template = {
      subjectName: selected?.name || 'Digitalización',
      eac: 'EAC1',
      title: 'Ejemplo: Repaso EAC1',
      description: 'Test importado desde JSON',
      questions: [
        {
          category: 'EAC1',
          text: '¿Qué protocolo se usa para páginas web seguras?',
          options: ['HTTP', 'HTTPS', 'FTP', 'SMTP'],
          correctIndex: 1,
          explanation: 'HTTPS añade cifrado TLS sobre HTTP.',
          timeLimit: 20,
          points: 1000,
        },
        {
          category: 'EAC1',
          text: '¿Cuál de estos es un formato de intercambio de datos ligero?',
          options: ['JSON', 'MP3', 'PNG', 'EXE'],
          correctIndex: 0,
          explanation: 'JSON es texto estructurado; los demás son audio, imagen y programas.',
          timeLimit: 20,
          points: 1000,
        },
      ],
    };
    const blob = new Blob([JSON.stringify(template, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'plantilla-test.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const filteredQuizzes =
    selectedSubjectId === 'all'
      ? quizzes
      : quizzes.filter((q) => q.subjectId === selectedSubjectId);
  const selectedSubject = subjects.find((s) => s.id === selectedSubjectId);

  return (
    <div className="container">
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 12,
          marginBottom: 22,
        }}
      >
        <div>
          <h1 style={{ fontSize: 28, letterSpacing: '-0.02em', display: 'flex', alignItems: 'center', gap: 8 }}>
            {viewMode === 'my-quizzes' ? (
              <><HelpCircle size={28} color="#2F5BFF" /> Asignaturas y Tests</>
            ) : (
              <><Users size={28} color="#10b981" /> Tests de Amigos</>
            )}
          </h1>
          <p style={{ color: '#64748b', margin: '4px 0 0', fontSize: 14 }}>
            {viewMode === 'my-quizzes'
              ? 'Organiza tus cuestionarios y lanza una partida en vivo cuando quieras.'
              : 'Copia tests que tus amigos han compartido para tus mismas asignaturas.'}
          </p>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
          <div className="auth-tabs" style={{ margin: 0 }}>
            <button
              type="button"
              className={`auth-tab ${viewMode === 'my-quizzes' ? 'active' : ''}`}
              onClick={() => setViewMode('my-quizzes')}
            >
              <HelpCircle size={14} /> Mis Tests
            </button>
            <button
              type="button"
              className={`auth-tab ${viewMode === 'friend-public' ? 'active' : ''}`}
              onClick={() => setViewMode('friend-public')}
            >
              <Users size={14} /> De Amigos
            </button>
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            style={{ display: 'none' }}
            onChange={handleFileChange}
          />
          {viewMode === 'my-quizzes' && (
            <>
              {user?.apiToken && (
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setShowApiPanel((v) => !v)}
                  title="Ver API Token para subir JSON automáticamente"
                >
                  <KeyRound size={16} /> API Token
                </button>
              )}
              <button
                type="button"
                className="btn btn-secondary"
                onClick={handleDownloadTemplate}
                title="Descargar plantilla JSON de ejemplo"
              >
                <Download size={16} /> Plantilla JSON
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => {
                  setError('');
                  setShowMixModal(true);
                }}
                disabled={quizzes.length === 0}
                title="Mezclar preguntas aleatorias de una asignatura o EAC"
              >
                <Shuffle size={16} /> Mezclar
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => {
                  setError('');
                  setNotice('');
                  fileInputRef.current?.click();
                }}
                disabled={importing}
              >
                <Upload size={16} /> {importing ? 'Importando...' : 'Importar JSON'}
              </button>
              <button
                className="btn btn-primary"
                onClick={() => onCreateQuiz(selectedSubjectId === 'all' ? subjects[0]?.id : selectedSubjectId)}
                disabled={subjects.length === 0}
              >
                <Plus size={18} /> Nuevo test
              </button>
            </>
          )}
        </div>
      </div>

      {showMixModal && (
        <MixQuizModal
          subjects={subjects}
          quizzes={quizzes}
          initialSubjectId={selectedSubjectId !== 'all' ? selectedSubjectId : subjects[0]?.id}
          onClose={() => setShowMixModal(false)}
          onError={setError}
          onCreated={async (created, subjectId, mode) => {
            setShowMixModal(false);
            await loadData();
            if (mode === 'host') onHostQuiz(created.id);
            else if (mode === 'solo' && onSoloQuiz) onSoloQuiz(created);
            else {
              setSelectedSubjectId(subjectId);
              setNotice(`Mix creado: "${created.title}".`);
            }
          }}
        />
      )}

      {showApiPanel && (
        <ApiTokenPanel
          user={user}
          onUserUpdated={onUserUpdated}
          onNotice={setNotice}
          onError={setError}
          onClose={() => setShowApiPanel(false)}
        />
      )}

      {notice && (
        <div
          style={{
            marginBottom: 16,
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

      {error && (
        <div className="error-banner" style={{ marginBottom: 16 }}>
          {error}
        </div>
      )}

      {viewMode === 'friend-public' ? (
        <FriendPublicQuizzes onQuizCopied={loadData} />
      ) : (
        <div className="dashboard-grid">
          <SubjectSidebar
            subjects={subjects}
            totalQuizCount={quizzes.length}
            selectedSubjectId={selectedSubjectId}
            onSelectSubject={setSelectedSubjectId}
            onCreateSubject={handleCreateSubject}
            onDeleteSubject={handleDeleteSubject}
            onReorderSubjects={handleReorderSubjects}
          />

          <section>
          {selectedSubject && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
              <span
                className="subject-dot"
                style={{ width: 14, height: 14, background: selectedSubject.color }}
              />
              <div>
                <h2 style={{ fontSize: 20 }}>{selectedSubject.name}</h2>
                {selectedSubject.description && (
                  <p style={{ margin: 0, fontSize: 13, color: '#64748b' }}>
                    {selectedSubject.description}
                  </p>
                )}
              </div>
            </div>
          )}

          {loading ? (
            <div className="card" style={{ textAlign: 'center', color: '#64748b' }}>
              Cargando tests...
            </div>
          ) : filteredQuizzes.length === 0 ? (
            <div className="card" style={{ textAlign: 'center', padding: 40 }}>
              <p style={{ color: '#64748b', marginBottom: 16 }}>
                Aún no hay tests en esta asignatura.
              </p>
              <button
                className="btn btn-primary"
                onClick={() =>
                  onCreateQuiz(selectedSubjectId === 'all' ? subjects[0]?.id : selectedSubjectId)
                }
                disabled={subjects.length === 0}
              >
                <Plus size={16} /> Crear primer test
              </button>
            </div>
          ) : (
            <div className="quiz-grid">
              {filteredQuizzes.map((quiz) => {
                const totalSec = (quiz.questions || []).reduce(
                  (acc, q) => acc + (Number(q.timeLimit) || 20),
                  0
                );
                const subjColor = quiz.subject?.color || '#6366f1';
                const categories = Array.from(
                  new Set(
                    (quiz.questions || [])
                      .map((q) => String(q.category || '').trim())
                      .filter(Boolean)
                  )
                );

                return (
                  <article key={quiz.id} className="quiz-card">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
                        <span className="badge" style={{ background: `${subjColor}1a`, color: subjColor }}>
                          {quiz.subject?.name || 'Sin asignatura'}
                        </span>
                        {quiz.isPublic && (
                          <span className="badge" style={{ background: '#dbeafe', color: '#0284c7', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                            <Globe size={12} /> Público
                          </span>
                        )}
                        {categories.map((cat) => (
                          <span key={cat} className="badge" style={{ background: '#f1f5f9', color: '#334155' }}>
                            {cat}
                          </span>
                        ))}
                      </div>
                      <div style={{ display: 'flex', gap: 2 }}>
                        <button className="btn btn-ghost icon-btn" title="Editar test" onClick={() => onEditQuiz(quiz)}>
                          <Pencil size={15} />
                        </button>
                        <button className="btn btn-ghost icon-btn" title="Eliminar test" onClick={() => handleDeleteQuiz(quiz)}>
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </div>

                    <div>
                      <h3 style={{ fontSize: 18, marginBottom: 4 }}>{quiz.title}</h3>
                      {quiz.description && (
                        <p style={{ margin: 0, fontSize: 13, color: '#64748b', lineHeight: 1.45 }}>
                          {quiz.description}
                        </p>
                      )}
                    </div>

                    <div style={{ display: 'flex', gap: 14, fontSize: 12, color: '#64748b', fontWeight: 500, marginTop: 'auto' }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        <HelpCircle size={14} /> {quiz.questions?.length || 0} preguntas
                      </span>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        <Clock size={14} /> ~{Math.max(1, Math.round(totalSec / 60))} min
                      </span>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 8 }}>
                      <button
                        className="btn btn-secondary btn-sm"
                        style={{ width: '100%' }}
                        onClick={() => onSoloQuiz && onSoloQuiz(quiz)}
                      >
                        <User size={15} /> Individual
                      </button>
                      <button
                        className="btn btn-primary btn-sm"
                        style={{ width: '100%' }}
                        onClick={() => {
                          setPendingHostQuiz(quiz);
                          setShowHostModal(true);
                        }}
                      >
                        <Play size={15} /> En equipo
                      </button>
                      <button
                        className="btn btn-secondary btn-sm"
                        style={{ width: '100%' }}
                        onClick={() => {
                          const link = `${window.location.origin}/tests?import=${encodeURIComponent(quiz.id)}`;
                          navigator.clipboard.writeText(link).then(() => {
                            setCopiedQuizId(quiz.id);
                            setTimeout(() => setCopiedQuizId(null), 2000);
                          });
                        }}
                        title="Copiar enlace para compartir"
                      >
                        {copiedQuizId === quiz.id ? (
                          <>
                            <Check size={15} /> Copiado
                          </>
                        ) : (
                          <>
                            <Share2 size={15} /> Compartir
                          </>
                        )}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
        </div>
      )}

      {showHostModal && pendingHostQuiz && (
        <HostQuizModal
          quiz={pendingHostQuiz}
          onCancel={() => {
            setShowHostModal(false);
            setPendingHostQuiz(null);
          }}
          onHostLive={(quizId) => {
            setShowHostModal(false);
            setPendingHostQuiz(null);
            onHostQuiz(quizId);
          }}
          onCreateWaitingRoom={(result) => {
            setShowHostModal(false);
            setPendingHostQuiz(null);
            // Navigate to waiting room
            window.location.href = `/join/${result.code}`;
          }}
        />
      )}
    </div>
  );
}
