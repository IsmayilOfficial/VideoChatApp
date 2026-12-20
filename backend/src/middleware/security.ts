import { NextFunction, Request, Response } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { config } from '../config/env';
import { verifySessionToken } from '../services/tokenService';
import { SessionPayload } from '../types/signaling';

declare global {
  namespace Express {
    interface Request {
      userSession?: SessionPayload;
    }
  }
}

export function isOriginAllowed(origin: string | undefined, requestHost?: string): boolean {
  if (!origin) return true;

  try {
    const parsed = new URL(origin);
    if (requestHost && parsed.host === requestHost) {
      return true;
    }
    if (config.corsOrigins.length > 0 && config.corsOrigins.includes(origin)) {
      return true;
    }
    if (
      config.nodeEnv !== 'production' &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')
    ) {
      return true;
    }
  } catch {
    return false;
  }

  return false;
}

export const securityHeaders = helmet({
  contentSecurityPolicy: false,
  frameguard: false,
  crossOriginEmbedderPolicy: false,
  crossOriginOpenerPolicy: false,
  crossOriginResourcePolicy: { policy: 'cross-origin' },
});

export function createCorsMiddleware() {
  return (req: Request, res: Response, next: NextFunction) => {
    const rawHost = (req.headers['x-forwarded-host'] as string) || req.headers.host;
    const hostHeader = rawHost?.split(',')[0]?.trim();
    const middleware = cors({
      origin: (origin, callback) => {
        if (isOriginAllowed(origin, hostHeader)) {
          callback(null, true);
        } else {
          callback(new Error('Origin not allowed by CORS policy'));
        }
      },
      methods: ['GET', 'POST', 'DELETE', 'OPTIONS'],
      allowedHeaders: [
        'Content-Type',
        'Authorization',
        'x-recording-title',
        'x-room-id',
        'x-duration-sec',
        'x-transcript',
      ],
      credentials: false,
    });
    middleware(req, res, next);
  };
}

export const apiRateLimiter = rateLimit({
  windowMs: config.rateLimitWindowMs,
  max: config.rateLimitMax,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests, please try again shortly.' },
});

export function requireSessionAuth(req: Request, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  const payload = verifySessionToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Invalid or expired session token.' });
    return;
  }

  req.userSession = payload;
  next();
}

export function errorHandler(
  err: Error,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  const status = err.message.includes('CORS') ? 403 : 500;
  const message =
    status === 403
      ? 'Cross-origin request blocked.'
      : config.nodeEnv === 'production'
        ? 'An internal server error occurred.'
        : err.message || 'Internal server error.';

  if (status >= 500) {
    console.error('[NEXORA API Error]', err.message);
  }
  res.status(status).json({ error: message });
}
