import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

async function enterAsGuest(page: Page) {
  await page.goto('/');
  const guestBtn = page.getByRole('button', { name: /Continue as Guest/i });
  if (await guestBtn.isVisible({ timeout: 1500 }).catch(() => false)) {
    await guestBtn.click();
  }
}

const SAMPLE_MULTI_GAME_PGN = [
  '[Event "Opera Game"]',
  '[White "Paul Morphy"]',
  '[Black "Duke Karl"]',
  '[Result "1-0"]',
  '',
  '1. e4 {Morphy opens the center.} e5 2. Nf3 d6 3. d4 Bg4 4. dxe5 Bxf3 5. Qxf3 dxe5 6. Bc4 Nf6 7. Qb3 Qe7 8. Nc3 c6 9. Bg5 b5 10. Nxb5 cxb5 11. Bxb5+ Nbd7 12. O-O-O Rd8 13. Rxd7 Rxd7 14. Rd1 Qe6 15. Bxd7+ Nxd7 16. Qb8+ Nxb8 17. Rd8# 1-0',
  '',
  '[Event "Scholar Trap"]',
  '[White "A"]',
  '[Black "B"]',
  '[Result "1-0"]',
  '',
  '1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxf7# 1-0',
  '',
  '[Event "Italian Sample"]',
  '[White "C"]',
  '[Black "D"]',
  '[Result "1-0"]',
  '',
  '1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. c3 Nf6 5. d4 exd4 6. cxd4 Bb4+ 7. Nc3 Nxe4 8. O-O Nxc3 9. bxc3 Bxc3 10. Qb3 Bxa1 11. Bxf7+ Kf8 1-0',
].join('\n');

test.describe('Phase 2: Chess Books & PGN Importer', () => {
  test('imports a 3-game PGN, steps inline board with arrow keys, and answers find_move quiz', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await enterAsGuest(page);
    await page.getByRole('button', { name: 'Library' }).click();

    await page.getByRole('button', { name: /Import Book/i }).click();
    await page.locator('input[type="file"]').setInputFiles({
      name: 'three_games.pgn',
      mimeType: 'application/x-chess-pgn',
      buffer: Buffer.from(SAMPLE_MULTI_GAME_PGN, 'utf-8'),
    });

    await expect(page.getByText(/Imported 3 games/i)).toBeVisible();
    await page.getByRole('button', { name: /Import & Generate Quizzes/i }).click();

    // Reader opens on the newly imported PGN book
    const inlineBoard = page.locator('[data-testid^="inline-board-ply-"]').first();
    await expect(inlineBoard).toBeVisible({ timeout: 15_000 });

    const stepIndicator = inlineBoard.getByTestId('inline-board-move-label');
    const initialPlyText = await stepIndicator.innerText();
    await inlineBoard.locator('[tabindex="0"]').focus();
    await page.keyboard.press('ArrowRight');
    await expect(stepIndicator).not.toHaveText(initialPlyText);

    const axeReader = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
    const blockingReader = axeReader.violations.filter(
      (v) => v.impact === 'critical' || v.impact === 'serious'
    );
    expect(blockingReader).toEqual([]);

    // Open Chapter Quiz and answer a find_move question via SAN input
    await page.getByRole('button', { name: /Take Chapter Quiz/i }).click();
    const findMoveBox = page.getByTestId('find-move-question');
    await expect(findMoveBox).toBeVisible();

    const operaWhiteMoves: Record<number, string> = {
      5: 'Qxf3',
      6: 'Bc4',
      7: 'Qb3',
      8: 'Nc3',
      9: 'Bg5',
      10: 'Nxb5',
      11: 'Bxb5+',
      12: 'O-O-O',
      13: 'Rxd7',
      14: 'Rd1',
      15: 'Bxd7+',
      16: 'Qb8+',
      17: 'Rd8#',
    };
    const promptText = await page.getByRole('dialog').locator('h3').innerText();
    const moveMatch = promptText.match(/Move (\d+)/);
    const moveNum = moveMatch ? Number(moveMatch[1]) : 16;
    const sanMove = operaWhiteMoves[moveNum] ?? 'Qb8+';

    const sanInput = findMoveBox.getByTestId('san-move-input');
    await expect(sanInput).toBeVisible();
    await sanInput.fill(sanMove);
    await sanInput.press('Enter');

    await expect(page.getByRole('button', { name: /Next Question|View Results/i })).toBeVisible();
    expect(pageErrors).toEqual([]);
  });
});
