import React, { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  Trophy,
  Target,
  Flame,
  Users,
  User,
  Clock,
  TrendingUp,
  Play,
} from 'lucide-react';
import { api } from '../api.js';

function formatDate(iso) {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleString('es-ES', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '—';
  }
}

function EvolutionChart({ items }) {
  if (!items || items.length === 0) {
    return (
      <div style={{ padding: '28px 16px', textAlign: 'center', color: 'var(--text-muted)', fontSize: 14 }}>
        Juega al menos una partida para ver tu gráfica de evolución.
      </div>
    );
  }

  // Chronological order (oldest -> newest)
  const data = [...items].reverse().slice(-20);
  const w = 680;
  const h = 210;
  const padX = 42;
  const padY = 22;
  const innerW = w - padX * 2;
  const innerH = h - padY * 2;

  const maxScore = Math.max(100, ...data.map((d) => Number(d.score) || 0));
  const points = data.map((d, idx) => {
    const x = data.length === 1 ? padX + innerW / 2 : padX + (idx / (data.length - 1)) * innerW;
    const y = padY + innerH - ((Number(d.score) || 0) / maxScore) * innerH;
    return { x, y, item: d };
  });

  const linePath = points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
  const areaPath = `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${(padY + innerH).toFixed(1)} L ${points[0].x.toFixed(1)} ${(padY + innerH).toFixed(1)} Z`;

  const yTicks = [0, 0.5, 1];

  return (
    <div style={{ width: '100%', overflowX: 'auto' }}>
      <svg
        viewBox={`0 0 ${w} ${h}`}
        style={{ width: '100%', minWidth: 320, height: 'auto', display: 'block' }}
        role="img"
        aria-label="Gráfica de evolución de puntuaciones"
      >
        <defs>
          <linearGradient id="cqAreaGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#2F5BFF" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#2F5BFF" stopOpacity="0.02" />
          </linearGradient>
        </defs>

        {yTicks.map((t) => {
          const y = padY + innerH - t * innerH;
          const val = Math.round(maxScore * t);
          return (
            <g key={t}>
              <line
                x1={padX}
                y1={y}
                x2={w - padX}
                y2={y}
                stroke="currentColor"
                strokeOpacity="0.12"
                strokeDasharray={t === 0 ? undefined : '4 4'}
              />
              <text
                x={padX - 8}
                y={y + 4}
                textAnchor="end"
                fontSize="11"
                fill="currentColor"
                opacity="0.6"
              >
                {val}
              </text>
            </g>
          );
        })}

        {data.length > 1 && <path d={areaPath} fill="url(#cqAreaGrad)" />}
        {data.length > 1 && (
          <path d={linePath} fill="none" stroke="#2F5BFF" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        )}

        {points.map((p, idx) => (
          <g key={p.item.id || idx}>
            <circle
              cx={p.x}
              cy={p.y}
              r={data.length === 1 ? 6 : 4.5}
              fill={p.item.mode === 'group' ? '#10b981' : '#2F5BFF'}
              stroke="#fff"
              strokeWidth="1.5"
            >
              <title>
                {`${p.item.quizTitle} (${p.item.mode === 'group' ? 'Grupal' : 'Individual'}): ${p.item.score} pts · ${formatDate(p.item.playedAt)}`}
              </title>
            </circle>
          </g>
        ))}
      </svg>
      <div style={{ display: 'flex', justifyContent: 'center', gap: 16, fontSize: 12, color: 'var(--text-muted)', marginTop: 6 }}>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <span style={{ width: 9, height: 9, borderRadius: 999, background: '#2F5BFF', display: 'inline-block' }} />
          Individual
        </span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <span style={{ width: 9, height: 9, borderRadius: 999, background: '#10b981', display: 'inline-block' }} />
          Grupal
        </span>
      </div>
    </div>
  );
}

function ComparisonList({ title, icon, participants, scoreKey, accentColor }) {
  const sorted = [...participants].sort(
    (a, b) =>
      (Number(b[scoreKey]) || 0) - (Number(a[scoreKey]) || 0) ||
      String(a.name || '').localeCompare(String(b.name || ''))
  );
  const maxVal = Math.max(1, ...sorted.map((p) => Number(p[scoreKey]) || 0));

  return (
    <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        {icon}
        <strong style={{ fontSize: 15 }}>{title}</strong>
      </div>
      {sorted.length === 0 ? (
        <p style={{ margin: 0, fontSize: 13, color: 'var(--text-muted)' }}>Sin datos todavía.</p>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {sorted.map((p, idx) => {
            const val = Number(p[scoreKey]) || 0;
            const pct = Math.max(val > 0 ? 4 : 0, Math.round((val / maxVal) * 100));
            return (
              <div key={p.id} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 13, gap: 8 }}>
                  <span style={{ fontWeight: p.isMe ? 800 : 600, display: 'inline-flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                    <span style={{ color: idx === 0 ? '#d97706' : 'var(--text-muted)', fontWeight: 800, width: 22 }}>
                      #{idx + 1}
                    </span>
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {p.name}
                    </span>
                    {p.isMe && (
                      <span className="badge" style={{ fontSize: 10, padding: '1px 6px', background: '#dbeafe', color: '#1d4ed8' }}>
                        Tú
                      </span>
                    )}
                  </span>
                  <strong style={{ whiteSpace: 'nowrap', color: accentColor }}>
                    {val.toLocaleString('es-ES')} pts
                  </strong>
                </div>
                <div style={{ width: '100%', height: 8, borderRadius: 999, background: 'var(--surface-muted)', overflow: 'hidden' }}>
                  <div
                    style={{
                      width: `${pct}%`,
                      height: '100%',
                      borderRadius: 999,
                      background: p.isMe ? accentColor : 'rgba(100, 116, 139, 0.45)',
                      transition: 'width 0.3s ease',
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

export default function DashboardPage({ onGoTests, onGoFriends }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [chartFilter, setChartFilter] = useState('all'); // 'all' | 'solo' | 'group'

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .getDashboard()
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) setError(err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const filteredHistory = useMemo(() => {
    const list = data?.history || [];
    if (chartFilter === 'all') return list;
    return list.filter((h) => h.mode === chartFilter);
  }, [data, chartFilter]);

  const participants = useMemo(() => {
    if (!data?.me) return [];
    return [
      { ...data.me, isMe: true },
      ...(data.friends || []).map((f) => ({ ...f, isMe: false })),
    ];
  }, [data]);

  if (loading) {
    return (
      <div className="container-narrow">
        <div className="card" style={{ padding: 28, textAlign: 'center', color: 'var(--text-muted)' }}>
          Cargando panel de estadísticas...
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="container-narrow">
        <div className="error-banner">{error}</div>
      </div>
    );
  }

  const me = data?.me || {};
  const stats = data?.stats || {};

  return (
    <div className="container-narrow" style={{ maxWidth: 1080, display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 12, flexWrap: 'wrap' }}>
        <div>
          <h1 style={{ fontSize: 28, letterSpacing: '-0.02em', display: 'flex', alignItems: 'center', gap: 10 }}>
            <BarChart3 size={26} color="#2F5BFF" /> Panel de progreso
          </h1>
          <p style={{ color: 'var(--text-muted)', margin: '4px 0 0', fontSize: 14 }}>
            Evolución, histórico de participación y comparativa frente a tus compañeros.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-secondary btn-sm" onClick={onGoFriends}>
            <Users size={14} /> Amigos
          </button>
          <button type="button" className="btn btn-primary btn-sm" onClick={onGoTests}>
            <Play size={14} /> Ir a Mis Tests
          </button>
        </div>
      </div>

      {/* KPIs */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))',
          gap: 12,
        }}
      >
        <div className="card" style={{ padding: 16 }}>
          <div style={{ fontSize: 12, color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 6 }}>
            <User size={14} color="#2F5BFF" /> Puntos Individual
          </div>
          <div style={{ fontSize: 26, fontWeight: 800, marginTop: 4 }}>
            {(me.soloScore || 0).toLocaleString('es-ES')}
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            {stats.soloGames || 0} {stats.soloGames === 1 ? 'partida' : 'partidas'}
          </div>
        </div>

        <div className="card" style={{ padding: 16 }}>
          <div style={{ fontSize: 12, color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 6 }}>
            <Users size={14} color="#10b981" /> Puntos Grupal
          </div>
          <div style={{ fontSize: 26, fontWeight: 800, marginTop: 4 }}>
            {(me.groupScore || 0).toLocaleString('es-ES')}
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            {stats.groupGames || 0} {stats.groupGames === 1 ? 'partida' : 'partidas'}
          </div>
        </div>

        <div className="card" style={{ padding: 16 }}>
          <div style={{ fontSize: 12, color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 6 }}>
            <Target size={14} color="#6366f1" /> Precisión media
          </div>
          <div style={{ fontSize: 26, fontWeight: 800, marginTop: 4 }}>
            {stats.avgAccuracy || 0}%
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            Sobre el histórico guardado
          </div>
        </div>

        <div className="card" style={{ padding: 16 }}>
          <div style={{ fontSize: 12, color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 6 }}>
            <Flame size={14} color="#f59e0b" /> Mejor racha
          </div>
          <div style={{ fontSize: 26, fontWeight: 800, marginTop: 4 }}>
            {stats.bestStreak || 0}
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            Aciertos seguidos
          </div>
        </div>

        <div className="card" style={{ padding: 16 }}>
          <div style={{ fontSize: 12, color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 6 }}>
            <Trophy size={14} color="#d97706" /> Mejor partida
          </div>
          <div style={{ fontSize: 26, fontWeight: 800, marginTop: 4 }}>
            {Math.max(stats.bestSoloScore || 0, stats.bestGroupScore || 0).toLocaleString('es-ES')}
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            Ind: {stats.bestSoloScore || 0} · Grp: {stats.bestGroupScore || 0}
          </div>
        </div>
      </div>

      {/* Gráfica de evolución */}
      <section className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <TrendingUp size={18} color="#2F5BFF" />
            <strong style={{ fontSize: 16 }}>Evolución de puntuaciones</strong>
          </div>
          <div className="auth-tabs" style={{ margin: 0 }}>
            <button
              type="button"
              className={`auth-tab ${chartFilter === 'all' ? 'active' : ''}`}
              onClick={() => setChartFilter('all')}
            >
              Todas
            </button>
            <button
              type="button"
              className={`auth-tab ${chartFilter === 'solo' ? 'active' : ''}`}
              onClick={() => setChartFilter('solo')}
            >
              Individual
            </button>
            <button
              type="button"
              className={`auth-tab ${chartFilter === 'group' ? 'active' : ''}`}
              onClick={() => setChartFilter('group')}
            >
              Grupal
            </button>
          </div>
        </div>
        <EvolutionChart items={filteredHistory} />
      </section>

      {/* Comparativa con compañeros */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))', gap: 14 }}>
        <ComparisonList
          title="Comparativa Individual"
          icon={<User size={17} color="#2F5BFF" />}
          participants={participants}
          scoreKey="soloScore"
          accentColor="#2F5BFF"
        />
        <ComparisonList
          title="Comparativa Grupal"
          icon={<Users size={17} color="#10b981" />}
          participants={participants}
          scoreKey="groupScore"
          accentColor="#059669"
        />
      </div>

      {/* Histórico de participación */}
      <section className="card">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
          <Clock size={18} color="#6366f1" />
          <strong style={{ fontSize: 16 }}>Histórico de participación ({filteredHistory.length})</strong>
        </div>

        {filteredHistory.length === 0 ? (
          <p style={{ margin: 0, fontSize: 14, color: 'var(--text-muted)' }}>
            Todavía no hay partidas en el histórico para este filtro. ¡Empieza un test y aparecerá aquí!
          </p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {filteredHistory.map((h) => {
              const acc =
                h.totalQuestions > 0 ? Math.round((h.correctCount / h.totalQuestions) * 100) : null;
              return (
                <div
                  key={h.id}
                  className="card-subtle"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 12,
                    padding: '11px 14px',
                    flexWrap: 'wrap',
                  }}
                >
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 700, fontSize: 14, display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <span>{h.quizTitle || 'Partida'}</span>
                      <span
                        className="badge"
                        style={{
                          fontSize: 11,
                          padding: '2px 8px',
                          background: h.mode === 'group' ? '#ecfdf5' : '#eef2ff',
                          color: h.mode === 'group' ? '#047857' : '#4338ca',
                        }}
                      >
                        {h.mode === 'group' ? 'Grupal' : 'Individual'}
                      </span>
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
                      {h.subjectName ? `${h.subjectName} · ` : ''}
                      {formatDate(h.playedAt)}
                      {acc !== null ? ` · ${h.correctCount}/${h.totalQuestions} (${acc}%)` : ''}
                      {h.bestStreak > 1 ? ` · Racha ${h.bestStreak}` : ''}
                    </div>
                  </div>
                  <div style={{ fontWeight: 800, fontSize: 15, color: h.mode === 'group' ? '#059669' : '#2F5BFF', whiteSpace: 'nowrap' }}>
                    {(Number(h.score) || 0).toLocaleString('es-ES')} pts
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
