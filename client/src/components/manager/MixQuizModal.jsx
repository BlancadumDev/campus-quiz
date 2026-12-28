import React, { useMemo, useState } from 'react';
import { Shuffle, X, Play, User } from 'lucide-react';
import { api } from '../../api.js';

export default function MixQuizModal({
  subjects,
  quizzes,
  initialSubjectId,
  onClose,
  onCreated,
  onError,
}) {
  const [mixSubjectId, setMixSubjectId] = useState(initialSubjectId || subjects[0]?.id || '');
  const [mixCategories, setMixCategories] = useState([]);
  const [mixLimit, setMixLimit] = useState('10');
  const [mixShuffleOptions, setMixShuffleOptions] = useState(true);
  const [mixing, setMixing] = useState(false);

  const mixPoolStats = useMemo(() => {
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
  }, [quizzes, mixSubjectId, mixCategories]);

  const toggleCategory = (key) => {
    setMixCategories((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const handleGenerate = async (mode) => {
    if (!mixSubjectId) return;
    setMixing(true);
    onError('');
    try {
      const limitNum = mixLimit === 'all' ? 0 : Number(mixLimit) || 0;
      const created = await api.mixQuizzes({
        subjectId: mixSubjectId,
        categories: mixCategories,
        limit: limitNum,
        shuffleQuestions: true,
        shuffleOptions: mixShuffleOptions,
      });
      await onCreated(created, mixSubjectId, mode);
    } catch (err) {
      onError(err.message);
    } finally {
      setMixing(false);
    }
  };

  return (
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
        <button className="btn btn-ghost btn-sm" onClick={onClose}>
          <X size={15} />
        </button>
      </div>

      <div className="grid-mix-top">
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
                  onClick={() => toggleCategory(cat.key)}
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
          onClick={() => handleGenerate('solo')}
        >
          <User size={15} /> {mixing ? 'Generando...' : 'Practicar solo'}
        </button>
        <button
          type="button"
          className="btn btn-primary"
          style={{ background: '#312e81' }}
          disabled={mixing || mixPoolStats.available === 0}
          onClick={() => handleGenerate('host')}
        >
          <Play size={15} /> {mixing ? 'Generando...' : 'En equipo (en vivo)'}
        </button>
        <button
          type="button"
          className="btn btn-secondary"
          disabled={mixing || mixPoolStats.available === 0}
          onClick={() => handleGenerate('save')}
        >
          Solo guardar
        </button>
      </div>
    </div>
  );
}
