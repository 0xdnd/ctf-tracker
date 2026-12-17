import { test, expect, type Page } from '@playwright/test';

/**
 * Top bar layout: with the exam clock running AND a target engaged, no two header controls may overlap and none may
 * spill past the viewport, from phone width up. Also checks the Session popover's keyboard contract.
 */

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('zerobox_onboarding_completed', 'true');
    localStorage.setItem('zerobox_onboarding_v1', JSON.stringify({ tourDone: true, tipsOff: true }));
    localStorage.setItem('zerobox_backup_v1', JSON.stringify({ lastBackupAt: new Date().toISOString() }));
  });
});

async function startExamAndEngage(page: Page): Promise<void> {
  await page.goto('/exam', { waitUntil: 'domcontentloaded' });
  await page.getByTestId('exam-start-btn').click();
  await expect(page.getByTestId('exam-header-capsule')).toBeVisible();

  await page.getByRole('button', { name: 'Engage target', exact: true }).click();
  const search = page.getByPlaceholder('Search target name or IP...');
  await search.fill('RootMe');
  await search.locator('xpath=..').getByRole('button', { name: /RootMe/ }).first().click();
  const assignIp = page.getByRole('heading', { name: /Assign spawned target IP/i });
  if (await assignIp.isVisible()) {
    await page.keyboard.press('Escape');
    await expect(assignIp).not.toBeVisible();
  }
  await expect(page.getByRole('button', { name: 'Switch Active Target' })).toBeVisible();
}

/** Visible header controls whose boxes intersect (neither contains the other), and controls outside the viewport. */
async function headerGeometry(page: Page) {
  return page.evaluate(() => {
    const header = document.querySelector('[data-testid="app-header"]') as HTMLElement;
    const visible = (el: Element) => {
      const r = el.getBoundingClientRect();
      const s = getComputedStyle(el);
      return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none';
    };
    const name = (el: Element) => (el.getAttribute('aria-label') || el.textContent || el.getAttribute('title') || el.tagName).trim().slice(0, 30);
    const controls = [...header.querySelectorAll('a[href], button, input, [role="button"]')].filter(visible);
    const overlaps: string[] = [];
    for (let i = 0; i < controls.length; i++) {
      for (let k = i + 1; k < controls.length; k++) {
        const a = controls[i];
        const b = controls[k];
        if (a.contains(b) || b.contains(a)) continue;
        const ra = a.getBoundingClientRect();
        const rb = b.getBoundingClientRect();
        const ox = Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left);
        const oy = Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top);
        if (ox > 1 && oy > 1) overlaps.push(`${name(a)} x ${name(b)}`);
      }
    }
    const outside = controls
      .filter((el) => {
        const r = el.getBoundingClientRect();
        return r.left < -0.5 || r.right > window.innerWidth + 0.5;
      })
      .map(name);
    const unnamed = controls.filter((el) => !name(el) || name(el) === el.tagName).map((el) => el.outerHTML.slice(0, 80));
    return { overlaps, outside, unnamed, count: controls.length, pageOverflow: document.documentElement.scrollWidth - window.innerWidth };
  });
}

for (const [label, viewport, mobile] of [
  ['375', { width: 375, height: 812 }, true],
  ['768', { width: 768, height: 1024 }, false],
  ['1280', { width: 1280, height: 800 }, false],
] as const) {
  test(`header controls never overlap or spill at ${label}px with the exam running and a target engaged`, async ({ browser }) => {
    const context = await browser.newContext({ viewport, ...(mobile ? { isMobile: true, hasTouch: true } : {}) });
    await context.addInitScript(() => {
      localStorage.setItem('zerobox_onboarding_completed', 'true');
      localStorage.setItem('zerobox_onboarding_v1', JSON.stringify({ tourDone: true, tipsOff: true }));
      localStorage.setItem('zerobox_backup_v1', JSON.stringify({ lastBackupAt: new Date().toISOString() }));
    });
    const page = await context.newPage();
    await startExamAndEngage(page);

    // The exam clock is never hidden.
    await expect(page.getByTestId('exam-header-capsule')).toBeVisible();
    // The target pill keeps a readable (truncated) name beside the clock, not just a chevron.
    const pillName = page.getByTestId('app-header').getByRole('link', { name: /RootMe/ });
    await expect(pillName).toBeVisible();
    expect((await pillName.boundingBox())?.width ?? 0).toBeGreaterThanOrEqual(32);
    const geo = await headerGeometry(page);
    expect(geo.overlaps, 'overlapping header controls').toEqual([]);
    expect(geo.outside, 'header controls outside the viewport').toEqual([]);
    expect(geo.unnamed, 'header controls without a name').toEqual([]);
    expect(geo.pageOverflow).toBeLessThanOrEqual(0);
    await context.close();
  });
}

test('Session popover: focus moves in on open, Escape closes and returns focus to the trigger', async ({ page }) => {
  await page.goto('/tracker', { waitUntil: 'domcontentloaded' });
  const trigger = page.getByRole('button', { name: /^Session/ });
  await trigger.focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Session' });
  await expect(dialog).toBeVisible();
  await expect.poll(() => page.evaluate(() => !!document.activeElement?.closest('[role="dialog"][aria-label="Session"]'))).toBe(true);
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(trigger).toBeFocused();
});

test('root rem uiScale (compact, normal, huge) keeps header and settings popover aligned with zero CSS zoom', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/tracker', { waitUntil: 'domcontentloaded' });
  await expect(page.getByTestId('app-header')).toBeVisible();

  await page.getByRole('button', { name: 'Settings and options' }).click();
  const zoomOut = page.getByRole('button', { name: 'Zoom out' });
  const zoomIn = page.getByRole('button', { name: 'Zoom in' });
  await expect(zoomOut).toBeVisible();

  const assertScaleState = async (expectedFontSize: string, label: string) => {
    await expect.poll(() =>
      page.evaluate(() => ({
        fontSize: document.documentElement.style.fontSize,
        zoom: (document.documentElement.style as CSSStyleDeclaration & { zoom?: string }).zoom || '',
        appZoom: document.documentElement.style.getPropertyValue('--app-zoom'),
      })),
    ).toEqual({ fontSize: expectedFontSize, zoom: '', appZoom: '' });

    const geo = await headerGeometry(page);
    expect(geo.overlaps, `overlapping header controls at ${label}`).toEqual([]);
    expect(geo.outside, `header controls outside viewport at ${label}`).toEqual([]);
    expect(geo.pageOverflow).toBeLessThanOrEqual(0);

    const popoverBox = await page.getByText('Preferences and tools').locator('xpath=..').locator('xpath=..').boundingBox();
    expect(popoverBox).not.toBeNull();
    expect(popoverBox!.x).toBeGreaterThanOrEqual(0);
    expect(popoverBox!.x + popoverBox!.width).toBeLessThanOrEqual(1280);
    expect(popoverBox!.y + popoverBox!.height).toBeLessThanOrEqual(800);

    const headerScrollTop = await page.evaluate(() => (document.querySelector('[data-testid="app-header"]') as HTMLElement | null)?.scrollTop ?? -1);
    expect(headerScrollTop, `app-header scrolled internally at ${label}`).toBe(0);
  };

  // Default normal (100%)
  await assertScaleState('', 'normal');

  // Step down to compact (90%)
  await zoomOut.click();
  await assertScaleState('90%', 'compact');

  // Step up to normal -> large -> huge (122%)
  await zoomIn.click();
  await zoomIn.click();
  await zoomIn.click();
  await assertScaleState('122%', 'huge');
});

test('mobile 390x844 coarse-pointer header and NotesRibbon controls meet >=44px touch targets', async ({
  browser,
}) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  await context.addInitScript(() => {
    localStorage.setItem('zerobox_onboarding_completed', 'true');
    localStorage.setItem('zerobox_onboarding_v1', JSON.stringify({ tourDone: true, tipsOff: true }));
    localStorage.setItem('zerobox_backup_v1', JSON.stringify({ lastBackupAt: new Date().toISOString() }));
  });
  const page = await context.newPage();

  try {
    await page.goto('/tracker', { waitUntil: 'domcontentloaded' });
    await expect(page.getByTestId('app-header')).toBeVisible({ timeout: 20_000 });

    const headerBrand = page.getByTestId('app-header').locator('a[title="ZeroBox"]');
    const headerBrandBox = await headerBrand.boundingBox();
    expect(headerBrandBox, 'UnifiedHeader brand bounding box').not.toBeNull();
    expect(headerBrandBox!.width).toBeGreaterThanOrEqual(43.5);
    expect(headerBrandBox!.height).toBeGreaterThanOrEqual(43.5);

    const engageBtn = page.getByRole('button', { name: 'Engage target', exact: true });
    const engageBox = await engageBtn.boundingBox();
    expect(engageBox, 'Engage target bounding box').not.toBeNull();
    expect(engageBox!.height).toBeGreaterThanOrEqual(43.5);

    const geo = await headerGeometry(page);
    expect(geo.overlaps).toEqual([]);
    expect(geo.outside).toEqual([]);
    expect(geo.pageOverflow).toBeLessThanOrEqual(0);

    // Notes workspace at 390x844: horizontal NotesRibbon buttons and brand link >= 44x44
    await page.goto('/notes', { waitUntil: 'domcontentloaded' });
    await expect(page.getByTestId('notes-app-bar')).toBeVisible({ timeout: 20_000 });

    const notesBrand = page.getByTestId('notes-app-bar').locator('a[title="ZeroBox"]');
    const notesBrandBox = await notesBrand.boundingBox();
    expect(notesBrandBox, 'NotesAppBar brand bounding box').not.toBeNull();
    expect(notesBrandBox!.width).toBeGreaterThanOrEqual(43.5);
    expect(notesBrandBox!.height).toBeGreaterThanOrEqual(43.5);

    const ribbon = page.getByTestId('notes-ribbon');
    await expect(ribbon).toBeVisible();
    for (const label of ['Files', 'Search', 'Tags', 'Quick switcher']) {
      const btnBox = await ribbon.getByRole('button', { name: label }).boundingBox();
      expect(btnBox, `NotesRibbon "${label}" bounding box`).not.toBeNull();
      expect(btnBox!.width, `NotesRibbon "${label}" width`).toBeGreaterThanOrEqual(43.5);
      expect(btnBox!.height, `NotesRibbon "${label}" height`).toBeGreaterThanOrEqual(43.5);
    }
  } finally {
    await context.close();
  }
});

test('TrackerToolbar maintains single-row desktop layout at 1280x800', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/tracker', { waitUntil: 'domcontentloaded' });
  const search = page.locator('#tracker-search-input');
  await expect(search).toBeVisible({ timeout: 20_000 });

  const rowMetrics = await page.evaluate(() => {
    const searchEl = document.getElementById('tracker-search-input');
    const row = searchEl?.parentElement?.parentElement as HTMLElement | null;
    if (!row) return null;
    const items = [
      searchEl,
      row.querySelector('[role="group"][aria-label="Target status"]'),
      row.querySelector('#tracker-sort-select'),
      ...([...row.querySelectorAll('button')].filter((b) =>
        /Tracks|Filters|Import|Export CSV|Add target/i.test(b.textContent || b.getAttribute('aria-label') || ''),
      )),
    ].filter((el): el is HTMLElement => Boolean(el && el.getBoundingClientRect().height > 0));

    const rects = items.map((el) => {
      const r = el.getBoundingClientRect();
      return {
        label: (el.getAttribute('aria-label') || el.id || el.textContent || el.tagName).trim().slice(0, 28),
        top: r.top,
        bottom: r.bottom,
        left: r.left,
        right: r.right,
        centerY: r.top + r.height / 2,
      };
    });
    const minY = Math.min(...rects.map((r) => r.centerY));
    const maxY = Math.max(...rects.map((r) => r.centerY));
    return {
      rowHeight: row.getBoundingClientRect().height,
      centerSpread: maxY - minY,
      overflowRight: rects.filter((r) => r.right > window.innerWidth + 1).map((r) => r.label),
      count: rects.length,
    };
  });

  expect(rowMetrics).not.toBeNull();
  expect(rowMetrics!.count).toBeGreaterThanOrEqual(4);
  expect(rowMetrics!.centerSpread, 'Toolbar controls wrapped onto multiple rows').toBeLessThanOrEqual(8);
  expect(rowMetrics!.rowHeight).toBeLessThanOrEqual(52);
  expect(rowMetrics!.overflowRight).toEqual([]);
});

test('header popovers (Settings, Session, Set RHOST) portal outside app-header and pass elementFromPoint hit-testing', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/tracker', { waitUntil: 'domcontentloaded' });
  await expect(page.getByTestId('app-header')).toBeVisible({ timeout: 20_000 });

  const assertUnclippedAndHittable = async (
    popoverLocator: ReturnType<Page['locator']>,
    controlLocator: ReturnType<Page['locator']>,
    label: string,
  ) => {
    await expect(popoverLocator).toBeVisible();
    await expect(controlLocator).toBeVisible();
    const popoverHandle = await popoverLocator.elementHandle();
    const controlHandle = await controlLocator.elementHandle();
    expect(popoverHandle, `${label} popover element handle`).not.toBeNull();
    expect(controlHandle, `${label} control element handle`).not.toBeNull();
    let metrics: {
      insideHeader: boolean;
      headerScrollTop: number;
      popoverBelowHeader: boolean;
      hitInsidePopover: boolean;
      hitTag: string;
    };
    try {
      metrics = await page.evaluate(
        ([popover, control]) => {
          const header = document.querySelector('[data-testid="app-header"]') as HTMLElement | null;
          const pRect = popover.getBoundingClientRect();
          const cRect = control.getBoundingClientRect();
          const cx = cRect.left + cRect.width / 2;
          const cy = cRect.top + cRect.height / 2;
          const hit = document.elementFromPoint(cx, cy);
          return {
            insideHeader: Boolean(popover.closest('[data-testid="app-header"]')),
            headerScrollTop: header?.scrollTop ?? -1,
            popoverBelowHeader: header ? pRect.bottom > header.getBoundingClientRect().bottom + 40 : false,
            hitInsidePopover: Boolean(hit && popover.contains(hit)),
            hitTag: hit ? `${hit.tagName.toLowerCase()}${hit.id ? `#${hit.id}` : ''}` : 'null',
          };
        },
        [popoverHandle!, controlHandle!] as const,
      );
    } finally {
      await popoverHandle?.dispose();
      await controlHandle?.dispose();
    }
    expect(metrics.insideHeader, `${label} must be portaled outside app-header`).toBe(false);
    expect(metrics.headerScrollTop, `${label} must not scroll app-header internally`).toBe(0);
    expect(metrics.popoverBelowHeader, `${label} must extend visibly below header`).toBe(true);
    expect(metrics.hitInsidePopover, `${label} control occluded by ${metrics.hitTag}`).toBe(true);
  };

  // 1. Settings dropdown -> click All Settings & Themes -> Settings modal opens
  await page.getByRole('button', { name: 'Settings and options' }).click();
  const settingsMenu = page.getByText('Preferences and tools').locator('xpath=..').locator('xpath=..');
  const allSettingsBtn = page.getByRole('button', { name: /All Settings & Themes/i });
  await assertUnclippedAndHittable(settingsMenu, allSettingsBtn, 'SettingsDropdownMenu');
  await allSettingsBtn.click();
  await expect(page.getByRole('heading', { name: /Settings/i }).first()).toBeVisible();
  await page.keyboard.press('Escape');

  // 2. Session popover -> Scans Hub button is hittable below header, and Tab past last control dismisses it
  const sessionTrigger = page.getByRole('button', { name: /^Session/ });
  await sessionTrigger.click();
  const sessionDialog = page.getByRole('dialog', { name: 'Session' });
  const scansHubBtn = sessionDialog.getByRole('button', { name: 'Scans Hub' });
  await assertUnclippedAndHittable(sessionDialog, scansHubBtn, 'SessionPanel (Session button)');
  const lastControl = sessionDialog.getByRole('button', { name: 'Field notes' });
  await lastControl.focus();
  await page.keyboard.press('Tab');
  await expect(sessionDialog).toHaveCount(0);
  await expect(sessionTrigger).toBeFocused();

  // 3. Set RHOST chip -> opens Session popover focused on RHOST and hittable
  const setRhostBtn = page.getByRole('button', { name: 'Set RHOST' });
  await expect(setRhostBtn).toBeVisible();
  await setRhostBtn.click();
  const rhostInput = sessionDialog.locator('#unified-target-ip');
  await assertUnclippedAndHittable(sessionDialog, rhostInput, 'SessionPanel (Set RHOST)');
  await expect(rhostInput).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(sessionDialog).toHaveCount(0);
});
