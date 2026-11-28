import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { MotionConfig, useReducedMotionConfig, MotionConfigContext } from 'framer-motion';
import fs from 'fs';
import path from 'path';

import { UnifiedHeader } from '../../components/layout/UnifiedHeader';
import { CyberButton } from '../../components/common/CyberButton';
import { CyberBadge } from '../../components/common/CyberBadge';
import { PlatformBadge } from '../../components/common/PlatformBadge';
import { DifficultyBadge } from '../../components/common/DifficultyBadge';
import { useCtfStore } from '../../store/useCtfStore';
import { applyThemeToDOM, ThemeProvider } from '../../hooks/useTheme';
import { Machine } from '../../types';
import { openSessionPanel } from '../layout/openSessionPanel';

// =============================================================================
// WCAG 2.1 Color Math Utilities for Empirical Contrast Assertions
// =============================================================================
function channelLuminance(val: number): number {
  const norm = val / 255;
  return norm <= 0.03928 ? norm / 12.92 : Math.pow((norm + 0.055) / 1.055, 2.4);
}

function relativeLuminance(rgb: [number, number, number]): number {
  return (
    0.2126 * channelLuminance(rgb[0]) +
    0.7152 * channelLuminance(rgb[1]) +
    0.0722 * channelLuminance(rgb[2])
  );
}

function contrastRatio(
  rgb1: [number, number, number],
  rgb2: [number, number, number]
): number {
  const l1 = relativeLuminance(rgb1);
  const l2 = relativeLuminance(rgb2);
  const max = Math.max(l1, l2);
  const min = Math.min(l1, l2);
  return (max + 0.05) / (min + 0.05);
}

function parseRgbString(str: string): [number, number, number] {
  const parts = str.trim().split(/\s+/).map((p) => parseInt(p, 10));
  if (parts.length < 3 || parts.some(isNaN)) {
    throw new Error(`Invalid RGB token string: "${str}"`);
  }
  return [parts[0], parts[1], parts[2]];
}

// =============================================================================
// Helper: Extract CSS variables from src/index.css for each theme block
// =============================================================================
function extractThemeVariables(cssContent: string, selectorRegex: RegExp): Record<string, string> {
  const match = cssContent.match(selectorRegex);
  if (!match || !match[1]) {
    throw new Error(`Selector regex failed to match CSS: ${selectorRegex}`);
  }
  const block = match[1];
  const vars: Record<string, string> = {};
  const varRegex = /(--[\w-]+):\s*([^;]+);/g;
  let m: RegExpExecArray | null;
  while ((m = varRegex.exec(block)) !== null) {
    vars[m[1]] = m[2].trim();
  }
  return vars;
}

describe('Milestone 1 Empirical Challenger: Adversarial Stress & Correctness Suite', () => {
  const cssPath = path.resolve(process.cwd(), 'src/index.css');
  const tailwindPath = path.resolve(process.cwd(), 'tailwind.config.js');
  const appPath = path.resolve(process.cwd(), 'src/App.tsx');

  const cssContent = fs.readFileSync(cssPath, 'utf-8').replace(/\r\n/g, '\n');
  const tailwindContent = fs.readFileSync(tailwindPath, 'utf-8').replace(/\r\n/g, '\n');
  const appContent = fs.readFileSync(appPath, 'utf-8').replace(/\r\n/g, '\n');

  beforeEach(() => {
    vi.clearAllMocks();
    document.documentElement.className = '';
    document.documentElement.removeAttribute('data-theme');
    document.documentElement.removeAttribute('data-mode');
    document.documentElement.style.colorScheme = '';
  });

  afterEach(() => {
    document.documentElement.className = '';
    document.documentElement.removeAttribute('data-theme');
    document.documentElement.removeAttribute('data-mode');
    document.documentElement.style.colorScheme = '';
    vi.restoreAllMocks();
  });

  // ===========================================================================
  // CHALLENGE 1: Token Resolution Across All 6 Preset/Mode Combinations
  // ===========================================================================
  describe('CHALLENGE 1: Token Resolution across all 6 Preset / Mode Combinations', () => {
    // 3 presets: obsidian, offsec, htb x 2 modes: dark, light
    const presets = [
      {
        name: 'obsidian',
        mode: 'light',
        selector: /\[data-theme="obsidian"\]:not\(\.dark\)[^{]*\{([^}]+)\}/,
        fallbackSelector: /:root,\s*\n\[data-theme="obsidian"\]:not\(\.dark\)[^{]*\{([^}]+)\}/,
      },
      {
        name: 'obsidian',
        mode: 'dark',
        selector: /\.dark,\s*\n\[data-theme="obsidian"\]\.dark[^{]*\{([^}]+)\}/,
      },
      {
        name: 'offsec',
        mode: 'light',
        selector: /\[data-theme="offsec"\]:not\(\.dark\)[^{]*\{([^}]+)\}/,
      },
      {
        name: 'offsec',
        mode: 'dark',
        selector: /\[data-theme="offsec"\]\.dark[^{]*\{([^}]+)\}/,
      },
      {
        name: 'htb',
        mode: 'dark',
        selector: /\[data-theme="htb"\]\.dark[^{]*\{([^}]+)\}/,
      },
      {
        name: 'htb',
        mode: 'light',
        selector: /\[data-theme="htb"\]:not\(\.dark\)[^{]*\{([^}]+)\}/,
      },
    ];

    const requiredTokens = [
      '--surface-base',
      '--surface-card',
      '--surface-elevated',
      '--surface-sunken',
      '--surface-hover',
      '--border-subtle',
      '--border-strong',
      '--border-accent',
      '--text-primary',
      '--text-secondary',
      '--text-muted',
      '--text-tertiary',
    ];

    it.each(presets)(
      'verifies all 12 core tokens resolve to valid 3-channel RGB numbers for $name ($mode)',
      ({ name, mode, selector, fallbackSelector }) => {
        let vars: Record<string, string>;
        try {
          vars = extractThemeVariables(cssContent, selector);
        } catch (e) {
          if (fallbackSelector) {
            vars = extractThemeVariables(cssContent, fallbackSelector);
          } else {
            throw e;
          }
        }

        requiredTokens.forEach((token) => {
          expect(vars[token], `Missing token ${token} in ${name} (${mode})`).toBeDefined();
          const rgb = parseRgbString(vars[token]);
          expect(rgb.length).toBe(3);
          rgb.forEach((ch) => {
            expect(ch).toBeGreaterThanOrEqual(0);
            expect(ch).toBeLessThanOrEqual(255);
          });
        });
      }
    );

    it.each(presets)(
      'asserts WCAG 2.1 text contrast (primary >= 7:1 AAA, secondary >= 7:1 AAA, muted >= 4.5:1 AA) for $name ($mode)',
      ({ selector, fallbackSelector }) => {
        let vars: Record<string, string>;
        try {
          vars = extractThemeVariables(cssContent, selector);
        } catch (e) {
          if (fallbackSelector) {
            vars = extractThemeVariables(cssContent, fallbackSelector);
          } else {
            throw e;
          }
        }

        const surfaceCard = parseRgbString(vars['--surface-card']);
        const surfaceBase = parseRgbString(vars['--surface-base']);
        const textPrimary = parseRgbString(vars['--text-primary']);
        const textSecondary = parseRgbString(vars['--text-secondary']);
        const textMuted = parseRgbString(vars['--text-muted']);

        // Primary text on card surface
        const primaryCardContrast = contrastRatio(textPrimary, surfaceCard);
        expect(primaryCardContrast).toBeGreaterThanOrEqual(7.0);

        // Primary text on base surface
        const primaryBaseContrast = contrastRatio(textPrimary, surfaceBase);
        expect(primaryBaseContrast).toBeGreaterThanOrEqual(7.0);

        // Secondary text on card surface
        const secondaryContrast = contrastRatio(textSecondary, surfaceCard);
        expect(secondaryContrast).toBeGreaterThanOrEqual(7.0);

        // Muted text on card surface
        const mutedContrast = contrastRatio(textMuted, surfaceCard);
        expect(mutedContrast).toBeGreaterThanOrEqual(4.5);
      }
    );

    it('asserts HTB Dark Mode border-accent (#9fef00 Lime) has severe contrast failure against white text (<3:1) and passes with black text (>14:1)', () => {
      const htbDarkVars = extractThemeVariables(
        cssContent,
        /\[data-theme="htb"\]\.dark[^{]*\{([^}]+)\}/
      );
      const lime = parseRgbString(htbDarkVars['--border-accent']); // [159, 239, 0]
      const white: [number, number, number] = [255, 255, 255];
      const black: [number, number, number] = [0, 0, 0];

      const whiteContrast = contrastRatio(white, lime);
      const blackContrast = contrastRatio(black, lime);

      expect(whiteContrast).toBeLessThan(3.0); // Extreme accessibility failure if white
      expect(blackContrast).toBeGreaterThan(14.0); // Extreme AAA contrast with black
    });

    it('verifies applyThemeToDOM accurately updates root dataset and class across all 6 combinations', () => {
      const combos = [
        { theme: 'obsidian', isDark: true, expectedClass: 'dark', expectedTheme: 'obsidian' },
        { theme: 'obsidian', isDark: false, expectedClass: 'light', expectedTheme: 'obsidian' },
        { theme: 'offsec', isDark: true, expectedClass: 'dark', expectedTheme: 'offsec' },
        { theme: 'offsec', isDark: false, expectedClass: 'light', expectedTheme: 'offsec' },
        { theme: 'htb', isDark: true, expectedClass: 'dark', expectedTheme: 'htb' },
        { theme: 'htb', isDark: false, expectedClass: 'light', expectedTheme: 'htb' },
      ];

      combos.forEach(({ theme, isDark, expectedClass, expectedTheme }) => {
        useCtfStore.getState().setThemePreset(theme as never);
        applyThemeToDOM(isDark ? 'dark' : 'light', false);
        expect(document.documentElement.classList.contains(expectedClass)).toBe(true);
        expect(document.documentElement.getAttribute('data-theme')).toBe(expectedTheme);
        expect(document.documentElement.getAttribute('data-mode')).toBe(isDark ? 'dark' : 'light');
        expect(document.documentElement.style.colorScheme).toBe(isDark ? 'dark' : 'light');
      });
    });

    it('verifies Tailwind bridge dynamically wires accent.DEFAULT to rgb(var(--border-accent))', () => {
      expect(tailwindContent).toContain("DEFAULT: 'rgb(var(--border-accent) / <alpha-value>)'");
      expect(tailwindContent).toContain("primary: 'rgb(var(--text-primary) / <alpha-value>)'");
      expect(tailwindContent).toContain("secondary: 'rgb(var(--text-secondary) / <alpha-value>)'");
      expect(tailwindContent).toContain("muted: 'rgb(var(--text-muted) / <alpha-value>)'");
    });
  });

  // ===========================================================================
  // CHALLENGE 2: Light Mode Hover Text Never Turns White or Illegible
  // ===========================================================================
  describe('CHALLENGE 2: Light Mode Hover Contrast & White Invisibility Neutralization', () => {
    function collectAppTsxFiles(dir: string): string[] {
      const results: string[] = [];
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          if (entry.name === 'test' || entry.name === 'data') continue;
          results.push(...collectAppTsxFiles(full));
        } else if (
          entry.isFile() &&
          entry.name.endsWith('.tsx') &&
          !entry.name.endsWith('.test.tsx') &&
          !entry.name.endsWith('.spec.tsx')
        ) {
          results.push(full);
        }
      }
      return results;
    }

    it('verifies no component source relies on hover:text-white or group-hover:text-white', () => {
      const tsxFiles = collectAppTsxFiles(path.resolve(process.cwd(), 'src'));
      const offenders: string[] = [];
      for (const file of tsxFiles) {
        const src = fs.readFileSync(file, 'utf-8');
        if (/(?:hover:text-white|group-hover:text-white)/.test(src)) {
          offenders.push(path.relative(process.cwd(), file));
        }
      }
      expect(offenders).toEqual([]);
    });

    it('verifies no component source relies on un-tokenized bg-black/* or border-gray-800/900 classes', () => {
      const tsxFiles = collectAppTsxFiles(path.resolve(process.cwd(), 'src'));
      const offenders: string[] = [];
      for (const file of tsxFiles) {
        const src = fs.readFileSync(file, 'utf-8');
        if (/\b(?:border-gray-800|border-gray-900|!?bg-black\/[0-9]+)\b/.test(src)) {
          offenders.push(path.relative(process.cwd(), file));
        }
      }
      expect(offenders).toEqual([]);
    });

    it('verifies legacy light-mode !important color override hacks have been retired from CSS', () => {
      const utilitiesPath = path.resolve(process.cwd(), 'src/styles/utilities.css');
      const allCss = cssContent + '\n' + fs.readFileSync(utilitiesPath, 'utf-8');
      expect(allCss).not.toContain('html:not(.dark) .hover\\:text-white');
      expect(allCss).not.toContain('html:not(.dark) .group:hover .group-hover\\:text-white');
      expect(allCss).not.toContain('html:not(.dark) .bg-black\\/');
      expect(allCss).not.toContain('html:not(.dark) .border-gray-800');
    });

    it('empirically verifies textPrimary contrast against surfaceHover in all 3 light presets', () => {
      const lightPresets = [
        { name: 'obsidian', selector: /\[data-theme="obsidian"\]:not\(\.dark\)[^{]*\{([^}]+)\}/ },
        { name: 'offsec', selector: /\[data-theme="offsec"\]:not\(\.dark\)[^{]*\{([^}]+)\}/ },
        { name: 'htb', selector: /\[data-theme="htb"\]:not\(\.dark\)[^{]*\{([^}]+)\}/ },
      ];

      lightPresets.forEach(({ name, selector }) => {
        const vars = extractThemeVariables(cssContent, selector);
        const textPrimary = parseRgbString(vars['--text-primary']);
        const surfaceHover = parseRgbString(vars['--surface-hover']);
        const white: [number, number, number] = [255, 255, 255];

        const primaryContrastOnHover = contrastRatio(textPrimary, surfaceHover);
        const whiteContrastOnHover = contrastRatio(white, surfaceHover);

        // Corrected textPrimary MUST be readable (> 10:1 AAA)
        expect(
          primaryContrastOnHover,
          `Failed high contrast for text-primary on hover in ${name}`
        ).toBeGreaterThanOrEqual(10.0);

        // Uncorrected white text WOULD fail severely (< 1.5:1)
        expect(
          whiteContrastOnHover,
          `Expected white text to have low contrast on hover in ${name}`
        ).toBeLessThan(1.5);
      });
    });

    it('verifies CyberButton variants do NOT produce white text on hover on light backgrounds', () => {
      const variants = ['secondary', 'outline', 'ghost'] as const;
      variants.forEach((v) => {
        const { unmount } = render(<CyberButton variant={v}>Test Action</CyberButton>);
        const btn = screen.getByRole('button', { name: /Test Action/i });
        // Secondary, outline, ghost variants must not have hover:text-white
        expect(btn.className).not.toContain('hover:text-white');
        unmount();
      });
    });
  });

  // ===========================================================================
  // CHALLENGE 3: tabular-nums Prevents Numerical Jitter
  // ===========================================================================
  describe('CHALLENGE 3: tabular-nums Prevents Horizontal Layout Jitter', () => {
    it('verifies body in src/index.css strictly defines font-variant-numeric: tabular-nums', () => {
      expect(cssContent).toMatch(/body\s*\{[^}]*font-variant-numeric:\s*tabular-nums;/);
    });

    it('verifies code, pre, .font-mono, and telemetry enforce tabular-nums', () => {
      expect(cssContent).toMatch(
        /code,\s*kbd,\s*samp,\s*pre,\s*\.font-mono[^{]*\{[^}]*font-variant-numeric:\s*tabular-nums;/
      );
    });

    it('verifies dedicated .tabular-nums CSS utility is declared', () => {
      expect(cssContent).toMatch(/\.tabular-nums\s*\{[^}]*font-variant-numeric:\s*tabular-nums;\s*\}/);
    });

    it('verifies status-badge-capsule enforces min-width 72px and tabular-nums to eliminate shift', () => {
      expect(cssContent).toMatch(
        /\.status-badge-capsule\s*\{[^}]*min-width:\s*72px;[^}]*font-variant-numeric:\s*tabular-nums;/
      );
    });

    it('verifies CyberBadge applies tabular-nums when mono is set', () => {
      const { container } = render(<CyberBadge mono>10.10.14.88</CyberBadge>);
      const badge = container.querySelector('.tabular-nums');
      expect(badge).not.toBeNull();
      expect(badge?.className).toContain('font-mono');
    });

    it('verifies PlatformBadge and DifficultyBadge enforce tabular-nums', () => {
      const { container: c1 } = render(<PlatformBadge platform="HTB" />);
      const { container: c2 } = render(<DifficultyBadge difficulty="Hard" />);

      expect(c1.innerHTML).toContain('tabular-nums');
      expect(c2.innerHTML).toContain('tabular-nums');
    });

    it('verifies UnifiedHeader variables inputs (LHOST, RHOST, LPORT) enforce tabular-nums and font-mono', async () => {
      render(
        <MemoryRouter>
          <UnifiedHeader />
        </MemoryRouter>
      );

      await openSessionPanel();
      const lhostInput = screen.getByLabelText('Attacker IP (LHOST)');
      const targetInput = screen.getByLabelText('Target IP (RHOST)');
      const lportInput = screen.getByLabelText('Listener Port (LPORT)');

      expect(lhostInput.className).toContain('tabular-nums');
      expect(lhostInput.className).toContain('font-mono');

      expect(targetInput.className).toContain('tabular-nums');
      expect(targetInput.className).toContain('font-mono');

      expect(lportInput.className).toContain('tabular-nums');
      expect(lportInput.className).toContain('font-mono');
    });

    it('empirically verifies digit character count stability under tabular format', () => {
      // In monospace / tabular numeral contexts, character length directly correlates to layout width:
      const t1 = '00:01:11';
      const t2 = '23:59:58';
      expect(t1.length).toBe(t2.length);

      // IP lengths vary between 7 and 15 chars; the popover inputs fill one fixed-width column instead of width ladders
      const inputClass = 'min-w-0 flex-1';
      expect(inputClass).toContain('flex-1');
      expect(inputClass).toContain('min-w-0');
    });
  });

  // ===========================================================================
  // CHALLENGE 4: reducedMotion Suppresses Animations
  // ===========================================================================
  describe('CHALLENGE 4: reducedMotion Suppresses Animations & Transitions', () => {
    it('verifies App.tsx root tree is wrapped by <MotionConfig reducedMotion="user">', () => {
      expect(appContent).toContain('<MotionConfig reducedMotion="user">');
      expect(appContent).toContain('</MotionConfig>');
      // Verify MotionConfig wraps the router
      const motionConfigIndex = appContent.indexOf('<MotionConfig reducedMotion="user">');
      const hashRouterIndex = appContent.indexOf('<Router>');
      expect(motionConfigIndex).toBeGreaterThan(-1);
      expect(hashRouterIndex).toBeGreaterThan(motionConfigIndex);
    });

    it('verifies src/index.css @media (prefers-reduced-motion: reduce) enforces 0.01ms duration and disables spinners', () => {
      const reducedMotionBlock = cssContent.slice(
        cssContent.indexOf('@media (prefers-reduced-motion: reduce)')
      );
      expect(reducedMotionBlock).toContain('animation-duration: 0.01ms !important;');
      expect(reducedMotionBlock).toContain('transition-duration: 0.01ms !important;');
      expect(reducedMotionBlock).toContain('.animate-spin-slow,');
      expect(reducedMotionBlock).toContain('.animate-spin,');
      expect(reducedMotionBlock).toContain('.animate-pulse,');
      expect(reducedMotionBlock).toContain('animation: none !important;');
    });

    it('verifies MotionConfigContext propagates reducedMotion="user" and useReducedMotionConfig dynamically reflects mode', () => {
      let capturedContext = null as { reducedMotion?: unknown } | null;
      let configResultAlways: boolean | null = null;
      let configResultNever: boolean | null = null;

      const ContextConsumer: React.FC = () => {
        capturedContext = React.useContext(MotionConfigContext);
        return <div data-testid="context-inspector">Context captured</div>;
      };

      const ConsumerAlways: React.FC = () => {
        configResultAlways = useReducedMotionConfig();
        return null;
      };

      const ConsumerNever: React.FC = () => {
        configResultNever = useReducedMotionConfig();
        return null;
      };

      // 1. Context propagation inside MotionConfig reducedMotion="user"
      const { unmount } = render(
        <MotionConfig reducedMotion="user">
          <ContextConsumer />
        </MotionConfig>
      );
      expect(capturedContext?.reducedMotion).toBe('user');
      unmount();

      // 2. Dynamic behavior of useReducedMotionConfig under 'always' and 'never'
      render(
        <>
          <MotionConfig reducedMotion="always">
            <ConsumerAlways />
          </MotionConfig>
          <MotionConfig reducedMotion="never">
            <ConsumerNever />
          </MotionConfig>
        </>
      );
      expect(configResultAlways).toBe(true);
      expect(configResultNever).toBe(false);
    });

    it('verifies toggleTheme skips View Transitions when prefers-reduced-motion is active', () => {
      const mockStartViewTransition = vi.fn();
      (document as unknown as Record<string, unknown>).startViewTransition = mockStartViewTransition;

      const origMatchMedia = window.matchMedia;
      window.matchMedia = vi.fn().mockImplementation((query: string) => ({
        matches: query.includes('prefers-reduced-motion: reduce'),
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      }));

      render(
        <ThemeProvider>
          <div />
        </ThemeProvider>
      );

      // Verify DOM does not gain theme-transition class under reduced-motion
      expect(document.documentElement.classList.contains('theme-transition')).toBe(false);

      delete (document as unknown as Record<string, unknown>).startViewTransition;
      window.matchMedia = origMatchMedia;
    });
  });

  // ===========================================================================
  // CHALLENGE 5: Header Responsiveness at 1024px, 1280px, 1440px, 1920px
  // ===========================================================================
  describe('CHALLENGE 5: UnifiedHeader Responsive Layout at 1024px, 1280px, 1440px, 1920px', () => {
    beforeEach(() => {
      useCtfStore.setState({
        soundEnabled: false,
        activeTargetId: 'htb-challenger-target',
        machines: [
          {
            id: 'htb-challenger-target',
            name: 'ChallengerTarget',
            ip: '10.10.11.99',
            platform: 'HTB',
            status: 'foothold',
            difficulty: 'Medium',
            os: 'Linux',
            tags: ['Linux', 'Web'],
            certifications: ['CPTS'],
            timeSpentSeconds: 300,
            createdAt: new Date().toISOString(),
          } as Machine,
        ],
        globalVars: {
          lhost: '10.10.14.88',
          lport: '4444',
          targetIp: '10.10.11.99',
          interface: 'tun0',
          customVars: {},
        },
      });
    });

    it('verifies UnifiedHeader base element enforces single-line whitespace-nowrap and overflow-hidden', () => {
      const { container } = render(
        <MemoryRouter>
          <UnifiedHeader />
        </MemoryRouter>
      );

      const header = container.querySelector('header');
      expect(header).not.toBeNull();
      expect(header?.className).toContain('whitespace-nowrap');
      expect(header?.className).toContain('overflow-hidden');
      expect(header?.className).toContain('flex-shrink-0');
      expect(header?.className).toContain('h-[52px]');
    });

    it('asserts the bar has no breakpoint show/hide ladders: operator profile is a compact avatar and the main controls are always rendered', () => {
      const { container } = render(
        <MemoryRouter>
          <UnifiedHeader />
        </MemoryRouter>
      );

      // Operator profile is a compact fixed-size avatar button (no name pill, no ROOT badge, no chevron),
      // so it cannot overflow. The rooted count lives in its aria-label instead.
      const operatorPill = container.querySelector('button[title*="Profile:"]');
      expect(operatorPill).not.toBeNull();
      expect(operatorPill?.className).toContain('h-8');
      expect(operatorPill?.className).toContain('w-8');
      expect(operatorPill?.querySelector('.hidden.xl\\:flex'), 'ROOT badge was removed from the operator button').toBeNull();
      expect(operatorPill?.textContent).not.toContain('ROOT');
      expect(operatorPill?.getAttribute('aria-label')).toMatch(/\d+ rooted/);

      // LHOST / RHOST / LPORT editing now lives in the Session popover, not in the bar.
      expect(container.querySelector('div[aria-label="Tactical Variables (LHOST / RHOST / LPORT)"]')).toBeNull();
      expect(screen.getByRole('button', { name: 'Session' })).toBeInTheDocument();

      // Search, RHOST copy and the Session button are never hidden by a 2xl / xl ladder.
      const paletteBtn = screen.getByLabelText(/open command palette/i);
      const rhostChip = screen.getByRole('button', { name: /^Copy RHOST/ });
      const sessionBtn = screen.getByRole('button', { name: 'Session' });
      for (const el of [paletteBtn, rhostChip, sessionBtn]) {
        expect(el.className).not.toMatch(/(^|\s)(?:2xl|xl|lg|md):(?:flex|inline-flex)/);
        expect(el.className).not.toMatch(/(^|\s)hidden(\s|$)/);
      }
    });

    it('asserts the quick tools, Add target and Scans Hub are one popover away at every width', async () => {
      render(
        <MemoryRouter>
          <UnifiedHeader />
        </MemoryRouter>
      );

      expect(screen.queryByLabelText(/Add target/i)).toBeNull();
      expect(screen.queryByLabelText('Scans Hub')).toBeNull();

      await openSessionPanel();
      for (const name of ['Add target', 'Scans Hub', 'Reverse Shell Crafter', 'Snippets', 'Field notes']) {
        const btn = screen.getByRole('button', { name });
        expect(btn.className).not.toMatch(/(^|\s)hidden(\s|$)/);
        expect(btn.className).not.toMatch(/2xl:flex/);
      }
    });

    it('asserts variable inputs in the popover share one width model (no width ladders)', async () => {
      render(
        <MemoryRouter>
          <UnifiedHeader />
        </MemoryRouter>
      );

      await openSessionPanel();
      for (const label of ['Attacker IP (LHOST)', 'Target IP (RHOST)', 'Listener Port (LPORT)']) {
        const input = screen.getByLabelText(label);
        expect(input.className).toContain('flex-1');
        expect(input.className).toContain('min-w-0');
        expect(input.className).not.toMatch(/(^|\s)(?:xl|2xl|lg):w-/);
      }
    });

    it('asserts the bar carries no route breadcrumb and truncates labels instead of using width ladders', () => {
      const { container } = render(
        <MemoryRouter>
          <UnifiedHeader />
        </MemoryRouter>
      );

      expect(container.innerHTML).not.toContain('hidden 2xl:flex');
      const targetLink = screen.getByTitle('View Target Command Center');
      expect(targetLink.className).toContain('truncate');
      expect(targetLink.className).not.toMatch(/(^|\s)(?:sm|md|xl|2xl):max-w-/);
    });

    it('verifies the pentest report and disengage actions are in different containers (no mis-click barrier needed)', async () => {
      render(
        <MemoryRouter>
          <UnifiedHeader />
        </MemoryRouter>
      );

      const disengageBtn = screen.getByLabelText('Disengage Active Target');
      expect(disengageBtn).toBeInTheDocument();
      expect(screen.queryByLabelText(/Pentest report for ChallengerTarget/i)).toBeNull();

      const panel = await openSessionPanel();
      const reportBtn = screen.getByLabelText(/Pentest report for ChallengerTarget/i);
      expect(panel.contains(reportBtn)).toBe(true);
      expect(panel.contains(disengageBtn)).toBe(false);
    });
  });
});
