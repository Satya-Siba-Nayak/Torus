'use client';

import { useEffect, useState } from 'react';
import { loadMcpUiLang, MCP_UI_LANG_EVENT, type McpUiLang } from '@/lib/mcp-trace-i18n';

const USER_NAME_KEY = 'torus_local_user_name_v1';
const CHANGE_EVENT = 'torus-user-name-changed';

/**
 * Per-device user name stored strictly in localStorage (NOT shared in D1)
 * so each person opening Torus OS on their own laptop/phone gets their own
 * personal greeting and personalized AI assistant replies.
 */
export function loadLocalUserName(): string {
  if (typeof window === 'undefined') return '';
  try {
    return (window.localStorage.getItem(USER_NAME_KEY) || '').trim();
  } catch {
    return '';
  }
}

export function saveLocalUserName(name: string): void {
  if (typeof window === 'undefined') return;
  try {
    const clean = name.trim();
    if (clean) window.localStorage.setItem(USER_NAME_KEY, clean);
    else window.localStorage.removeItem(USER_NAME_KEY);
    window.dispatchEvent(new Event(CHANGE_EVENT));
  } catch {
    // ignore storage errors
  }
}

export function useLocalUserName(): [string, (next: string) => void] {
  const [name, setName] = useState('');

  useEffect(() => {
    const sync = () => setName(loadLocalUserName());
    sync();
    window.addEventListener(CHANGE_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(CHANGE_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  const update = (next: string) => {
    setName(next);
    saveLocalUserName(next);
  };

  return [name, update];
}

/**
 * Hydration-safe time-of-day greeting (neutral before mount, local time + UI language after mount).
 */
export function useTimeGreeting(userName?: string): string {
  const [slot, setSlot] = useState<'welcome' | 'morning' | 'afternoon' | 'evening'>('welcome');
  const [lang, setLang] = useState<McpUiLang>('en');

  useEffect(() => {
    const h = new Date().getHours();
    if (h < 12) setSlot('morning');
    else if (h < 17) setSlot('afternoon');
    else setSlot('evening');

    const syncLang = () => setLang(loadMcpUiLang());
    syncLang();
    window.addEventListener(MCP_UI_LANG_EVENT, syncLang);
    window.addEventListener('storage', syncLang);
    return () => {
      window.removeEventListener(MCP_UI_LANG_EVENT, syncLang);
      window.removeEventListener('storage', syncLang);
    };
  }, []);

  const phase =
    lang === 'hi'
      ? slot === 'morning'
        ? 'शुभ प्रभात'
        : slot === 'afternoon'
          ? 'नमस्कार'
          : slot === 'evening'
            ? 'शुभ संध्या'
            : 'स्वागत है'
      : lang === 'mr'
        ? slot === 'morning'
          ? 'सुप्रभात'
          : slot === 'afternoon'
            ? 'नमस्कार'
            : slot === 'evening'
              ? 'शुभ संध्याकाळ'
              : 'स्वागत आहे'
        : slot === 'morning'
          ? 'Good morning'
          : slot === 'afternoon'
            ? 'Good afternoon'
            : slot === 'evening'
              ? 'Good evening'
              : 'Welcome';

  const clean = (userName || '').trim();
  return clean ? `${phase}, ${clean}` : phase;
}
