'use client';

import { useEffect, useRef, useState } from 'react';

export type VoiceTriggerMode = 'push_to_talk' | 'toggle' | 'double_tap';

export interface VoiceShortcutBinding {
  code: string;
  altKey: boolean;
  requireAltRight?: boolean;
  ctrlKey: boolean;
  shiftKey: boolean;
  metaKey: boolean;
  label: string;
}

export interface VoicePreferences {
  triggerMode: VoiceTriggerMode;
  shortcut: VoiceShortcutBinding;
  maxDurationSeconds: number; // default 300 (5 minutes)
  speechLang: string; // BCP-47 tag for browser SpeechRecognition (default 'hi-IN')
}

export const VOICE_LANGUAGE_OPTIONS: { code: string; label: string }[] = [
  { code: 'hi-IN', label: 'Hindi / Hinglish (hi-IN)' },
  { code: 'en-IN', label: 'English — India (en-IN)' },
  { code: 'en-US', label: 'English — US (en-US)' },
  { code: 'mr-IN', label: 'Marathi (mr-IN)' },
  { code: 'gu-IN', label: 'Gujarati (gu-IN)' },
  { code: 'ta-IN', label: 'Tamil (ta-IN)' },
  { code: 'te-IN', label: 'Telugu (te-IN)' },
  { code: 'bn-IN', label: 'Bengali (bn-IN)' },
  { code: 'kn-IN', label: 'Kannada (kn-IN)' },
];

export const VOICE_SHORTCUT_PRESETS: VoiceShortcutBinding[] = [
  {
    code: 'Space',
    altKey: false,
    requireAltRight: true,
    ctrlKey: false,
    shiftKey: false,
    metaKey: false,
    label: 'Right Alt + Space',
  },
  {
    code: 'AltRight',
    altKey: false,
    requireAltRight: false,
    ctrlKey: false,
    shiftKey: false,
    metaKey: false,
    label: 'Right Alt',
  },
  {
    code: 'KeyM',
    altKey: false,
    ctrlKey: true,
    shiftKey: false,
    metaKey: false,
    label: 'Ctrl + M',
  },
  {
    code: 'Space',
    altKey: false,
    ctrlKey: false,
    shiftKey: true,
    metaKey: false,
    label: 'Shift + Space',
  },
  {
    code: 'F4',
    altKey: false,
    ctrlKey: false,
    shiftKey: false,
    metaKey: false,
    label: 'F4',
  },
  {
    code: 'Space',
    altKey: false,
    ctrlKey: false,
    shiftKey: false,
    metaKey: false,
    label: 'Space',
  },
];

export const DEFAULT_VOICE_PREFS: VoicePreferences = {
  triggerMode: 'push_to_talk',
  shortcut: VOICE_SHORTCUT_PRESETS[0], // Right Alt + Space
  maxDurationSeconds: 300,
  speechLang: 'hi-IN',
};

const STORAGE_KEY = 'torus_voice_prefs_v2';
const LEGACY_STORAGE_KEY = 'torus_voice_prefs_v1';
const CHANGE_EVENT = 'torus-voice-prefs-changed';

export const MODIFIER_CODES = new Set([
  'AltLeft',
  'AltRight',
  'ControlLeft',
  'ControlRight',
  'ShiftLeft',
  'ShiftRight',
  'MetaLeft',
  'MetaRight',
]);

export function isModifierCode(code: string): boolean {
  return MODIFIER_CODES.has(code);
}

export function formatKeyCodeLabel(code: string): string {
  if (code === 'Space') return 'Space';
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  if (code === 'AltRight') return 'Right Alt';
  if (code === 'AltLeft') return 'Left Alt';
  if (code === 'ControlRight') return 'Right Ctrl';
  if (code === 'ControlLeft') return 'Left Ctrl';
  if (code === 'ShiftRight') return 'Right Shift';
  if (code === 'ShiftLeft') return 'Left Shift';
  if (code === 'MetaLeft' || code === 'MetaRight') return 'Cmd';
  if (code === 'Backquote') return '`';
  return code;
}

export function buildShortcutFromKeyEvent(
  e: KeyboardEvent,
  heldCodes?: Set<string>
): VoiceShortcutBinding {
  const pureModifier = isModifierCode(e.code);
  const altRightHeld =
    !pureModifier &&
    (Boolean(heldCodes?.has('AltRight')) ||
      e.getModifierState?.('AltGraph') === true);
  const altLeftHeld =
    !pureModifier &&
    !altRightHeld &&
    (Boolean(heldCodes?.has('AltLeft')) || e.altKey);

  const ctrlKey = pureModifier
    ? false
    : e.ctrlKey || Boolean(heldCodes?.has('ControlLeft')) || Boolean(heldCodes?.has('ControlRight'));
  const shiftKey = pureModifier
    ? false
    : e.shiftKey || Boolean(heldCodes?.has('ShiftLeft')) || Boolean(heldCodes?.has('ShiftRight'));
  const metaKey = pureModifier
    ? false
    : e.metaKey || Boolean(heldCodes?.has('MetaLeft')) || Boolean(heldCodes?.has('MetaRight'));

  const parts: string[] = [];
  if (ctrlKey) parts.push('Ctrl');
  if (altRightHeld) parts.push('Right Alt');
  else if (altLeftHeld) parts.push('Alt');
  if (shiftKey) parts.push('Shift');
  if (metaKey) parts.push('Cmd');
  parts.push(formatKeyCodeLabel(e.code));

  return {
    code: e.code,
    altKey: altLeftHeld,
    requireAltRight: altRightHeld,
    ctrlKey,
    shiftKey,
    metaKey,
    label: parts.join(' + '),
  };
}

export function loadVoicePrefs(): VoicePreferences {
  if (typeof window === 'undefined') return DEFAULT_VOICE_PREFS;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<VoicePreferences>;
      return {
        triggerMode:
          parsed.triggerMode === 'push_to_talk' ||
          parsed.triggerMode === 'toggle' ||
          parsed.triggerMode === 'double_tap'
            ? parsed.triggerMode
            : DEFAULT_VOICE_PREFS.triggerMode,
        shortcut:
          parsed.shortcut && typeof parsed.shortcut.code === 'string'
            ? parsed.shortcut
            : DEFAULT_VOICE_PREFS.shortcut,
        maxDurationSeconds:
          typeof parsed.maxDurationSeconds === 'number' && parsed.maxDurationSeconds >= 15
            ? parsed.maxDurationSeconds
            : 300,
        speechLang:
          typeof parsed.speechLang === 'string' && parsed.speechLang.trim()
            ? parsed.speechLang.trim()
            : DEFAULT_VOICE_PREFS.speechLang,
      };
    }

    // Migrate v1 preferences cleanly: upgrade old default Alt+Space to Right Alt + Space
    const legacyRaw = window.localStorage.getItem(LEGACY_STORAGE_KEY);
    if (legacyRaw) {
      const legacy = JSON.parse(legacyRaw) as Partial<VoicePreferences>;
      const wasOldDefault =
        legacy.shortcut?.code === 'Space' &&
        legacy.shortcut?.altKey === true &&
        !legacy.shortcut?.ctrlKey &&
        !legacy.shortcut?.shiftKey &&
        !legacy.shortcut?.metaKey;
      const migrated: VoicePreferences = {
        triggerMode:
          legacy.triggerMode === 'push_to_talk' ||
          legacy.triggerMode === 'toggle' ||
          legacy.triggerMode === 'double_tap'
            ? legacy.triggerMode
            : DEFAULT_VOICE_PREFS.triggerMode,
        shortcut:
          legacy.shortcut && typeof legacy.shortcut.code === 'string' && !wasOldDefault
            ? legacy.shortcut
            : DEFAULT_VOICE_PREFS.shortcut,
        maxDurationSeconds:
          typeof legacy.maxDurationSeconds === 'number' && legacy.maxDurationSeconds >= 15
            ? legacy.maxDurationSeconds
            : 300,
        speechLang:
          typeof legacy.speechLang === 'string' && legacy.speechLang.trim()
            ? legacy.speechLang.trim()
            : DEFAULT_VOICE_PREFS.speechLang,
      };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(migrated));
      return migrated;
    }

    return DEFAULT_VOICE_PREFS;
  } catch {
    return DEFAULT_VOICE_PREFS;
  }
}

export function saveVoicePrefs(next: VoicePreferences): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    window.dispatchEvent(new Event(CHANGE_EVENT));
  } catch {
    // ignore quota errors
  }
}

export function useVoicePrefs(): [VoicePreferences, (next: VoicePreferences) => void] {
  const [prefs, setPrefs] = useState<VoicePreferences>(DEFAULT_VOICE_PREFS);

  useEffect(() => {
    const sync = () => setPrefs(loadVoicePrefs());
    sync();
    window.addEventListener(CHANGE_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(CHANGE_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  const update = (next: VoicePreferences) => {
    setPrefs(next);
    saveVoicePrefs(next);
  };

  return [prefs, update];
}

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return (
    tag === 'INPUT' ||
    tag === 'TEXTAREA' ||
    tag === 'SELECT' ||
    target.isContentEditable
  );
}

function matchesKeyDown(
  e: KeyboardEvent,
  binding: VoiceShortcutBinding,
  pressedCodes: Set<string>
): boolean {
  if (e.code !== binding.code) return false;

  if (isModifierCode(binding.code)) {
    return true;
  }

  const altRightActive =
    pressedCodes.has('AltRight') ||
    e.getModifierState?.('AltGraph') === true;

  if (binding.requireAltRight) {
    if (!altRightActive) return false;
    return (
      e.ctrlKey === binding.ctrlKey &&
      e.shiftKey === binding.shiftKey &&
      e.metaKey === binding.metaKey
    );
  }

  const anyAltActive = e.altKey || pressedCodes.has('AltLeft') || altRightActive;
  return (
    anyAltActive === binding.altKey &&
    e.ctrlKey === binding.ctrlKey &&
    e.shiftKey === binding.shiftKey &&
    e.metaKey === binding.metaKey
  );
}

function isReleaseKeyForBinding(code: string, binding: VoiceShortcutBinding): boolean {
  if (code === binding.code) return true;
  if (binding.requireAltRight && code === 'AltRight') return true;
  if (binding.altKey && (code === 'AltLeft' || code === 'AltRight')) return true;
  if (binding.ctrlKey && (code === 'ControlLeft' || code === 'ControlRight')) return true;
  if (binding.shiftKey && (code === 'ShiftLeft' || code === 'ShiftRight')) return true;
  if (binding.metaKey && (code === 'MetaLeft' || code === 'MetaRight')) return true;
  return false;
}

/** Same chord the Settings screen shows, plus how that chord starts the mic. */
export function formatVoiceShortcutHint(prefs: VoicePreferences): string {
  const label = prefs.shortcut?.label || DEFAULT_VOICE_PREFS.shortcut.label;
  if (prefs.triggerMode === 'push_to_talk') return `Hold ${label}`;
  if (prefs.triggerMode === 'double_tap') return `2× ${label}`;
  return label;
}

export function formatDurationClock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function useGlobalVoiceShortcut({
  enabled,
  isListening,
  busy,
  onStart,
  onStop,
}: {
  enabled: boolean;
  isListening: boolean;
  busy: boolean;
  onStart: () => void;
  onStop: () => void;
}) {
  const [prefs] = useVoicePrefs();
  const stateRef = useRef({ isListening, busy, onStart, onStop, prefs });
  stateRef.current = { isListening, busy, onStart, onStop, prefs };

  const lastTapRef = useRef<number>(0);
  const pttHeldRef = useRef<boolean>(false);
  const pressedCodesRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (!enabled) {
      pressedCodesRef.current.clear();
      pttHeldRef.current = false;
      return;
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.code) {
        pressedCodesRef.current.add(e.code);
      }

      // Do not hijack keys while user is recording a new shortcut inside Settings
      if (document.body.getAttribute('data-recording-shortcut') === '1') return;

      const { prefs: p, isListening: active, busy: isBusy, onStart: start, onStop: stop } =
        stateRef.current;
      if (isBusy) return;

      const hasModifier =
        Boolean(p.shortcut.requireAltRight) ||
        p.shortcut.altKey ||
        p.shortcut.ctrlKey ||
        p.shortcut.shiftKey ||
        p.shortcut.metaKey ||
        isModifierCode(p.shortcut.code);

      // Avoid hijacking unmodified keys (like Space) while typing in an input
      if (!hasModifier && isEditableElement(e.target)) return;

      if (!matchesKeyDown(e, p.shortcut, pressedCodesRef.current)) return;

      if (e.repeat) {
        e.preventDefault();
        return;
      }

      e.preventDefault();
      e.stopPropagation();

      if (p.triggerMode === 'push_to_talk') {
        if (!active && !pttHeldRef.current) {
          pttHeldRef.current = true;
          start();
        }
        return;
      }

      if (p.triggerMode === 'toggle') {
        if (active) stop();
        else start();
        return;
      }

      if (p.triggerMode === 'double_tap') {
        if (active) {
          stop();
          lastTapRef.current = 0;
          return;
        }
        const now = Date.now();
        if (now - lastTapRef.current <= 420) {
          lastTapRef.current = 0;
          start();
        } else {
          lastTapRef.current = now;
        }
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.code) {
        pressedCodesRef.current.delete(e.code);
      }
      const { prefs: p, onStop: stop } = stateRef.current;
      if (p.triggerMode !== 'push_to_talk') return;
      if (!pttHeldRef.current) return;
      if (isReleaseKeyForBinding(e.code, p.shortcut)) {
        pttHeldRef.current = false;
        stop();
      }
    };

    const handleBlur = () => {
      pressedCodesRef.current.clear();
      if (pttHeldRef.current) {
        pttHeldRef.current = false;
        stateRef.current.onStop();
      }
    };

    const handleVisibility = () => {
      if (document.visibilityState !== 'visible') {
        handleBlur();
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);
    window.addEventListener('keyup', handleKeyUp, true);
    window.addEventListener('blur', handleBlur);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('keydown', handleKeyDown, true);
      window.removeEventListener('keyup', handleKeyUp, true);
      window.removeEventListener('blur', handleBlur);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [enabled]);
}
