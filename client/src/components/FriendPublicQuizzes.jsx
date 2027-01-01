import React, { useEffect, useState } from 'react';
import { Copy, Filter, Users, AlertCircle } from 'lucide-react';
import { api } from '../api.js';

export default function FriendPublicQuizzes({ onQuizCopied }) {
  const [publicQuizzes, setPublicQuizzes] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [filterSubjectId, setFilterSubjectId] = useState('');
  const [copying, setCopying] = useState(null);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setLoading(true);
    setError('');
    try {
      const [quizzes, subjects] = await Promise.all([
        api.listFriendPublicQuizzes(),
        api.listSubjects(),
      ]);
      setPublicQuizzes(quizzes);
      setSubjects(subjects);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const filteredQuizzes =
    filterSubjectId === ''
      ? publicQuizzes
      : publicQuizzes.filter((q) => q.sharedSubjectIds?.includes(filterSubjectId));

  const handleCopyQuiz = async (quiz) => {
    if (!quiz.id) return;
    setCopying(quiz.id);
    setNotice('');
    try {
      await api.createQuiz({
        subjectId: quiz.subjectId,
        title: `${quiz.title} (copia de ${quiz.owner?.name})`,
        description: `Original de ${quiz.owner?.name}: ${quiz.description}`,
        questions: quiz.questions,
      });
      setNotice(`✓ Test copiado desde ${quiz.owner?.name}`);
      setTimeout(() => setNotice(''), 4000);
      if (onQuizCopied) onQuizCopied();
    } catch (err) {
      setError(err.message);
    } finally {
      setCopying(null);
    }
  };

  if (loading) {
    return (
      <div className="card" style={{ padding: 28, textAlign: 'center', color: 'var(--text-muted)' }}>
        Cargando tests públicos de amigos...
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
          <Users size={20} color="#2F5BFF" />
          <h2 style={{ fontSize: 18, fontWeight: 700, margin: 0 }}>Tests públicos de amigos</h2>
        </div>
        <p style={{ color: 'var(--text-muted)', fontSize: 14, margin: 0 }}>
          Copia tests que tus amigos han compartido para tus mismas asignaturas.
        </p>
      </div>

      {error && (
        <div className="error-banner">
          {error}
        </div>
      )}

      {notice && (
        <div style={{
          padding: 12,
          borderRadius: 8,
          background: '#ecfdf5',
          color: '#047857',
          fontSize: 14,
          display: 'flex',
          alignItems: 'center',
          gap: 8,
        }}>
          {notice}
        </div>
      )}

      {subjects.length > 0 && (
        <div className="card" style={{ padding: 14, display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <Filter size={16} color="var(--text-muted)" />
          <select
            className="select"
            style={{ flex: 1, minWidth: 200 }}
            value={filterSubjectId}
            onChange={(e) => setFilterSubjectId(e.target.value)}
          >
            <option value="">Todas las asignaturas</option>
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
      )}

      {filteredQuizzes.length === 0 ? (
        <div className="card" style={{ padding: 28, textAlign: 'center' }}>
          <AlertCircle size={32} color="var(--text-muted)" style={{ marginBottom: 12 }} />
          <p style={{ color: 'var(--text-muted)', fontSize: 14, margin: 0 }}>
            {publicQuizzes.length === 0
              ? 'Aún no hay tests públicos de tus amigos. Pídeles que hagan sus tests públicos.'
              : 'No hay tests públicos en la asignatura seleccionada.'}
          </p>
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 12 }}>
          {filteredQuizzes.map((quiz) => (
            <div
              key={quiz.id}
              className="card"
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 12,
                padding: 16,
              }}
            >
              <div>
                <h3 style={{ fontSize: 15, fontWeight: 700, margin: '0 0 4px 0' }}>{quiz.title}</h3>
                <p style={{ fontSize: 13, color: 'var(--text-muted)', margin: 0 }}>
                  por <strong>{quiz.owner?.name}</strong>
                </p>
              </div>

              {quiz.description && (
                <p style={{ fontSize: 13, margin: 0, color: 'var(--text-muted)' }}>
                  {quiz.description}
                </p>
              )}

              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {quiz.subject && (
                  <span
                    className="badge"
                    style={{
                      fontSize: 11,
                      padding: '4px 8px',
                      background: `${quiz.subject.color}22`,
                      color: quiz.subject.color,
                      fontWeight: 600,
                    }}
                  >
                    {quiz.subject.name}
                  </span>
                )}
                <span
                  className="badge"
                  style={{
                    fontSize: 11,
                    padding: '4px 8px',
                    background: '#eef2ff',
                    color: '#4338ca',
                  }}
                >
                  {quiz.questions?.length || 0} pregs.
                </span>
              </div>

              <button
                className="btn btn-primary btn-sm"
                onClick={() => handleCopyQuiz(quiz)}
                disabled={copying === quiz.id}
                style={{ marginTop: 'auto' }}
              >
                <Copy size={14} /> {copying === quiz.id ? 'Copiando...' : 'Copiar test'}
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
