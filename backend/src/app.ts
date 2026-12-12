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
  app.use(express.json({ limit: '64kb' }));

  app.use('/api', apiRateLimiter, createApiRouter());
  app.use(errorHandler);

  const server = http.createServer(app);

  const io = new Server(server, {
    cors: {
      origin: (origin, callback) => {
        if (isOriginAllowed(origin)) {
          callback(null, true);
        } else {
          callback(new Error('Origin not allowed by Socket.IO CORS policy'));
        }
      },
      methods: ['GET', 'POST'],
    },
    pingTimeout: 20_000,
    pingInterval: 10_000,
  });

  registerSocketHandlers(io);

  return { app, server, io };
}
