import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

async function enterAsGuest(page: Page) {
  await page.goto('/');
  const guestBtn = page.getByRole('button', { name: /Continue as Guest/i });
  if (await guestBtn.isVisible({ timeout: 1500 }).catch(() => false)) {
    await guestBtn.click();
  }
}

test.describe('Phase 4: Game Chronicles & Chapter Challenges', () => {
  test('writes a Game Chronicle from Game Review and opens it in Library with working boards', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await enterAsGuest(page);

    // 1. Play 1. e4 in Chess Arena, resign, and open Game Review
    await page.getByRole('button', { name: 'Chess Arena' }).click();
    const sanInput = page.getByTestId('san-move-input');
    await sanInput.fill('e4');
    await sanInput.press('Enter');
    await expect(page.getByText('2 plies')).toBeVisible({ timeout: 8000 });

    const resignBtn = page.getByRole('button', { name: 'Resign' });
    await resignBtn.click();
    await expect(page.getByRole('heading', { name: 'Match Resigned' })).toBeVisible();
    await page.getByRole('button', { name: 'Game Review' }).last().click();

    // 2. Click "Write the Chronicle"
    const writeBtn = page.getByTestId('write-chronicle-btn');
    await expect(writeBtn).toBeVisible();
    await writeBtn.click();

    // 3. Opens in LibraryReader on "My Chronicles" with InlineGameBoard
    await expect(page.getByText(/My Chronicles/i).first()).toBeVisible({ timeout: 10_000 });
    const inlineBoard = page.locator('[data-testid^="inline-board-ply-"]').first();
    await expect(inlineBoard).toBeVisible();

    const stepLabel = inlineBoard.getByTestId('inline-board-move-label');
    const before = await stepLabel.innerText();
    await inlineBoard.locator('[tabindex="0"]').focus();
    await page.keyboard.press('ArrowLeft');
    await expect(stepLabel).not.toHaveText(before);

    expect(pageErrors).toEqual([]);
  });

  test('unlocks Chapter Challenge after marking a seed chapter Read and passes Axe WCAG AA', async ({
    page,
  }) => {
    await enterAsGuest(page);
    await page.getByRole('button', { name: /Library & Reader/i }).click();
    await page.getByRole('button', { name: 'Start Chapter 1' }).first().click();

    const challengeCard = page.getByTestId('chapter-challenge-card');
    await expect(challengeCard).toBeVisible();
    await expect(challengeCard).toContainText(/Mark this chapter as Read to unlock/i);

    await page.getByRole('button', { name: /Mark as Read/i }).click();
    await expect(challengeCard.getByTestId('san-move-input')).toBeVisible();

    const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
    const blocking = axe.violations.filter(
      (v) => v.impact === 'critical' || v.impact === 'serious'
    );
    expect(blocking).toEqual([]);
  });
});
