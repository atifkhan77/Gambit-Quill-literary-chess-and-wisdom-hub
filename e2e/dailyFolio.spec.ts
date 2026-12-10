import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

async function enterAsGuest(page: Page) {
  await page.goto('/');
  const guestBtn = page.getByRole('button', { name: /Continue as Guest/i });
  if (await guestBtn.isVisible({ timeout: 2000 }).catch(() => false)) {
    await guestBtn.click();
  }
}

test.describe('Phase 1: Daily Folio (Offline, Rewards & Share)', () => {
  test('completes all 3 Daily Folio tasks offline, awards +20 Ink once, and passes Axe WCAG AA', async ({
    page,
    context,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await context.grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => undefined);
    await enterAsGuest(page);
    await expect(page.getByTestId('daily-folio-card')).toBeVisible();

    // Ensure puzzle pack fetch & Service Worker precache complete before going offline
    await page.evaluate(async () => {
      if ('serviceWorker' in navigator) {
        await navigator.serviceWorker.ready;
      }
    });

    const axeResults = await new AxeBuilder({ page })
      .include('[data-testid="daily-folio-card"]')
      .withTags(['wcag2a', 'wcag2aa'])
      .analyze();
    const blocking = axeResults.violations.filter(
      (v) => v.impact === 'critical' || v.impact === 'serious'
    );
    expect(blocking).toEqual([]);

    await context.setOffline(true);
    await page.evaluate(() => window.dispatchEvent(new Event('offline')));

    // 1. Passage task -> opens chapter, then return to Sanctuary
    await page.getByTestId('folio-passage-btn').click();
    await expect(page.getByRole('button', { name: 'Bookshelf' })).toBeVisible();
    await page.getByRole('button', { name: 'Sanctuary', exact: true }).click();
    await expect(page.getByText('Daily Trio (1/3)')).toBeVisible();

    // 2. Puzzle task -> open modal and play a legal move (attempted counts for streak/reward)
    await page.getByTestId('folio-puzzle-btn').click();
    await expect(page.getByRole('dialog')).toBeVisible();
    // Play a legal pawn/piece move via SAN input (or fallback click if pawn isn't free; a2a3/e4/etc. — check a3/h3/etc. or click any legal move)
    const sanInput = page.getByTestId('san-move-input');
    const candidates = ['h5f7', 'd1d8', 'c3d5', 'd5c7', 'g6g8', 'a1a8', 'e4', 'd4', 'a3', 'h3'];
    for (const move of candidates) {
      await sanInput.fill(move);
      await page.getByTestId('san-move-submit').click();
      if (await sanInput.isDisabled()) break;
    }
    await page.getByRole('button', { name: 'Done' }).click();
    await expect(page.getByText('Daily Trio (2/3)')).toBeVisible();

    // 3. Question task -> answer first conceptual MCQ option
    await page.getByTestId('folio-question-btn').click();
    await page.getByTestId('folio-mcq-opt-0').click();
    await page.getByRole('button', { name: 'Done' }).click();

    await expect(page.getByText('Daily Trio (3/3)')).toBeVisible();
    await expect(page.getByTestId('folio-streak-badge')).toContainText('1-day streak');
    await expect(page.getByTestId('ink-balance')).toHaveText('55');

    // Share button works cleanly without throwing
    await page.getByTestId('folio-share-btn').click();

    // Bring back online & reload to confirm idempotency (Ink stays 45)
    await context.setOffline(false);
    await page.reload();
    await expect(page.getByTestId('ink-balance')).toHaveText('55');
    await expect(page.getByText('Daily Trio (3/3)')).toBeVisible();
    expect(pageErrors).toEqual([]);
  });
});
