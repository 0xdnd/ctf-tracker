import React, { useState, useEffect, useCallback, createContext, useContext, useRef } from 'react';
import { safeLocalStorage } from '../utils/safeLocalStorage';

type ThemeMode = 'light' | 'dark' | 'system';

export interface RippleCoordinates {
  x: number;
  y: number;
}

interface RippleState {
  active: boolean;
  x: number;
  y: number;
  targetIsDark: boolean;
}

export interface ThemeContextValue {
  theme: ThemeMode;
  effectiveTheme: 'light' | 'dark';
  isDark: boolean;
  setTheme: (mode: ThemeMode, coordinates?: RippleCoordinates) => void;
  toggleTheme: (event?: React.MouseEvent | React.KeyboardEvent | RippleCoordinates) => void;
  prefersReducedMotion: boolean;
  systemTheme: 'light' | 'dark';
  rippleState: RippleState | null;
}

const STORAGE_KEY = 'zerobox-theme-mode';
const STATIC_SITE_THEME_KEY = 'zb-site-theme';

function persistThemeMode(mode: ThemeMode, effective: 'light' | 'dark') {
  safeLocalStorage.tryWrite(STORAGE_KEY, mode);
  safeLocalStorage.tryWrite(STATIC_SITE_THEME_KEY, effective);
}

function getSystemTheme(): 'light' | 'dark' {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return 'dark';
  return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
}

export function getPrefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function extractCoordinates(
  event?: React.MouseEvent | React.KeyboardEvent | RippleCoordinates
): RippleCoordinates {
  if (!event || typeof window === 'undefined') {
    return {
      x: typeof window !== 'undefined' ? window.innerWidth / 2 : 0,
      y: typeof window !== 'undefined' ? window.innerHeight / 2 : 0,
    };
  }

  // Direct RippleCoordinates object
  if ('x' in event && 'y' in event && typeof event.x === 'number' && typeof event.y === 'number') {
    return { x: event.x, y: event.y };
  }

  // MouseEvent with real pointer coordinates (ignore synthetic keyboard click where detail === 0 at 0,0)
  if (
    'clientX' in event &&
    typeof event.clientX === 'number' &&
    event.clientX >= 0 &&
    !(event.clientX === 0 && event.clientY === 0 && 'detail' in event && event.detail === 0)
  ) {
    return { x: event.clientX, y: event.clientY };
  }

  // KeyboardEvent or element target - fall back to element center
  if ('currentTarget' in event && event.currentTarget && typeof (event.currentTarget as Element).getBoundingClientRect === 'function') {
    const rect = (event.currentTarget as Element).getBoundingClientRect();
    return {
      x: Math.round(rect.left + rect.width / 2),
      y: Math.round(rect.top + rect.height / 2),
    };
  }

  if ('target' in event && event.target && typeof (event.target as Element).getBoundingClientRect === 'function') {
    const rect = (event.target as Element).getBoundingClientRect();
    return {
      x: Math.round(rect.left + rect.width / 2),
      y: Math.round(rect.top + rect.height / 2),
    };
  }

  return {
    x: window.innerWidth / 2,
    y: window.innerHeight / 2,
  };
}

let themeTransitionTimeout: ReturnType<typeof setTimeout> | number | null = null;

const THEME_META_COLOR: Record<'light' | 'dark', Record<string, string>> = {
  dark: {
    obsidian: '#09090b',
    zerobox: '#09090b',
    neon: '#09090b',
    htb: '#000000',
    offsec: '#09090c',
  },
  light: {
    obsidian: '#f0f1f5',
    zerobox: '#f0f1f5',
    neon: '#f0f1f5',
    htb: '#eef2f7',
    offsec: '#f1f4f8',
  },
};

export function applyThemeToDOM(effective: 'light' | 'dark', animate = true) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;

  if (themeTransitionTimeout) {
    clearTimeout(themeTransitionTimeout);
    themeTransitionTimeout = null;
  }

  if (animate) {
    root.classList.add('theme-transition');
  } else {
    root.classList.remove('theme-transition');
  }

  if (effective === 'dark') {
    root.classList.add('dark');
    root.classList.remove('light');
    root.setAttribute('data-mode', 'dark');
    root.style.colorScheme = 'dark';
  } else {
    root.classList.remove('dark');
    root.classList.add('light');
    root.setAttribute('data-mode', 'light');
    root.style.colorScheme = 'light';
  }
  const activePreset = (root.getAttribute('data-theme') || 'obsidian').toLowerCase();
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    meta.setAttribute(
      'content',
      THEME_META_COLOR[effective][activePreset] ?? (effective === 'light' ? '#f0f1f5' : '#09090b'),
    );
  }

  if (animate) {
    themeTransitionTimeout = window.setTimeout(() => {
      root.classList.remove('theme-transition');
      themeTransitionTimeout = null;
    }, 200);
  }
}

function useThemeEngine(active = true): ThemeContextValue {
  const [theme, setThemeState] = useState<ThemeMode>(() => {
    if (typeof window === 'undefined') return 'dark';
    const saved = safeLocalStorage.getItem(STORAGE_KEY) as ThemeMode | null;
    if (saved === 'light' || saved === 'dark' || saved === 'system') {
      if (saved === 'light' || saved === 'dark') {
        safeLocalStorage.tryWrite(STATIC_SITE_THEME_KEY, saved);
      }
      return saved;
    }
    const legacy = safeLocalStorage.getItem(STATIC_SITE_THEME_KEY);
    if (legacy === 'light' || legacy === 'dark') {
      safeLocalStorage.tryWrite(STORAGE_KEY, legacy);
      return legacy;
    }
    return 'system';
  });

  const [systemTheme, setSystemTheme] = useState<'light' | 'dark'>(getSystemTheme);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState<boolean>(getPrefersReducedMotion);

  const effectiveTheme: 'light' | 'dark' = theme === 'system' ? systemTheme : theme;
  const isDark = effectiveTheme === 'dark';

  // Apply initial theme on mount synchronously without animation
  useEffect(() => {
    if (!active) return;
    applyThemeToDOM(effectiveTheme, false);
    // Mount-only on purpose: re-running on theme change would re-apply the theme without the animated transition.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Listen for system theme preference changes
  useEffect(() => {
    if (!active || typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mediaQuery = window.matchMedia('(prefers-color-scheme: light)');
    const handleChange = (e: MediaQueryListEvent) => {
      const newSys = e.matches ? 'light' : 'dark';
      setSystemTheme(newSys);
      if (theme === 'system') {
        applyThemeToDOM(newSys, true);
      }
    };

    mediaQuery.addEventListener('change', handleChange);
    return () => mediaQuery.removeEventListener('change', handleChange);
  }, [active, theme]);

  // Listen for reduced motion preference changes
  useEffect(() => {
    if (!active || typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    const handleChange = (e: MediaQueryListEvent) => {
      setPrefersReducedMotion(e.matches);
    };

    mediaQuery.addEventListener('change', handleChange);
    return () => mediaQuery.removeEventListener('change', handleChange);
  }, [active]);

  const currentEffectiveThemeRef = useRef<'light' | 'dark'>(effectiveTheme);
  useEffect(() => {
    currentEffectiveThemeRef.current = effectiveTheme;
  }, [effectiveTheme]);

  const setTheme = useCallback((mode: ThemeMode, eventOrCoords?: React.MouseEvent | React.KeyboardEvent | RippleCoordinates) => {
    const eff = mode === 'system' ? getSystemTheme() : mode;
    const currentEff = typeof document !== 'undefined'
      ? (document.documentElement.classList.contains('dark') ? 'dark' : 'light')
      : currentEffectiveThemeRef.current;
    
    if (eff === currentEff) {
        setThemeState(mode);
        persistThemeMode(mode, eff);
        return;
    }

    const updateDOMAndState = (animate = false) => {
      applyThemeToDOM(eff, animate);
      currentEffectiveThemeRef.current = eff;
      setThemeState(mode);
      persistThemeMode(mode, eff);
    };

    if (!getPrefersReducedMotion() && 'startViewTransition' in document) {
      const coords = extractCoordinates(eventOrCoords);
      document.documentElement.classList.remove('theme-transition');

      const transition = document.startViewTransition(() => {
        updateDOMAndState(false);
      });

      if (transition && transition.ready) {
        transition.ready
          .then(() => {
            const radius = Math.hypot(
              Math.max(coords.x, window.innerWidth - coords.x),
              Math.max(coords.y, window.innerHeight - coords.y)
            );

            if (typeof document.documentElement.animate === 'function') {
              document.documentElement.animate(
                {
                  clipPath: [
                    `circle(0px at ${coords.x}px ${coords.y}px)`,
                    `circle(${radius}px at ${coords.x}px ${coords.y}px)`,
                  ],
                },
                {
                  duration: 350,
                  easing: 'cubic-bezier(0.25, 1, 0.5, 1)',
                  pseudoElement: '::view-transition-new(root)',
                }
              );
            }
          })
          .catch(() => {});
      }
    } else {
      updateDOMAndState(!getPrefersReducedMotion());
    }
  }, []);

  const toggleTheme = useCallback(
    (event?: React.MouseEvent | React.KeyboardEvent | RippleCoordinates) => {
      const currentEff = typeof document !== 'undefined'
        ? (document.documentElement.classList.contains('dark') ? 'dark' : 'light')
        : currentEffectiveThemeRef.current;
      const nextIsDark = currentEff !== 'dark';
      const nextMode: ThemeMode = nextIsDark ? 'dark' : 'light';

      const updateDOMAndState = (animate = false) => {
        applyThemeToDOM(nextMode, animate);
        currentEffectiveThemeRef.current = nextMode;
        setThemeState(nextMode);
        persistThemeMode(nextMode, nextMode);
      };

      // Use native View Transitions API if available
      if (!prefersReducedMotion && 'startViewTransition' in document) {
        const coords = extractCoordinates(event);
        
        // Ensure any existing transition classes are removed first
        document.documentElement.classList.remove('theme-transition');

        const transition = document.startViewTransition(() => {
          updateDOMAndState(false);
        });

        if (transition && transition.ready) {
          transition.ready
            .then(() => {
              const radius = Math.hypot(
                Math.max(coords.x, window.innerWidth - coords.x),
                Math.max(coords.y, window.innerHeight - coords.y)
              );

              if (typeof document.documentElement.animate === 'function') {
                document.documentElement.animate(
                  {
                    clipPath: [
                      `circle(0px at ${coords.x}px ${coords.y}px)`,
                      `circle(${radius}px at ${coords.x}px ${coords.y}px)`,
                    ],
                  },
                  {
                    duration: 350,
                    easing: 'cubic-bezier(0.25, 1, 0.5, 1)',
                    pseudoElement: '::view-transition-new(root)',
                  }
                );
              }
            })
            .catch(() => {});
        }
      } else {
        // Fallback for older browsers
        updateDOMAndState(!prefersReducedMotion);
      }
    },
    [prefersReducedMotion]
  );

  return {
    theme,
    effectiveTheme,
    isDark,
    setTheme,
    toggleTheme,
    prefersReducedMotion,
    systemTheme,
    rippleState: null,
  };
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const value = useThemeEngine();
  return React.createElement(ThemeContext.Provider, { value }, children);
};

export function useTheme(): ThemeContextValue {
  const context = useContext(ThemeContext);
  // Always call the engine (rules of hooks); its side effects only run when no provider exists.
  const standalone = useThemeEngine(context === null);
  return context ?? standalone;
}

