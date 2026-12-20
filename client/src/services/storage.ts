import {
  CallHistoryEntry,
  ContactEntry,
  SavedMeetingRecord,
  ScheduledMeeting,
  UserPreferences,
} from '../types/nexora';

const PREFS_KEY = 'nexora.preferences.v1';
const HISTORY_KEY = 'nexora.history.v1';
const MEETING_RECORDS_KEY = 'nexora.meeting_records.v1';
const CONTACTS_KEY = 'nexora.contacts.v1';
const SCHEDULED_KEY = 'nexora.scheduled.v1';
const MAX_HISTORY_ITEMS = 40;
const MAX_CONTACTS = 100;
const MAX_SCHEDULED_MEETINGS = 40;

const defaultPreferences: UserPreferences = {
  displayName: 'Alex Rivera',
  noiseSuppression: true,
  noiseSuppressionMode: 'balanced',
  echoCancellation: true,
  onboardingDismissed: false,
};

export function loadPreferences(): UserPreferences {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return { ...defaultPreferences };
    const parsed = JSON.parse(raw) as Partial<UserPreferences>;
    return {
      ...defaultPreferences,
      ...parsed,
      displayName: parsed.displayName?.trim() || defaultPreferences.displayName,
    };
  } catch {
    return { ...defaultPreferences };
  }
}

export function savePreferences(prefs: UserPreferences): void {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadCallHistory(): CallHistoryEntry[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as CallHistoryEntry[]) : [];
  } catch {
    return [];
  }
}

export function appendCallHistory(entry: CallHistoryEntry): CallHistoryEntry[] {
  const existing = loadCallHistory();
  const updated = [entry, ...existing.filter((item) => item.id !== entry.id)].slice(
    0,
    MAX_HISTORY_ITEMS
  );
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(updated));
  } catch {
    // Ignore storage quota errors
  }
  return updated;
}

export function clearCallHistory(): void {
  try {
    localStorage.removeItem(HISTORY_KEY);
    localStorage.removeItem(MEETING_RECORDS_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function loadSavedMeetingRecords(): Record<string, SavedMeetingRecord> {
  try {
    const raw = localStorage.getItem(MEETING_RECORDS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return parsed as Record<string, SavedMeetingRecord>;
  } catch {
    return {};
  }
}

function persistSavedMeetingRecords(records: Record<string, SavedMeetingRecord>): void {
  const entries = Object.values(records)
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, MAX_HISTORY_ITEMS);
  const trimmed: Record<string, SavedMeetingRecord> = {};
  for (const item of entries) {
    trimmed[item.historyId] = item;
  }
  try {
    localStorage.setItem(MEETING_RECORDS_KEY, JSON.stringify(trimmed));
  } catch {
    // Ignore storage quota errors
  }
}

export function saveMeetingRecord(record: SavedMeetingRecord): Record<string, SavedMeetingRecord> {
  const existing = loadSavedMeetingRecords();
  const updated: Record<string, SavedMeetingRecord> = {
    ...existing,
    [record.historyId]: {
      ...record,
      updatedAt: Date.now(),
    },
  };
  persistSavedMeetingRecords(updated);
  return loadSavedMeetingRecords();
}

export function toggleActionItemInRecord(
  historyId: string,
  actionId: string
): Record<string, SavedMeetingRecord> {
  const existing = loadSavedMeetingRecords();
  const target = existing[historyId];
  if (!target || !target.notes) return existing;

  const nextNotes = {
    ...target.notes,
    actionItems: target.notes.actionItems.map((item) =>
      item.id === actionId ? { ...item, completed: !item.completed } : item
    ),
  };

  return saveMeetingRecord({
    ...target,
    notes: nextNotes,
  });
}

export function loadContacts(): ContactEntry[] {
  try {
    const raw = localStorage.getItem(CONTACTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as ContactEntry[]) : [];
  } catch {
    return [];
  }
}

function persistContacts(contacts: ContactEntry[]): ContactEntry[] {
  const sorted = [...contacts]
    .sort((a, b) => {
      if (Boolean(a.favorite) !== Boolean(b.favorite)) {
        return a.favorite ? -1 : 1;
      }
      return a.name.localeCompare(b.name);
    })
    .slice(0, MAX_CONTACTS);
  try {
    localStorage.setItem(CONTACTS_KEY, JSON.stringify(sorted));
  } catch {
    // Ignore storage quota errors
  }
  return sorted;
}

export function saveContact(input: {
  userId: string;
  name: string;
  note?: string;
  favorite?: boolean;
}): ContactEntry[] {
  const normalizedId = input.userId.trim().toUpperCase();
  const trimmedName = input.name.trim() || normalizedId;
  const trimmedNote = input.note?.trim() || undefined;
  const now = Date.now();
  const existing = loadContacts();
  const prev = existing.find((item) => item.userId === normalizedId);

  const nextEntry: ContactEntry = {
    userId: normalizedId,
    name: trimmedName,
    note: trimmedNote,
    favorite: input.favorite ?? prev?.favorite ?? false,
    createdAt: prev?.createdAt ?? now,
    updatedAt: now,
  };

  return persistContacts([
    nextEntry,
    ...existing.filter((item) => item.userId !== normalizedId),
  ]);
}

export function deleteContact(userId: string): ContactEntry[] {
  const normalizedId = userId.trim().toUpperCase();
  const existing = loadContacts();
  return persistContacts(existing.filter((item) => item.userId !== normalizedId));
}

export function toggleContactFavorite(userId: string): ContactEntry[] {
  const normalizedId = userId.trim().toUpperCase();
  const existing = loadContacts();
  return persistContacts(
    existing.map((item) =>
      item.userId === normalizedId
        ? { ...item, favorite: !item.favorite, updatedAt: Date.now() }
        : item
    )
  );
}

const ROOM_ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';

export function generateLocalRoomCode(): string {
  const part = () => {
    let str = '';
    for (let i = 0; i < 3; i += 1) {
      str += ROOM_ALPHABET[Math.floor(Math.random() * ROOM_ALPHABET.length)];
    }
    return str;
  };
  return `${part()}-${part()}-${part()}`;
}

export function loadScheduledMeetings(): ScheduledMeeting[] {
  try {
    const raw = localStorage.getItem(SCHEDULED_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as ScheduledMeeting[]) : [];
  } catch {
    return [];
  }
}

function persistScheduledMeetings(items: ScheduledMeeting[]): ScheduledMeeting[] {
  const sorted = [...items]
    .sort((a, b) => a.scheduledFor - b.scheduledFor)
    .slice(0, MAX_SCHEDULED_MEETINGS);
  try {
    localStorage.setItem(SCHEDULED_KEY, JSON.stringify(sorted));
  } catch {
    // Ignore storage quota errors
  }
  return sorted;
}

export function saveScheduledMeeting(input: {
  id?: string;
  roomCode?: string;
  title: string;
  scheduledFor: number;
  waitingRoomEnabled?: boolean;
  passcode?: string;
}): ScheduledMeeting[] {
  const existing = loadScheduledMeetings();
  const prev = input.id ? existing.find((item) => item.id === input.id) : undefined;
  const now = Date.now();
  const entry: ScheduledMeeting = {
    id: prev?.id || input.id || `sched-${now}-${Math.random().toString(36).slice(2, 6)}`,
    roomCode: prev?.roomCode || input.roomCode || generateLocalRoomCode(),
    title: input.title.trim() || 'Scheduled Meeting',
    scheduledFor: input.scheduledFor,
    waitingRoomEnabled: Boolean(input.waitingRoomEnabled),
    passcode: input.passcode?.trim() || undefined,
    createdAt: prev?.createdAt || now,
  };

  return persistScheduledMeetings([
    entry,
    ...existing.filter((item) => item.id !== entry.id),
  ]);
}

export function deleteScheduledMeeting(id: string): ScheduledMeeting[] {
  const existing = loadScheduledMeetings();
  return persistScheduledMeetings(existing.filter((item) => item.id !== id));
}

