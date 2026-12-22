import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  applyTheme,
  getTheme,
  readStoredTheme,
  resetThemeForTests,
  resolveInitialTheme,
  setTheme,
  THEME_COLORS,
  THEME_STORAGE_KEY,
  toggleTheme,
} from './theme';

function ensureThemeColorMeta(): HTMLMetaElement {
  let meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (!meta) {
    meta = document.createElement('meta');
    meta.name = 'theme-color';
    meta.content = THEME_COLORS.dark;
    document.head.appendChild(meta);
  }
  return meta;
}

describe('theme engine', () => {
  beforeEach(() => {
    window.localStorage.clear();
    document.documentElement.classList.remove('dark');
    ensureThemeColorMeta().setAttribute('content', THEME_COLORS.dark);
    resetThemeForTests();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('reads stored theme from localStorage and ignores invalid values', () => {
    expect(readStoredTheme()).toBeNull();

    window.localStorage.setItem(THEME_STORAGE_KEY, 'light');
    expect(readStoredTheme()).toBe('light');

    window.localStorage.setItem(THEME_STORAGE_KEY, 'dark');
    expect(readStoredTheme()).toBe('dark');

    window.localStorage.setItem(THEME_STORAGE_KEY, 'sepia');
    expect(readStoredTheme()).toBeNull();
  });

  it('falls back to prefers-color-scheme when localStorage is empty', () => {
    vi.stubGlobal(
      'matchMedia',
      vi.fn().mockImplementation((query: string) => ({
        matches: query.includes('dark'),
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    );
    expect(resolveInitialTheme()).toBe('dark');

    vi.stubGlobal(
      'matchMedia',
      vi.fn().mockImplementation((query: string) => ({
        matches: false,
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    );
    expect(resolveInitialTheme()).toBe('light');

    window.localStorage.setItem(THEME_STORAGE_KEY, 'dark');
    expect(resolveInitialTheme()).toBe('dark');
  });

  it('updates .dark class, meta[name="theme-color"], and localStorage on setTheme/toggleTheme', () => {
    const meta = ensureThemeColorMeta();

    setTheme('light');
    expect(getTheme()).toBe('light');
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    expect(meta.getAttribute('content')).toBe('#F8FAFC');
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('light');

    const toggled = toggleTheme();
    expect(toggled).toBe('dark');
    expect(getTheme()).toBe('dark');
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(meta.getAttribute('content')).toBe('#0F172A');
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');

    applyTheme('light', { persist: false });
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');
  });
});
