import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

async function enterAsGuest(page: Page) {
  await page.goto('/');
  const guestBtn = page.getByRole('button', { name: /Continue as Guest/i });
  if (await guestBtn.isVisible({ timeout: 1500 }).catch(() => false)) {
    await guestBtn.click();
  }
}

const SAMPLE_PROSE_TXT = [
  'Chapter 1: The Art of Patience',
  '',
  'Observe the board with calm patience before you commit a single pawn to battle. A careless haste invites an inevitable mistake when the enemy waits in silence. When the moment arrives, strike with sharp force and seize the central squares. Seek wisdom in quiet counsel rather than rushing toward an exposed trap. Victory belongs to the mind that balances steady order with bold initiative. Never trade a lasting advantage for a fleeting illusion on the flank.',
].join('\n');

test.describe('Phase 5: Play the Author', () => {
  test('creates an AI opponent from an imported prose book and plays a move against them', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await enterAsGuest(page);
    await page.getByRole('button', { name: /Library & Reader/i }).click();

    // 1. Import a custom prose book
    await page.getByRole('button', { name: /Import Book/i }).click();
    await page.locator('input[type="file"]').setInputFiles({
      name: 'quiet_citadel.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from(SAMPLE_PROSE_TXT, 'utf-8'),
    });

    const authorInput = page.getByRole('dialog').locator('input[type="text"]').nth(1);
    await expect(authorInput).toBeVisible();
    await authorInput.fill('Elena Vance');
    await page.getByRole('button', { name: /Import & Generate Quizzes/i }).click();

    // 2. Click "Challenge the Author" in LibraryReader
    const challengeBtn = page.getByTestId('challenge-author-btn');
    await expect(challengeBtn).toBeVisible({ timeout: 10_000 });
    await challengeBtn.click();

    // 3. ChessArena opens with Elena Vance as the active opponent
    await expect(page.getByText('Elena Vance').first()).toBeVisible();

    const sanInput = page.getByTestId('san-move-input');
    await sanInput.fill('e4');
    await sanInput.press('Enter');
    await expect(page.getByText('2 plies')).toBeVisible({ timeout: 8000 });

    const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
    const blocking = axe.violations.filter(
      (v) => v.impact === 'critical' || v.impact === 'serious'
    );
    expect(blocking).toEqual([]);
    expect(pageErrors).toEqual([]);
  });
});
