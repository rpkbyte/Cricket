import React, {
  createContext,
  useContext,
  useMemo,
  useState,
  useEffect,
  useCallback,
  useRef,
} from 'react';
import { Appearance } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { lightColors, darkColors } from './colors';
import spacing, { borderRadius } from './spacing';
import { fontSizes, fontWeights, lineHeights, letterSpacing, textStyles } from './typography';

const THEME_STORAGE_KEY = '@cricket_theme_mode';
const VALID_MODES = new Set(['light', 'dark']);

function getInitialSystemTheme() {
  try {
    return Appearance.getColorScheme() || 'light';
  } catch {
    return 'light';
  }
}

async function persistThemeMode(mode) {
  try {
    if (mode === null) {
      await AsyncStorage?.removeItem?.(THEME_STORAGE_KEY);
    } else {
      await AsyncStorage?.setItem?.(THEME_STORAGE_KEY, mode);
    }
  } catch {
    // Ignore persistence errors on restricted web storage or non-browser runtimes
  }
}

// ─── Context ──────────────────────────────────────────────────────────────────
const ThemeContext = createContext(null);

// ─── Provider ─────────────────────────────────────────────────────────────────
export function ThemeProvider({ children }) {
  // Use Appearance API directly for better support across platforms
  const [systemTheme, setSystemTheme] = useState(getInitialSystemTheme);
  const [themeOverride, setThemeOverride] = useState(null);
  const hasUserOverrideRef = useRef(false);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const stored = await AsyncStorage?.getItem?.(THEME_STORAGE_KEY);
        if (mounted && !hasUserOverrideRef.current && VALID_MODES.has(stored)) {
          setThemeOverride(stored);
        }
      } catch {
        // Non-blocking fallback to system theme
      }
    })();

    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    // Listen for system theme changes
    const subscription = Appearance.addChangeListener?.(({ colorScheme: newScheme }) => {
      if (newScheme) {
        setSystemTheme(newScheme);
      }
    });

    return () => {
      subscription?.remove?.();
    };
  }, []);

  const activeTheme = themeOverride || systemTheme;
  const isDark = activeTheme === 'dark';

  const setThemeMode = useCallback((mode) => {
    if (mode === null || mode === 'system') {
      hasUserOverrideRef.current = true;
      setThemeOverride(null);
      persistThemeMode(null);
      return;
    }
    if (!VALID_MODES.has(mode)) return;
    hasUserOverrideRef.current = true;
    setThemeOverride(mode);
    persistThemeMode(mode);
  }, []);

  const toggleTheme = useCallback(() => {
    const nextMode = activeTheme === 'dark' ? 'light' : 'dark';
    setThemeMode(nextMode);
  }, [activeTheme, setThemeMode]);

  const theme = useMemo(
    () => ({
      isDark,
      colorScheme: activeTheme,
      themeMode: themeOverride,
      colors: isDark ? darkColors : lightColors,
      spacing,
      borderRadius,
      fontSizes,
      fontWeights,
      lineHeights,
      letterSpacing,
      textStyles,
      toggleTheme,
      setThemeMode,
    }),
    [isDark, activeTheme, themeOverride, toggleTheme, setThemeMode]
  );

  return <ThemeContext.Provider value={theme}>{children}</ThemeContext.Provider>;
}

// ─── Hook ─────────────────────────────────────────────────────────────────────
export function useTheme() {
  const theme = useContext(ThemeContext);
  if (!theme) {
    throw new Error('useTheme must be used inside <ThemeProvider>');
  }
  return theme;
}

export default ThemeContext;
