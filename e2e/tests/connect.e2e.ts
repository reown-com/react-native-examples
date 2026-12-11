import { describe, test, type Device } from '@e2e-dev/mobile';
import { expect, type Screen } from 'e2e';

// Port of .maestro/connect_approve_sign.yaml (SLO 2 critical path):
// dApp -> pairing -> session proposal -> wallet approves -> session settled
// -> sign request approved -> disconnect.
//
// The wallet is the target's pinned app (e2e.config.ts). The dApp is a second
// app, driven with device.openApp(); its clean state comes from a reinstall
// (DAPP_APP_PATH), since app.clearState() only covers the pinned app.

const walletId = process.env.APP_ID ?? 'com.walletconnect.web3wallet.rnsample.internal';
const dappId = process.env.DAPP_APP_ID ?? 'com.walletconnect.web3modal.rnsample.internal';
const dappPath = process.env.DAPP_APP_PATH;

const ids = {
  walletReady: 'button-scan',
  approve: 'wallet-request-approve',
  connect: 'connect-button',
  allWallets: 'all-wallets',
  sign: 'sign-message-button',
  disconnect: 'disconnect-button',
};
// Relay round trips and app switches: Maestro waits up to 30s on each.
const wait = { timeout: 30_000 };
// The AppKit modal's slide-up animation.
const modalSettleMs = 1_000;

const text = {
  dappHome: /AppKit \+ Multichain/,
  walletRow: /^React Native Sample Wallet/,
  connected: /Connected to/,
  signed: /Sign message: success/,
};

// No iOS "wants to open" prompt shows up on CI's simulator (the wallet gets
// the request without one). Probing for it with device.alert() on a screen
// without an alert left the iOS runner busy past its watchdog, failing the
// next tap, so it is not probed: if a prompt ever shows, the next wait fails
// with it on the trace.

// Bring an app forward as it is (Maestro: launchApp with stopApp: false).
async function switchTo(device: Device, id: string) {
  await device.openApp(id);
}

// After a tap that sends a request, the dApp deep links to the wallet by
// itself a moment later. Opening the wallet before that puts the dApp in the
// background, where iOS drops its deep link, so the request never arrives.
// Give the dApp time to send it (Maestro waits up to 10s for the same thing),
// then take the session over to the wallet, which is in front by then.
const dappDeepLinkMs = 4_000;
async function goToWallet(device: Device) {
  await new Promise((resolve) => setTimeout(resolve, dappDeepLinkMs));
  await switchTo(device, walletId);
}

type Locator = ReturnType<Screen['getByTestId']>;

// Right after the dApp opens, its tab bar reports a frame covering the whole
// screen for a moment, and e2e refuses the tap ("covered by the toolbar").
// Retry only that error, for a few seconds.
async function tap(locator: Locator) {
  const deadline = Date.now() + 10_000;
  for (;;) {
    try {
      return await locator.tap();
    } catch (error) {
      const covered = error instanceof Error && error.message.includes('is covered by another visible element');
      if (!covered || Date.now() > deadline) throw error;
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
  }
}

async function approveWalletRequest(screen: Screen) {
  const approve = screen.getByTestId(ids.approve);
  await approve.waitFor(wait);
  await tap(approve);
  await approve.waitFor({ state: 'hidden', ...wait });
}

describe('walletkit connect', { tags: ['connect'] }, () => {
  test.beforeEach(async ({ app, device, screen }) => {
    // Wallet: cold start from a clean state, ready before it gets a pairing URI.
    await app.clearState();
    await app.open();
    await screen.getByTestId(ids.walletReady).waitFor({ timeout: 45_000 });

    // dApp: clean install, then launch to its home screen.
    // `app` is required: without it reinstall removes the pinned app (the wallet).
    if (dappPath) await device.installApp(dappPath, { app: dappId, reinstall: true });
    await device.openApp(dappId, { relaunch: true, permissions: 'all' });
    await screen.getByText(text.dappHome).waitFor({ timeout: 45_000 });
    await screen.getByTestId(ids.connect).waitFor(wait);
  });

  test('connects, signs a message and disconnects', async ({ device, screen }) => {
    // Pairing + session proposal: pick the featured wallet in the AppKit modal.
    await tap(screen.getByTestId(ids.connect));
    // The modal slides up and its wallet list fills in after the rows are
    // already in the tree: a tap aimed then lands on the next row ("My
    // Wallet", not installed). Wait for the last row, then for the slide.
    await screen.getByTestId(ids.allWallets).waitFor(wait);
    await new Promise((resolve) => setTimeout(resolve, modalSettleMs));
    const walletRow = screen.getByText(text.walletRow);
    await walletRow.waitFor(wait);
    await tap(walletRow);
    await goToWallet(device);
    await approveWalletRequest(screen);

    // Session settled on the dApp side.
    await switchTo(device, dappId);
    await screen.getByText(text.connected).waitFor(wait);

    // Sign request (personal_sign).
    const sign = screen.getByTestId(ids.sign);
    await screen.scrollUntilVisible(sign, { timeout: 10_000 });
    await tap(sign);
    await goToWallet(device);
    await approveWalletRequest(screen);

    await switchTo(device, dappId);
    await expect(screen.getByText(text.signed)).toBeVisible(wait);

    // Disconnect.
    const disconnect = screen.getByTestId(ids.disconnect);
    await screen.scrollUntilVisible(disconnect, { timeout: 10_000 });
    await tap(disconnect);

    await expect(screen.getByText(text.connected)).toBeHidden(wait);
  });
});
