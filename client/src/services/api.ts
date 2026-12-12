import { IceConfiguration, RoomSummary, SessionInfo } from '../types/nexora';

async function parseJson<T>(res: Response): Promise<T> {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `Request failed (${res.status})`);
  }
  return data as T;
}

export async function createSession(
  displayName: string,
  userId?: string
): Promise<SessionInfo> {
  const res = await fetch('/api/auth/session', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ displayName, userId }),
  });
  return parseJson<SessionInfo>(res);
}

export async function fetchIceConfig(token: string): Promise<IceConfiguration> {
  const res = await fetch('/api/ice-config', {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });
  return parseJson<IceConfiguration>(res);
}

export async function createMeetingRoom(
  token: string,
  options: { title?: string; waitingRoomEnabled?: boolean; passcode?: string }
): Promise<RoomSummary> {
  const res = await fetch('/api/rooms', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(options),
  });
  return parseJson<RoomSummary>(res);
}

export async function getRoomSummary(roomId: string): Promise<RoomSummary> {
  const res = await fetch(`/api/rooms/${encodeURIComponent(roomId)}`);
  return parseJson<RoomSummary>(res);
}

export async function verifyRoomPasscode(
  roomId: string,
  passcode?: string
): Promise<{ ok: boolean }> {
  const res = await fetch(`/api/rooms/${encodeURIComponent(roomId)}/verify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ passcode }),
  });
  return parseJson<{ ok: boolean }>(res);
}
