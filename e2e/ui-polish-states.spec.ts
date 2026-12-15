import { test, expect, type Locator, type Page } from '@playwright/test';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

/**
 * ZeroBox UI Polish & Interactive Control Acceptance Suite (Milestone 5)
 *
 * Black-box Playwright verification across core routes, modals, breakpoints,
 * Dark & Light modes, 5-state interactive controls, single focus-ring behavior,
 * responsive layout geometry, and zero external Figma runtime dependencies.
 */

type ThemeMode = 'dark' | 'light';

interface ViewportSpec {
  name: 'desktop' | 'laptop' | 'mobile';
  width: number;
  height: number;
  isMobile: boolean;
}

const VIEWPORTS: readonly ViewportSpec[] = [
  { name: 'desktop', width: 1440, height: 900, isMobile: false },
  { name: 'laptop', width: 1024, height: 768, isMobile: false },
  { name: 'mobile', width: 390, height: 844, isMobile: true },
] as const;

const CORE_ROUTES: readonly { path: string; label: string }[] = [
  { path: '/', label: 'Tracker' },
  { path: '/vault', label: 'Evidence Vault' },
  { path: '/methodology', label: 'Methodology' },
  { path: '/reverse-shell', label: 'Reverse Shells' },
  { path: '/privesc', label: 'PrivEsc' },
  { path: '/cheatsheets', label: 'Field Manual' },
  { path: '/writeup', label: 'Writeup Studio' },
  { path: '/analytics', label: 'Analytics' },
  { path: '/exam', label: 'Exam Simulator' },
  { path: '/oscp-points-calculator', label: 'OSCP Calculator' },
];

const FIGMA_PATTERN = /figma\.com|figma-assets|static\.figma/i;

function seedAppState(mode: ThemeMode) {
  localStorage.setItem('zerobox_onboarding_completed', 'true');
  localStorage.setItem('zerobox_onboarding_v1', JSON.stringify({ tourDone: true, tipsOff: true }));
  localStorage.setItem('zerobox_backup_v1', JSON.stringify({ lastBackupAt: new Date().toISOString() }));
  localStorage.setItem('zerobox-theme-mode', mode);
}

interface RuntimeWatcher {
  assertClean: (contextLabel: string) => Promise<void>;
}

function attachRuntimeWatcher(page: Page): RuntimeWatcher {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  const figmaRequests: string[] = [];

  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      const text = msg.text();
      if (!text.includes('favicon.ico')) {
        consoleErrors.push(text);
      }
    }
  });

  page.on('pageerror', (err) => {
    pageErrors.push(err.message);
  });

  page.on('request', (req) => {
    const url = req.url();
    if (FIGMA_PATTERN.test(url)) {
      figmaRequests.push(url);
    }
  });

  return {
    async assertClean(contextLabel: string) {
      expect(pageErrors, `Uncaught pageerror during ${contextLabel}`).toEqual([]);
      expect(consoleErrors, `Console errors during ${contextLabel}`).toEqual([]);
      expect(figmaRequests, `External Figma network requests during ${contextLabel}`).toEqual([]);

      const figmaDomRefs = await page.evaluate(() => {
        const nodes = document.querySelectorAll(
          'script[src*="figma"], link[href*="figma"], img[src*="figma"], iframe[src*="figma"], [data-figma-id]',
        );
        return [...nodes].map((n) => n.outerHTML.slice(0, 120));
      });
      expect(figmaDomRefs, `DOM Figma references during ${contextLabel}`).toEqual([]);
    },
  };
}

async function assertNoHorizontalOverflow(page: Page, contextLabel: string): Promise<void> {
  const metrics = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(
    metrics.scrollWidth,
    `Horizontal overflow on ${contextLabel}: scrollWidth=${metrics.scrollWidth} > innerWidth=${metrics.innerWidth}`,
  ).toBeLessThanOrEqual(metrics.innerWidth + 1);
}

async function assertContainerGeometry(
  container: Locator,
  contextLabel: string,
): Promise<void> {
  await expect(container, `${contextLabel} should be visible`).toBeVisible();

  const report = await container.evaluate((root) => {
    const isVisible = (el: Element): boolean => {
      if (el.closest('details:not([open])')) return false;
      const r = el.getBoundingClientRect();
      const s = getComputedStyle(el);
      return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none';
    };

    const describe = (el: Element): string =>
      (
        el.getAttribute('aria-label') ||
        el.getAttribute('data-testid') ||
        el.textContent ||
        el.getAttribute('title') ||
        el.tagName
      )
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 40);

    const controls = [
      ...root.querySelectorAll('a[href], button, input, select, [role="button"], [role="tab"]'),
    ].filter(isVisible);

    const overlaps: string[] = [];
    for (let i = 0; i < controls.length; i += 1) {
      for (let j = i + 1; j < controls.length; j += 1) {
        const a = controls[i];
        const b = controls[j];
        if (a.contains(b) || b.contains(a)) continue;
        const ra = a.getBoundingClientRect();
        const rb = b.getBoundingClientRect();
        const ox = Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left);
        const oy = Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top);
        if (ox > 1 && oy > 1) {
          overlaps.push(`${describe(a)} x ${describe(b)}`);
        }
      }
    }

    const outsideViewport = controls
      .filter((el) => {
        const r = el.getBoundingClientRect();
        return r.left < -1 || r.right > window.innerWidth + 1;
      })
      .map(describe);

    const clippedText: string[] = [];
    for (const ctrl of controls) {
      if (ctrl.tagName === 'INPUT' || ctrl.tagName === 'SELECT') continue;
      const ctrlRect = ctrl.getBoundingClientRect();
      const ctrlStyle = getComputedStyle(ctrl);
      const isTruncated = ctrlStyle.textOverflow === 'ellipsis' || ctrl.className.toString().includes('truncate');
      if (!isTruncated && ctrl.scrollWidth > ctrl.clientWidth + 2) {
        clippedText.push(`${describe(ctrl)} (scrollWidth=${ctrl.scrollWidth} > clientWidth=${ctrl.clientWidth})`);
      }

      const textSpans = [...ctrl.querySelectorAll('span')].filter((span) => {
        if (!isVisible(span)) return false;
        const cls = span.className.toString();
        if (cls.includes('sr-only') || cls.includes('truncate')) return false;
        return (span.textContent || '').trim().length > 0;
      });

      for (const span of textSpans) {
        const sr = span.getBoundingClientRect();
        if (
          sr.left < ctrlRect.left - 1.5 ||
          sr.right > ctrlRect.right + 1.5 ||
          sr.top < ctrlRect.top - 1.5 ||
          sr.bottom > ctrlRect.bottom + 1.5
        ) {
          clippedText.push(`${describe(ctrl)} -> "${(span.textContent || '').trim()}" outside control box`);
        }
      }
    }

    return {
      controlCount: controls.length,
      overlaps,
      outsideViewport,
      clippedText,
    };
  });

  expect(report.controlCount, `${contextLabel} must have visible interactive controls`).toBeGreaterThan(0);
  expect(report.overlaps, `Overlapping controls in ${contextLabel}`).toEqual([]);
  expect(report.outsideViewport, `Controls outside viewport in ${contextLabel}`).toEqual([]);
  expect(report.clippedText, `Clipped text in ${contextLabel}`).toEqual([]);
}

async function openFirstMachineDetailModal(page: Page, isMobile: boolean): Promise<Locator> {
  if (isMobile) {
    const mobileCardTitle = page.locator('.cyber-card-contain span.truncate').first();
    await expect(mobileCardTitle).toBeVisible({ timeout: 20_000 });
    await mobileCardTitle.click();
  } else {
    const kanbanCard = page.getByTestId('kanban-card').first();
    await expect(kanbanCard).toBeVisible({ timeout: 20_000 });
    const titleButton = kanbanCard.locator('button:not([aria-roledescription="draggable"])').first();
    await expect(titleButton).toBeVisible({ timeout: 10_000 });
    await titleButton.click();
  }

  const dialog = page.getByRole('dialog', { name: /Machine details for/i });
  await expect(dialog).toBeVisible({ timeout: 15_000 });
  return dialog;
}

async function openSettingsModal(page: Page): Promise<Locator> {
  await page.getByRole('button', { name: 'Settings and options' }).click();
  const settingsEntry = page.getByRole('button', { name: /All Settings & Themes/i });
  await expect(settingsEntry).toBeVisible({ timeout: 10_000 });
  await settingsEntry.click();

  const dialog = page.getByRole('dialog', { name: /Settings configuration modal/i });
  await expect(dialog).toBeVisible({ timeout: 10_000 });
  return dialog;
}

test.describe('UI Polish & Interactive State Acceptance Suite (M5)', () => {
  for (const mode of ['dark', 'light'] as const) {
    for (const vp of VIEWPORTS) {
      test(`renders all core views and modals cleanly in ${mode} mode at ${vp.name} (${vp.width}x${vp.height})`, async ({
        browser,
      }) => {
        const context = await browser.newContext({
          viewport: { width: vp.width, height: vp.height },
          ...(vp.isMobile ? { isMobile: true, hasTouch: true } : {}),
        });
        await context.addInitScript(seedAppState, mode);
        const page = await context.newPage();
        const runtime = attachRuntimeWatcher(page);

        try {
          for (const route of CORE_ROUTES) {
            await page.goto(route.path, { waitUntil: 'domcontentloaded' });
            const main = page.locator('main').first();
            await expect(main, `${route.label} main container`).toBeVisible({ timeout: 30_000 });
            await expect(page.getByText('SOMETHING WENT WRONG')).toHaveCount(0);

            const activeMode = await page.evaluate(() => ({
              hasClass: document.documentElement.classList.contains(
                document.documentElement.getAttribute('data-mode') || '',
              ),
              dataMode: document.documentElement.getAttribute('data-mode'),
            }));
            expect(activeMode.dataMode, `${route.label} active theme mode`).toBe(mode);
            expect(activeMode.hasClass, `${route.label} root theme class`).toBe(true);

            await assertNoHorizontalOverflow(page, `${route.label} (${mode}, ${vp.name})`);

            if (route.path === '/') {
              const header = page.getByTestId('app-header');
              await assertContainerGeometry(header, `UnifiedHeader (${mode}, ${vp.name})`);

              const segmented = vp.isMobile
                ? page.getByRole('group', { name: 'View mode' }).first()
                : page.getByRole('group', { name: 'Target status' }).first();
              await assertContainerGeometry(segmented, `SegmentedControl (${mode}, ${vp.name})`);

              const toolbarRow = vp.isMobile
                ? page.locator('#tracker-search-input-mobile').locator('xpath=../../..')
                : page.locator('#tracker-search-input').locator('xpath=../..');
              await assertContainerGeometry(toolbarRow, `TrackerToolbar (${mode}, ${vp.name})`);

              if (vp.isMobile) {
                const mobileNav = page.getByTestId('app-mobile-nav');
                await assertContainerGeometry(mobileNav, `MobileNav (${mode}, ${vp.name})`);
              }
            }
          }

          // Return to Tracker and verify MachineDetailModal + SettingsModal in current theme & viewport
          await page.goto('/', { waitUntil: 'domcontentloaded' });
          await expect(page.locator('main').first()).toBeVisible({ timeout: 30_000 });

          const machineDialog = await openFirstMachineDetailModal(page, vp.isMobile);
          await assertNoHorizontalOverflow(page, `MachineDetailModal (${mode}, ${vp.name})`);
          const machineBox = await machineDialog.boundingBox();
          expect(machineBox, 'MachineDetailModal bounding box').not.toBeNull();
          expect(machineBox!.x).toBeGreaterThanOrEqual(-1);
          expect(machineBox!.x + machineBox!.width).toBeLessThanOrEqual(vp.width + 1);
          await page.keyboard.press('Escape');
          await expect(machineDialog).toBeHidden();

          const settingsDialog = await openSettingsModal(page);
          await assertNoHorizontalOverflow(page, `SettingsModal (${mode}, ${vp.name})`);
          const settingsBox = await settingsDialog.boundingBox();
          expect(settingsBox, 'SettingsModal bounding box').not.toBeNull();
          expect(settingsBox!.x).toBeGreaterThanOrEqual(-1);
          expect(settingsBox!.x + settingsBox!.width).toBeLessThanOrEqual(vp.width + 1);
          await page.keyboard.press('Escape');
          await expect(settingsDialog).toBeHidden();

          await runtime.assertClean(`${mode} / ${vp.name}`);
        } finally {
          await context.close();
        }
      });
    }
  }

  test('keyboard Tab traversal shows a single clean focus-visible ring across primary, secondary, icon, segmented, and select controls', async ({
    page,
  }) => {
    await page.addInitScript(seedAppState, 'dark');
    const runtime = attachRuntimeWatcher(page);

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await expect(page.getByTestId('app-header')).toBeVisible({ timeout: 30_000 });
    await expect(page.getByRole('button', { name: 'Add target' })).toBeVisible({ timeout: 20_000 });

    const seenCategories = {
      icon: false,
      segmented: false,
      secondary: false,
      select: false,
      primary: false,
    };

    const inspectedSteps: string[] = [];

    for (let step = 0; step < 85; step += 1) {
      await page.keyboard.press('Tab');

      const info = await page.evaluate(() => {
        const el = document.activeElement as HTMLElement | null;
        if (!el || el === document.body) return null;

        const cs = getComputedStyle(el);
        const isTransparent = (color: string) =>
          !color ||
          color === 'transparent' ||
          color === 'rgba(0, 0, 0, 0)' ||
          /^rgba\([^)]+,\s*0(?:\.0+)?\)$/.test(color.trim());

        const hasVisibleShadowLayer = (shadow: string): boolean => {
          if (!shadow || shadow === 'none') return false;
          // Split CSS box-shadow layers on commas outside rgb()/rgba() parentheses
          const layers: string[] = [];
          let depth = 0;
          let start = 0;
          for (let idx = 0; idx < shadow.length; idx += 1) {
            const ch = shadow[idx];
            if (ch === '(') depth += 1;
            else if (ch === ')') depth -= 1;
            else if (ch === ',' && depth === 0) {
              layers.push(shadow.slice(start, idx).trim());
              start = idx + 1;
            }
          }
          layers.push(shadow.slice(start).trim());
          return layers.some((layer) => {
            if (!layer || layer === 'none') return false;
            if (/rgba\([^)]+,\s*0(?:\.0+)?\)/.test(layer) || /\btransparent\b/.test(layer)) {
              return false;
            }
            return /[1-9]\d*(?:\.\d+)?px/.test(layer);
          });
        };

        const outlineWidth = parseFloat(cs.outlineWidth || '0');
        const hasVisibleOutline =
          cs.outlineStyle !== 'none' && outlineWidth > 0 && !isTransparent(cs.outlineColor);
        const hasFocusBoxShadow = hasVisibleShadowLayer(cs.boxShadow);

        const ariaLabel = el.getAttribute('aria-label') || '';
        const text = (el.textContent || '').replace(/\s+/g, ' ').trim();
        const inHeader = Boolean(el.closest('[data-testid="app-header"]'));
        const inSegmented = Boolean(
          el.closest('[role="group"][aria-label="Target status"], [role="tablist"]'),
        );
        const isSelect = el.id === 'tracker-sort-select' || el.getAttribute('aria-haspopup') === 'listbox';
        const isPrimary = ariaLabel === 'Add target' || text === 'Add target';
        const isSecondary = ariaLabel.startsWith('Filters') || ariaLabel.startsWith('Export CSV');
        const isIcon =
          inHeader && (ariaLabel === 'Settings and options' || /Switch to (light|dark) mode/i.test(ariaLabel));

        return {
          tag: el.tagName,
          id: el.id,
          ariaLabel,
          text: text.slice(0, 32),
          matchesFocusVisible: el.matches(':focus-visible'),
          outlineStyle: cs.outlineStyle,
          outlineWidth: cs.outlineWidth,
          outlineColor: cs.outlineColor,
          boxShadow: cs.boxShadow,
          hasVisibleOutline,
          hasFocusBoxShadow,
          categories: {
            icon: isIcon,
            segmented: inSegmented,
            secondary: isSecondary,
            select: isSelect,
            primary: isPrimary,
          },
        };
      });

      if (!info) continue;

      const label = info.ariaLabel || info.text || info.id || info.tag;
      inspectedSteps.push(label);

      expect(info.matchesFocusVisible, `Tab target "${label}" should match :focus-visible`).toBe(true);
      expect(
        info.hasVisibleOutline && info.hasFocusBoxShadow,
        `Double focus ring detected on "${label}" (outline: ${info.outlineWidth} ${info.outlineStyle} ${info.outlineColor}, boxShadow: ${info.boxShadow})`,
      ).toBe(false);
      expect(
        info.hasVisibleOutline || info.hasFocusBoxShadow,
        `Missing focus-visible indicator on "${label}"`,
      ).toBe(true);

      if (
        info.categories.icon ||
        info.categories.segmented ||
        info.categories.secondary ||
        info.categories.select ||
        info.categories.primary
      ) {
        expect(
          info.hasVisibleOutline,
          `Target control "${label}" should suppress native outline when ring boxShadow is used`,
        ).toBe(false);
        expect(
          info.hasFocusBoxShadow,
          `Target control "${label}" should render a focus-visible boxShadow ring`,
        ).toBe(true);
      }

      if (info.categories.icon) seenCategories.icon = true;
      if (info.categories.segmented) seenCategories.segmented = true;
      if (info.categories.secondary) seenCategories.secondary = true;
      if (info.categories.select) seenCategories.select = true;
      if (info.categories.primary) seenCategories.primary = true;

      if (
        seenCategories.icon &&
        seenCategories.segmented &&
        seenCategories.secondary &&
        seenCategories.select &&
        seenCategories.primary
      ) {
        break;
      }
    }

    expect(
      seenCategories,
      `Keyboard Tab traversal did not reach all control categories. Visited: ${inspectedSteps.join(' -> ')}`,
    ).toEqual({
      icon: true,
      segmented: true,
      secondary: true,
      select: true,
      primary: true,
    });

    await runtime.assertClean('keyboard Tab focus-ring verification');
  });

  test('interactive hover, active, disabled states and live Dark/Light mode toggle behave cleanly', async ({
    page,
  }) => {
    await page.addInitScript(seedAppState, 'dark');
    const runtime = attachRuntimeWatcher(page);

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await expect(page.getByTestId('app-header')).toBeVisible({ timeout: 30_000 });

    // 1. Hover state checks across primary, secondary, icon, and segmented controls
    const hoverTargets: { name: string; locator: Locator }[] = [
      { name: 'Primary Add target', locator: page.getByRole('button', { name: 'Add target' }) },
      { name: 'Secondary Export CSV', locator: page.getByRole('button', { name: /Export CSV/i }) },
      { name: 'Icon Settings', locator: page.getByRole('button', { name: 'Settings and options' }) },
      {
        name: 'Segmented Unsolved',
        locator: page.getByRole('group', { name: 'Target status' }).getByRole('button', { name: 'Unsolved' }),
      },
    ];

    for (const target of hoverTargets) {
      await expect(target.locator, `${target.name} visible`).toBeVisible();
      const before = await target.locator.evaluate((el) => {
        const cs = getComputedStyle(el);
        return { bg: cs.backgroundColor, color: cs.color, border: cs.borderColor, filter: cs.filter, cursor: cs.cursor };
      });
      expect(before.cursor, `${target.name} cursor`).toBe('pointer');

      await target.locator.hover();
      await page.waitForTimeout(160);

      const after = await target.locator.evaluate((el) => {
        const cs = getComputedStyle(el);
        return {
          hovered: el.matches(':hover'),
          bg: cs.backgroundColor,
          color: cs.color,
          border: cs.borderColor,
          filter: cs.filter,
        };
      });
      expect(after.hovered, `${target.name} should match :hover`).toBe(true);
      const changed =
        after.bg !== before.bg ||
        after.color !== before.color ||
        after.border !== before.border ||
        after.filter !== before.filter;
      expect(changed, `${target.name} should change visual styling on :hover`).toBe(true);
    }

    // 2. Active (pressed) state check via real pointer down/up
    const activeTarget = page.getByRole('group', { name: 'Target status' }).getByRole('button', { name: 'Unsolved' });
    const box = await activeTarget.boundingBox();
    expect(box).not.toBeNull();
    await page.mouse.move(box!.x + box!.width / 2, box!.y + box!.height / 2);
    await page.mouse.down();
    await page.waitForTimeout(60);

    const activeState = await activeTarget.evaluate((el) => {
      const cs = getComputedStyle(el);
      return {
        isActive: el.matches(':active'),
        transform: cs.transform,
        bg: cs.backgroundColor,
      };
    });
    await page.mouse.up();

    expect(activeState.isActive, 'Segmented button should match :active while pressed').toBe(true);
    expect(activeState.transform !== 'none' || activeState.bg !== 'rgba(0, 0, 0, 0)').toBe(true);

    // 3. Live ThemeToggle Dark -> Light -> Dark
    const themeToggleToLight = page.getByRole('button', { name: 'Switch to light mode' });
    await expect(themeToggleToLight).toBeVisible();
    await themeToggleToLight.click();
    await expect.poll(() => page.evaluate(() => document.documentElement.getAttribute('data-mode'))).toBe('light');

    const themeToggleToDark = page.getByRole('button', { name: 'Switch to dark mode' });
    await expect(themeToggleToDark).toBeVisible();
    await themeToggleToDark.click();
    await expect.poll(() => page.evaluate(() => document.documentElement.getAttribute('data-mode'))).toBe('dark');

    // 4. Disabled control styling & non-interactivity on Exam Simulator
    await page.goto('/exam', { waitUntil: 'domcontentloaded' });
    const applySeedBtn = page.getByTestId('exam-seed-apply-btn');
    await expect(applySeedBtn).toBeVisible({ timeout: 20_000 });
    await expect(applySeedBtn).toBeDisabled();

    const disabledStyles = await applySeedBtn.evaluate((el) => {
      const cs = getComputedStyle(el);
      return {
        opacity: parseFloat(cs.opacity),
        cursor: cs.cursor,
        pointerEvents: cs.pointerEvents,
      };
    });
    expect(disabledStyles.opacity, 'Disabled button should have dimmed opacity').toBeLessThan(1);
    expect(
      disabledStyles.cursor === 'not-allowed' || disabledStyles.pointerEvents === 'none',
      `Disabled button should expose not-allowed cursor or pointer-events:none (got cursor=${disabledStyles.cursor}, pointerEvents=${disabledStyles.pointerEvents})`,
    ).toBe(true);

    const seedDisplay = page.getByTestId('exam-seed-display');
    const initialSeed = (await seedDisplay.textContent())?.trim();
    await applySeedBtn.click({ force: true });
    await expect(seedDisplay).toHaveText(initialSeed || '');

    // Modifying the seed enables the control
    const seedInput = page.getByTestId('exam-seed-input');
    await seedInput.fill('NEWSEED99');
    await expect(applySeedBtn).toBeEnabled();

    await runtime.assertClean('5-state interactive & theme toggle suite');
  });

  test('GraphView uses dot-grid pattern, horizontal HUD fits 1280x800, and /tracker + /notes preserve h1 >= h2 scale', async ({
    page,
  }) => {
    await page.addInitScript(seedAppState, 'dark');
    const runtime = attachRuntimeWatcher(page);

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/tracker', { waitUntil: 'domcontentloaded' });
    await expect(page.getByTestId('view-kanban')).toBeVisible({ timeout: 20_000 });

    // /tracker heading scale check (h1 >= max h2)
    const trackerHeadings = await page.evaluate(() => {
      const h1s = [...document.querySelectorAll('h1')].map((el) => parseFloat(getComputedStyle(el).fontSize));
      const h2s = [...document.querySelectorAll('h2')].map((el) => parseFloat(getComputedStyle(el).fontSize));
      return {
        maxH1: h1s.length ? Math.max(...h1s) : 0,
        maxH2: h2s.length ? Math.max(...h2s) : 0,
      };
    });
    expect(trackerHeadings.maxH1).toBeGreaterThan(0);
    if (trackerHeadings.maxH2 > 0) {
      expect(trackerHeadings.maxH1).toBeGreaterThanOrEqual(trackerHeadings.maxH2);
    }

    // Switch across Kanban -> Table -> Grid -> Graph at 1280x800
    for (const viewId of ['view-kanban', 'view-table', 'view-grid', 'view-graph'] as const) {
      await page.getByTestId(viewId).click();
      await expect(page.getByTestId(viewId)).toHaveAttribute('aria-pressed', 'true');
      await assertNoHorizontalOverflow(page, `Tracker ${viewId} (1280x800)`);
    }

    // GraphView Figma dot-grid & horizontal HUD checks
    await expect(page.getByTestId('graph-viewport-svg')).toBeVisible();
    const gridPattern = await page.evaluate(() => ({
      circles: document.querySelectorAll('pattern#graph-grid circle').length,
      paths: document.querySelectorAll('pattern#graph-grid path').length,
    }));
    expect(gridPattern.circles).toBeGreaterThan(0);
    expect(gridPattern.paths).toBe(0);

    const authoringDock = page.getByTestId('canvas-authoring-toolbar');
    const navToolbar = page.getByTestId('canvas-nav-toolbar');
    const fullscreenToggle = page.getByTestId('graph-fullscreen-toggle');
    await expect(authoringDock).toBeVisible();
    await expect(navToolbar).toBeVisible();
    await expect(fullscreenToggle).toBeVisible();

    const authoringBox = await authoringDock.boundingBox();
    const navBox = await navToolbar.boundingBox();
    const fsBox = await fullscreenToggle.boundingBox();
    expect(authoringBox).not.toBeNull();
    expect(navBox).not.toBeNull();
    expect(fsBox).not.toBeNull();

    for (const [label, box] of [
      ['canvas-authoring-toolbar', authoringBox!],
      ['canvas-nav-toolbar', navBox!],
      ['graph-fullscreen-toggle', fsBox!],
    ] as const) {
      expect(box.y, `${label} top`).toBeGreaterThanOrEqual(0);
      expect(box.y + box.height, `${label} bottom inside 1280x800`).toBeLessThanOrEqual(800);
      expect(box.x, `${label} left`).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width, `${label} right inside 1280x800`).toBeLessThanOrEqual(1280);
    }
    // Top authoring dock and bottom zoom pill must not collide vertically
    expect(authoringBox!.y + authoringBox!.height).toBeLessThan(navBox!.y);

    // /notes heading scale check (h1 >= max h2)
    await page.goto('/notes', { waitUntil: 'domcontentloaded' });
    await expect(page.getByTestId('notes-app-bar')).toBeVisible({ timeout: 20_000 });
    await assertNoHorizontalOverflow(page, '/notes (1280x800)');

    const notesHeadings = await page.evaluate(() => {
      const h1s = [...document.querySelectorAll('h1')].map((el) => parseFloat(getComputedStyle(el).fontSize));
      const h2s = [...document.querySelectorAll('h2')].map((el) => parseFloat(getComputedStyle(el).fontSize));
      return {
        maxH1: h1s.length ? Math.max(...h1s) : 0,
        maxH2: h2s.length ? Math.max(...h2s) : 0,
      };
    });
    expect(notesHeadings.maxH1).toBeGreaterThan(0);
    if (notesHeadings.maxH2 > 0) {
      expect(notesHeadings.maxH1).toBeGreaterThanOrEqual(notesHeadings.maxH2);
    }

    await runtime.assertClean('GraphView HUD & heading scale verification');
  });

  test('public landing & static SEO pages pass fold, zero-tilt, overflow, and mobile 44px touch checks', async ({
    browser,
  }) => {
    const distDir = path.resolve(process.cwd(), 'dist');
    expect(fs.existsSync(path.join(distDir, 'index.html')), 'dist/index.html must exist (run npm run build)').toBe(true);

    const mime: Record<string, string> = {
      '.html': 'text/html; charset=utf-8',
      '.css': 'text/css; charset=utf-8',
      '.js': 'text/javascript; charset=utf-8',
      '.json': 'application/json; charset=utf-8',
      '.webmanifest': 'application/manifest+json',
      '.svg': 'image/svg+xml',
      '.png': 'image/png',
      '.webp': 'image/webp',
      '.ico': 'image/x-icon',
      '.woff2': 'font/woff2',
    };

    const server = http.createServer((req, res) => {
      const rawUrl = (req.url || '/').split('#')[0].split('?')[0];
      const rel = decodeURIComponent(rawUrl);
      const abs = path.normalize(path.join(distDir, rel));
      if (!abs.startsWith(distDir)) {
        res.writeHead(403).end();
        return;
      }
      const candidates = rel.endsWith('/') ? [path.join(abs, 'index.html')] : [abs, `${abs}.html`, path.join(abs, 'index.html')];
      const file = candidates.find((c) => fs.existsSync(c) && fs.statSync(c).isFile());
      if (!file) {
        res.writeHead(404).end('Not found');
        return;
      }
      res.writeHead(200, { 'content-type': mime[path.extname(file).toLowerCase()] || 'application/octet-stream' });
      fs.createReadStream(file).pipe(res);
    });

    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const address = server.address();
    const port = typeof address === 'object' && address ? address.port : 0;
    const baseUrl = `http://127.0.0.1:${port}`;

    const staticRoutes = ['/', '/machines/', '/methodology-guide/', '/revshells/', '/oscp-exam-simulator/'] as const;
    const staticViewports = [
      { name: 'desktop-1440', width: 1440, height: 900, isMobile: false },
      { name: 'laptop-1280', width: 1280, height: 800, isMobile: false },
      { name: 'mobile-390', width: 390, height: 844, isMobile: true },
    ] as const;

    try {
      for (const vp of staticViewports) {
        const context = await browser.newContext({
          viewport: { width: vp.width, height: vp.height },
          ...(vp.isMobile ? { isMobile: true, hasTouch: true } : {}),
        });
        const page = await context.newPage();
        await page.route('**/*cloudflareinsights.com/**', (route) =>
          route.fulfill({ status: 204, body: '' }),
        );
        const pageErrors: string[] = [];
        const consoleErrors: string[] = [];
        page.on('pageerror', (err) => pageErrors.push(err.message));
        page.on('console', (msg) => {
          if (msg.type() !== 'error') return;
          const text = msg.text();
          const locUrl = msg.location()?.url || '';
          if (text.includes('favicon.ico')) return;
          consoleErrors.push(`${text} (${locUrl})`);
        });

        try {
          for (const route of staticRoutes) {
            const resp = await page.goto(`${baseUrl}${route}`, { waitUntil: 'load' });
            expect(resp?.status(), `HTTP status for ${route}`).toBe(200);
            await assertNoHorizontalOverflow(page, `static ${route} (${vp.name})`);

            const header = page.locator('.site-header').first();
            await assertContainerGeometry(header, `static header ${route} (${vp.name})`);

            if (route === '/' && vp.name === 'laptop-1280') {
              const heroMetrics = await page.evaluate(() => {
                const hdr = document.querySelector('.site-header') as HTMLElement | null;
                const hero = document.querySelector('.hero') as HTMLElement | null;
                const hRect = hdr?.getBoundingClientRect();
                const heroRect = hero?.getBoundingClientRect();
                return {
                  headerBottom: hRect?.bottom ?? 0,
                  heroBottom: heroRect?.bottom ?? 0,
                  tiltingCount: document.querySelectorAll('.is-tilting').length,
                };
              });
              expect(heroMetrics.headerBottom).toBeGreaterThan(0);
              expect(heroMetrics.heroBottom, 'Landing hero + header should fit within 1280x800 fold').toBeLessThanOrEqual(800);
              expect(heroMetrics.tiltingCount).toBe(0);

              // Hover/move across first .frame and verify zero .is-tilting transform
              const firstFrame = page.locator('.frame').first();
              await firstFrame.scrollIntoViewIfNeeded();
              const frameBox = await firstFrame.boundingBox();
              expect(frameBox).not.toBeNull();
              await page.mouse.move(frameBox!.x + frameBox!.width * 0.25, frameBox!.y + frameBox!.height * 0.25);
              await page.waitForTimeout(80);
              const frameState = await firstFrame.evaluate((el) => ({
                hasTiltingClass: el.classList.contains('is-tilting'),
                transform: getComputedStyle(el).transform,
              }));
              expect(frameState.hasTiltingClass).toBe(false);
              expect(frameState.transform).toBe('none');
            }

            if (vp.isMobile) {
              const touchTargets = await page.evaluate(() => {
                const selectors = ['.site-header .brand', '.site-header .theme-toggle', '.site-header .btn-sm', '.site-header .nav-menu summary'];
                return selectors.map((sel) => {
                  const el = document.querySelector(sel) as HTMLElement | null;
                  const r = el?.getBoundingClientRect();
                  return {
                    sel,
                    found: Boolean(el),
                    width: r?.width ?? 0,
                    height: r?.height ?? 0,
                  };
                });
              });
              for (const t of touchTargets) {
                expect(t.found, `${t.sel} missing on ${route}`).toBe(true);
                expect(t.height, `${t.sel} height < 44px on ${route}`).toBeGreaterThanOrEqual(43.5);
                if (t.sel.includes('.brand') || t.sel.includes('.theme-toggle')) {
                  expect(t.width, `${t.sel} width < 44px on ${route}`).toBeGreaterThanOrEqual(43.5);
                }
              }
            }
          }

          expect(pageErrors, `Static pageerrors (${vp.name})`).toEqual([]);
          expect(consoleErrors, `Static console errors (${vp.name})`).toEqual([]);
        } finally {
          await context.close();
        }
      }
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});
