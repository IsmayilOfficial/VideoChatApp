import express, { Express } from 'express';
import http from 'http';
import { Server } from 'socket.io';
import {
  apiRateLimiter,
  createCorsMiddleware,
  errorHandler,
  isOriginAllowed,
  securityHeaders,
} from './middleware/security';
import { createApiRouter } from './routes/api';
import { registerSocketHandlers } from './socket/registerHandlers';

export function createApp(): {
  app: Express;
  server: http.Server;
  io: Server;
} {
  const app = express();
  app.set('trust proxy', 1);

  app.use(securityHeaders);
  app.use(createCorsMiddleware());
  app.use(
    '/api/recordings/raw',
    express.raw({
      type: ['video/webm', 'application/octet-stream', 'video/*'],
      limit: '100mb',
    })
  );
  app.use(express.json({ limit: '60mb' }));

  app.use('/api', apiRateLimiter, createApiRouter());
  app.use(errorHandler);

  const server = http.createServer(app);

  const io = new Server(server, {
    maxHttpBufferSize: 1_500_000,
    allowRequest: (req, callback) => {
      const origin = req.headers.origin;
      const rawHost = (req.headers['x-forwarded-host'] as string) || req.headers.host;
      const host = rawHost?.split(',')[0]?.trim();
      if (isOriginAllowed(origin, host)) {
        callback(null, true);
      } else {
        callback('Origin not allowed by Socket.IO CORS policy', false);
      }
    },
    pingTimeout: 20_000,
    pingInterval: 10_000,
  });

  registerSocketHandlers(io);

  return { app, server, io };
}
