import { applyNativeSystemBars } from './platform';

export type AppTheme = 'light' | 'paper' | 'dark';

const THEME_STORAGE_KEY = 'testforge_theme_v1';

const THEME_META_COLOR: Record<AppTheme, string> = {
  light: '#FFFFFF',
  paper: '#F7F1E6',
  dark: '#0F172A',
};

export function loadSavedTheme(): AppTheme {
  if (typeof window === 'undefined') return 'light';
  try {
    const raw = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (raw === 'light' || raw === 'paper' || raw === 'dark') {
      return raw;
    }
  } catch {
    // ignore storage errors
  }
  return 'light';
}

export function applyTheme(theme: AppTheme): void {
  if (typeof document === 'undefined') return;
  document.documentElement.dataset.theme = theme;
  const color = THEME_META_COLOR[theme];
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    meta.setAttribute('content', color);
  }
  void applyNativeSystemBars(theme, color);
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // ignore storage errors
  }
}

export const THEME_OPTIONS: { id: AppTheme; label: string; description: string }[] = [
  { id: 'light', label: 'Light', description: 'Crisp daylight' },
  { id: 'paper', label: 'Paper', description: 'Warm reading' },
  { id: 'dark', label: 'Dark', description: 'Night study' },
];
