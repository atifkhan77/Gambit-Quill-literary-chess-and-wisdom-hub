import { expect, test } from '@playwright/test';

test.describe('Phase 5 & 6: Real-Time Two-Tab Multiplayer, Seat Lock & Guest Ink Guard', () => {
  test('enforces single-seat ROOM_FULL, supports seat-token reconnect, and restricts online Ink to signed-in accounts', async ({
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

    // Play 1. e4 e5
    await hostPage.getByRole('button', { name: 'Online Square e2 White p' }).click();
    await hostPage.getByRole('button', { name: 'Online Square e4' }).click();
    await expect(guestPage.getByRole('button', { name: 'Moves (1)' })).toBeVisible();

    await guestPage.getByRole('button', { name: 'Online Square e7 Black p' }).click();
    await guestPage.getByRole('button', { name: 'Online Square e5' }).click();
    await expect(hostPage.getByRole('button', { name: 'Moves (2)' })).toBeVisible();

    // 3rd tab attempting to hijack the occupied room receives ROOM_FULL rejection
    const intruderPage = await context.newPage();
    intruderPage.on('pageerror', (e) => errors.push(`intruder: ${e.message}`));
    await intruderPage.goto('/?transport=local&profile=intruder');
    const intruderGuestBtn = intruderPage.getByRole('button', { name: /Continue as Guest/i });
    if (await intruderGuestBtn.isVisible({ timeout: 1500 }).catch(() => false)) {
      await intruderGuestBtn.click();
    }
    await intruderPage.getByRole('button', { name: /Chess Arena/i }).click();
    await intruderPage.getByRole('button', { name: /Play a Friend/i }).click();
    await intruderPage.getByLabel(/Room Code or Invite URL/i).fill(roomCode);
    await intruderPage.getByRole('button', { name: 'Join Room' }).click();

    await expect(intruderPage.getByTestId('mp-error-banner')).toContainText(/Room is full/i);
    await intruderPage.close();

    // Seated Guest reloads & rejoins with its persisted sessionStorage seat token -> board restores
    await guestPage.goto(`/?transport=local&profile=guest&join=${roomCode}`);
    const rejoinGuestAuth = guestPage.getByRole('button', { name: /Continue as Guest/i });
    if (await rejoinGuestAuth.isVisible({ timeout: 1000 }).catch(() => false)) {
      await rejoinGuestAuth.click();
    }
    await guestPage.getByRole('button', { name: 'Join Room' }).click();
    await expect(guestPage.getByTestId('multiplayer-board')).toBeVisible();
    await expect(guestPage.getByRole('button', { name: 'Moves (2)' })).toBeVisible();

    // Continue with 2. Nf3 Nc6
    await hostPage.getByRole('button', { name: 'Online Square g1 White knight' }).click();
    await hostPage.getByRole('button', { name: 'Online Square f3' }).click();
    await expect(guestPage.getByRole('button', { name: 'Moves (3)' })).toBeVisible();

    await guestPage.getByRole('button', { name: 'Online Square b8 Black knight' }).click();
    await guestPage.getByRole('button', { name: 'Online Square c6' }).click();
    await expect(hostPage.getByRole('button', { name: 'Moves (4)' })).toBeVisible();

    // Exchange chat message
    await hostPage.getByRole('button', { name: /Chat & Quotes/i }).click();
    await hostPage.getByPlaceholder('Write a message...').fill('Good game ahead!');
    await hostPage.getByRole('button', { name: 'Send message' }).click();
    await guestPage.getByRole('button', { name: /Chat & Quotes/i }).click();
    await expect(guestPage.getByText('Good game ahead!')).toBeVisible();

    // Host resigns -> Guest/local profiles receive 0 online Ink with clear sign-in guidance
    await hostPage.getByRole('button', { name: /Moves \(4\)/i }).click();
    await hostPage.getByRole('button', { name: 'Resign Match' }).click();
    await hostPage.getByRole('button', { name: 'Yes, Resign' }).click();

    await expect(hostPage.getByTestId('settled-ink-banner')).toContainText(
      /Sign in to earn Ink from online games/i
    );
    await expect(guestPage.getByTestId('settled-ink-banner')).toContainText(
      /Sign in to earn Ink from online games/i
    );
    await expect(hostPage.getByTestId('ink-balance')).toHaveText('25');
    await expect(guestPage.getByTestId('ink-balance')).toHaveText('25');

    // Reload and confirm usernames remain isolated/persisted without unearned Ink
    await hostPage.reload();
    await expect(hostPage.getByTestId('ink-balance')).toHaveText('25');

    expect(errors).toEqual([]);
  });
});
