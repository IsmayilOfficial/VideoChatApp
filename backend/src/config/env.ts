import crypto from 'crypto';

export interface AppConfig {
  port: number;
  nodeEnv: string;
  corsOrigins: string[];
  sessionSecret: string;
  rateLimitWindowMs: number;
  rateLimitMax: number;
  stunUrls: string[];
  turnUrl: string;
  turnUsername: string;
  turnCredential: string;
  callRingTimeoutMs: number;
}

const fallbackSecret = crypto.randomBytes(32).toString('hex');

export function loadConfig(): AppConfig {
  const port = Number(process.env.PORT) || 3000;
  const nodeEnv = process.env.NODE_ENV || 'development';
  const rawCors = process.env.CORS_ORIGIN || '';
  const corsOrigins = rawCors
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  const rawStun = process.env.STUN_URLS || 'stun:stun.l.google.com:19302,stun:stun1.l.google.com:19302';
  const stunUrls = rawStun
    .split(',')
    .map((url) => url.trim())
    .filter((url) => url.startsWith('stun:') || url.startsWith('stuns:'));

  return {
    port,
    nodeEnv,
    corsOrigins,
    sessionSecret: process.env.SESSION_SECRET?.trim() || fallbackSecret,
    rateLimitWindowMs: Number(process.env.RATE_LIMIT_WINDOW_MS) || 60_000,
    rateLimitMax: Number(process.env.RATE_LIMIT_MAX) || 120,
    stunUrls,
    turnUrl: process.env.TURN_URL?.trim() || '',
    turnUsername: process.env.TURN_USERNAME?.trim() || '',
    turnCredential: process.env.TURN_CREDENTIAL?.trim() || '',
    callRingTimeoutMs: Number(process.env.CALL_RING_TIMEOUT_MS) || 45_000,
  };
}

export const config = loadConfig();
