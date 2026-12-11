import { describe, test } from '@e2e-dev/mobile';
import { expect } from 'e2e';

// Single-app smoke: the wallet cold-starts from a clean state and is ready to
// scan (Maestro: flows/connect_launch_wallet.yaml). Runnable without the dApp,
// e.g. against a local debug build: APP_ID=...rnsample.debug.
describe('wallet launch', { tags: ['smoke'] }, () => {
  test('opens on the home screen from a clean state', async ({ app, screen }) => {
    await app.clearState();
    await app.open();

    await expect(screen.getByTestId('button-scan')).toBeVisible({ timeout: 60_000 });
  });
});
