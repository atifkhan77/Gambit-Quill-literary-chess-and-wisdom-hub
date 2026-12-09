import { expect, test } from '@playwright/test';

test.describe('Phase 5 & 6: Real-Time Two-Tab Multiplayer & Idempotent Ink Settlement', () => {
  test('Host and Guest set custom profiles, play >=4 plies, chat, settle Ink once, and persist across reload', async ({
    context,
  }) => {
    const hostPage = await context.newPage();
    const guestPage = await context.newPage();

    const errors: string[] = [];
    hostPage.on('pageerror', (e) => errors.push(`host: ${e.message}`));
    guestPage.on('pageerror', (e) => errors.push(`guest: ${e.message}`));

    // Isolated profile slots over local BroadcastChannel transport
    await hostPage.goto('/?transport=local&profile=host');
    await hostPage.getByRole('button', { name: /Continue as Guest/i }).click();
    await guestPage.goto('/?transport=local&profile=guest');
    await guestPage.getByRole('button', { name: /Continue as Guest/i }).click();

    // Host sets username "GrandmasterAtif"
    await hostPage.getByTestId('profile-pill-btn').click();
    await hostPage.locator('#profile-username-input').fill('GrandmasterAtif');
    await hostPage.getByRole('button', { name: 'Save Profile' }).click();
    await hostPage.getByRole('button', { name: 'Close profile modal' }).click();

    // Guest sets username "Challenger"
    await guestPage.getByTestId('profile-pill-btn').click();
    await guestPage.locator('#profile-username-input').fill('Challenger');
    await guestPage.getByRole('button', { name: 'Save Profile' }).click();
    await guestPage.getByRole('button', { name: 'Close profile modal' }).click();

    // Host creates Casual room as White
    await hostPage.getByRole('button', { name: /Chess Arena/i }).click();
    await hostPage.getByRole('button', { name: /Play a Friend/i }).click();
    await hostPage.getByRole('button', { name: 'Casual (No Clock)' }).click();
    await hostPage.getByRole('button', { name: 'white', exact: true }).click();
    await hostPage.getByRole('button', { name: 'Create Room' }).click();

    const codeLocator = hostPage.getByTestId('room-code-display');
    await expect(codeLocator).toBeVisible();
    const roomCode = (await codeLocator.innerText()).trim();
    expect(roomCode).toHaveLength(6);

    // Guest joins using Room Code
    await guestPage.getByRole('button', { name: /Chess Arena/i }).click();
    await guestPage.getByRole('button', { name: /Play a Friend/i }).click();
    await guestPage.getByLabel(/Room Code or Invite URL/i).fill(roomCode);
    await guestPage.getByRole('button', { name: 'Join Room' }).click();

    // Both boards render with opponent's real profile badge
    await expect(hostPage.getByTestId('multiplayer-board')).toBeVisible();
    await expect(guestPage.getByTestId('multiplayer-board')).toBeVisible();
    await expect(hostPage.getByText(/Challenger \(1200\)/)).toBeVisible();
    await expect(guestPage.getByText(/GrandmasterAtif \(1200\)/)).toBeVisible();

    // Play 4 plies (1. e4 e5 2. Nf3 Nc6) so match qualifies for Ink rewards
    await hostPage.getByRole('button', { name: 'Online Square e2 White p' }).click();
    await hostPage.getByRole('button', { name: 'Online Square e4' }).click();
    await expect(guestPage.getByRole('button', { name: 'Moves (1)' })).toBeVisible();

    await guestPage.getByRole('button', { name: 'Online Square e7 Black p' }).click();
    await guestPage.getByRole('button', { name: 'Online Square e5' }).click();
    await expect(hostPage.getByRole('button', { name: 'Moves (2)' })).toBeVisible();

    await hostPage.getByRole('button', { name: 'Online Square g1 White n' }).click();
    await hostPage.getByRole('button', { name: 'Online Square f3' }).click();
    await expect(guestPage.getByRole('button', { name: 'Moves (3)' })).toBeVisible();

    await guestPage.getByRole('button', { name: 'Online Square b8 Black n' }).click();
    await guestPage.getByRole('button', { name: 'Online Square c6' }).click();
    await expect(hostPage.getByRole('button', { name: 'Moves (4)' })).toBeVisible();

    // Exchange chat message
    await hostPage.getByRole('button', { name: /Chat & Quotes/i }).click();
    await hostPage.getByPlaceholder('Write a message...').fill('Good game ahead!');
    await hostPage.getByRole('button', { name: 'Send message' }).click();
    await guestPage.getByRole('button', { name: /Chat & Quotes/i }).click();
    await expect(guestPage.getByText('Good game ahead!')).toBeVisible();

    // Host resigns -> Host gets +5 Ink (25 -> 30), Guest wins and gets +15 Ink (25 -> 40)
    await hostPage.getByRole('button', { name: /Moves \(4\)/i }).click();
    await hostPage.getByRole('button', { name: 'Resign Match' }).click();
    await hostPage.getByRole('button', { name: 'Yes, Resign' }).click();

    await expect(hostPage.getByTestId('settled-ink-banner')).toContainText('+5 Ink Credited');
    await expect(guestPage.getByTestId('settled-ink-banner')).toContainText('+15 Ink Credited');
    await expect(hostPage.getByTestId('ink-balance')).toHaveText('30');
    await expect(guestPage.getByTestId('ink-balance')).toHaveText('40');

    // Reload both tabs and confirm Ink & username persist
    await hostPage.reload();
    await guestPage.reload();
    await expect(hostPage.getByTestId('ink-balance')).toHaveText('30');
    await expect(guestPage.getByTestId('ink-balance')).toHaveText('40');
    await expect(hostPage.getByTestId('profile-pill-btn')).toContainText('GrandmasterAtif');
    await expect(guestPage.getByTestId('profile-pill-btn')).toContainText('Challenger');

    expect(errors).toEqual([]);
  });
});
