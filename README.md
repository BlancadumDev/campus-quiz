# CampusQuiz

Plataforma de tests grupales en tiempo real inspirada en Kahoot, construida con **Node.js + Express + Socket.IO + React (Vite)** y almacenamiento local en JSON.

## Características del MVP

- **Multijugador en tiempo real** con código **PIN de 6 dígitos**.
- **Código QR automático** en la sala del anfitrión (usa la IP de tu red Wi-Fi local cuando abres en `localhost`, para que tus compañeros entren escaneando con el móvil).
- **Organización por asignaturas** y editor visual para crear, editar y eliminar tests (tiempo por pregunta, 4 opciones y respuesta correcta).
- **Puntuación por rapidez y racha**, gráfico de barras de respuestas tras cada pregunta, tabla de clasificación y **podio final**.
- Incluye **3 asignaturas y 3 tests de ejemplo** cargados automáticamente la primera vez que arranca el servidor.

## Cómo ejecutarlo

```bash
cd campus-quiz

# 1. Instalar dependencias (ya hecho si acabas de crearlo)
npm run install:all

# 2. Compilar el frontend React
npm run build

# 3. Arrancar el servidor (sirve API, WebSockets y el frontend en el puerto 3001)
npm start
```

Abre en tu navegador: **http://localhost:3001**

Para desarrollo en vivo (hot reload):
- Terminal 1: `npm run dev:server`
- Terminal 2: `npm run dev:client` (abre en `http://localhost:5173`)

## Cómo está preparado para integrarse en tu campus en el futuro

1. **Capa de datos desacoplada** ([quizRepository.js](server/src/repositories/quizRepository.js)):
   - Hoy usa `server/src/data/db.json` (cero configuración).
   - Para escalar al campus, basta con reemplazar la implementación por PostgreSQL, MySQL o Supabase manteniendo los mismos métodos (`listSubjects`, `createQuiz`, etc.).
2. **Adaptador de autenticación** ([authAdapter.js](server/src/auth/authAdapter.js)):
   - Hoy funciona en modo `open` (`AUTH_MODE=open`).
   - En el futuro se conecta con SSO universitario (OIDC / SAML / Google Workspace / Microsoft Entra) o **LTI 1.3** para incrustarlo en Moodle/Canvas sin tocar la lógica del juego.
3. **Configuración por variables de entorno** ([config.js](server/src/config.js)):
   - `PORT`, `CORS_ORIGIN`, `DATA_FILE`, `AUTH_MODE`.
