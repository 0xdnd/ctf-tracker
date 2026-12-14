import { test, expect, type Page } from '@playwright/test';

/**
 * Real-browser Kanban drag-and-drop regression suite.
 * Verifies whole-card body dragging, top-left grip handle dragging into narrow empty
 * lanes (left & right), off-board drop cancellation, click-vs-drag separation,
 * and < lg sticky stage-tab drop targets.
 */
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('zerobox_onboarding_completed', 'true');
    localStorage.setItem('zerobox_onboarding_v1', JSON.stringify({ tipsOff: true }));
    localStorage.setItem('zerobox_backup_v1', JSON.stringify({ lastBackupAt: new Date().toISOString() }));
  });
});

function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error' && !msg.text().includes('favicon.ico')) {
      errors.push(`[console] ${msg.text()}`);
    }
  });
  page.on('pageerror', (err) => errors.push(`[pageerror] ${err.message}`));
  return errors;
}

async function getLaneCounts(page: Page): Promise<Record<string, number>> {
  return page.evaluate(() => {
    const lanes = document.querySelectorAll<HTMLElement>('[data-lane-id]');
    const counts: Record<string, number> = {};
    for (const lane of lanes) {
      const id = lane.dataset.laneId;
      if (!id) continue;
      counts[id] = Number(lane.querySelector('[data-testid="kanban-lane-count"]')?.textContent?.trim() ?? '0');
    }
    return counts;
  });
}

async function dismissDialogIfOpen(page: Page): Promise<void> {
  const dialog = page.locator('[role="dialog"]');
  if (await dialog.isVisible()) {
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
  }
}

test('dragging from card body and grip handle drops into the exact lane under cursor (desktop & narrow)', async ({ page }) => {
  const errors = watchErrors(page);

  await page.goto('/#/tracker');
  await page.getByTestId('view-kanban').click();
  await expect(page.getByTestId('kanban-card').first()).toBeVisible();
  // Wait for deferred full-catalog hydration (8 starter rows -> 2,180+ catalog rows)
  // and the top import banner slot to settle so neither swaps cards nor shifts Y coordinates mid-drag.
  await expect
    .poll(async () => (await getLaneCounts(page)).backlog, { timeout: 20_000 })
    .toBeGreaterThan(50);
  await expect(page.getByTestId('import-slot')).toHaveCount(0);

  const backlogLane = page.locator('[data-lane-id="backlog"]');
  const reconLane = page.locator('[data-lane-id="recon"]');
  const footholdLane = page.locator('[data-lane-id="foothold"]');

  const initialCounts = await getLaneCounts(page);
  expect(initialCounts.backlog).toBeGreaterThan(0);

  // 1. Drag from the CARD BODY center (not the 6-dot handle) into the empty 160px "Active recon" lane
  const firstCard = backlogLane.getByTestId('kanban-card').first();
  const hadUnsetIp = (await firstCard.textContent())?.includes('IP not set') ?? false;
  const firstCardBox = await firstCard.boundingBox();
  const reconBox = await reconLane.boundingBox();
  expect(firstCardBox).not.toBeNull();
  expect(reconBox).not.toBeNull();

  await page.mouse.move(firstCardBox!.x + firstCardBox!.width / 2, firstCardBox!.y + firstCardBox!.height / 2);
  await page.mouse.down();
  await page.mouse.move(reconBox!.x + reconBox!.width / 2, reconBox!.y + 160, { steps: 15 });
  await page.mouse.up();

  await expect.poll(() => getLaneCounts(page)).toMatchObject({
    backlog: initialCounts.backlog - 1,
    recon: 1,
    foothold: 0,
  });

  // Moving a placeholder-IP machine out of Backlog opens the lazy "Assign spawned target IP" modal.
  // Assigning a real IP once here avoids re-prompting on subsequent stage transitions.
  if (hadUnsetIp) {
    const dialog = page.locator('[role="dialog"]');
    await expect(dialog).toBeVisible();
    await dialog.getByLabel(/Target IP Address/i).fill('10.10.150.23');
    await dialog.getByRole('button', { name: /Save target IP/i }).click();
    await expect(dialog).toBeHidden();
  }

  // 2. Drag from the 6-dot GRIP HANDLE in Active recon into empty "Foothold"
  const reconGripBox = await reconLane.locator('button[aria-roledescription="draggable"]').first().boundingBox();
  const footholdBox = await footholdLane.boundingBox();
  expect(reconGripBox).not.toBeNull();
  expect(footholdBox).not.toBeNull();

  await page.mouse.move(reconGripBox!.x + reconGripBox!.width / 2, reconGripBox!.y + reconGripBox!.height / 2);
  await page.mouse.down();
  await page.mouse.move(footholdBox!.x + footholdBox!.width / 2, footholdBox!.y + 160, { steps: 15 });
  await page.mouse.up();

  await expect.poll(() => getLaneCounts(page)).toMatchObject({
    recon: 0,
    foothold: 1,
    root: 0,
  });
  await dismissDialogIfOpen(page);

  // 3. Releasing a card off-board (over the top header) cancels the drop instead of snapping to a lane
  const footholdCardBoxForCancel = await footholdLane.getByTestId('kanban-card').first().boundingBox();
  expect(footholdCardBoxForCancel).not.toBeNull();

  await page.mouse.move(
    footholdCardBoxForCancel!.x + footholdCardBoxForCancel!.width / 2,
    footholdCardBoxForCancel!.y + footholdCardBoxForCancel!.height / 2,
  );
  await page.mouse.down();
  await page.mouse.move(footholdCardBoxForCancel!.x + 40, 20, { steps: 12 });
  await page.mouse.up();

  await expect.poll(() => getLaneCounts(page)).toMatchObject({
    recon: 0,
    foothold: 1,
    root: 0,
  });

  // 4. Drag LEFT from Foothold back into empty "Active recon" (must not snap back to Foothold)
  const footholdCardBox = await footholdLane.getByTestId('kanban-card').first().boundingBox();
  const reconBoxNow = await reconLane.boundingBox();
  expect(footholdCardBox).not.toBeNull();
  expect(reconBoxNow).not.toBeNull();

  await page.mouse.move(footholdCardBox!.x + 20, footholdCardBox!.y + 20);
  await page.mouse.down();
  await page.mouse.move(reconBoxNow!.x + reconBoxNow!.width / 2, reconBoxNow!.y + 160, { steps: 15 });
  await page.mouse.up();

  await expect.poll(() => getLaneCounts(page)).toMatchObject({
    recon: 1,
    foothold: 0,
  });
  await dismissDialogIfOpen(page);

  // 5. At 900x800 (< lg single-lane layout), dragging a card onto the sticky "Foothold" tab moves it there
  await page.setViewportSize({ width: 900, height: 800 });
  const reconTab = page.getByRole('button', { name: /^Active recon\s+\d+$/i });
  await expect(reconTab).toBeVisible();
  await reconTab.click();
  await expect(reconTab).toHaveAttribute('aria-pressed', 'true');

  const narrowCardBox = await reconLane.getByTestId('kanban-card').first().boundingBox();
  const footholdTabBox = await page.getByRole('button', { name: /^Foothold\s+\d+$/i }).boundingBox();
  expect(narrowCardBox).not.toBeNull();
  expect(footholdTabBox).not.toBeNull();

  await page.mouse.move(narrowCardBox!.x + narrowCardBox!.width / 2, narrowCardBox!.y + narrowCardBox!.height / 2);
  await page.mouse.down();
  await page.mouse.move(footholdTabBox!.x + footholdTabBox!.width / 2, footholdTabBox!.y + footholdTabBox!.height / 2, { steps: 15 });
  await page.mouse.up();

  await expect.poll(() => getLaneCounts(page)).toMatchObject({
    recon: 0,
    foothold: 1,
  });
  await dismissDialogIfOpen(page);

  // 6. Clicking a card title (< 5px movement) still opens MachineDetailModal
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(footholdLane.getByTestId('kanban-card').first()).toBeVisible();
  const card = footholdLane.getByTestId('kanban-card').first();
  const gripLabel = await card.locator('button[aria-roledescription="draggable"]').getAttribute('aria-label');
  const machineName = gripLabel?.replace(/^Drag\s+/, '').replace(/\s+to another stage$/, '') ?? '';
  expect(machineName.length).toBeGreaterThan(0);

  await card.getByRole('button', { name: machineName, exact: true }).click();
  const dialog = page.locator('[role="dialog"]');
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText(machineName);

  expect(errors).toEqual([]);
});
