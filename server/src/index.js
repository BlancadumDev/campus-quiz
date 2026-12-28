import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import cors from 'cors';
import { Server as SocketIOServer } from 'socket.io';
import { config, getLocalIp } from './config.js';
import { attachAuthContext } from './auth/authAdapter.js';
import { apiRouter } from './routes/api.js';
import { setupGameSocket } from './game/gameManager.js';

const app = express();
const server = http.createServer(app);

app.use(cors({ origin: config.corsOrigin }));
app.use(express.json({ limit: '2mb' }));
app.use(attachAuthContext);

app.use('/api', apiRouter);

// Servir el build de React en producción si existe
if (fs.existsSync(config.clientDist)) {
  app.use(express.static(config.clientDist));
  app.get('/{*splat}', (_req, res) => {
    res.sendFile(path.join(config.clientDist, 'index.html'));
  });
}

const io = new SocketIOServer(server, {
  cors: {
    origin: config.corsOrigin,
    methods: ['GET', 'POST'],
  },
});

setupGameSocket(io);

server.listen(config.port, '0.0.0.0', () => {
  const localIp = getLocalIp();
  console.log(`\n🚀 CampusQuiz servidor activo:`);
  console.log(`   Local:   http://localhost:${config.port}`);
  console.log(`   Red LAN: http://${localIp}:${config.port} (ideal para el QR en clase)\n`);
});
