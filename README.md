# CampusQuiz

Plataforma de tests grupales en tiempo real inspirada en Kahoot, construida con **Node.js + Express + Socket.IO + React (Vite)** y almacenamiento local en JSON.

## Características principales

- **Dos modos de juego:** **En equipo** (multijugador en tiempo real con **PIN de 6 dígitos** y **QR**) e **Individual** (práctica con repaso de preguntas falladas y **configuración personalizada**: nº de preguntas, aleatorización de orden y barajado de opciones A/B/C/D).
- **Organización por asignaturas** con reordenamiento **drag & drop**, editor visual, etiquetas por **EAC / unidad**, **Importar JSON** y **Mezclador aleatorio** (con cantidad personalizada y opción de aleatorizar preguntas y respuestas).
- **Experiencia tipo Kahoot:** cuenta atrás `3-2-1`, barra de tiempo, efectos de sonido con Web Audio API (fanfarria festiva de victoria), rachas, gráfico de barras y podio escalonado con confeti.
- **Puntuación equilibrada y doble ranking:** escala de **50–100 pts por pregunta** (**+5 a +25** por racha). **Ranking Individual** y **Ranking Grupal** separados en `/amigos`.
- **Dashboard de progreso (`/panel`):** KPIs (puntos Individual/Grupal, precisión media, mejor racha, mejor partida), **gráfica de evolución** filtrable (`Todas` / `Individual` / `Grupal`), **comparativa con amigos** e **histórico de participación**.
- **Sistema de amigos (`/amigos`):** añade amigos por **email** o comparte tu **enlace de invitación personalizado por WhatsApp**. Cada nueva amistad suma **`+20 puntos`** una única vez por pareja.
- **Cuentas seguras y automatización:** registro/login multiusuario (`scrypt` + cookie JWT `HttpOnly`), rate limiting, política de contraseña fuerte, **Google OAuth 2.0**, y **API Token** (`cq_...`) para `POST /api/quizzes/import`.
- **Guía pública (`/guia`), páginas legales (`/privacidad`, `/condiciones`) y modo claro/oscuro** (aplicado también en las pantallas de juego **En equipo** y **Solo**).
- **Extensión de Chrome v2.0 (`extension/`):** formato **Side Panel** con modo Solo integrado, menú contextual (*usar selección en Prompt IA*), importación JSON, ranking de amigos y tema claro/oscuro.

## Rutas principales

- `/` — Inicio (unirse con PIN)
- `/guia` — Guía de uso pública y prompt para IA
- `/entrar` — Login / Registro (email o Google)
- `/tests` — Gestión de asignaturas, tests, importación JSON y mezclador
- `/panel` — Dashboard de progreso, evolución, histórico y comparativa con amigos
- `/amigos` — Invitaciones, Ranking Individual y Ranking Grupal
- `/practicar/:id` — Modo individual con configuración de partida
- `/en-vivo/:id` — Modo en equipo (anfitrión)
- `/jugar?pin=` — Vista del jugador
- `/privacidad` · `/condiciones` — Documentación legal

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

## Pruebas

```bash
npm test
```

Ejecuta las pruebas del servidor (`server/test`) y del cliente (`client/test`): partidas en tiempo real, reconexión, API, permisos, datos y casos de error. Usan una base de datos temporal, nunca la real.

## Cómo está preparado para integrarse en tu campus en el futuro

1. **Capa de datos desacoplada** ([quizRepository.js](server/src/repositories/quizRepository.js)):
   - Hoy usa `server/src/data/db.json` (cero configuración).
   - Para escalar al campus, basta con reemplazar la implementación por PostgreSQL, MySQL o Supabase manteniendo los mismos métodos (`listSubjects`, `createQuiz`, etc.).
2. **Adaptador de autenticación** ([authAdapter.js](server/src/auth/authAdapter.js)):
   - Hoy funciona en modo `open` (`AUTH_MODE=open`).
   - En el futuro se conecta con SSO universitario (OIDC / SAML / Google Workspace / Microsoft Entra) o **LTI 1.3** para incrustarlo en Moodle/Canvas sin tocar la lógica del juego.
3. **Configuración por variables de entorno** ([config.js](server/src/config.js)):
   - `PORT`, `CORS_ORIGIN`, `DATA_FILE`, `AUTH_MODE`.
