'use client';

import { useEffect, useRef, useState } from 'react';

export type VoiceTriggerMode = 'push_to_talk' | 'toggle' | 'double_tap';

export interface VoiceShortcutBinding {
  code: string;
  altKey: boolean;
  ctrlKey: boolean;
  shiftKey: boolean;
  metaKey: boolean;
  label: string;
}

export interface VoicePreferences {
  triggerMode: VoiceTriggerMode;
  shortcut: VoiceShortcutBinding;
  maxDurationSeconds: number; // default 300 (5 minutes)
}

export const VOICE_SHORTCUT_PRESETS: VoiceShortcutBinding[] = [
  { code: 'Space', altKey: true, ctrlKey: false, shiftKey: false, metaKey: false, label: 'Alt + Space' },
  { code: 'Space', altKey: false, ctrlKey: false, shiftKey: false, metaKey: false, label: 'Space' },
  { code: 'KeyM', altKey: false, ctrlKey: true, shiftKey: false, metaKey: false, label: 'Ctrl + M' },
  { code: 'Space', altKey: false, ctrlKey: false, shiftKey: true, metaKey: false, label: 'Shift + Space' },
  { code: 'AltRight', altKey: false, ctrlKey: false, shiftKey: false, metaKey: false, label: 'Right Alt' },
  { code: 'F4', altKey: false, ctrlKey: false, shiftKey: false, metaKey: false, label: 'F4' },
];

export const DEFAULT_VOICE_PREFS: VoicePreferences = {
  triggerMode: 'push_to_talk',
  shortcut: VOICE_SHORTCUT_PRESETS[0],
  maxDurationSeconds: 300,
};

const STORAGE_KEY = 'torus_voice_prefs_v1';
const CHANGE_EVENT = 'torus-voice-prefs-changed';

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
  if (code === 'Backquote') return '`';
  return code;
}

export function buildShortcutFromKeyEvent(e: KeyboardEvent): VoiceShortcutBinding {
  const isPureModifier = [
    'AltLeft',
    'AltRight',
    'ControlLeft',
    'ControlRight',
    'ShiftLeft',
    'ShiftRight',
    'MetaLeft',
    'MetaRight',
  ].includes(e.code);

  const altKey = isPureModifier ? false : e.altKey;
  const ctrlKey = isPureModifier ? false : e.ctrlKey;
  const shiftKey = isPureModifier ? false : e.shiftKey;
  const metaKey = isPureModifier ? false : e.metaKey;

  const parts: string[] = [];
  if (ctrlKey) parts.push('Ctrl');
  if (altKey) parts.push('Alt');
  if (shiftKey) parts.push('Shift');
  if (metaKey) parts.push('Cmd');
  parts.push(formatKeyCodeLabel(e.code));

  return {
    code: e.code,
    altKey,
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
    if (!raw) return DEFAULT_VOICE_PREFS;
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
    };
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

function matchesKeyDown(e: KeyboardEvent, binding: VoiceShortcutBinding): boolean {
  if (e.code !== binding.code) return false;
  const isPureModifier = [
    'AltLeft',
    'AltRight',
    'ControlLeft',
    'ControlRight',
    'ShiftLeft',
    'ShiftRight',
    'MetaLeft',
    'MetaRight',
  ].includes(binding.code);
  if (isPureModifier) return true;
  return (
    e.altKey === binding.altKey &&
    e.ctrlKey === binding.ctrlKey &&
    e.shiftKey === binding.shiftKey &&
    e.metaKey === binding.metaKey
  );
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

  useEffect(() => {
    if (!enabled) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      // Do not hijack keys while user is recording a new shortcut inside Settings
      if (document.body.getAttribute('data-recording-shortcut') === '1') return;
      const { prefs: p, isListening: active, busy: isBusy, onStart: start, onStop: stop } =
        stateRef.current;
      if (isBusy) return;

      const hasModifier = p.shortcut.altKey || p.shortcut.ctrlKey || p.shortcut.metaKey;
      if (!hasModifier && isEditableElement(e.target)) return;
      if (!matchesKeyDown(e, p.shortcut)) return;
      if (e.repeat) {
        if (p.triggerMode === 'push_to_talk') e.preventDefault();
        return;
      }

      e.preventDefault();

      if (p.triggerMode === 'push_to_talk') {
        if (!active) {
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
        if (now - lastTapRef.current <= 380) {
          lastTapRef.current = 0;
          start();
        } else {
          lastTapRef.current = now;
        }
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      const { prefs: p, isListening: active, onStop: stop } = stateRef.current;
      if (p.triggerMode !== 'push_to_talk') return;
      if (!pttHeldRef.current) return;
      if (e.code === p.shortcut.code) {
        pttHeldRef.current = false;
        if (active) stop();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, [enabled]);
}
