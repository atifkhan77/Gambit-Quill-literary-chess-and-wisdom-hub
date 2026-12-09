import { expect, test } from '@playwright/test';

test.describe('Phase 7: User Auth, Profiles & Private Book Libraries', () => {
  test('isolates private uploaded books and Ink across two accounts on the same browser', async ({
    page,
  }) => {
    await page.goto('/');

    // 1. Register Player 1 (Atif)
    await page.getByRole('button', { name: 'Create Account' }).click();
    await page.locator('#auth-username').fill('Atif');
    await page.locator('#auth-email').fill('atif@example.com');
    await page.locator('#auth-password').fill('secret123');
    await page.getByRole('button', { name: /Create Account \(\+50 Ink\)/i }).click();

    await expect(page.getByTestId('profile-pill-btn')).toContainText('Atif');
    await expect(page.getByTestId('ink-balance')).toHaveText('50');

    // Upload a private custom .txt book for Atif
    await page.getByRole('button', { name: /Library & Reader/i }).click();
    await page.getByRole('button', { name: /\+ Import Book/i }).click();

    const ch1 =
      'Calm tactical observation reveals hidden opportunities on quiet squares before the attack begins. '.repeat(
        18
      );
    const ch2 =
      'Endgame precision turns small structural advantages into decisive victories over time. '.repeat(
        18
      );
    const privateBook = `# Atif Private Monograph\nBy Atif\n\n## Chapter 1: Quiet Squares\n${ch1}\n\n## Chapter 2: Endgame Precision\n${ch2}`;

    await page.locator('input[type="file"]').setInputFiles({
      name: 'atif_monograph.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from(privateBook, 'utf-8'),
    });

    await expect(page.getByText(/Detected Chapters \(2\)/i)).toBeVisible();
    await page.getByRole('button', { name: /Import & Generate Quizzes/i }).click();
    await expect(page.getByRole('heading', { name: /Chapter 1: Quiet Squares/i })).toBeVisible();

    // Go back to Bookshelf and verify Atif Private Monograph is listed
    await page.getByRole('button', { name: 'Bookshelf' }).click();
    await expect(page.getByRole('heading', { name: 'Atif Private Monograph' })).toBeVisible();

    // 2. Sign out and register Player 2 (GuestTwo)
    await page.getByTestId('profile-pill-btn').click();
    await page.getByRole('button', { name: 'Sign Out' }).click();
    await expect(page.getByRole('heading', { name: 'Gambit & Quill' })).toBeVisible();

    await page.getByRole('button', { name: 'Create Account' }).click();
    await page.locator('#auth-username').fill('GuestTwo');
    await page.locator('#auth-email').fill('two@example.com');
    await page.locator('#auth-password').fill('secret123');
    await page.getByRole('button', { name: /Create Account \(\+50 Ink\)/i }).click();

    await expect(page.getByTestId('profile-pill-btn')).toContainText('GuestTwo');
    await expect(page.getByTestId('ink-balance')).toHaveText('50');

    // Player 2 must NOT see Player 1's private book
    await page.getByRole('button', { name: /Library & Reader/i }).click();
    await expect(page.getByRole('heading', { name: 'The Art of Quiet Strategy' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Atif Private Monograph' })).toHaveCount(0);

    // 3. Sign out as GuestTwo and sign back in as Atif
    await page.getByTestId('profile-pill-btn').click();
    await page.getByRole('button', { name: 'Sign Out' }).click();

    await page.locator('#auth-email').fill('atif@example.com');
    await page.locator('#auth-password').fill('secret123');
    await page.locator('form').getByRole('button', { name: 'Sign In' }).click();

    await expect(page.getByTestId('profile-pill-btn')).toContainText('Atif');
    await expect(page.getByTestId('ink-balance')).toHaveText('50');
    await page.getByRole('button', { name: /Library & Reader/i }).click();
    await expect(page.getByRole('heading', { name: 'Atif Private Monograph' })).toBeVisible();
  });
});
