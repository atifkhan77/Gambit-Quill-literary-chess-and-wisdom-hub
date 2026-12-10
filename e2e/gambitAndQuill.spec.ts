import { expect, test, type Page } from '@playwright/test';

async function enterAsGuest(page: Page, path = '/') {
  await page.goto(path);
  const guestBtn = page.getByRole('button', { name: /Continue as Guest/i });
  if (await guestBtn.isVisible({ timeout: 1500 }).catch(() => false)) {
    await guestBtn.click();
  }
}

async function solveBook1Chapter1Quiz(page: Page, verifyPhase8Ui = false) {
  // Q1: Scenario
  if (verifyPhase8Ui) {
    await expect(page.getByTestId('scenario-context-card')).toBeVisible();
  }
  await page.getByTestId('quiz-option-1').click();
  if (verifyPhase8Ui) {
    await page.getByTestId('toggle-passage-proof').click();
    await expect(page.getByTestId('passage-proof-content')).toBeVisible();
    await page.getByTestId('ask-ai-tutor-btn').click();
    await expect(page.getByTestId('ai-tutor-response')).toBeVisible();
  }
  await page.getByRole('button', { name: 'Next Question' }).click();

  // Q2: Conceptual MCQ -> triggers 1.5x Streak badge
  await page.getByTestId('quiz-option-1').click();
  if (verifyPhase8Ui) {
    await expect(page.getByTestId('streak-badge')).toBeVisible();
  }
  await page.getByRole('button', { name: 'Next Question' }).click();

  // Q3: Sequence Order
  if (verifyPhase8Ui) {
    await expect(page.getByTestId('sequence-order-container')).toBeVisible();
  }
  const expectedSequenceSnippets = [
    'Claim central squares',
    'Open bishop diagonals',
    'Coordinate the full army',
  ];
  for (let targetSlot = 0; targetSlot < expectedSequenceSnippets.length - 1; targetSlot++) {
    const snippet = expectedSequenceSnippets[targetSlot];
    for (let currentSlot = targetSlot + 1; currentSlot < expectedSequenceSnippets.length; currentSlot++) {
      const txt = await page.getByTestId(`sequence-item-${currentSlot}`).innerText();
      if (txt.includes(snippet)) {
        for (let step = currentSlot; step > targetSlot; step--) {
          await page.getByTestId(`sequence-up-${step}`).click();
        }
        break;
      }
    }
  }
  await page.getByTestId('lock-order-btn').click();
  await page.getByRole('button', { name: 'Next Question' }).click();

  // Q4: Concept Match
  if (verifyPhase8Ui) {
    await expect(page.getByTestId('concept-match-container')).toBeVisible();
  }
  for (let idx = 0; idx < 3; idx++) {
    await page.getByTestId(`match-left-${idx}`).click();
    await page.locator(`[data-orig-right="${idx}"]`).click();
  }
  await page.getByTestId('check-matches-btn').click();
  await page.getByRole('button', { name: 'View Results' }).click();
}

test.describe('Gambit & Quill E2E Suite', () => {
  test('1. Sanctuary & Initial State across all navigation tabs', async ({ page }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await enterAsGuest(page, '/');

    await expect(page.getByRole('heading', { name: /Sharpen the Mind/i })).toBeVisible();
    await expect(page.getByTestId('ink-balance')).toHaveText('25');
    await expect(page.getByText('Quote of the Day')).toBeVisible();

    await page.getByRole('button', { name: /Library & Reader/i }).click();
    await expect(page.getByRole('heading', { name: /Library & Book Reader/i })).toBeVisible();

    await page.getByRole('button', { name: /Quote Vault/i }).click();
    await expect(page.getByRole('heading', { name: 'Quote Vault' })).toBeVisible();

    await page.getByRole('button', { name: /Chess Arena/i }).click();
    await page.getByRole('button', { name: 'Vs. Literary AI' }).first().waitFor();
    await expect(page.getByText('Choose Literary Opponent')).toBeVisible();

    await page.getByRole('button', { name: 'Tactics', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Tactics Trainer' })).toBeVisible();

    await page.getByRole('button', { name: 'Sanctuary', exact: true }).click();
    await expect(page.getByRole('heading', { name: /Sharpen the Mind/i })).toBeVisible();
    expect(pageErrors).toEqual([]);
  });

  test('2. Reading, Quote Unlocking & Chapter Quiz Economy with persistence', async ({ page }) => {
    await enterAsGuest(page, '/');
    await page.getByRole('button', { name: /Library & Reader/i }).click();

    // Open Book 1 Chapter 1
    await page.getByRole('button', { name: 'Start Chapter 1' }).first().click();
    await expect(page.getByRole('heading', { name: 'The Architecture of the Center' })).toBeVisible();

    // Click inline highlighted quote to collect it
    await page
      .getByRole('button', { name: /He who controls the center does not rush to strike/i })
      .click();
    await expect(page.getByText(/Collected Passage/i)).toBeVisible();

    // Mark as Read (+10 Ink -> 35)
    await page.getByRole('button', { name: /Mark as Read \(\+10 Ink\)/i }).click();
    await expect(page.getByTestId('ink-balance')).toHaveText('35');

    // Take Chapter Quiz (+35 Ink with 1.5x streak -> 70)
    await page.getByRole('button', { name: /Take Chapter Quiz/i }).click();
    await expect(
      page.getByRole('dialog', { name: /Chapter quiz for The Architecture of the Center/i })
    ).toBeVisible();

    await solveBook1Chapter1Quiz(page, true);

    await expect(page.getByRole('heading', { name: 'Chapter Mastered!' })).toBeVisible();
    await expect(page.getByTestId('ink-balance')).toHaveText('70');
    await page.getByRole('button', { name: 'Return to Reader' }).click();
    await expect(page.getByText('Mastered', { exact: true }).first()).toBeVisible();

    // Verify Quote Vault has the unlocked inline quote
    await page.getByRole('button', { name: /Quote Vault/i }).click();
    await expect(
      page.getByText(/He who controls the center does not rush to strike/i)
    ).toBeVisible();

    // Reload and verify Ink & Mastered persistence
    await page.reload();
    await expect(page.getByTestId('ink-balance')).toHaveText('70');
    await page.getByRole('button', { name: /Library & Reader/i }).click();
    await expect(page.getByText('1/3 Chapters Mastered')).toBeVisible();
  });

  test('3. Custom Book Importer (.txt), AI Engine Manager & IndexedDB persistence across reload', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await enterAsGuest(page, '/');
    await page.getByRole('button', { name: /Library & Reader/i }).click();

    // Open AI Engine & Model Manager modal from Navbar sticky header pill and verify zero clipping
    await page.getByTestId('navbar-ai-pill').click();
    await expect(page.getByTestId('ai-model-manager-modal')).toBeVisible();

    const viewport = page.viewportSize()!;
    const headerBox = await page
      .getByRole('heading', { name: /AI Quiz & Literary Tutor Engine/i })
      .boundingBox();
    const doneBox = await page.getByTestId('ai-manager-done-btn').boundingBox();
    expect(headerBox).not.toBeNull();
    expect(doneBox).not.toBeNull();
    expect(headerBox!.y).toBeGreaterThanOrEqual(0);
    expect(doneBox!.y).toBeGreaterThanOrEqual(0);
    expect(doneBox!.y + doneBox!.height).toBeLessThanOrEqual(viewport.height);

    await expect(page.getByTestId('webgpu-status-text')).toBeVisible();
    await page.getByTestId('ai-mode-semantic').click();
    await expect(page.getByTestId('active-ai-tier-label')).toHaveText(/Standard Engine/i);
    await page.getByTestId('ai-mode-auto').click();
    await page.getByTestId('ai-manager-done-btn').click();
    expect(pageErrors).toEqual([]);

    await page.getByRole('button', { name: /\+ Import Book/i }).click();
    await expect(page.getByRole('heading', { name: 'Import Your Own Book' })).toBeVisible();

    const ch1Text =
      'True wisdom grows through deliberate study and calm reflection across every quiet morning. '.repeat(
        18
      );
    const ch2Text =
      'Patience on the chessboard mirrors composure in life; never rush a move without purpose. '.repeat(
        18
      );
    const sampleBook = `# The Brass Folio\nBy Evelyn Cross\n\n## Chapter 1: Quiet Mornings\n${ch1Text}\n\n## Chapter 2: The Endgame Mirror\n${ch2Text}`;

    const fileInput = page.locator('input[type="file"]');
    await fileInput.setInputFiles({
      name: 'brass_folio.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from(sampleBook, 'utf-8'),
    });

    await expect(page.getByText(/Detected Chapters \(2\)/i)).toBeVisible();
    await page.getByRole('button', { name: /Import & Generate Quizzes/i }).click();

    // Should navigate into Reader for Chapter 1 of The Brass Folio
    await expect(page.getByRole('heading', { name: /Chapter 1: Quiet Mornings/i })).toBeVisible();

    // Open generated quiz and verify 3+ questions render
    await page.getByRole('button', { name: /Take Chapter Quiz/i }).click();
    await expect(page.getByText(/Question 1 of/i)).toBeVisible();
    await page.getByRole('button', { name: 'Close quiz' }).click();

    // Reload and confirm IndexedDB persistence
    await page.reload();
    await page.getByRole('button', { name: /Library & Reader/i }).click();
    await expect(page.getByRole('heading', { name: 'The Brass Folio' })).toBeVisible();
  });

  test('4. Chess Arena, Opening Book, Hints, Undo & Game Review', async ({ page }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    await enterAsGuest(page, '/');
    await page.getByRole('button', { name: /Chess Arena/i }).click();

    // Select Sherlock Holmes persona
    await page.getByRole('button', { name: /Sherlock Holmes/i }).click();
    await expect(page.getByTestId('persona-speech-bubble')).toBeVisible();

    // Play 1. e4
    await page.getByRole('button', { name: 'Square e2 White p' }).click();
    await page.getByRole('button', { name: 'Square e4' }).click();

    // Wait for Sherlock Holmes AI response (Move Ledger shows 1. e4 and black reply)
    await expect(page.getByText('2 plies')).toBeVisible({ timeout: 8000 });
    await expect(page.getByTestId('opening-badge')).toBeVisible();

    // Spend 15 Ink on Tactical Hint (25 -> 10)
    await page.getByRole('button', { name: /Tactical Hint/i }).click();
    await expect(page.getByTestId('ink-balance')).toHaveText('10');
    await expect(page.getByText(/Tactical Hint: Play/i)).toBeVisible();

    // Spend 10 Ink on Undo Move (10 -> 0)
    await page.getByRole('button', { name: /Undo Move/i }).click();
    await expect(page.getByTestId('ink-balance')).toHaveText('0');
    await expect(page.getByText('0 plies')).toBeVisible();

    // Play 1. e4 again and wait for AI reply, then Resign and open Game Review
    await page.getByRole('button', { name: 'Square e2 White p' }).click();
    await page.getByRole('button', { name: 'Square e4' }).click();
    await expect(page.getByText('2 plies')).toBeVisible({ timeout: 8000 });

    await page.getByRole('button', { name: 'Resign' }).click();
    await expect(page.getByRole('heading', { name: 'Match Resigned' })).toBeVisible();

    await page.getByRole('button', { name: 'Game Review' }).last().click();
    await expect(page.getByRole('heading', { name: 'Game Review' })).toBeVisible();
    await expect(page.getByTestId('eval-bar')).toBeVisible();
    await expect(page.getByTestId('white-accuracy')).toBeVisible();
    await expect(page.getByTestId('black-accuracy')).toBeVisible();

    // Step backward and forward with move navigation controls
    await page.getByRole('button', { name: 'First move' }).click();
    await expect(page.getByText(/Starting Position/i)).toBeVisible();
    await page.getByRole('button', { name: 'Next move' }).click();
    await expect(page.getByText(/Move 1\. e4/i)).toBeVisible();

    expect(consoleErrors).toEqual([]);
  });

  test('5. Tactics Trainer (+5 Ink & Rating) + Board Theme Unlock', async ({ page }) => {
    await enterAsGuest(page, '/');

    // Solve Mate in 1 puzzle (h5 -> f7)
    await page.getByRole('button', { name: 'Tactics', exact: true }).click();
    await expect(page.getByTestId('tactics-rating')).toHaveText('Rating: 800');

    await page.getByRole('button', { name: 'Puzzle square h5' }).click();
    await page.getByRole('button', { name: 'Puzzle square f7' }).click();

    await expect(page.getByText('Tactic Solved!')).toBeVisible();
    await expect(page.getByTestId('ink-balance')).toHaveText('30');
    await expect(page.getByTestId('tactics-rating')).toHaveText('Rating: 825');

    // Earn 45 Ink by mastering Chapter 1 with streak bonus (+35 Mastery + 10 Read = 75)
    await page.getByRole('button', { name: /Library & Reader/i }).click();
    await page.getByRole('button', { name: 'Start Chapter 1' }).first().click();
    await page.getByRole('button', { name: /Take Chapter Quiz/i }).click();

    await solveBook1Chapter1Quiz(page, false);
    await page.getByRole('button', { name: 'Return to Reader' }).click();
    await expect(page.getByTestId('ink-balance')).toHaveText('75');

    // Unlock Royal Parchment (50 Ink) on Sanctuary
    await page.getByRole('button', { name: 'Sanctuary', exact: true }).click();
    await page.getByRole('button', { name: /Unlock \(50 Ink\)/i }).click();
    await expect(page.getByTestId('ink-balance')).toHaveText('25');
    await expect(page.getByRole('button', { name: 'Equipped' })).toBeVisible();
  });

  test('6. Offline Resilience Check with zero uncaught page errors', async ({ page, context }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await enterAsGuest(page, '/');
    await expect(page.getByRole('heading', { name: /Sharpen the Mind/i })).toBeVisible();

    // Ensure Service Worker offline precache completes before cutting network
    await page.evaluate(async () => {
      if ('serviceWorker' in navigator) {
        await navigator.serviceWorker.ready;
      }
    });

    // Go offline
    await context.setOffline(true);
    await page.evaluate(() => window.dispatchEvent(new Event('offline')));
    await expect(page.getByTestId('offline-badge')).toHaveText(/Offline Ready/i);

    // Play a chess move offline
    await page.getByRole('button', { name: /Chess Arena/i }).click();
    await page.getByRole('button', { name: 'Square e2 White p' }).click();
    await page.getByRole('button', { name: 'Square e4' }).click();
    await expect(page.getByText('2 plies')).toBeVisible({ timeout: 8000 });

    // Read a chapter offline
    await page.getByRole('button', { name: /Library & Reader/i }).click();
    await page.getByRole('button', { name: 'Start Chapter 1' }).first().click();
    await page.getByRole('button', { name: /Mark as Read \(\+10 Ink\)/i }).click();
    await expect(page.getByTestId('ink-balance')).toHaveText('35');

    expect(pageErrors).toEqual([]);
  });
});
