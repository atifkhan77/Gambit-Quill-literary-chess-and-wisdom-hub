import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

async function enterAsGuest(page: Page) {
  await page.goto('/');
  const guestBtn = page.getByRole('button', { name: /Continue as Guest/i });
  if (await guestBtn.isVisible({ timeout: 1500 }).catch(() => false)) {
    await guestBtn.click();
  }
}

test.describe('Phase 3: Review Queue, Achievements & Literary Ranks', () => {
  test('shows Review Queue card on Sanctuary and Achievements + Literary Rank in Profile Modal', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await enterAsGuest(page);

    // 1. Sanctuary displays Review Queue card
    const reviewCard = page.getByTestId('review-queue-card');
    await expect(reviewCard).toBeVisible();
    await expect(reviewCard).toContainText(/Review · 0 due/i);

    // 2. Open Profile Modal and verify Achievements + Literary Rank (Scribe)
    await page.getByTestId('profile-pill-btn').click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText(/Achievements \(0\/12\)/i)).toBeVisible();
    await expect(dialog.getByText(/Rank:\s*Scribe/i)).toBeVisible();

    const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
    const blocking = axe.violations.filter(
      (v) => v.impact === 'critical' || v.impact === 'serious'
    );
    expect(blocking).toEqual([]);

    expect(pageErrors).toEqual([]);
  });
});
