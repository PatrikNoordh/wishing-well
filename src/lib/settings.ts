// What the phone remembers between starts: the chosen language and theme, and whether the hint
// about sharing has been answered. Nothing about a person. Kept with expo-sqlite, and fine to be part of Android's backup.
import Storage from 'expo-sqlite/kv-store';
import { useSyncExternalStore } from 'react';
import { Appearance } from 'react-native';
import { z } from 'zod';

import { LOCALES } from '@/lib/i18n/locale';

// 'phone' follows the phone's own setting. A missing or unknown value reads as that.
const schemas = {
  language: z.enum(['phone', ...LOCALES]).catch('phone'),
  theme: z.enum(['phone', 'light', 'dark']).catch('phone'),
  sharingHint: z.enum(['new', 'seen']).catch('new'),
};

export type Settings = {
  language: z.infer<typeof schemas.language>;
  theme: z.infer<typeof schemas.theme>;
  sharingHint: z.infer<typeof schemas.sharingHint>;
};

function read(key: keyof Settings): string | null {
  try {
    return Storage.getItemSync(key);
  } catch {
    // Unreadable storage must never stop the app from starting.
    return null;
  }
}

export function readSettings(): Settings {
  return {
    language: schemas.language.parse(read('language')),
    theme: schemas.theme.parse(read('theme')),
    sharingHint: schemas.sharingHint.parse(read('sharingHint')),
  };
}

let current: Settings | undefined;
const listeners = new Set<() => void>();

const getSettings = () => (current ??= readSettings());

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export const useSettings = () => useSyncExternalStore(subscribe, getSettings);

export function applyTheme(theme: Settings['theme'] = getSettings().theme) {
  Appearance.setColorScheme(theme === 'phone' ? 'unspecified' : theme);
}

/** Applies at once. False when it could not be remembered for the next start. */
export function saveSetting<K extends keyof Settings>(key: K, value: Settings[K]): boolean {
  current = { ...getSettings(), [key]: value };
  listeners.forEach((listener) => listener());
  try {
    Storage.setItemSync(key, value);
    return true;
  } catch {
    return false;
  }
}

/** Forgets what has been read, as a new start of the app does. For tests. */
export function resetSettings() {
  current = undefined;
}
