import { Palette } from 'lucide-react';
import React, { createContext, useContext, useLayoutEffect, useState } from 'react';

type Theme = 'light' | 'dark';

interface ThemeContextValue {
  platinum: boolean;
  setPlatinum: (enabled: boolean) => void;
  theme: Theme;
  toggleTheme: () => void;
  setTheme: (theme: Theme) => void;
}

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [platinum, setPlatinum] = useState(() => localStorage.getItem('cc_palette') === 'platinum');

  useLayoutEffect(() => {
    document.documentElement.classList.toggle('platinum', platinum);
    localStorage.setItem('cc_palette', platinum ? 'platinum' : 'mocha');
  }, [platinum]);

  const [theme, setThemeState] = useState<Theme>(() => {
    const saved = localStorage.getItem('cc_theme');
    if (saved === 'light' || saved === 'dark') return saved;
    return 'dark';
  });

  useLayoutEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', theme === 'dark');
    localStorage.setItem('cc_theme', theme);
  }, [theme]);

  const toggleTheme = () => setThemeState((prev) => (prev === 'light' ? 'dark' : 'light'));

  return (
    <ThemeContext.Provider value={{ platinum, setPlatinum, theme, toggleTheme, setTheme: setThemeState }}>
      {children}
    </ThemeContext.Provider>
  );
};

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used within ThemeProvider');
  return ctx;
}

export function PalettePicker() {
  const { platinum, setPlatinum } = useTheme();
  return (
    <label className="palette-picker" title={platinum ? 'Black Platinum' : 'Mocha'}>
      <Palette size={18} aria-hidden="true" />
      <select
        aria-label="Color palette"
        value={platinum ? 'platinum' : 'original'}
        onChange={(event) => setPlatinum(event.target.value === 'platinum')}
      >
        <option value="original">Mocha</option>
        <option value="platinum">Black Platinum</option>
      </select>
    </label>
  );
}
