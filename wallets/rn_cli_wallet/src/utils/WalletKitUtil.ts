import { WalletKit, IWalletKit, isPaymentLink } from '@reown/walletkit';
import { AppState } from 'react-native';
import { Core, RELAYER_EVENTS } from '@walletconnect/core';
import { ENV } from './env';
import { getMetadata } from './misc';
import { storage } from './storage';
import LogStore, { serializeError } from '@/store/LogStore';

export { isPaymentLink };

export let walletKit: IWalletKit;

export async function createWalletKit(relayerRegionURL: string) {
  const core = new Core({
    projectId: ENV.PROJECT_ID,
    storage,
    relayUrl: relayerRegionURL || undefined,
  });
  // Pay defaults to production, authenticating with the WalletConnect project
  // ID. Other environments (e.g. staging, where new chains land first) run
  // their own credential registry, so they need their own gateway URL and
  // Pay app ID.
  const payApiBaseUrl = ENV.PAY_API_BASE_URL || undefined;
  const payAppId = ENV.PAY_APP_ID || undefined;
  const payConfig = {
    ...(payApiBaseUrl ? { baseUrl: payApiBaseUrl } : {}),
    ...(payAppId ? { appId: payAppId } : {}),
  };
  walletKit = await WalletKit.init({
    core,
    metadata: getMetadata(),
    ...(Object.keys(payConfig).length ? { payConfig } : {}),
  });
  registerRelayDiagnostics(walletKit);

  try {
    const clientId =
      await walletKit.engine.signClient.core.crypto.getClientId();
    LogStore.log('WalletConnect ClientID', 'WalletKitUtil', 'createWalletKit', {
      clientId,
    });
    storage.setItem('WALLETCONNECT_CLIENT_ID', clientId);
  } catch (error) {
    LogStore.error(
      'Failed to set WalletConnect clientId in localStorage',
      'WalletKitUtil',
      'createWalletKit',
      {
        error: serializeError(error),
      },
    );
  }
}

export async function updateSignClientChainId(
  chainId: string,
  address: string,
) {
  // get most recent session
  const sessions = walletKit.getActiveSessions();
  if (!sessions) {
    return;
  }
  const namespace = chainId.split(':')[0];
  Object.values(sessions).forEach(async session => {
    await walletKit.updateSession({
      topic: session.topic,
      namespaces: {
        ...session.namespaces,
        [namespace]: {
          ...session.namespaces[namespace],
          chains: [
            ...new Set(
              [chainId].concat(
                Array.from(session.namespaces[namespace].chains || []),
              ),
            ),
          ],
          accounts: [
            ...new Set(
              [`${chainId}:${address}`].concat(
                Array.from(session.namespaces[namespace].accounts),
              ),
            ),
          ],
        },
      },
    });
    await new Promise(resolve => setTimeout(resolve, 1000));

    const chainChanged = {
      topic: session.topic,
      event: {
        name: 'chainChanged',
        data: parseInt(chainId.split(':')[1], 10),
      },
      chainId: chainId,
    };

    const accountsChanged = {
      topic: session.topic,
      event: {
        name: 'accountsChanged',
        data: [`${chainId}:${address}`],
      },
      chainId,
    };
    await walletKit.emitSessionEvent(chainChanged);
    await walletKit.emitSessionEvent(accountsChanged);
  });
}

/**
 * Record relay connection lifecycle and app foreground/background changes in
 * the app log (Settings → Logs). The SDK logger only keeps errors, so without
 * these a slow publish after returning from the background can't be told
 * apart from a slow relay.
 */
function registerRelayDiagnostics(kit: IWalletKit) {
  const relayer = kit.core.relayer;
  const log = (message: string, data?: Record<string, unknown>) =>
    LogStore.info(message, 'RelayDiagnostics', 'relayer', data);

  relayer.on(RELAYER_EVENTS.connect, () => log('Relay connected'));
  relayer.on(RELAYER_EVENTS.disconnect, () => log('Relay disconnected'));
  relayer.on(RELAYER_EVENTS.connection_stalled, () =>
    log('Relay connection stalled'),
  );
  relayer.on(RELAYER_EVENTS.transport_closed, () =>
    log('Relay transport closed'),
  );
  relayer.on(RELAYER_EVENTS.error, (error: Error) =>
    log('Relay error', { error: serializeError(error) }),
  );
  relayer.on(RELAYER_EVENTS.message, (event: { topic?: string }) =>
    log('Relay message received', { topic: event?.topic?.slice(0, 8) }),
  );
  relayer.on(
    RELAYER_EVENTS.publish,
    (event: { id?: string | number; params?: { tag?: number } }) =>
      log('Relay publish acknowledged', {
        id: event?.id?.toString(),
        tag: event?.params?.tag,
      }),
  );

  AppState.addEventListener('change', state =>
    LogStore.info('App state changed', 'RelayDiagnostics', 'appState', {
      state,
      relayConnected: relayer.connected,
    }),
  );
}

export function formatDomain(url: string | undefined): string {
  if (!url) {
    return 'unknown domain';
  }
  return url.replace(/^https?:\/\//, '').replace(/^www\./, '');
}
