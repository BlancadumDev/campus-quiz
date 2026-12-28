import crypto from 'node:crypto';

export function buildSeedData() {
  const subjProgId = 'subj-programacion';
  const subjHistoriaId = 'subj-cultura-general';
  const subjMatesId = 'subj-matematicas';

  const subjects = [
    {
      id: subjProgId,
      name: 'Programación y Redes',
      color: '#6366f1',
      description: 'Conceptos clave de desarrollo web, algoritmos y protocolos.',
      createdAt: new Date().toISOString(),
    },
    {
      id: subjMatesId,
      name: 'Matemáticas Aplicadas',
      color: '#0ea5e9',
      description: 'Lógica, probabilidad y cálculo rápido para repasar en grupo.',
      createdAt: new Date().toISOString(),
    },
    {
      id: subjHistoriaId,
      name: 'Cultura de Campus',
      color: '#f59e0b',
      description: 'Preguntas divertidas para romper el hielo con tus compañeros.',
      createdAt: new Date().toISOString(),
    },
  ];

  const quizzes = [
    {
      id: crypto.randomUUID(),
      subjectId: subjProgId,
      title: 'Repaso rápido: Web & HTTP',
      description: '4 preguntas ágiles sobre desarrollo web y protocolos.',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      questions: [
        {
          id: crypto.randomUUID(),
          text: '¿Qué código de estado HTTP indica que un recurso no se ha encontrado?',
          timeLimit: 20,
          points: 1000,
          options: ['200 OK', '301 Moved', '404 Not Found', '500 Server Error'],
          correctIndex: 2,
        },
        {
          id: crypto.randomUUID(),
          text: '¿Qué tecnología permite comunicación bidireccional en tiempo real sobre una sola conexión TCP?',
          timeLimit: 20,
          points: 1000,
          options: ['WebSockets', 'CSS Grid', 'JSON Schema', 'Static HTML'],
          correctIndex: 0,
        },
        {
          id: crypto.randomUUID(),
          text: 'En JavaScript, ¿qué método convierte un objeto en una cadena JSON?',
          timeLimit: 15,
          points: 1000,
          options: ['JSON.parse()', 'JSON.stringify()', 'Object.toJSON()', 'String.encode()'],
          correctIndex: 1,
        },
        {
          id: crypto.randomUUID(),
          text: '¿Cuál es el puerto estándar por defecto para tráfico HTTPS?',
          timeLimit: 15,
          points: 1000,
          options: ['80', '22', '3000', '443'],
          correctIndex: 3,
        },
      ],
    },
    {
      id: crypto.randomUUID(),
      subjectId: subjMatesId,
      title: 'Calentamiento de Lógica',
      description: 'Ejercicios cortos para activar la mente antes de clase.',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      questions: [
        {
          id: crypto.randomUUID(),
          text: 'Si lanzas dos dados de 6 caras, ¿qué suma tiene mayor probabilidad de salir?',
          timeLimit: 20,
          points: 1000,
          options: ['6', '7', '8', '12'],
          correctIndex: 1,
        },
        {
          id: crypto.randomUUID(),
          text: '¿Cuánto es 2 elevado a la 10?',
          timeLimit: 15,
          points: 1000,
          options: ['512', '1000', '1024', '2048'],
          correctIndex: 2,
        },
        {
          id: crypto.randomUUID(),
          text: '¿Cuál es el único número primo que es par?',
          timeLimit: 15,
          points: 1000,
          options: ['0', '2', '4', '6'],
          correctIndex: 1,
        },
      ],
    },
    {
      id: crypto.randomUUID(),
      subjectId: subjHistoriaId,
      title: 'Rompehielos del grupo',
      description: 'Trivia ligera para echar unas risas entre clase y clase.',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      questions: [
        {
          id: crypto.randomUUID(),
          text: '¿En qué país nació la tradición de tomar café expreso en barra?',
          timeLimit: 15,
          points: 1000,
          options: ['Francia', 'Italia', 'España', 'Portugal'],
          correctIndex: 1,
        },
        {
          id: crypto.randomUUID(),
          text: '¿Qué planeta del sistema solar es conocido como el planeta rojo?',
          timeLimit: 15,
          points: 1000,
          options: ['Venus', 'Júpiter', 'Marte', 'Mercurio'],
          correctIndex: 2,
        },
        {
          id: crypto.randomUUID(),
          text: '¿Cuántos lados tiene un hexágono?',
          timeLimit: 10,
          points: 1000,
          options: ['5', '6', '7', '8'],
          correctIndex: 1,
        },
      ],
    },
  ];

  return { subjects, quizzes };
}
