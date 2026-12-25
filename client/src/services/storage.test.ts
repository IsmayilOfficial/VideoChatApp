import { beforeEach, describe, expect, it } from 'vitest';
import {
  buildWorkspaceBackup,
  importWorkspaceBackup,
  loadCallHistory,
  loadContacts,
  loadPreferences,
  loadSavedMeetingRecords,
  loadSavedWhiteboards,
  loadScheduledMeetings,
  saveContact,
  saveMeetingRecord,
  savePreferences,
  saveScheduledMeeting,
  saveWhiteboardSnapshot,
} from './storage';

describe('NEXORA Workspace Backup Export & Import', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('builds a portable JSON backup and merges it cleanly on import', () => {
    savePreferences({
      displayName: 'Jordan Vance',
      noiseSuppression: true,
      noiseSuppressionMode: 'aggressive',
      echoCancellation: true,
      soundCuesEnabled: false,
      preferredCaptionTranslationLang: 'ja',
      roomTheme: {
        accentId: 'custom',
        customStartColor: '#112233',
        customEndColor: '#445566',
        wallpaperId: 'obsidian-mesh',
        customWallpaperUrl: null,
        customWallpaperName: null,
        backdropDimPct: 55,
        backdropBlurPx: 8,
      },
      onboardingDismissed: true,
    });
    saveContact({ userId: 'NX-TEAM-1234', name: 'Samira Chen', note: 'Product Lead', favorite: true });
    saveScheduledMeeting({
      id: 'sched-1',
      roomCode: 'sprint-review-1',
      title: 'Sprint Review',
      scheduledFor: 1900000000000,
      waitingRoomEnabled: true,
    });
    saveMeetingRecord({
      historyId: 'hist-1',
      kind: 'room',
      targetId: 'sprint-review-1',
      title: 'Sprint Review',
      startedAt: 1899999000000,
      updatedAt: 1899999500000,
      durationSec: 600,
      participants: ['Jordan Vance', 'Samira Chen'],
      transcriptEntries: [],
      notes: null,
      speakerStats: [
        {
          userId: 'NX-SELF',
          name: 'Jordan Vance',
          speakingSec: 120,
          sharePct: 60,
          utteranceCount: 8,
          wordCount: 140,
          isSelf: true,
        },
      ],
    });
    saveWhiteboardSnapshot({
      id: 'wb-1',
      roomId: 'sprint-review-1',
      title: 'Sprint Diagram',
      elements: [
        {
          id: 'rect_1',
          kind: 'rect',
          x: 40,
          y: 50,
          width: 180,
          height: 110,
          color: '#38BDF8',
          strokeWidth: 4,
          authorId: 'NX-TEAM-1234',
          authorName: 'Jordan Vance',
          createdAt: 1899999100000,
          updatedAt: 1899999100000,
        },
      ],
    });

    const snapshot = buildWorkspaceBackup();
    expect(snapshot.app).toBe('NEXORA');
    expect(snapshot.version).toBe(1);
    expect(snapshot.data.contacts).toHaveLength(1);
    expect(snapshot.data.scheduledMeetings).toHaveLength(1);
    expect(snapshot.data.whiteboards).toHaveLength(1);

    localStorage.clear();
    const res = importWorkspaceBackup(snapshot);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.summary.contacts).toBe(1);
      expect(res.summary.scheduledMeetings).toBe(1);
      expect(res.summary.records).toBe(1);
      expect(res.summary.whiteboards).toBe(1);
    }

    expect(loadPreferences().displayName).toBe('Jordan Vance');
    expect(loadPreferences().soundCuesEnabled).toBe(false);
    expect(loadPreferences().preferredCaptionTranslationLang).toBe('ja');
    expect(loadPreferences().roomTheme?.accentId).toBe('custom');
    expect(loadPreferences().roomTheme?.customStartColor).toBe('#112233');
    expect(loadPreferences().roomTheme?.wallpaperId).toBe('obsidian-mesh');
    expect(loadPreferences().roomTheme?.backdropDimPct).toBe(55);
    expect(loadContacts()[0]?.name).toBe('Samira Chen');
    expect(loadScheduledMeetings()[0]?.roomCode).toBe('sprint-review-1');
    expect(loadSavedMeetingRecords()['hist-1']?.title).toBe('Sprint Review');
    expect(loadSavedMeetingRecords()['hist-1']?.speakerStats?.[0]?.sharePct).toBe(60);
    expect(loadSavedWhiteboards()[0]?.title).toBe('Sprint Diagram');
    expect(loadCallHistory()).toEqual([]);
  });

  it('rejects malformed or unsupported backup payloads', () => {
    expect(importWorkspaceBackup(null).ok).toBe(false);
    expect(importWorkspaceBackup({ app: 'OTHER', version: 1, data: {} }).ok).toBe(false);
  });
});
