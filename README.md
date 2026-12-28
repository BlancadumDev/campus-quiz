# CampusQuiz

Plataforma de tests grupales en tiempo real inspirada en Kahoot, construida con **Node.js + Express + Socket.IO + React (Vite)** y almacenamiento local en JSON.

## Características principales

- **Dos modos de juego:** **En equipo** (multijugador en tiempo real con **PIN de 6 dígitos** y **QR**) e **Individual** (práctica con repaso de preguntas falladas).
- **Organización por asignaturas** con reordenamiento **drag & drop**, editor visual, etiquetas por **EAC**, **Importar JSON** y **Mezclador aleatorio** (incluye barajado de opciones A/B/C/D).
- **Experiencia tipo Kahoot:** cuenta atrás `3-2-1`, barra de tiempo, efectos de sonido con Web Audio API (fanfarria festiva de victoria), rachas, gráfico de barras y podio escalonado con confeti.
- **Sistema de amigos (`/amigos`):** añade amigos por **email** o comparte tu **enlace de invitación personalizado por WhatsApp**. Cada nueva amistad suma **`+200 puntos`** a ambos usuarios y muestra el ranking acumulado de puntuación y partidas.
- **Cuentas seguras y automatización:** registro/login multiusuario (`scrypt` + cookie JWT `HttpOnly`), rate limiting, política de contraseña fuerte, Google OAuth 2.0 opcional y **API Token** para `POST /api/quizzes/import`.
- **Guía pública (`/guia`), páginas legales (`/privacidad`, `/condiciones`) y modo claro/oscuro** con paleta y logo oficiales.
- **Extensión de Chrome (`extension/`):** importa JSON en 1 clic y copia el prompt para tu IA con el texto seleccionado.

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
