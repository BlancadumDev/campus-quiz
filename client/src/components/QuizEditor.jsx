import React, { useEffect, useState } from 'react';
import { ArrowLeft, Plus, Trash2, CheckCircle2, Save } from 'lucide-react';
import { api } from '../api.js';
import { OPTION_STYLES } from '../constants.js';

function emptyQuestion() {
  return {
    id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now() + Math.random()),
    text: '',
    category: '',
    explanation: '',
    options: ['', '', '', ''],
    correctIndex: 0,
    timeLimit: 20,
    points: 1000,
  };
}

export default function QuizEditor({ quiz, defaultSubjectId, onCancel, onSaved }) {
  const [subjects, setSubjects] = useState([]);
  const [subjectId, setSubjectId] = useState(quiz?.subjectId || defaultSubjectId || '');
  const [title, setTitle] = useState(quiz?.title || '');
  const [description, setDescription] = useState(quiz?.description || '');
  const [questions, setQuestions] = useState(
    quiz?.questions?.length ? quiz.questions.map((q) => ({ ...q, options: [...q.options] })) : [emptyQuestion()]
  );
  const [isPublic, setIsPublic] = useState(quiz?.isPublic !== false ? true : false);
  const [sharedSubjectIds, setSharedSubjectIds] = useState(quiz?.sharedSubjectIds && quiz.sharedSubjectIds.length > 0 ? quiz.sharedSubjectIds : []);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    api.listSubjects().then((list) => {
      setSubjects(list);
      if (!subjectId && list.length > 0) {
        setSubjectId(list[0].id);
      }
    });
  }, []);

  useEffect(() => {
    if (!quiz && subjectId && isPublic && sharedSubjectIds.length === 0) {
      setSharedSubjectIds([subjectId]);
    }
  }, [subjectId, quiz]);

  const updateQuestion = (idx, patch) => {
    setQuestions((prev) => prev.map((q, i) => (i === idx ? { ...q, ...patch } : q)));
  };

  const updateOption = (qIdx, optIdx, value) => {
    setQuestions((prev) =>
      prev.map((q, i) => {
        if (i !== qIdx) return q;
        const nextOpts = [...q.options];
        nextOpts[optIdx] = value;
        return { ...q, options: nextOpts };
      })
    );
  };

  const addQuestion = () => {
    setQuestions((prev) => [...prev, emptyQuestion()]);
  };

  const removeQuestion = (idx) => {
    if (questions.length <= 1) return;
    setQuestions((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setError('');

    if (!title.trim()) {
      setError('Añade un título para el test.');
      return;
    }
    if (!subjectId) {
      setError('Selecciona una asignatura.');
      return;
    }
    for (let i = 0; i < questions.length; i++) {
      const q = questions[i];
      if (!q.text.trim()) {
        setError(`La pregunta ${i + 1} no tiene enunciado.`);
        return;
      }
      if (q.options.some((o) => !o.trim())) {
        setError(`Completa las 4 opciones de la pregunta ${i + 1}.`);
        return;
      }
    }

    setSaving(true);
    try {
      const payload = {
        subjectId,
        title,
        description,
        questions,
        isPublic,
        sharedSubjectIds: isPublic ? sharedSubjectIds : [],
      };
      if (quiz?.id) {
        await api.updateQuiz(quiz.id, payload);
      } else {
        await api.createQuiz(payload);
      }
      onSaved();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <form className="container-narrow" onSubmit={handleSave}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          marginBottom: 20,
        }}
      >
        <button type="button" className="btn btn-secondary btn-sm" onClick={onCancel}>
          <ArrowLeft size={16} /> Volver
        </button>
        <h1 style={{ fontSize: 24 }}>{quiz ? 'Editar test' : 'Nuevo test'}</h1>
        <button type="submit" className="btn btn-primary" disabled={saving}>
          <Save size={16} /> {saving ? 'Guardando...' : 'Guardar test'}
        </button>
      </div>

      {error && (
        <div className="error-banner" style={{ marginBottom: 16 }}>
          {error}
        </div>
      )}

      <div className="card" style={{ marginBottom: 20, display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div className="grid-editor-meta">
          <div className="field">
            <label>Título del test</label>
            <input
              className="input"
              placeholder="Ej. Repaso Tema 3: Redes TCP/IP"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>

          <div className="field">
            <label>Asignatura</label>
            <select
              className="select"
              value={subjectId}
              onChange={(e) => setSubjectId(e.target.value)}
            >
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="field">
          <label>Descripción (opcional)</label>
          <input
            className="input"
            placeholder="Breve nota para saber de qué trata el test"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 12, paddingTop: 8, borderTop: '1px solid #e2e8f0' }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', flex: 1 }}>
            <input
              type="checkbox"
              checked={isPublic}
              onChange={(e) => setIsPublic(e.target.checked)}
              style={{ cursor: 'pointer', width: 18, height: 18 }}
            />
            <span style={{ fontSize: 14, fontWeight: 500 }}>Hacer público (compartir con amigos)</span>
          </label>
        </div>

        {isPublic && (
          <div className="field">
            <label>Asignaturas para compartir</label>
            <p style={{ fontSize: 13, color: 'var(--text-muted)', margin: '0 0 12px 0' }}>
              Selecciona las asignaturas de tus amigos podrán ver este test. Solo aparecerá a quienes compartan estas asignaturas.
            </p>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 10 }}>
              {subjects.map((subject) => (
                <label
                  key={subject.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    padding: 12,
                    borderRadius: 8,
                    border: `1.5px solid ${sharedSubjectIds.includes(subject.id) ? subject.color : '#e2e8f0'}`,
                    background: sharedSubjectIds.includes(subject.id) ? `${subject.color}12` : '#fff',
                    cursor: 'pointer',
                    transition: 'all 0.2s',
                  }}
                >
                  <input
                    type="checkbox"
                    checked={sharedSubjectIds.includes(subject.id)}
                    onChange={(e) => {
                      if (e.target.checked) {
                        setSharedSubjectIds((prev) => [...prev, subject.id]);
                      } else {
                        setSharedSubjectIds((prev) => prev.filter((id) => id !== subject.id));
                      }
                    }}
                    style={{ cursor: 'pointer', width: 18, height: 18 }}
                  />
                  <span style={{ fontSize: 14, fontWeight: 500 }}>{subject.name}</span>
                </label>
              ))}
            </div>
            {subjects.length === 0 && (
              <p style={{ fontSize: 13, color: 'var(--text-muted)', margin: 0 }}>
                Crea al menos una asignatura para poder compartir tests.
              </p>
            )}
          </div>
        )}
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {questions.map((q, qIdx) => (
          <div key={q.id} className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
              <strong style={{ fontSize: 16 }}>Pregunta {qIdx + 1}</strong>

              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <label style={{ fontSize: 12, color: '#64748b', display: 'flex', alignItems: 'center', gap: 6 }}>
                  EAC:
                  <input
                    className="input"
                    style={{ width: 92, padding: '6px 8px', fontSize: 13 }}
                    placeholder="Ej. EAC1"
                    value={q.category || ''}
                    onChange={(e) => updateQuestion(qIdx, { category: e.target.value })}
                  />
                </label>
                <label style={{ fontSize: 12, color: '#64748b', display: 'flex', alignItems: 'center', gap: 6 }}>
                  Tiempo:
                  <select
                    className="select"
                    style={{ width: 92, padding: '6px 8px' }}
                    value={q.timeLimit}
                    onChange={(e) => updateQuestion(qIdx, { timeLimit: Number(e.target.value) })}
                  >
                    {[10, 15, 20, 30, 45, 60].map((sec) => (
                      <option key={sec} value={sec}>
                        {sec}s
                      </option>
                    ))}
                  </select>
                </label>

                <button
                  type="button"
                  className="btn btn-danger btn-sm"
                  onClick={() => removeQuestion(qIdx)}
                  disabled={questions.length <= 1}
                  title="Eliminar pregunta"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </div>

            <div className="field">
              <textarea
                className="textarea"
                placeholder="Escribe el enunciado de la pregunta..."
                value={q.text}
                onChange={(e) => updateQuestion(qIdx, { text: e.target.value })}
              />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 10 }}>
              {OPTION_STYLES.map((style, optIdx) => {
                const isCorrect = q.correctIndex === optIdx;
                return (
                  <div
                    key={style.key}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8,
                      padding: 8,
                      borderRadius: 12,
                      border: isCorrect ? `2px solid ${style.bg}` : '1.5px solid #e2e8f0',
                      background: isCorrect ? `${style.bg}12` : '#fff',
                    }}
                  >
                    <span
                      style={{
                        width: 34,
                        height: 34,
                        borderRadius: 8,
                        background: style.bg,
                        color: '#fff',
                        display: 'grid',
                        placeItems: 'center',
                        fontWeight: 700,
                        flexShrink: 0,
                      }}
                    >
                      {style.shape}
                    </span>
                    <input
                      className="input"
                      style={{ border: 'none', padding: '6px 8px', background: 'transparent', boxShadow: 'none' }}
                      placeholder={`Opción ${style.label}`}
                      value={q.options[optIdx]}
                      onChange={(e) => updateOption(qIdx, optIdx, e.target.value)}
                    />
                    <button
                      type="button"
                      className="btn btn-ghost icon-btn"
                      title="Marcar como respuesta correcta"
                      onClick={() => updateQuestion(qIdx, { correctIndex: optIdx })}
                      style={{ color: isCorrect ? '#16a34a' : '#94a3b8' }}
                    >
                      <CheckCircle2 size={20} />
                    </button>
                  </div>
                );
              })}
            </div>

            <div className="field">
              <label htmlFor={`explanation-${q.id}`}>Explicación (opcional)</label>
              <textarea
                id={`explanation-${q.id}`}
                className="textarea"
                style={{ minHeight: 60 }}
                maxLength={600}
                placeholder="Por qué es correcta. Se muestra después de responder."
                value={q.explanation || ''}
                onChange={(e) => updateQuestion(qIdx, { explanation: e.target.value })}
              />
            </div>
          </div>
        ))}
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 20, gap: 12 }}>
        <button type="button" className="btn btn-secondary" onClick={addQuestion}>
          <Plus size={16} /> Añadir pregunta
        </button>

        <button type="submit" className="btn btn-primary btn-lg" disabled={saving}>
          <Save size={18} /> {saving ? 'Guardando...' : 'Guardar test'}
        </button>
      </div>
    </form>
  );
}
