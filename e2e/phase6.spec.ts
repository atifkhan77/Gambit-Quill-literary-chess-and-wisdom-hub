import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

async function enterAsGuest(page: Page, path = '/') {
  await page.goto(path);
  const guestBtn = page.getByRole('button', { name: /Continue as Guest/i });
  if (await guestBtn.isVisible({ timeout: 1500 }).catch(() => false)) {
    await guestBtn.click();
  }
}

test.describe('Phase 6: Quote Cards, Scholar’s Clock & Atmosphere', () => {
  test('generates Quote Card PNG download, toggles Ambient sound in Reader, and passes Axe', async ({
    page,
  }, testInfo) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await enterAsGuest(page);

    // 1. Quote Vault -> Share card triggers PNG download
    await page.getByRole('button', { name: 'Quote Vault' }).click();
    const shareBtn = page.locator('[data-testid^="share-card-"]').first();
    await expect(shareBtn).toBeVisible();
    await shareBtn.click();
    await expect(page.getByText(/Quote card PNG downloaded|Quote card shared/i)).toBeVisible();

    const screenshot = await page.screenshot();
    await testInfo.attach('quote-vault-card', { body: screenshot, contentType: 'image/png' });

    // 2. Library Reader -> Ambient sound toggle + Axe check
    await page.getByRole('button', { name: /Library & Reader/i }).click();
    await page.getByRole('button', { name: 'Start Chapter 1' }).first().click();

    const ambientBtn = page.getByTestId('ambient-toggle-btn');
    await expect(ambientBtn).toBeVisible();
    await ambientBtn.click();
    await expect(page.getByLabel('Ambient sound volume')).toBeVisible();

    const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
    const blocking = axe.violations.filter(
      (v) => v.impact === 'critical' || v.impact === 'serious'
    );
    expect(blocking).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('Scholar’s Clock issues a trivia question at ply 6 across two tabs', async ({ browser }) => {
    const context = await browser.newContext();
    const hostPage = await context.newPage();
    const guestPage = await context.newPage();

    try {
      await enterAsGuest(hostPage, '/?transport=local&profile=host');
      await enterAsGuest(guestPage, '/?transport=local&profile=guest');

      await hostPage.getByRole('button', { name: /Chess Arena/i }).click();
      await hostPage.getByRole('button', { name: /Play a Friend/i }).click();
      await hostPage.getByRole('button', { name: 'white', exact: true }).click();
      await hostPage.getByTestId('scholars-clock-toggle').check();
      await hostPage.getByRole('button', { name: 'Create Room' }).click();

      const roomCode = (await hostPage.getByTestId('room-code-display').innerText()).trim();

      await guestPage.getByRole('button', { name: /Chess Arena/i }).click();
      await guestPage.getByRole('button', { name: /Play a Friend/i }).click();
      await guestPage.getByLabel(/Room Code or Invite URL/i).fill(roomCode);
      await guestPage.getByRole('button', { name: 'Join Room' }).click();

      await expect(hostPage.getByTestId('multiplayer-board')).toBeVisible({ timeout: 10_000 });
      await expect(guestPage.getByTestId('multiplayer-board')).toBeVisible({ timeout: 10_000 });

      const moves: Array<[Page, Page, string]> = [
        [hostPage, guestPage, 'e4'],
        [guestPage, hostPage, 'e5'],
        [hostPage, guestPage, 'Nf3'],
        [guestPage, hostPage, 'Nc6'],
        [hostPage, guestPage, 'Bc4'],
        [guestPage, hostPage, 'Bc5'],
      ];

      for (let i = 0; i < moves.length; i++) {
        const [mover, waiter, san] = moves[i];
        const input = mover.getByTestId('san-move-input');
        await expect(input).toBeEnabled();
        await input.fill(san);
        await input.press('Enter');
        await expect(waiter.getByRole('button', { name: `Moves (${i + 1})` })).toBeVisible();
      }

      await expect(hostPage.getByTestId('scholars-clock-banner')).toBeVisible({ timeout: 10_000 });
      await expect(guestPage.getByTestId('scholars-clock-banner')).toBeVisible({ timeout: 10_000 });

      // Host (White, whose turn it is at ply 6) answers option 0
      await hostPage.getByTestId('scholar-opt-0').click();
      await expect(hostPage.getByTestId('scholars-clock-feedback')).toBeVisible();
      await expect(guestPage.getByTestId('scholars-clock-feedback')).toBeVisible();
    } finally {
      await context.close();
    }
  });
});
