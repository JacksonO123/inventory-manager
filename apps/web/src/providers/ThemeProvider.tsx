'use client';

import { useCallback, useEffect, useState } from 'react';
import { themeContext, Theme } from '../contexts/theme-context';

export const THEME_STORAGE_KEY = 'theme';

function getSystemTheme(): Theme {
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<Theme>('light');
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    const stored = localStorage.getItem(THEME_STORAGE_KEY);

    const initial: Theme = stored === 'dark' || stored === 'light' ? stored : getSystemTheme();
    setThemeState(initial);

    document.documentElement.classList.toggle('dark', initial === 'dark');
    setMounted(true);
  }, []);

  const applyTheme = useCallback((next: Theme) => {
    setThemeState(next);
    document.documentElement.classList.toggle('dark', next === 'dark');
    localStorage.setItem(THEME_STORAGE_KEY, next);
  }, []);

  const setTheme = useCallback(
    (next: Theme) => {
      applyTheme(next);
    },
    [applyTheme]
  );

  const toggleTheme = useCallback(() => {
    applyTheme(theme === 'dark' ? 'light' : 'dark');
  }, [applyTheme, theme]);

  return (
    <themeContext.Provider value={{ theme, setTheme, toggleTheme, mounted }}>
      {children}
    </themeContext.Provider>
  );
}
