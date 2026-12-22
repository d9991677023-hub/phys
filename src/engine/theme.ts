import { useSyncExternalStore } from 'react';

export type Theme = 'light' | 'dark';

export const THEME_STORAGE_KEY = 'phys-theme';

export const THEME_COLORS: Record<Theme, string> = {
  dark: '#0F172A',
  light: '#F8FAFC',
};

type Listener = () => void;

const listeners = new Set<Listener>();
let currentTheme: Theme | null = null;

function isValidTheme(value: unknown): value is Theme {
  return value === 'light' || value === 'dark';
}

export function readStoredTheme(): Theme | null {
  try {
    const raw = window.localStorage.getItem(THEME_STORAGE_KEY);
    return isValidTheme(raw) ? raw : null;
  } catch {
    return null;
  }
}

export function resolveInitialTheme(): Theme {
  if (typeof window === 'undefined') {
    return 'dark';
  }

  const stored = readStoredTheme();
  if (stored) {
    return stored;
  }

  if (typeof window.matchMedia === 'function') {
    return window.matchMedia('(prefers-color-scheme: dark)').matches
      ? 'dark'
      : 'light';
  }

  return 'dark';
}

export function applyTheme(theme: Theme, options?: { persist?: boolean }): void {
  const persist = options?.persist ?? true;
  currentTheme = theme;

  if (typeof document !== 'undefined') {
    document.documentElement.classList.toggle('dark', theme === 'dark');

    const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', THEME_COLORS[theme]);
    }
  }

  if (persist && typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage quota / privacy mode failures
    }
  }

  for (const listener of listeners) {
    listener();
  }
}

export function getTheme(): Theme {
  if (currentTheme === null) {
    currentTheme = resolveInitialTheme();
  }
  return currentTheme;
}

export function setTheme(theme: Theme): void {
  applyTheme(theme, { persist: true });
}

export function toggleTheme(): Theme {
  const next: Theme = getTheme() === 'dark' ? 'light' : 'dark';
  setTheme(next);
  return next;
}

export function subscribeTheme(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Сбрасывает кэшированное состояние темы (только для unit-тестов). */
export function resetThemeForTests(): void {
  currentTheme = null;
  listeners.clear();
}

export function useTheme(): {
  theme: Theme;
  setTheme: (next: Theme) => void;
  toggleTheme: () => Theme;
} {
  const theme = useSyncExternalStore(
    subscribeTheme,
    getTheme,
    (): Theme => 'dark',
  );

  return { theme, setTheme, toggleTheme };
}
