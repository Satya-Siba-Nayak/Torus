'use client';

import { useEffect, useState } from 'react';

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
 * Hydration-safe time-of-day greeting (neutral before mount, local time after mount).
 */
export function useTimeGreeting(userName?: string): string {
  const [phase, setPhase] = useState<string>('Welcome');

  useEffect(() => {
    const h = new Date().getHours();
    if (h < 12) setPhase('Good morning');
    else if (h < 17) setPhase('Good afternoon');
    else setPhase('Good evening');
  }, []);

  const clean = (userName || '').trim();
  return clean ? `${phase}, ${clean}` : phase;
}
