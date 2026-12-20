import { useEffect, useRef } from 'react';

export interface CallShortcutHandlers {
  onToggleAudio?: () => void;
  onToggleVideo?: () => void;
  onToggleScreenShare?: () => void;
  onToggleHand?: () => void;
  onToggleChat?: () => void;
  onToggleParticipants?: () => void;
  onToggleLayout?: () => void;
  onToggleTheme?: () => void;
  onToggleWhiteboard?: () => void;
  onToggleTranscript?: () => void;
  onToggleNotes?: () => void;
  onToggleRecord?: () => void;
  onToggleFullscreen?: () => void;
  onToggleHelp?: () => void;
}

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (target.isContentEditable) return true;
  return Boolean(target.closest('[contenteditable="true"]'));
}

export function useCallKeyboardShortcuts(
  enabled: boolean,
  handlers: CallShortcutHandlers
): void {
  const handlersRef = useRef<CallShortcutHandlers>(handlers);
  handlersRef.current = handlers;

  useEffect(() => {
    if (!enabled) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.repeat) return;
      if (isEditableElement(event.target)) return;

      const key = event.key;
      const lower = key.toLowerCase();
      const h = handlersRef.current;

      if (key === '?') {
        if (h.onToggleHelp) {
          event.preventDefault();
          h.onToggleHelp();
        }
        return;
      }

      if (event.shiftKey) return;

      switch (lower) {
        case 'm':
          if (h.onToggleAudio) {
            event.preventDefault();
            h.onToggleAudio();
          }
          break;
        case 'v':
          if (h.onToggleVideo) {
            event.preventDefault();
            h.onToggleVideo();
          }
          break;
        case 's':
          if (h.onToggleScreenShare) {
            event.preventDefault();
            h.onToggleScreenShare();
          }
          break;
        case 'h':
          if (h.onToggleHand) {
            event.preventDefault();
            h.onToggleHand();
          }
          break;
        case 'c':
          if (h.onToggleChat) {
            event.preventDefault();
            h.onToggleChat();
          }
          break;
        case 'p':
          if (h.onToggleParticipants) {
            event.preventDefault();
            h.onToggleParticipants();
          }
          break;
        case 'l':
          if (h.onToggleLayout) {
            event.preventDefault();
            h.onToggleLayout();
          }
          break;
        case 'g':
          if (h.onToggleTheme) {
            event.preventDefault();
            h.onToggleTheme();
          }
          break;
        case 'b':
          if (h.onToggleWhiteboard) {
            event.preventDefault();
            h.onToggleWhiteboard();
          }
          break;
        case 't':
          if (h.onToggleTranscript) {
            event.preventDefault();
            h.onToggleTranscript();
          }
          break;
        case 'n':
          if (h.onToggleNotes) {
            event.preventDefault();
            h.onToggleNotes();
          }
          break;
        case 'r':
          if (h.onToggleRecord) {
            event.preventDefault();
            h.onToggleRecord();
          }
          break;
        case 'f':
          if (h.onToggleFullscreen) {
            event.preventDefault();
            h.onToggleFullscreen();
          }
          break;
        default:
          break;
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [enabled]);
}
