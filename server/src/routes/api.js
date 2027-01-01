import express from 'express';
import { getLocalIp, config } from '../config.js';
import { authRouter } from './authRoutes.js';
import { subjectRouter } from './subjectRoutes.js';
import { quizRouter } from './quizRoutes.js';
import { friendRouter } from './friendRoutes.js';
import { waitingRoomRouter } from './waitingRoomRoutes.js';

export const apiRouter = express.Router();

// Info pública del servidor
apiRouter.get('/health', (_req, res) => {
  res.json({
    ok: true,
    authMode: config.authMode,
    localIp: getLocalIp(),
  });
});

apiRouter.get('/network-info', (req, res) => {
  const localIp = getLocalIp();
  const port = req.socket.localPort || config.port;
  res.json({ localIp, port });
});

apiRouter.use('/auth', authRouter);
apiRouter.use('/subjects', subjectRouter);
apiRouter.use('/quizzes', quizRouter);
apiRouter.use('/friends', friendRouter);
apiRouter.use('/waiting-rooms', waitingRoomRouter);
