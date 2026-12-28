import React, { useState } from 'react';
import { X, Copy, Check, RefreshCw } from 'lucide-react';
import { api } from '../../api.js';

export default function ApiTokenPanel({ user, onUserUpdated, onNotice, onError, onClose }) {
  const [copiedToken, setCopiedToken] = useState(false);
  const [rotatingToken, setRotatingToken] = useState(false);

  if (!user?.apiToken) return null;

  const handleCopyToken = () => {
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
      if (onUserUpdated) onUserUpdated({ ...user, apiToken: res.apiToken });
      onNotice('API Token regenerado.');
    } catch (err) {
      onError(err.message);
    } finally {
      setRotatingToken(false);
    }
  };

  return (
    <div className="card" style={{ marginBottom: 16, padding: 18 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10, gap: 8 }}>
        <strong style={{ fontSize: 14 }}>API Token para importar tests automáticamente</strong>
        <button className="btn btn-ghost btn-sm" onClick={onClose}>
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
  );
}
