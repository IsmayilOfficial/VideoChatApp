import { CallHistoryEntry, UserPreferences } from '../types/nexora';

const PREFS_KEY = 'nexora.preferences.v1';
const HISTORY_KEY = 'nexora.history.v1';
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
  } catch {
    // Ignore storage errors
  }
}
