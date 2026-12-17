jest.mock('../src/store/LogStore', () => ({
  __esModule: true,
  default: { info: jest.fn(), warn: jest.fn(), error: jest.fn() },
}));

jest.mock('../src/store/SettingsStore', () => ({
  __esModule: true,
  default: {
    state: {
      walletReadiness: {
        eip155: 'ready',
        sui: 'ready',
        ton: 'ready',
        tron: 'ready',
        canton: 'ready',
        solana: 'ready',
        bip122: 'ready',
        stellar: 'ready',
      },
    },
    setEIP155Address: jest.fn(),
    setWallet: jest.fn(),
    setWalletReadiness: jest.fn(),
  },
}));

jest.mock('../src/store/ModalStore', () => ({
  __esModule: true,
  default: { state: { open: false } },
}));

jest.mock('../src/utils/EIP155WalletUtil', () => ({
  createOrRestoreEIP155Wallet: jest.fn(),
}));

import {
  ensureWalletReady,
  prewarmWalletsForChainIds,
  startBackgroundWalletRestoration,
  WALLET_NAMESPACES,
} from '../src/utils/WalletInitializationUtil';
import SettingsStore from '../src/store/SettingsStore';
import ModalStore from '../src/store/ModalStore';
import { createOrRestoreEIP155Wallet } from '../src/utils/EIP155WalletUtil';

const mockedCreateOrRestoreEIP155Wallet = jest.mocked(
  createOrRestoreEIP155Wallet,
);

async function flushPromises() {
  await Promise.resolve();
  await Promise.resolve();
}

describe('background wallet restoration', () => {
  const idleCallbacks: IdleRequestCallback[] = [];
  const originalRequestIdleCallback = globalThis.requestIdleCallback;

  beforeAll(() => {
    globalThis.requestIdleCallback = jest.fn(callback => {
      idleCallbacks.push(callback);
      return idleCallbacks.length;
    });
  });

  beforeEach(() => {
    jest.useFakeTimers();
    idleCallbacks.length = 0;
    for (const namespace of WALLET_NAMESPACES) {
      SettingsStore.state.walletReadiness[namespace] = 'ready';
    }
    ModalStore.state.open = false;
    jest.clearAllMocks();
  });

  afterAll(() => {
    globalThis.requestIdleCallback = originalRequestIdleCallback;
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('uses the wallet map returned after the lazy EIP155 module initializes', async () => {
    const wallet = { getAddress: jest.fn() };
    mockedCreateOrRestoreEIP155Wallet.mockResolvedValue({
      eip155Addresses: ['0xabc'],
      eip155Wallets: { '0xabc': wallet } as never,
    });
    SettingsStore.state.walletReadiness.eip155 = 'idle';

    await ensureWalletReady('eip155');

    expect(SettingsStore.setEIP155Address).toHaveBeenCalledWith('0xabc');
    expect(SettingsStore.setWallet).toHaveBeenCalledWith(wallet);
  });

  it('waits for the startup grace period and schedules one namespace per idle turn, with a gap between restores', async () => {
    startBackgroundWalletRestoration();

    expect(idleCallbacks).toHaveLength(0);
    jest.advanceTimersByTime(749);
    expect(idleCallbacks).toHaveLength(0);
    jest.advanceTimersByTime(1);
    expect(idleCallbacks).toHaveLength(1);

    for (let index = 0; index < WALLET_NAMESPACES.length; index += 1) {
      const callback = idleCallbacks.shift();
      expect(callback).toBeDefined();
      callback?.({ didTimeout: false, timeRemaining: () => 50 });
      await flushPromises();

      // The next restore is not queued in the same turn as the previous one.
      expect(idleCallbacks).toHaveLength(0);
      jest.advanceTimersByTime(100);

      expect(idleCallbacks).toHaveLength(
        index === WALLET_NAMESPACES.length - 1 ? 0 : 1,
      );
    }
  });

  it('holds background restores while a modal is open', async () => {
    // Background restoration starts once per module; use a fresh copy.
    let util!: typeof import('../src/utils/WalletInitializationUtil');
    let modalState!: { open: boolean };
    let settings!: typeof SettingsStore;
    let restoreEIP155!: jest.Mock;
    jest.isolateModules(() => {
      util = require('../src/utils/WalletInitializationUtil');
      modalState = require('../src/store/ModalStore').default.state;
      settings = require('../src/store/SettingsStore').default;
      restoreEIP155 =
        require('../src/utils/EIP155WalletUtil').createOrRestoreEIP155Wallet;
    });
    restoreEIP155.mockResolvedValue({
      eip155Addresses: ['0xabc'],
      eip155Wallets: { '0xabc': { getAddress: jest.fn() } },
    });
    settings.state.walletReadiness.eip155 = 'idle';
    modalState.open = true;

    util.startBackgroundWalletRestoration();
    jest.advanceTimersByTime(750);
    idleCallbacks.shift()?.({ didTimeout: false, timeRemaining: () => 50 });
    await flushPromises();
    expect(restoreEIP155).not.toHaveBeenCalled();

    // Still open: the same namespace is retried later, not skipped.
    jest.advanceTimersByTime(500);
    expect(idleCallbacks).toHaveLength(1);

    // Closed, but a dapp usually follows up right away: keep holding briefly.
    modalState.open = false;
    idleCallbacks.shift()?.({ didTimeout: false, timeRemaining: () => 50 });
    await flushPromises();
    expect(restoreEIP155).not.toHaveBeenCalled();

    jest.advanceTimersByTime(2000);
    idleCallbacks.shift()?.({ didTimeout: false, timeRemaining: () => 50 });
    await flushPromises();
    expect(restoreEIP155).toHaveBeenCalledTimes(1);
  });

  it('prewarms only the signers a proposal requests, skipping ready ones', async () => {
    mockedCreateOrRestoreEIP155Wallet.mockResolvedValue({
      eip155Addresses: ['0xabc'],
      eip155Wallets: { '0xabc': { getAddress: jest.fn() } } as never,
    });
    SettingsStore.state.walletReadiness.eip155 = 'idle';
    // Already restored: must not be restored again.
    SettingsStore.state.walletReadiness.sui = 'ready';
    // The background queue is held while the proposal modal is open.
    ModalStore.state.open = true;

    const done = prewarmWalletsForChainIds([
      'eip155:1',
      'eip155:137',
      'sui:mainnet',
      'unknown:1',
    ]);
    await flushPromises();
    expect(mockedCreateOrRestoreEIP155Wallet).toHaveBeenCalledTimes(1);
    expect(SettingsStore.setWalletReadiness).not.toHaveBeenCalledWith(
      'sui',
      expect.anything(),
    );

    await jest.runAllTimersAsync();
    await done;
  });
});
