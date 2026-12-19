import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

export type ThemeMode = 'light' | 'dark';

export interface EpThemeTokens {
  brand: {
    purple: string;
    purpleSoft: string;
    emerald: string;
    emeraldSoft: string;
    cyan: string;
    cyanSoft: string;
    lime: string;
    gradient: string;
    headerGradient: string;
  };
  surface: {
    canvas: string;
    card: string;
    cardBorder: string;
    tableHeader: string;
    tableRowEven: string;
    tableRowHover: string;
    paginationBg: string;
    inputBg: string;
  };
  text: {
    primary: string;
    secondary: string;
    muted: string;
    accentPurple: string;
    accentEmerald: string;
    accentCyan: string;
  };
}

export const EP_THEME_TOKENS: Record<ThemeMode, EpThemeTokens> = {
  light: {
    brand: {
      purple: '#8652F0',
      purpleSoft: 'rgba(134, 82, 240, 0.12)',
      emerald: '#00B878',
      emeraldSoft: 'rgba(0, 184, 120, 0.12)',
      cyan: '#20D8CF',
      cyanSoft: 'rgba(32, 216, 207, 0.14)',
      lime: '#50F020',
      gradient: 'linear-gradient(95deg, #8652F0 0%, #20D8CF 58%, #00B878 100%)',
      headerGradient:
        'linear-gradient(95deg, rgba(134,82,240,0.10) 0%, rgba(32,216,207,0.10) 52%, rgba(0,184,120,0.10) 100%)',
    },
    surface: {
      canvas: '#F2F4FB',
      card: '#FFFFFF',
      cardBorder: 'rgba(134, 82, 240, 0.18)',
      tableHeader: '#EEF1FA',
      tableRowEven: 'rgba(244, 246, 252, 0.85)',
      tableRowHover: 'rgba(134, 82, 240, 0.06)',
      paginationBg:
        'linear-gradient(95deg, rgba(134,82,240,0.06) 0%, rgba(32,216,207,0.06) 55%, rgba(0,184,120,0.06) 100%)',
      inputBg: '#FFFFFF',
    },
    text: {
      primary: '#12161F',
      secondary: '#475569',
      muted: '#64748B',
      accentPurple: '#723EE0',
      accentEmerald: '#008C5B',
      accentCyan: '#0E9F9A',
    },
  },
  dark: {
    brand: {
      purple: '#8652F0',
      purpleSoft: 'rgba(134, 82, 240, 0.24)',
      emerald: '#00B878',
      emeraldSoft: 'rgba(0, 184, 120, 0.22)',
      cyan: '#20D8CF',
      cyanSoft: 'rgba(32, 216, 207, 0.20)',
      lime: '#50F020',
      gradient: 'linear-gradient(95deg, #8652F0 0%, #20D8CF 58%, #00B878 100%)',
      headerGradient:
        'linear-gradient(95deg, rgba(134,82,240,0.26) 0%, rgba(32,216,207,0.16) 52%, rgba(0,184,120,0.22) 100%)',
    },
    surface: {
      canvas: '#0A0F1E',
      card: '#11182A',
      cardBorder: 'rgba(32, 216, 207, 0.20)',
      tableHeader: '#18233C',
      tableRowEven: 'rgba(22, 31, 52, 0.72)',
      tableRowHover: 'rgba(32, 216, 207, 0.08)',
      paginationBg:
        'linear-gradient(95deg, rgba(134,82,240,0.14) 0%, rgba(32,216,207,0.10) 55%, rgba(0,184,120,0.12) 100%)',
      inputBg: '#0E1526',
    },
    text: {
      primary: '#F1F5F9',
      secondary: '#CBD5E1',
      muted: '#94A3B8',
      accentPurple: '#C4B5FD',
      accentEmerald: '#34D399',
      accentCyan: '#20D8CF',
    },
  },
};

export interface ThemeContextValue {
  theme: ThemeMode;
  isDark: boolean;
  tokens: EpThemeTokens;
  setTheme: (next: ThemeMode) => void;
  toggleTheme: () => void;
}

const THEME_STORAGE_KEY = 'ep_theme_mode';

const ThemeContext = createContext<ThemeContextValue>({
  theme: 'light',
  isDark: false,
  tokens: EP_THEME_TOKENS.light,
  setTheme: () => {},
  toggleTheme: () => {},
});

function getInitialTheme(): ThemeMode {
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'dark' || saved === 'light') return saved;
  } catch {
    // Ignore storage access errors
  }
  return 'light';
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<ThemeMode>(getInitialTheme);

  useEffect(() => {
    const root = document.documentElement;
    const activeTokens = EP_THEME_TOKENS[theme];
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    root.style.setProperty('--ep-purple', activeTokens.brand.purple);
    root.style.setProperty('--ep-emerald', activeTokens.brand.emerald);
    root.style.setProperty('--ep-green', activeTokens.brand.emerald);
    root.style.setProperty('--ep-cyan', activeTokens.brand.cyan);
    root.style.setProperty('--ep-lime', activeTokens.brand.lime);
    root.style.setProperty('--ep-canvas', activeTokens.surface.canvas);
    root.style.setProperty('--ep-surface', activeTokens.surface.card);
    root.style.setProperty('--ep-card-border', activeTokens.surface.cardBorder);
    root.style.setProperty('--ep-table-header', activeTokens.surface.tableHeader);
    root.style.setProperty('--ep-table-zebra', activeTokens.surface.tableRowEven);
    root.style.setProperty('--ep-table-hover', activeTokens.surface.tableRowHover);
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage access errors
    }
  }, [theme]);

  const setTheme = useCallback((next: ThemeMode) => setThemeState(next), []);
  const toggleTheme = useCallback(
    () => setThemeState((prev) => (prev === 'dark' ? 'light' : 'dark')),
    [],
  );

  const value = useMemo<ThemeContextValue>(
    () => ({
      theme,
      isDark: theme === 'dark',
      tokens: EP_THEME_TOKENS[theme],
      setTheme,
      toggleTheme,
    }),
    [theme, setTheme, toggleTheme],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}
