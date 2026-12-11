import React, { createContext, useContext, useLayoutEffect, useState, useCallback } from 'react';
import { Sun, Moon } from 'lucide-react';

export type PortalTheme = 'dark' | 'light';

const THEME_STORAGE_KEY = 'hith_portal_theme';

interface ThemeContextValue {
  theme: PortalTheme;
  isLight: boolean;
  setTheme: (theme: PortalTheme) => void;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: 'dark',
  isLight: false,
  setTheme: () => {},
  toggleTheme: () => {},
});

function readStoredTheme(): PortalTheme {
  if (typeof window === 'undefined') return 'dark';
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    return saved === 'light' ? 'light' : 'dark';
  } catch {
    return 'dark';
  }
}

function applyThemeToDocument(theme: PortalTheme) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  if (theme === 'light') {
    root.classList.add('light');
    root.classList.remove('dark');
    root.setAttribute('data-theme', 'light');
  } else {
    root.classList.add('dark');
    root.classList.remove('light');
    root.setAttribute('data-theme', 'dark');
  }
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute('content', theme === 'light' ? '#FFFFFF' : '#0b1120');
  }
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<PortalTheme>(() => readStoredTheme());

  useLayoutEffect(() => {
    applyThemeToDocument(theme);
  }, [theme]);

  const setTheme = useCallback((next: PortalTheme) => {
    setThemeState(next);
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // Ignore storage write errors in restricted contexts
    }
    applyThemeToDocument(next);
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme(theme === 'dark' ? 'light' : 'dark');
  }, [theme, setTheme]);

  return (
    <ThemeContext.Provider
      value={{
        theme,
        isLight: theme === 'light',
        setTheme,
        toggleTheme,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}

export function ThemeToggleButton() {
  const { isLight, toggleTheme } = useTheme();

  return (
    <button
      type="button"
      onClick={toggleTheme}
      title={isLight ? 'Switch to Default Black Theme' : 'Switch to White Theme'}
      aria-label={isLight ? 'Switch to Default Black Theme' : 'Switch to White Theme'}
      className={`relative p-1.5 rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-brand-teal cursor-pointer ${
        isLight
          ? 'text-[#526A7E] hover:text-brand-teal hover:bg-[#123B56]/[0.06]'
          : 'text-[#8B949E] hover:text-[#E6EDF3] hover:bg-white/[0.04]'
      }`}
    >
      {isLight ? (
        <Moon className="w-[18px] h-[18px] transition-transform duration-200" />
      ) : (
        <Sun className="w-[18px] h-[18px] transition-transform duration-200" />
      )}
    </button>
  );
}
