import crypto from 'crypto';
import { config } from '../config/env';
import { SessionPayload } from '../types/signaling';

const SESSION_TTL_MS = 24 * 60 * 60 * 1000;
const ID_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function base64UrlEncode(input: string | Buffer): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function base64UrlDecode(input: string): string {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLength = (4 - (padded.length % 4)) % 4;
  return Buffer.from(padded + '='.repeat(padLength), 'base64').toString('utf8');
}

export function generateNexoraUserId(): string {
  const bytes = crypto.randomBytes(8);
  let code = 'NX-';
  for (let i = 0; i < 8; i++) {
    if (i === 4) code += '-';
    code += ID_ALPHABET[bytes[i] % ID_ALPHABET.length];
  }
  return code;
}

export function sanitizeDisplayName(name: string): string {
  return name
    .replace(/[\u0000-\u001F\u007F<>]/g, '')
    .trim()
    .slice(0, 48);
}

export function issueSessionToken(displayName: string, requestedUserId?: string): {
  token: string;
  userId: string;
  displayName: string;
  expiresAt: number;
} {
  const cleanName = sanitizeDisplayName(displayName) || 'Guest User';
  const validUserId =
    requestedUserId && /^NX-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(requestedUserId)
      ? requestedUserId
      : generateNexoraUserId();

  const now = Date.now();
  const payload: SessionPayload = {
    userId: validUserId,
    displayName: cleanName,
    iat: now,
    exp: now + SESSION_TTL_MS,
  };

  const encodedPayload = base64UrlEncode(JSON.stringify(payload));
  const signature = crypto
    .createHmac('sha256', config.sessionSecret)
    .update(encodedPayload)
    .digest();
  const encodedSig = base64UrlEncode(signature);

  return {
    token: `${encodedPayload}.${encodedSig}`,
    userId: validUserId,
    displayName: cleanName,
    expiresAt: payload.exp,
  };
}

export function verifySessionToken(token: string): SessionPayload | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;

  const [encodedPayload, encodedSig] = parts;
  if (!encodedPayload || !encodedSig) return null;

  const expectedSig = crypto
    .createHmac('sha256', config.sessionSecret)
    .update(encodedPayload)
    .digest();
  const expectedEncoded = base64UrlEncode(expectedSig);

  const actualBuf = Buffer.from(encodedSig, 'utf8');
  const expectedBuf = Buffer.from(expectedEncoded, 'utf8');
  if (actualBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(actualBuf, expectedBuf)) return null;

  try {
    const parsed = JSON.parse(base64UrlDecode(encodedPayload)) as SessionPayload;
    if (
      !parsed ||
      typeof parsed.userId !== 'string' ||
      typeof parsed.displayName !== 'string' ||
      typeof parsed.exp !== 'number'
    ) {
      return null;
    }
    if (Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function hashRoomPasscode(passcode: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(passcode, salt, 32).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyRoomPasscode(passcode: string, storedHash: string): boolean {
  const [salt, expectedHex] = storedHash.split(':');
  if (!salt || !expectedHex) return false;
  const derived = crypto.scryptSync(passcode, salt, 32);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}
