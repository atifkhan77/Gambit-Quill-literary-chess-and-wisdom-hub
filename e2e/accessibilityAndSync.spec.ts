import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

async function enterAsGuest(page: Page) {
  await page.goto('/');
  const guestBtn = page.getByRole('button', { name: /Continue as Guest/i });
  if (await guestBtn.isVisible({ timeout: 2000 }).catch(() => false)) {
    await guestBtn.click();
  }
}

test.describe('Accessibility (Axe WCAG AA) & Keyboard-Only Navigation', () => {
  test('passes Axe WCAG A/AA checks (zero serious or critical violations) across all 5 tabs', async ({
    page,
  }) => {
    await enterAsGuest(page);

    const checkTab = async (label: string) => {
      const results = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa'])
        .analyze();
      const blocking = results.violations.filter(
        (v) => v.impact === 'critical' || v.impact === 'serious'
      );
      expect(blocking, `Serious/critical a11y violations on ${label}`).toEqual([]);
    };

    // 1. Sanctuary
    await expect(page.getByRole('heading', { name: /Sharpen the Mind/i })).toBeVisible();
    await checkTab('Sanctuary');

    // 2. Chess Arena
    await page.getByRole('button', { name: /Chess Arena/i }).click();
    await page.getByRole('button', { name: 'Vs. Literary AI' }).first().waitFor();
    await checkTab('Chess Arena');

    // 3. Tactics
    await page.getByRole('button', { name: 'Tactics', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Tactics Trainer' })).toBeVisible();
    await checkTab('Tactics');

    // 4. Library & Reader
    await page.getByRole('button', { name: /Library & Reader/i }).click();
    await expect(page.getByRole('heading', { name: /Library & Book Reader/i })).toBeVisible();
    await checkTab('Library Bookshelf');

    await page.getByRole('button', { name: 'Start Chapter 1' }).first().click();
    await expect(page.getByRole('heading', { name: 'The Architecture of the Center' })).toBeVisible();
    await checkTab('Library Reader');

    // 5. Quote Vault
    await page.getByRole('button', { name: /Quote Vault/i }).click();
    await expect(page.getByRole('heading', { name: 'Quote Vault' })).toBeVisible();
    await checkTab('Quote Vault');
  });

  test('supports keyboard-only arrow navigation, SAN move entry, live announcements, and modal Escape restoration', async ({
    page,
  }) => {
    await enterAsGuest(page);

    // 1. Modal Escape closes dialog and restores focus to trigger
    const aiPill = page.getByTestId('navbar-ai-pill');
    await aiPill.focus();
    await aiPill.click();
    await expect(page.getByTestId('ai-model-manager-modal')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('ai-model-manager-modal')).toHaveCount(0);
    await expect(aiPill).toBeFocused();

    // 2. Keyboard arrow navigation on Chess Arena & algebraic SAN input
    await page.getByRole('button', { name: /Chess Arena/i }).click();
    const e2Square = page.locator('[data-square="e2"]');
    await e2Square.waitFor();
    await e2Square.focus();
    await expect(e2Square).toBeFocused();

    await page.keyboard.press('ArrowRight');
    await expect(page.locator('[data-square="f2"]')).toBeFocused();
    await page.keyboard.press('ArrowUp');
    await expect(page.locator('[data-square="f3"]')).toBeFocused();

    const sanInput = page.getByTestId('san-move-input');
    await sanInput.fill('e4');
    await page.getByTestId('san-move-submit').click();

    await expect(page.getByText('2 plies')).toBeVisible({ timeout: 8000 });
    await expect(page.getByTestId('chess-live-announcer')).not.toBeEmpty();

    // 3. Solve Tactics Puzzle 1 via coordinate/algebraic text entry
    await page.getByRole('button', { name: 'Tactics', exact: true }).click();
    await page.getByTestId('san-move-input').fill('h5f7');
    await page.getByTestId('san-move-submit').click();

    await expect(page.getByText('Tactic Solved!', { exact: true })).toBeVisible();
    await expect(page.getByTestId('tactics-live-announcer')).toContainText(/Solution found/i);
  });
});
