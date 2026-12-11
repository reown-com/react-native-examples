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
  sign: 'sign-message-button',
  disconnect: 'disconnect-button',
};
// Relay round trips and app switches: Maestro waits up to 30s on each.
const wait = { timeout: 30_000 };

const text = {
  dappHome: /AppKit \+ Multichain/,
  walletRow: /^React Native Sample Wallet/,
  connected: /Connected to/,
  signed: /Sign message: success/,
};

// iOS asks before one app opens another by custom scheme (“A” wants to open
// “B”). Accept it if it shows up (Maestro: connect_ios_open_prompt.yaml).
async function acceptOpenPrompt(device: Device, platform: string) {
  if (platform !== 'ios') return;
  try {
    await device.alert('accept');
  } catch {
    // No alert on screen: nothing to accept.
  }
}

// Bring an app forward as it is (Maestro: launchApp with stopApp: false).
async function switchTo(device: Device, platform: string, id: string) {
  await acceptOpenPrompt(device, platform);
  await device.openApp(id);
}

async function approveWalletRequest(screen: Screen) {
  const approve = screen.getByTestId(ids.approve);
  await approve.waitFor(wait);
  await approve.tap();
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

  test('connects, signs a message and disconnects', async ({ device, screen, platform }) => {
    // Pairing + session proposal: pick the featured wallet in the AppKit modal.
    await screen.getByTestId(ids.connect).tap();
    const walletRow = screen.getByText(text.walletRow);
    await walletRow.waitFor(wait);
    await walletRow.tap();
    await switchTo(device, platform, walletId);
    await approveWalletRequest(screen);

    // Session settled on the dApp side.
    await switchTo(device, platform, dappId);
    await screen.getByText(text.connected).waitFor(wait);

    // Sign request (personal_sign).
    const sign = screen.getByTestId(ids.sign);
    await screen.scrollUntilVisible(sign, { timeout: 10_000 });
    await sign.tap();
    await switchTo(device, platform, walletId);
    await approveWalletRequest(screen);

    await switchTo(device, platform, dappId);
    await expect(screen.getByText(text.signed)).toBeVisible(wait);

    // Disconnect.
    const disconnect = screen.getByTestId(ids.disconnect);
    await screen.scrollUntilVisible(disconnect, { timeout: 10_000 });
    await disconnect.tap();

    await expect(screen.getByText(text.connected)).toBeHidden(wait);
  });
});
