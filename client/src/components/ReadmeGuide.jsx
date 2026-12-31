import React, { useState } from 'react';
import {
  Copy,
  Check,
  BookOpen,
  UserPlus,
  FolderPlus,
  Upload,
  Shuffle,
  Play,
  Sparkles,
  ArrowRight,
  Download,
  Users,
} from 'lucide-react';

const AI_PROMPT = `Convierte el siguiente temario / documento / PDF en un test de opción múltiple para importar en CampusQuiz.

Devuélveme ÚNICAMENTE un JSON válido (sin texto antes ni después, sin bloques extra) con exactamente este formato:

{
  "subjectName": "Nombre de la asignatura (ej. Digitalización)",
  "eac": "EAC1",
  "title": "Título del test (ej. Repaso EAC1 — Tema 1)",
  "description": "Breve descripción opcional",
  "questions": [
    {
      "category": "EAC1",
      "text": "Enunciado claro de la pregunta",
      "options": [
        "Opción A",
        "Opción B",
        "Opción C",
        "Opción D"
      ],
      "correctIndex": 0,
      "explanation": "Por qué es correcta, en 1 o 2 frases",
      "timeLimit": 20,
      "points": 1000
    }
  ]
}

Reglas obligatorias:
1. Cada pregunta debe tener exactamente 4 opciones en "options".
2. "correctIndex" es el índice de la respuesta correcta empezando por 0 (0 = A, 1 = B, 2 = C, 3 = D).
3. "category" / "eac" indica la unidad o bloque (ej. "EAC1", "EAC2") para poder mezclar preguntas por bloques.
4. No incluyas preguntas de desarrollo abierto; solo tipo test.
5. Si te paso un PDF con clave de respuestas, respeta exactamente esa clave.
6. "timeLimit" en segundos (entre 10 y 60, recomendado 20) y "points" en 1000.
7. "explanation" explica por qué es correcta sin citar letras (A, B, C, D), porque el orden puede cambiar.

Aquí tienes el contenido para generar las preguntas:
[PEGA AQUÍ TU TEMARIO, APUNTES O PREGUNTAS]`;

const JSON_EXAMPLE = `{
  "subjectName": "Digitalización",
  "eac": "EAC1",
  "title": "Repaso EAC1 — Digitalización",
  "questions": [
    {
      "category": "EAC1",
      "text": "¿Qué protocolo cifra la comunicación web?",
      "options": ["HTTP", "HTTPS", "FTP", "SMTP"],
      "correctIndex": 1,
      "explanation": "HTTPS añade cifrado TLS sobre HTTP.",
      "timeLimit": 20,
      "points": 1000
    }
  ]
}`;

export default function ReadmeGuide({ onGoHome, onGoManage }) {
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [copiedJson, setCopiedJson] = useState(false);

  const copyText = (text, setFlag) => {
    navigator.clipboard?.writeText(text).then(() => {
      setFlag(true);
      setTimeout(() => setFlag(false), 1800);
    });
  };

  const downloadTemplate = () => {
    const blob = new Blob([JSON_EXAMPLE], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'plantilla-campusquiz.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="container-narrow" style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div className="hero" style={{ gridTemplateColumns: '1fr', padding: '32px 30px' }}>
        <div>
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              background: 'rgba(255,255,255,0.16)',
              padding: '5px 12px',
              borderRadius: 999,
              fontSize: 13,
              fontWeight: 600,
              marginBottom: 12,
            }}
          >
            <BookOpen size={14} /> Guía de uso / Readme
          </div>
          <h1 style={{ fontSize: 'clamp(24px, 3.8vw, 36px)' }}>Cómo usar CampusQuiz paso a paso</h1>
          <p style={{ marginBottom: 18 }}>
            Aprende a crear tu cuenta, importar tests desde JSON (o generarlos con tu IA favorita),
            mezclar preguntas por EAC y lanzar partidas grupales en tiempo real con PIN y código QR.
          </p>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn"
              style={{ background: '#fff', color: '#312e81' }}
              onClick={onGoManage}
            >
              Ir a Mis Tests <ArrowRight size={16} />
            </button>
            <button
              type="button"
              className="btn"
              style={{ background: 'rgba(255,255,255,0.16)', color: '#fff', border: '1px solid rgba(255,255,255,0.3)' }}
              onClick={onGoHome}
            >
              Unirse con PIN
            </button>
          </div>
        </div>
      </div>

      {/* Prompt para la IA (destacado arriba porque es muy útil) */}
      <section className="card" style={{ border: '1.5px solid #c7d2fe', background: '#f8faff' }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 12,
            flexWrap: 'wrap',
            marginBottom: 10,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Sparkles size={20} color="#4f46e5" />
            <h2 style={{ fontSize: 20 }}>Prompt listo para tu IA (Gemini, ChatGPT, Claude)</h2>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-secondary btn-sm" onClick={downloadTemplate}>
              <Download size={14} /> Plantilla .json
            </button>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => copyText(AI_PROMPT, setCopiedPrompt)}
            >
              {copiedPrompt ? <Check size={14} /> : <Copy size={14} />}
              {copiedPrompt ? '¡Prompt copiado!' : 'Copiar prompt'}
            </button>
          </div>
        </div>
        <p style={{ color: '#475569', fontSize: 14, margin: '0 0 12px', lineHeight: 1.5 }}>
          Copia este prompt, pégalo en tu IA junto con tus apuntes o PDF y guarda el resultado como{' '}
          <code>mi-test.json</code>. Luego súbelo desde <strong>Mis Tests → Importar JSON</strong>.
        </p>
        <pre
          style={{
            margin: 0,
            background: '#0f172a',
            color: '#e2e8f0',
            padding: 16,
            borderRadius: 12,
            fontSize: 12.5,
            lineHeight: 1.55,
            overflowX: 'auto',
            whiteSpace: 'pre-wrap',
          }}
        >
          {AI_PROMPT}
        </pre>
      </section>

      {/* Paso 1 */}
      <section className="card">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
          <div className="feature-icon" style={{ margin: 0 }}>
            <UserPlus size={20} />
          </div>
          <h2 style={{ fontSize: 20 }}>1. Crea tu cuenta o inicia sesión</h2>
        </div>
        <p style={{ color: '#475569', fontSize: 14, lineHeight: 1.6, margin: '0 0 14px' }}>
          Pulsa <strong>Entrar / Registrarse</strong> en la barra superior. Tanto para{' '}
          <strong>jugar</strong> como para <strong>crear o importar tests</strong> es necesario tener
          sesión iniciada. La contraseña debe tener al menos 8 caracteres, mayúscula, minúscula,
          número y un símbolo.
        </p>
        <img
          src="/guide/home.png"
          alt="Pantalla principal de CampusQuiz"
          style={{
            width: '100%',
            borderRadius: 12,
            border: '1px solid #e2e8f0',
            display: 'block',
          }}
        />
      </section>

      {/* Paso 2 */}
      <section className="card">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
          <div className="feature-icon" style={{ margin: 0, background: '#e0f2fe', color: '#0284c7' }}>
            <FolderPlus size={20} />
          </div>
          <h2 style={{ fontSize: 20 }}>2. Crea tus asignaturas y ordénalas</h2>
        </div>
        <p style={{ color: '#475569', fontSize: 14, lineHeight: 1.6, margin: '0 0 14px' }}>
          Dentro de <strong>Mis Tests</strong>, usa el icono de carpeta para añadir asignaturas con
          color. Puedes <strong>arrastrarlas arriba o abajo</strong> con el icono <code>⋮⋮</code> y
          el orden se guarda automáticamente en tu cuenta.
        </p>
        <img
          src="/guide/asignaturas.png"
          alt="Lista de asignaturas en la barra lateral"
          style={{
            width: '100%',
            maxWidth: 340,
            borderRadius: 12,
            border: '1px solid #e2e8f0',
            display: 'block',
            margin: '0 auto',
          }}
        />
      </section>

      {/* Paso 3 */}
      <section className="card">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
          <div className="feature-icon" style={{ margin: 0, background: '#dcfce7', color: '#16a34a' }}>
            <Upload size={20} />
          </div>
          <h2 style={{ fontSize: 20 }}>3. Crea un test a mano o impórtalo en JSON</h2>
        </div>
        <p style={{ color: '#475569', fontSize: 14, lineHeight: 1.6, margin: '0 0 12px' }}>
          Puedes crear preguntas desde <strong>Nuevo test</strong> (eligiendo tiempo, etiqueta{' '}
          <strong>EAC</strong> y respuesta correcta) o subir un archivo <code>.json</code> con el
          botón <strong>Importar JSON</strong>. Cada usuario registrado puede importar sus propios
          tests y, si la asignatura del JSON no existe aún, se crea sola.
        </p>
        <img
          src="/guide/editor.jpg"
          alt="Editor de tests de CampusQuiz"
          style={{
            width: '100%',
            borderRadius: 12,
            border: '1px solid #e2e8f0',
            display: 'block',
            marginBottom: 14,
          }}
        />
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
          <strong style={{ fontSize: 13 }}>Ejemplo mínimo de JSON válido</strong>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => copyText(JSON_EXAMPLE, setCopiedJson)}
          >
            {copiedJson ? <Check size={13} /> : <Copy size={13} />}
            {copiedJson ? 'Copiado' : 'Copiar JSON'}
          </button>
        </div>
        <pre
          style={{
            margin: 0,
            background: '#0f172a',
            color: '#e2e8f0',
            padding: 14,
            borderRadius: 10,
            fontSize: 12,
            overflowX: 'auto',
          }}
        >
          {JSON_EXAMPLE}
        </pre>
      </section>

      {/* Paso 4 */}
      <section className="card">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
          <div className="feature-icon" style={{ margin: 0, background: '#fef3c7', color: '#d97706' }}>
            <Shuffle size={20} />
          </div>
          <h2 style={{ fontSize: 20 }}>4. Mezcla preguntas aleatorias por EAC</h2>
        </div>
        <p style={{ color: '#475569', fontSize: 14, lineHeight: 1.6, margin: 0 }}>
          Pulsa <strong>Mezclar</strong> en <strong>Mis Tests</strong>, selecciona la asignatura
          (por ejemplo, <em>Digitalización</em>), marca uno o varios <strong>EAC</strong> (o{' '}
          <em>Todas</em>), elige cuántas preguntas quieres y deja activado{' '}
          <strong>Mezclar también el orden de las opciones (A/B/C/D)</strong>. Puedes lanzarlo en
          vivo al momento o guardarlo como test reutilizable.
        </p>
      </section>

      {/* Paso 5 */}
      <section className="card">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
          <div className="feature-icon" style={{ margin: 0, background: '#fae8ff', color: '#a21caf' }}>
            <Play size={20} />
          </div>
          <h2 style={{ fontSize: 20 }}>5. Presenta en vivo y juega con PIN o QR</h2>
        </div>
        <p style={{ color: '#475569', fontSize: 14, lineHeight: 1.6, margin: 0 }}>
          Pulsa <strong>Presentar en vivo</strong> en cualquier test para abrir la sala con su{' '}
          <strong>PIN de 6 dígitos</strong> y <strong>código QR</strong>. Los jugadores escanean el
          QR o ponen el PIN (con su sesión iniciada) y verán la cuenta atrás <code>3-2-1</code>,
          sonidos, rachas, ranking en directo y el podio final con confeti. También puedes usar el
          botón <strong>Individual</strong> para repasar solo a tu ritmo con resumen de falladas.
        </p>
      </section>

      {/* Paso 6 */}
      <section className="card">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
          <div className="feature-icon" style={{ margin: 0, background: '#dcfce7', color: '#16a34a' }}>
            <Users size={20} />
          </div>
          <h2 style={{ fontSize: 20 }}>6. Añade amigos y gana +20 pts</h2>
        </div>
        <p style={{ color: '#475569', fontSize: 14, lineHeight: 1.6, margin: 0 }}>
          En la sección <strong>Amigos</strong> (<code>/amigos</code>) puedes añadir compañeros
          por su <strong>email</strong> o enviarles tu <strong>enlace personal por WhatsApp</strong>{' '}
          con un mensaje personalizado. Cuando aceptan o entran por tu enlace,{' '}
          <strong>ambos sumáis +20 puntos</strong> (una vez por pareja) y podréis ver el ranking
          de puntuación acumulada y partidas jugadas de cada amigo.
        </p>
      </section>
    </div>
  );
}
