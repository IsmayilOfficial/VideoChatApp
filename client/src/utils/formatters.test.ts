import { describe, expect, it } from 'vitest';
import { extractRoomCode, formatDuration, getInitials } from './formatters';

describe('formatters', () => {
  it('formats call durations accurately', () => {
    expect(formatDuration(0)).toBe('00:00');
    expect(formatDuration(65)).toBe('01:05');
    expect(formatDuration(3661)).toBe('01:01:01');
  });

  it('extracts room codes from full invitation links and raw codes', () => {
    expect(extractRoomCode('abc-def-ghi')).toBe('abc-def-ghi');
    expect(extractRoomCode('https://nexora.app/room/k8m-p2x-9qr')).toBe('k8m-p2x-9qr');
    expect(extractRoomCode('/room/NX-Room-2026')).toBe('nx-room-2026');
    expect(extractRoomCode('invalid space code!')).toBeNull();
  });

  it('computes clean participant initials', () => {
    expect(getInitials('Alex Rivera')).toBe('AR');
    expect(getInitials('Sam')).toBe('SA');
    expect(getInitials('')).toBe('NX');
  });
});
