import {
  DEFAULT_PARTICIPANT_STATUS,
  DEFAULT_USER_AVATAR,
  MAX_AVATAR_DATA_URL_LENGTH,
  normalizeParticipantStatus,
  normalizeUserAvatarConfig,
} from '../constants/avatars';
import {
  DEFAULT_BACKGROUND_CONFIG,
  MAX_PERSISTED_BG_DATA_URL_LENGTH,
  normalizeVirtualBackgroundConfig,
} from '../constants/backgrounds';
import { normalizeCaptionTranslationLang } from '../constants/captionLanguages';
import {
  DEFAULT_ROOM_THEME,
  MAX_PERSISTED_DATA_URL_LENGTH,
  normalizeRoomThemeConfig,
} from '../constants/roomThemes';
import {
  CallHistoryEntry,
  ContactEntry,
  NexoraWorkspaceBackup,
  SavedMeetingRecord,
  SavedWhiteboardSnapshot,
  ScheduledMeeting,
  UserPreferences,
  WhiteboardElement,
} from '../types/nexora';

const PREFS_KEY = 'nexora.preferences.v1';
const HISTORY_KEY = 'nexora.history.v1';
const MEETING_RECORDS_KEY = 'nexora.meeting_records.v1';
const CONTACTS_KEY = 'nexora.contacts.v1';
const SCHEDULED_KEY = 'nexora.scheduled.v1';
const WHITEBOARDS_KEY = 'nexora.whiteboards.v1';
const MAX_HISTORY_ITEMS = 40;
const MAX_CONTACTS = 100;
const MAX_SCHEDULED_MEETINGS = 40;
const MAX_SAVED_WHITEBOARDS = 20;

const defaultPreferences: UserPreferences = {
  displayName: 'Alex Rivera',
  noiseSuppression: true,
  noiseSuppressionMode: 'balanced',
  echoCancellation: true,
  soundCuesEnabled: true,
  roomTheme: DEFAULT_ROOM_THEME,
  avatar: DEFAULT_USER_AVATAR,
  statusBadge: DEFAULT_PARTICIPANT_STATUS,
  virtualBackground: DEFAULT_BACKGROUND_CONFIG,
  preferredCaptionTranslationLang: 'off',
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
      roomTheme: normalizeRoomThemeConfig(parsed.roomTheme),
      avatar: normalizeUserAvatarConfig(parsed.avatar),
      statusBadge: normalizeParticipantStatus(parsed.statusBadge),
      virtualBackground: normalizeVirtualBackgroundConfig(parsed.virtualBackground),
      preferredCaptionTranslationLang: normalizeCaptionTranslationLang(
        parsed.preferredCaptionTranslationLang
      ),
    };
  } catch {
    return { ...defaultPreferences };
  }
}

export function savePreferences(prefs: UserPreferences): void {
  try {
    const normalizedTheme = normalizeRoomThemeConfig(prefs.roomTheme);
    const persistableTheme =
      normalizedTheme.customWallpaperUrl &&
      (normalizedTheme.customWallpaperUrl.startsWith('blob:') ||
        normalizedTheme.customWallpaperUrl.length > MAX_PERSISTED_DATA_URL_LENGTH)
        ? {
            ...normalizedTheme,
            wallpaperId:
              normalizedTheme.wallpaperId === 'custom' ? 'none' : normalizedTheme.wallpaperId,
            customWallpaperUrl: null,
            customWallpaperName: null,
          }
        : normalizedTheme;

    const normalizedAvatar = normalizeUserAvatarConfig(prefs.avatar);
    const persistableAvatar =
      normalizedAvatar.customImageUrl &&
      normalizedAvatar.customImageUrl.length > MAX_AVATAR_DATA_URL_LENGTH
        ? {
            ...normalizedAvatar,
            style: normalizedAvatar.style === 'custom' ? 'initials' : normalizedAvatar.style,
            customImageUrl: null,
          }
        : normalizedAvatar;

    const normalizedBackground = normalizeVirtualBackgroundConfig(prefs.virtualBackground);
    const persistableBackground =
      normalizedBackground.imageUrl &&
      (normalizedBackground.imageUrl.startsWith('blob:') ||
        normalizedBackground.imageUrl.length > MAX_PERSISTED_BG_DATA_URL_LENGTH)
        ? normalizeVirtualBackgroundConfig({
            ...normalizedBackground,
            imageUrl: null,
          })
        : normalizedBackground;

    localStorage.setItem(
      PREFS_KEY,
      JSON.stringify({
        ...prefs,
        roomTheme: persistableTheme,
        avatar: persistableAvatar,
        statusBadge: normalizeParticipantStatus(prefs.statusBadge),
        virtualBackground: persistableBackground,
        preferredCaptionTranslationLang: normalizeCaptionTranslationLang(
          prefs.preferredCaptionTranslationLang
        ),
      })
    );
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

export function deleteMeetingRecord(historyId: string): Record<string, SavedMeetingRecord> {
  const existing = loadSavedMeetingRecords();
  if (!(historyId in existing)) return existing;
  const updated = { ...existing };
  delete updated[historyId];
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

export function loadSavedWhiteboards(): SavedWhiteboardSnapshot[] {
  try {
    const raw = localStorage.getItem(WHITEBOARDS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SavedWhiteboardSnapshot[]) : [];
  } catch {
    return [];
  }
}

function persistSavedWhiteboards(boards: SavedWhiteboardSnapshot[]): SavedWhiteboardSnapshot[] {
  const sorted = [...boards]
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, MAX_SAVED_WHITEBOARDS);
  try {
    localStorage.setItem(WHITEBOARDS_KEY, JSON.stringify(sorted));
  } catch {
    // Ignore storage quota errors
  }
  return sorted;
}

export function saveWhiteboardSnapshot(input: {
  id?: string;
  roomId: string;
  title: string;
  elements: WhiteboardElement[];
}): SavedWhiteboardSnapshot[] {
  const existing = loadSavedWhiteboards();
  const prev = input.id ? existing.find((item) => item.id === input.id) : undefined;
  const now = Date.now();
  const entry: SavedWhiteboardSnapshot = {
    id: prev?.id || input.id || `wb-${now}-${Math.random().toString(36).slice(2, 6)}`,
    roomId: input.roomId.trim().toLowerCase(),
    title: input.title.trim().slice(0, 80) || 'Room Whiteboard',
    createdAt: prev?.createdAt || now,
    updatedAt: now,
    elements: input.elements.slice(0, 250),
  };
  return persistSavedWhiteboards([
    entry,
    ...existing.filter((item) => item.id !== entry.id),
  ]);
}

export function deleteSavedWhiteboard(id: string): SavedWhiteboardSnapshot[] {
  const existing = loadSavedWhiteboards();
  return persistSavedWhiteboards(existing.filter((item) => item.id !== id));
}

export function buildWorkspaceBackup(): NexoraWorkspaceBackup {
  return {
    app: 'NEXORA',
    version: 1,
    exportedAt: Date.now(),
    data: {
      preferences: loadPreferences(),
      contacts: loadContacts(),
      scheduledMeetings: loadScheduledMeetings(),
      history: loadCallHistory(),
      savedRecords: loadSavedMeetingRecords(),
      whiteboards: loadSavedWhiteboards(),
    },
  };
}

export type BackupImportResult =
  | {
      ok: true;
      summary: {
        contacts: number;
        scheduledMeetings: number;
        history: number;
        records: number;
        whiteboards: number;
      };
    }
  | { ok: false; error: string };

export function importWorkspaceBackup(raw: unknown): BackupImportResult {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, error: 'Backup file must contain a JSON object.' };
  }

  const candidate = raw as Partial<NexoraWorkspaceBackup>;
  if (candidate.app !== 'NEXORA' || candidate.version !== 1 || !candidate.data) {
    return { ok: false, error: 'Unsupported or unrecognized NEXORA backup format.' };
  }

  const { data } = candidate;
  if (typeof data !== 'object' || Array.isArray(data)) {
    return { ok: false, error: 'Invalid backup data section.' };
  }

  let contactsCount = 0;
  let scheduledCount = 0;
  let historyCount = 0;
  let recordsCount = 0;
  let whiteboardsCount = 0;

  if (data.preferences && typeof data.preferences === 'object') {
    const current = loadPreferences();
    const incomingPrefs = data.preferences;
    const validNoiseMode =
      incomingPrefs.noiseSuppressionMode === 'off' ||
      incomingPrefs.noiseSuppressionMode === 'light' ||
      incomingPrefs.noiseSuppressionMode === 'balanced' ||
      incomingPrefs.noiseSuppressionMode === 'aggressive'
        ? incomingPrefs.noiseSuppressionMode
        : current.noiseSuppressionMode;

    savePreferences({
      ...current,
      displayName:
        typeof incomingPrefs.displayName === 'string' && incomingPrefs.displayName.trim()
          ? incomingPrefs.displayName.trim().slice(0, 48)
          : current.displayName,
      noiseSuppression:
        typeof incomingPrefs.noiseSuppression === 'boolean'
          ? incomingPrefs.noiseSuppression
          : current.noiseSuppression,
      noiseSuppressionMode: validNoiseMode,
      echoCancellation:
        typeof incomingPrefs.echoCancellation === 'boolean'
          ? incomingPrefs.echoCancellation
          : current.echoCancellation,
      soundCuesEnabled:
        typeof incomingPrefs.soundCuesEnabled === 'boolean'
          ? incomingPrefs.soundCuesEnabled
          : current.soundCuesEnabled,
      roomTheme: incomingPrefs.roomTheme
        ? normalizeRoomThemeConfig(incomingPrefs.roomTheme)
        : current.roomTheme,
      avatar: incomingPrefs.avatar
        ? normalizeUserAvatarConfig(incomingPrefs.avatar)
        : current.avatar,
      statusBadge: incomingPrefs.statusBadge
        ? normalizeParticipantStatus(incomingPrefs.statusBadge)
        : current.statusBadge,
      virtualBackground: incomingPrefs.virtualBackground
        ? normalizeVirtualBackgroundConfig(incomingPrefs.virtualBackground)
        : current.virtualBackground,
      preferredCaptionTranslationLang: incomingPrefs.preferredCaptionTranslationLang
        ? normalizeCaptionTranslationLang(incomingPrefs.preferredCaptionTranslationLang)
        : current.preferredCaptionTranslationLang,
      onboardingDismissed:
        typeof incomingPrefs.onboardingDismissed === 'boolean'
          ? incomingPrefs.onboardingDismissed
          : current.onboardingDismissed,
    });
  }

  if (Array.isArray(data.contacts)) {
    const existing = loadContacts();
    const merged = new Map<string, ContactEntry>();
    for (const c of existing) merged.set(c.userId, c);
    for (const item of data.contacts) {
      if (
        item &&
        typeof item === 'object' &&
        typeof item.userId === 'string' &&
        /^NX-[A-Z0-9]{4}-[A-Z0-9]{4}$/i.test(item.userId.trim()) &&
        typeof item.name === 'string' &&
        item.name.trim()
      ) {
        const normalizedId = item.userId.trim().toUpperCase();
        merged.set(normalizedId, {
          userId: normalizedId,
          name: item.name.trim().slice(0, 48),
          note: typeof item.note === 'string' ? item.note.trim().slice(0, 60) || undefined : undefined,
          favorite: Boolean(item.favorite),
          createdAt: typeof item.createdAt === 'number' ? item.createdAt : Date.now(),
          updatedAt: typeof item.updatedAt === 'number' ? item.updatedAt : Date.now(),
        });
        contactsCount += 1;
      }
    }
    persistContacts(Array.from(merged.values()));
  }

  if (Array.isArray(data.scheduledMeetings)) {
    const existing = loadScheduledMeetings();
    const merged = new Map<string, ScheduledMeeting>();
    for (const m of existing) merged.set(m.id, m);
    for (const item of data.scheduledMeetings) {
      if (
        item &&
        typeof item === 'object' &&
        typeof item.id === 'string' &&
        typeof item.roomCode === 'string' &&
        /^[a-z0-9-]{4,32}$/i.test(item.roomCode.trim()) &&
        typeof item.title === 'string' &&
        typeof item.scheduledFor === 'number' &&
        Number.isFinite(item.scheduledFor)
      ) {
        merged.set(item.id, {
          id: item.id.slice(0, 64),
          roomCode: item.roomCode.trim().toLowerCase(),
          title: item.title.trim().slice(0, 80) || 'Scheduled Meeting',
          scheduledFor: item.scheduledFor,
          waitingRoomEnabled: Boolean(item.waitingRoomEnabled),
          passcode:
            typeof item.passcode === 'string' && item.passcode.trim()
              ? item.passcode.trim().slice(0, 32)
              : undefined,
          createdAt: typeof item.createdAt === 'number' ? item.createdAt : Date.now(),
        });
        scheduledCount += 1;
      }
    }
    persistScheduledMeetings(Array.from(merged.values()));
  }

  if (Array.isArray(data.history)) {
    const existing = loadCallHistory();
    const merged = new Map<string, CallHistoryEntry>();
    for (const h of existing) merged.set(h.id, h);
    for (const item of data.history) {
      if (
        item &&
        typeof item === 'object' &&
        typeof item.id === 'string' &&
        (item.kind === 'direct' || item.kind === 'room') &&
        typeof item.targetId === 'string' &&
        typeof item.title === 'string' &&
        typeof item.startedAt === 'number'
      ) {
        merged.set(item.id, {
          id: item.id,
          kind: item.kind,
          targetId: item.targetId,
          title: item.title.slice(0, 120),
          direction: item.direction || 'outgoing',
          status: item.status || 'completed',
          startedAt: item.startedAt,
          durationSec: typeof item.durationSec === 'number' ? Math.max(0, item.durationSec) : 0,
        });
        historyCount += 1;
      }
    }
    const sorted = Array.from(merged.values())
      .sort((a, b) => b.startedAt - a.startedAt)
      .slice(0, MAX_HISTORY_ITEMS);
    try {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(sorted));
    } catch {
      // Ignore quota errors
    }
  }

  if (data.savedRecords && typeof data.savedRecords === 'object' && !Array.isArray(data.savedRecords)) {
    const existing = loadSavedMeetingRecords();
    const merged: Record<string, SavedMeetingRecord> = { ...existing };
    for (const [key, rec] of Object.entries(data.savedRecords)) {
      if (
        rec &&
        typeof rec === 'object' &&
        typeof rec.historyId === 'string' &&
        typeof rec.title === 'string' &&
        Array.isArray(rec.transcriptEntries)
      ) {
        merged[key] = rec as SavedMeetingRecord;
        recordsCount += 1;
      }
    }
    persistSavedMeetingRecords(merged);
  }

  if (Array.isArray(data.whiteboards)) {
    const existing = loadSavedWhiteboards();
    const merged = new Map<string, SavedWhiteboardSnapshot>();
    for (const b of existing) merged.set(b.id, b);
    for (const item of data.whiteboards) {
      if (
        item &&
        typeof item === 'object' &&
        typeof item.id === 'string' &&
        typeof item.roomId === 'string' &&
        typeof item.title === 'string' &&
        Array.isArray(item.elements)
      ) {
        merged.set(item.id, {
          id: item.id.slice(0, 64),
          roomId: item.roomId.trim().toLowerCase().slice(0, 32),
          title: item.title.trim().slice(0, 80) || 'Saved Whiteboard',
          createdAt: typeof item.createdAt === 'number' ? item.createdAt : Date.now(),
          updatedAt: typeof item.updatedAt === 'number' ? item.updatedAt : Date.now(),
          elements: item.elements.slice(0, 250) as WhiteboardElement[],
        });
        whiteboardsCount += 1;
      }
    }
    persistSavedWhiteboards(Array.from(merged.values()));
  }

  return {
    ok: true,
    summary: {
      contacts: contactsCount,
      scheduledMeetings: scheduledCount,
      history: historyCount,
      records: recordsCount,
      whiteboards: whiteboardsCount,
    },
  };
}


