import type { E2EConfig } from 'e2e';
import { mobile } from '@e2e-dev/mobile';

// Spike: the Maestro "connect" suite (.maestro/connect_*.yaml) ported to e2e.
// Locator-only, so no `agents` block and no model key.
//
// The pinned app is the wallet (APP_ID, same env as Maestro). The dApp
// (DAPP_APP_ID) is driven with device.openApp() inside the test, like the
// Maestro flows do with launchApp/appId.
//
// Env:
//   APP_ID           wallet bundle id / package (default: internal build)
//   APP_PATH         wallet .app / .apk; needed by clearState on iOS
//   DAPP_APP_ID      dApp bundle id / package (default: internal build)
//   DAPP_APP_PATH    dApp .app / .apk, reinstalled per test for a clean state
//   E2E_IOS_DEVICE   simulator name or UDID (default: any booted iPhone)
//   E2E_ANDROID_DEVICE emulator serial (default: any booted emulator)

const walletId = process.env.APP_ID ?? 'com.walletconnect.web3wallet.rnsample.internal';
// On iOS app.clearState() uninstalls the wallet and reinstalls it from
// appPath: without it the first clearState leaves no wallet on the simulator.
// CI's walletkit-build-and-maestro action exports APP_PATH.
const walletPath = process.env.APP_PATH;

export default {
  tests: ['tests/**/*.e2e.ts'],
  targets: [
    {
      name: 'ios',
      engine: mobile({ platform: 'ios', device: process.env.E2E_IOS_DEVICE }),
      app: { bundleId: walletId, appPath: walletPath, permissions: 'all' },
    },
    {
      name: 'android',
      engine: mobile({ platform: 'android', device: process.env.E2E_ANDROID_DEVICE }),
      app: { bundleId: walletId, appPath: walletPath, permissions: 'all' },
    },
  ],
  workers: 1,
  // Cold starts on a contended CI simulator/emulator are slow (Maestro waits 45s).
  timeout: 240_000,
  launchTimeout: 120_000,
  // Each wait/assertion passes its own timeout: `expect.timeout` in config
  // needs e2e 0.27.
  reporters: ['list', 'junit'],
  video: 'retain-on-failure',
  trace: 'retain-on-failure',
} satisfies E2EConfig;
