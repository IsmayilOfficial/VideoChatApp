import { CallHistoryEntry, SavedMeetingRecord, UserPreferences } from '../types/nexora';

const PREFS_KEY = 'nexora.preferences.v1';
const HISTORY_KEY = 'nexora.history.v1';
const MEETING_RECORDS_KEY = 'nexora.meeting_records.v1';
const MAX_HISTORY_ITEMS = 40;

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
