import React, { useEffect, useRef, useState } from 'react';
import {
  FolderPlus,
  Plus,
  Play,
  Pencil,
  Trash2,
  Clock,
  HelpCircle,
  X,
  Upload,
  Download,
  KeyRound,
  Copy,
  Check,
  RefreshCw,
  GripVertical,
  Shuffle,
} from 'lucide-react';
import { api } from '../api.js';
import { SUBJECT_COLORS } from '../constants.js';

export default function SubjectManager({ user, onUserUpdated, onCreateQuiz, onEditQuiz, onHostQuiz }) {
  const fileInputRef = useRef(null);
  const [subjects, setSubjects] = useState([]);
  const [quizzes, setQuizzes] = useState([]);
  const [selectedSubjectId, setSelectedSubjectId] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [importing, setImporting] = useState(false);
  const [showApiPanel, setShowApiPanel] = useState(false);
  const [copiedToken, setCopiedToken] = useState(false);
  const [rotatingToken, setRotatingToken] = useState(false);
  const [draggedSubjectId, setDraggedSubjectId] = useState(null);
  const [dragOverInfo, setDragOverInfo] = useState({ id: null, position: null });
  const [showMixModal, setShowMixModal] = useState(false);
  const [mixSubjectId, setMixSubjectId] = useState('');
  const [mixCategories, setMixCategories] = useState([]);
  const [mixLimit, setMixLimit] = useState('10');
  const [mixShuffleOptions, setMixShuffleOptions] = useState(true);
  const [mixing, setMixing] = useState(false);

  const [showSubjectForm, setShowSubjectForm] = useState(false);
  const [newSubjectName, setNewSubjectName] = useState('');
  const [newSubjectDesc, setNewSubjectDesc] = useState('');
  const [newSubjectColor, setNewSubjectColor] = useState(SUBJECT_COLORS[0]);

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

  const handleCreateSubject = async (e) => {
    e.preventDefault();
    if (!newSubjectName.trim()) return;
    try {
      const created = await api.createSubject({
        name: newSubjectName,
        description: newSubjectDesc,
        color: newSubjectColor,
      });
      setSubjects((prev) => [...prev, created]);
      setSelectedSubjectId(created.id);
      setNewSubjectName('');
      setNewSubjectDesc('');
      setShowSubjectForm(false);
    } catch (err) {
      setError(err.message);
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

  const handleDeleteQuiz = async (quiz) => {
    if (!window.confirm(`¿Eliminar el test "${quiz.title}"?`)) return;
    try {
      await api.deleteQuiz(quiz.id);
      await loadData();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleImportClick = () => {
    setError('');
    setNotice('');
    fileInputRef.current?.click();
  };

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setImporting(true);
    setError('');
    setNotice('');
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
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
    const template = {
      subjectName: selectedSubject?.name || 'Digitalización',
      eac: 'EAC1',
      title: 'Ejemplo: Repaso EAC1',
      description: 'Test importado desde JSON',
      questions: [
        {
          category: 'EAC1',
          text: '¿Qué protocolo se usa para páginas web seguras?',
          options: ['HTTP', 'HTTPS', 'FTP', 'SMTP'],
          correctIndex: 1,
          timeLimit: 20,
          points: 1000,
        },
        {
          category: 'EAC1',
          text: '¿Cuál de estos es un formato de intercambio de datos ligero?',
          options: ['JSON', 'MP3', 'PNG', 'EXE'],
          correctIndex: 0,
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

  const handleCopyToken = () => {
    if (!user?.apiToken) return;
    navigator.clipboard?.writeText(user.apiToken).then(() => {
      setCopiedToken(true);
      setTimeout(() => setCopiedToken(false), 1800);
    });
  };

  const handleRotateToken = async () => {
    if (!window.confirm('¿Regenerar el API Token? El token anterior dejará de funcionar.')) return;
    setRotatingToken(true);
    try {
      const res = await api.rotateApiToken();
      if (onUserUpdated && user) {
        onUserUpdated({ ...user, apiToken: res.apiToken });
      }
      setNotice('API Token regenerado.');
    } catch (err) {
      setError(err.message);
    } finally {
      setRotatingToken(false);
    }
  };

  const handleDragStart = (e, subjectId) => {
    setDraggedSubjectId(subjectId);
    e.dataTransfer.effectAllowed = 'move';
    try {
      e.dataTransfer.setData('text/plain', subjectId);
    } catch {
      // ignore in restricted environments
    }
  };

  const handleDragOver = (e, targetId) => {
    e.preventDefault();
    if (!draggedSubjectId || draggedSubjectId === targetId) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const position = e.clientY - rect.top < rect.height / 2 ? 'top' : 'bottom';
    e.dataTransfer.dropEffect = 'move';
    if (dragOverInfo.id !== targetId || dragOverInfo.position !== position) {
      setDragOverInfo({ id: targetId, position });
    }
  };

  const handleDragEnd = () => {
    setDraggedSubjectId(null);
    setDragOverInfo({ id: null, position: null });
  };

  const handleDrop = async (e, targetId) => {
    e.preventDefault();
    const sourceId = draggedSubjectId || e.dataTransfer.getData('text/plain');
    const dropPos = dragOverInfo.position || 'bottom';
    handleDragEnd();

    if (!sourceId || sourceId === targetId) return;
    const previous = subjects;
    const fromIdx = subjects.findIndex((s) => s.id === sourceId);
    const targetIdx = subjects.findIndex((s) => s.id === targetId);
    if (fromIdx === -1 || targetIdx === -1) return;

    const next = [...subjects];
    const [moved] = next.splice(fromIdx, 1);
    let insertIdx = next.findIndex((s) => s.id === targetId);
    if (dropPos === 'bottom') insertIdx += 1;
    next.splice(insertIdx, 0, moved);

    setSubjects(next);
    try {
      const updated = await api.reorderSubjects(next.map((s) => s.id));
      setSubjects(updated);
    } catch (err) {
      setSubjects(previous);
      setError(err.message);
    }
  };

  const openMixModal = () => {
    const targetSubj =
      selectedSubjectId !== 'all' ? selectedSubjectId : subjects[0]?.id || '';
    setMixSubjectId(targetSubj);
    setMixCategories([]);
    setMixLimit('10');
    setMixShuffleOptions(true);
    setError('');
    setShowMixModal(true);
  };

  const toggleMixCategory = (key) => {
    setMixCategories((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const mixPoolStats = (() => {
    const targetQuizzes = quizzes.filter((q) => q.subjectId === mixSubjectId);
    const counts = new Map();
    let total = 0;
    for (const qz of targetQuizzes) {
      for (const q of qz.questions || []) {
        total += 1;
        const cat = String(q.category || '').trim();
        const key = cat ? cat.toLowerCase() : '__none__';
        const label = cat || 'Sin categoría';
        const prev = counts.get(key) || { key, label, count: 0 };
        prev.count += 1;
        counts.set(key, prev);
      }
    }
    const categories = Array.from(counts.values()).sort((a, b) => a.label.localeCompare(b.label));
    const available =
      mixCategories.length === 0
        ? total
        : categories
            .filter((c) => mixCategories.includes(c.key))
            .reduce((acc, c) => acc + c.count, 0);
    return { total, available, categories };
  })();

  const handleGenerateMix = async (andHost) => {
    if (!mixSubjectId) return;
    setMixing(true);
    setError('');
    try {
      const limitNum = mixLimit === 'all' ? 0 : Number(mixLimit) || 0;
      const created = await api.mixQuizzes({
        subjectId: mixSubjectId,
        categories: mixCategories,
        limit: limitNum,
        shuffleQuestions: true,
        shuffleOptions: mixShuffleOptions,
      });
      setShowMixModal(false);
      await loadData();
      if (andHost) {
        onHostQuiz(created.id);
      } else {
        setSelectedSubjectId(mixSubjectId);
        setNotice(`Mix creado: "${created.title}".`);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setMixing(false);
    }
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
          <h1 style={{ fontSize: 28, letterSpacing: '-0.02em' }}>Asignaturas y Tests</h1>
          <p style={{ color: '#64748b', margin: '4px 0 0', fontSize: 14 }}>
            Organiza tus cuestionarios y lanza una partida en vivo cuando quieras.
          </p>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            style={{ display: 'none' }}
            onChange={handleFileChange}
          />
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
            onClick={openMixModal}
            disabled={quizzes.length === 0}
            title="Mezclar preguntas aleatorias de una asignatura o EAC"
          >
            <Shuffle size={16} /> Mezclar
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={handleImportClick}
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
        </div>
      </div>

      {showMixModal && (
        <div
          className="card"
          style={{
            marginBottom: 16,
            padding: 20,
            border: '1.5px solid #c7d2fe',
            background: '#f8faff',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Shuffle size={18} color="#4f46e5" />
              <strong style={{ fontSize: 16 }}>Generar test aleatorio</strong>
            </div>
            <button className="btn btn-ghost btn-sm" onClick={() => setShowMixModal(false)}>
              <X size={15} />
            </button>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 180px', gap: 12, marginBottom: 14 }}>
            <div className="field">
              <label>Asignatura</label>
              <select
                className="select"
                value={mixSubjectId}
                onChange={(e) => {
                  setMixSubjectId(e.target.value);
                  setMixCategories([]);
                }}
              >
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label>Nº de preguntas</label>
              <select
                className="select"
                value={mixLimit}
                onChange={(e) => setMixLimit(e.target.value)}
              >
                <option value="5">5 preguntas</option>
                <option value="10">10 preguntas</option>
                <option value="15">15 preguntas</option>
                <option value="20">20 preguntas</option>
                <option value="all">Todas ({mixPoolStats.available})</option>
              </select>
            </div>
          </div>

          <div style={{ marginBottom: 14 }}>
            <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 8, color: '#334155' }}>
              Filtrar por EAC / categoría (sin marcar = todas · {mixPoolStats.available} disponibles)
            </div>
            {mixPoolStats.categories.length === 0 ? (
              <p style={{ margin: 0, fontSize: 13, color: '#64748b' }}>
                No hay preguntas en esta asignatura todavía.
              </p>
            ) : (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                <button
                  type="button"
                  className={`btn btn-sm ${mixCategories.length === 0 ? 'btn-primary' : 'btn-secondary'}`}
                  onClick={() => setMixCategories([])}
                >
                  Todas ({mixPoolStats.total})
                </button>
                {mixPoolStats.categories.map((cat) => {
                  const active = mixCategories.includes(cat.key);
                  return (
                    <button
                      type="button"
                      key={cat.key}
                      className={`btn btn-sm ${active ? 'btn-primary' : 'btn-secondary'}`}
                      onClick={() => toggleMixCategory(cat.key)}
                    >
                      {cat.label} ({cat.count})
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 14, marginBottom: 16, cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={mixShuffleOptions}
              onChange={(e) => setMixShuffleOptions(e.target.checked)}
            />
            Mezclar también el orden de las opciones (A/B/C/D)
          </label>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-primary"
              disabled={mixing || mixPoolStats.available === 0}
              onClick={() => handleGenerateMix(true)}
            >
              <Play size={15} /> {mixing ? 'Generando...' : 'Mezclar y presentar en vivo'}
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              disabled={mixing || mixPoolStats.available === 0}
              onClick={() => handleGenerateMix(false)}
            >
              Solo guardar en la asignatura
            </button>
          </div>
        </div>
      )}

      {showApiPanel && user?.apiToken && (
        <div className="card" style={{ marginBottom: 16, padding: 18 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10, gap: 8 }}>
            <strong style={{ fontSize: 14 }}>API Token para importar tests automáticamente</strong>
            <button className="btn btn-ghost btn-sm" onClick={() => setShowApiPanel(false)}>
              <X size={15} />
            </button>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginBottom: 12 }}>
            <code
              style={{
                flex: 1,
                minWidth: 220,
                background: '#f1f5f9',
                padding: '8px 12px',
                borderRadius: 8,
                fontSize: 12,
                wordBreak: 'break-all',
              }}
            >
              {user.apiToken}
            </code>
            <button type="button" className="btn btn-secondary btn-sm" onClick={handleCopyToken}>
              {copiedToken ? <Check size={14} /> : <Copy size={14} />}
              {copiedToken ? 'Copiado' : 'Copiar'}
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={handleRotateToken}
              disabled={rotatingToken}
            >
              <RefreshCw size={14} /> Regenerar
            </button>
          </div>
          <pre
            style={{
              margin: 0,
              background: '#0f172a',
              color: '#e2e8f0',
              padding: 12,
              borderRadius: 10,
              fontSize: 12,
              overflowX: 'auto',
            }}
          >{`curl -X POST ${window.location.origin}/api/quizzes/import \\
  -H "Authorization: Bearer ${user.apiToken}" \\
  -H "Content-Type: application/json" \\
  -d @mi-test.json`}</pre>
        </div>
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

      <div className="dashboard-grid">
        {/* Sidebar de Asignaturas */}
        <aside className="card" style={{ padding: 16 }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginBottom: 12,
            }}
          >
            <strong style={{ fontSize: 14 }}>Asignaturas</strong>
            <button
              className="btn btn-ghost btn-sm"
              onClick={() => setShowSubjectForm((v) => !v)}
              title="Nueva asignatura"
            >
              {showSubjectForm ? <X size={16} /> : <FolderPlus size={16} />}
            </button>
          </div>

          {showSubjectForm && (
            <form
              onSubmit={handleCreateSubject}
              className="card-subtle"
              style={{ marginBottom: 12, display: 'flex', flexDirection: 'column', gap: 10 }}
            >
              <input
                className="input"
                placeholder="Ej. Bases de Datos"
                value={newSubjectName}
                onChange={(e) => setNewSubjectName(e.target.value)}
                required
              />
              <input
                className="input"
                placeholder="Descripción corta (opcional)"
                value={newSubjectDesc}
                onChange={(e) => setNewSubjectDesc(e.target.value)}
              />
              <div className="color-swatches">
                {SUBJECT_COLORS.map((c) => (
                  <button
                    type="button"
                    key={c}
                    className={`swatch ${newSubjectColor === c ? 'selected' : ''}`}
                    style={{ background: c }}
                    onClick={() => setNewSubjectColor(c)}
                  />
                ))}
              </div>
              <button type="submit" className="btn btn-primary btn-sm">
                Añadir asignatura
              </button>
            </form>
          )}

          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <button
              className={`subject-item ${selectedSubjectId === 'all' ? 'active' : ''}`}
              onClick={() => setSelectedSubjectId('all')}
            >
              <span>Todas las asignaturas</span>
              <span style={{ fontSize: 12, opacity: 0.7 }}>{quizzes.length}</span>
            </button>

            {subjects.map((subj) => {
              const isDragging = draggedSubjectId === subj.id;
              const isOverTop = dragOverInfo.id === subj.id && dragOverInfo.position === 'top';
              const isOverBottom = dragOverInfo.id === subj.id && dragOverInfo.position === 'bottom';
              return (
                <div
                  key={subj.id}
                  draggable
                  onDragStart={(e) => handleDragStart(e, subj.id)}
                  onDragOver={(e) => handleDragOver(e, subj.id)}
                  onDragLeave={() => {
                    if (dragOverInfo.id === subj.id) {
                      setDragOverInfo({ id: null, position: null });
                    }
                  }}
                  onDrop={(e) => handleDrop(e, subj.id)}
                  onDragEnd={handleDragEnd}
                  className={`subject-row${isDragging ? ' dragging' : ''}${isOverTop ? ' drag-over-top' : ''}${isOverBottom ? ' drag-over-bottom' : ''}`}
                >
                  <span className="subject-drag-handle" title="Arrastra para reordenar">
                    <GripVertical size={14} />
                  </span>
                  <button
                    className={`subject-item ${selectedSubjectId === subj.id ? 'active' : ''}`}
                    onClick={() => setSelectedSubjectId(subj.id)}
                  >
                    <span style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                      <span className="subject-dot" style={{ background: subj.color }} />
                      <span
                        style={{
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                        }}
                      >
                        {subj.name}
                      </span>
                    </span>
                    <span style={{ fontSize: 12, opacity: 0.7 }}>{subj.quizCount}</span>
                  </button>
                  <button
                    className="btn btn-ghost icon-btn"
                    title="Eliminar asignatura"
                    onClick={() => handleDeleteSubject(subj)}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              );
            })}
          </div>
        </aside>

        {/* Lista de Tests */}
        <section>
          {selectedSubject && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                marginBottom: 14,
              }}
            >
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

                return (
                  <article key={quiz.id} className="quiz-card">
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'flex-start',
                        gap: 8,
                      }}
                    >
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
                        <span
                          className="badge"
                          style={{ background: `${subjColor}1a`, color: subjColor }}
                        >
                          {quiz.subject?.name || 'Sin asignatura'}
                        </span>
                        {Array.from(
                          new Set(
                            (quiz.questions || [])
                              .map((q) => String(q.category || '').trim())
                              .filter(Boolean)
                          )
                        ).map((cat) => (
                          <span
                            key={cat}
                            className="badge"
                            style={{ background: '#f1f5f9', color: '#334155' }}
                          >
                            {cat}
                          </span>
                        ))}
                      </div>
                      <div style={{ display: 'flex', gap: 2 }}>
                        <button
                          className="btn btn-ghost icon-btn"
                          title="Editar test"
                          onClick={() => onEditQuiz(quiz)}
                        >
                          <Pencil size={15} />
                        </button>
                        <button
                          className="btn btn-ghost icon-btn"
                          title="Eliminar test"
                          onClick={() => handleDeleteQuiz(quiz)}
                        >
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

                    <div
                      style={{
                        display: 'flex',
                        gap: 14,
                        fontSize: 12,
                        color: '#64748b',
                        fontWeight: 500,
                        marginTop: 'auto',
                      }}
                    >
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        <HelpCircle size={14} /> {quiz.questions?.length || 0} preguntas
                      </span>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        <Clock size={14} /> ~{Math.max(1, Math.round(totalSec / 60))} min
                      </span>
                    </div>

                    <button
                      className="btn btn-primary"
                      style={{ width: '100%' }}
                      onClick={() => onHostQuiz(quiz.id)}
                    >
                      <Play size={16} /> Presentar en vivo
                    </button>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
