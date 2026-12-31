import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export const config = {
  port: Number(process.env.PORT || 3001),
  corsOrigin: process.env.CORS_ORIGIN || '*',
  dataFile: process.env.DATA_FILE || path.join(__dirname, 'data', 'db.json'),
  clientDist: path.join(__dirname, '..', '..', 'client', 'dist'),
  // Modos: 'local' (login + registro + API token) o 'open' (sin login)
  authMode: process.env.AUTH_MODE || 'local',
  authSecret: process.env.AUTH_SECRET || '',
  inviteCode: process.env.INVITE_CODE || '',
  publicUrl: process.env.PUBLIC_URL || '',
  googleClientId: process.env.GOOGLE_CLIENT_ID || '',
  googleClientSecret: process.env.GOOGLE_CLIENT_SECRET || '',
  sessionCookieName: 'cq_session',
  // Margen para que anfitrión o jugadores recuperen la conexión antes de perder su sitio
  reconnectGraceMs: Number(process.env.RECONNECT_GRACE_MS || 60000),
  // Tras un corte, se espera este tiempo al jugador antes de cerrar la ronda sin él
  answerGraceMs: Number(process.env.ANSWER_GRACE_MS || 5000),
  countdownMs: Number(process.env.COUNTDOWN_MS || 3000),
};

/**
 * Devuelve la primera IPv4 local (LAN) útil para generar el QR en la misma Wi-Fi.
 */
export function getLocalIp() {
  const nets = os.networkInterfaces();
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      const isV4 = net.family === 'IPv4' || net.family === 4;
      if (isV4 && !net.internal) {
        return net.address;
      }
    }
  }
  return 'localhost';
}
