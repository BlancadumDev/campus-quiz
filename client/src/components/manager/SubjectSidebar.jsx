import React, { useState } from 'react';
import { FolderPlus, Trash2, X, GripVertical } from 'lucide-react';
import { SUBJECT_COLORS } from '../../constants.js';

export default function SubjectSidebar({
  subjects,
  totalQuizCount,
  selectedSubjectId,
  onSelectSubject,
  onCreateSubject,
  onDeleteSubject,
  onReorderSubjects,
}) {
  const [showForm, setShowForm] = useState(false);
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newColor, setNewColor] = useState(SUBJECT_COLORS[0]);
  const [draggedId, setDraggedId] = useState(null);
  const [dragOverInfo, setDragOverInfo] = useState({ id: null, position: null });

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!newName.trim()) return;
    const ok = await onCreateSubject({ name: newName, description: newDesc, color: newColor });
    if (ok) {
      setNewName('');
      setNewDesc('');
      setShowForm(false);
    }
  };

  const handleDragStart = (e, subjectId) => {
    setDraggedId(subjectId);
    e.dataTransfer.effectAllowed = 'move';
    try {
      e.dataTransfer.setData('text/plain', subjectId);
    } catch {
      // ignore in restricted environments
    }
  };

  const handleDragOver = (e, targetId) => {
    e.preventDefault();
    if (!draggedId || draggedId === targetId) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const position = e.clientY - rect.top < rect.height / 2 ? 'top' : 'bottom';
    e.dataTransfer.dropEffect = 'move';
    if (dragOverInfo.id !== targetId || dragOverInfo.position !== position) {
      setDragOverInfo({ id: targetId, position });
    }
  };

  const handleDragEnd = () => {
    setDraggedId(null);
    setDragOverInfo({ id: null, position: null });
  };

  const handleDrop = (e, targetId) => {
    e.preventDefault();
    const sourceId = draggedId || e.dataTransfer.getData('text/plain');
    const dropPos = dragOverInfo.position || 'bottom';
    handleDragEnd();
    if (!sourceId || sourceId === targetId) return;

    const fromIdx = subjects.findIndex((s) => s.id === sourceId);
    const targetIdx = subjects.findIndex((s) => s.id === targetId);
    if (fromIdx === -1 || targetIdx === -1) return;

    const next = [...subjects];
    const [moved] = next.splice(fromIdx, 1);
    let insertIdx = next.findIndex((s) => s.id === targetId);
    if (dropPos === 'bottom') insertIdx += 1;
    next.splice(insertIdx, 0, moved);
    onReorderSubjects(next);
  };

  return (
    <aside className="card" style={{ padding: 16 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
        <strong style={{ fontSize: 14 }}>Asignaturas</strong>
        <button
          className="btn btn-ghost btn-sm"
          onClick={() => setShowForm((v) => !v)}
          title="Nueva asignatura"
        >
          {showForm ? <X size={16} /> : <FolderPlus size={16} />}
        </button>
      </div>

      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="card-subtle"
          style={{ marginBottom: 12, display: 'flex', flexDirection: 'column', gap: 10 }}
        >
          <input
            className="input"
            placeholder="Ej. Bases de Datos"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            required
          />
          <input
            className="input"
            placeholder="Descripción corta (opcional)"
            value={newDesc}
            onChange={(e) => setNewDesc(e.target.value)}
          />
          <div className="color-swatches">
            {SUBJECT_COLORS.map((c) => (
              <button
                type="button"
                key={c}
                className={`swatch ${newColor === c ? 'selected' : ''}`}
                style={{ background: c }}
                onClick={() => setNewColor(c)}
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
          onClick={() => onSelectSubject('all')}
        >
          <span>Todas las asignaturas</span>
          <span style={{ fontSize: 12, opacity: 0.7 }}>{totalQuizCount}</span>
        </button>

        {subjects.map((subj) => {
          const isDragging = draggedId === subj.id;
          const isOverTop = dragOverInfo.id === subj.id && dragOverInfo.position === 'top';
          const isOverBottom = dragOverInfo.id === subj.id && dragOverInfo.position === 'bottom';
          return (
            <div
              key={subj.id}
              draggable
              onDragStart={(e) => handleDragStart(e, subj.id)}
              onDragOver={(e) => handleDragOver(e, subj.id)}
              onDragLeave={() => {
                if (dragOverInfo.id === subj.id) setDragOverInfo({ id: null, position: null });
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
                onClick={() => onSelectSubject(subj.id)}
              >
                <span style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                  <span className="subject-dot" style={{ background: subj.color }} />
                  <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {subj.name}
                  </span>
                </span>
                <span style={{ fontSize: 12, opacity: 0.7 }}>{subj.quizCount}</span>
              </button>
              <button
                className="btn btn-ghost icon-btn"
                title="Eliminar asignatura"
                onClick={() => onDeleteSubject(subj)}
              >
                <Trash2 size={14} />
              </button>
            </div>
          );
        })}
      </div>
    </aside>
  );
}
