import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

export type ThemeMode = 'light' | 'dark' | 'system';
export type ResolvedTheme = 'light' | 'dark';

interface ThemeContextValue {
  /** Resolved theme currently applied to the document. */
  theme: ResolvedTheme;
  themeMode: ThemeMode;
  setTheme: (theme: ThemeMode) => void;
  setThemeMode: (theme: ThemeMode) => void;
  toggleTheme: () => void;
}

const STORAGE_KEY = 'childcare.theme';
const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

function systemTheme(): ResolvedTheme {
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  return 'light';
}

function readInitialMode(): ThemeMode {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (stored === 'light' || stored === 'dark' || stored === 'system') return stored;
  } catch {
    // localStorage may be unavailable; fall through to system preference.
  }
  return 'system';
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [themeMode, setThemeModeState] = useState<ThemeMode>(readInitialMode);
  const [system, setSystem] = useState<ResolvedTheme>(systemTheme);

  const theme: ResolvedTheme = themeMode === 'system' ? system : themeMode;

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const query = window.matchMedia('(prefers-color-scheme: dark)');
    const listener = (event: MediaQueryListEvent) => setSystem(event.matches ? 'dark' : 'light');
    query.addEventListener?.('change', listener);
    return () => query.removeEventListener?.('change', listener);
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    document.documentElement.style.colorScheme = theme;
  }, [theme]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, themeMode);
    } catch {
      // UI preference persistence is best-effort.
    }
  }, [themeMode]);

  const setThemeMode = useCallback((next: ThemeMode) => setThemeModeState(next), []);
  const setTheme = setThemeMode;
  const toggleTheme = useCallback(() => {
    setThemeModeState((current) => {
      const resolved = current === 'system' ? systemTheme() : current;
      return resolved === 'dark' ? 'light' : 'dark';
    });
  }, []);

  const value = useMemo(
    () => ({ theme, themeMode, setTheme, setThemeMode, toggleTheme }),
    [theme, themeMode, setTheme, setThemeMode, toggleTheme],
  );
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const context = useContext(ThemeContext);
  if (!context) throw new Error('useTheme must be used inside ThemeProvider');
  return context;
}
