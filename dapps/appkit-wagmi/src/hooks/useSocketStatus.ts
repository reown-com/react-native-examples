import SettingsStore from '@/stores/SettingsStore';
import {useEffect} from 'react';
import {useSnapshot} from 'valtio';
import {RELAYER_EVENTS} from '@walletconnect/core';
import { ToastUtils } from '@/utils/ToastUtils';
import { useProvider } from '@reown/appkit-react-native';

// useProvider() is typed as AppKit's generic Provider. For WalletConnect
// connections it is a UniversalProvider, which exposes the relayer via client.core.
type WithRelayer = {
  client?: {
    core?: {
      relayer: {on: (event: string, listener: () => void) => void};
    };
  };
};

export function useSocketStatus() {
  const {provider} = useProvider();
  const {socketStatus} = useSnapshot(SettingsStore.state);

  useEffect(() => {
    const relayer = (provider as WithRelayer | undefined)?.client?.core?.relayer;
    if (relayer) {
      relayer.on(RELAYER_EVENTS.connect, () => {
        ToastUtils.showSuccessToast('Network connection is restored!');
        SettingsStore.setSocketStatus('connected');
      });
      relayer.on(RELAYER_EVENTS.disconnect, () => {
        ToastUtils.showErrorToast('Network connection lost.', 'Please check your internet connection.');
        SettingsStore.setSocketStatus('disconnected');
      });
      relayer.on(
        RELAYER_EVENTS.connection_stalled,
        () => {
          ToastUtils.showErrorToast('Network connection stalled.', 'Please check your internet connection.');
          SettingsStore.setSocketStatus('stalled');
        },
      );
      relayer.on(
        RELAYER_EVENTS.transport_closed,
        () => {
          ToastUtils.showInfoToast('Network connection closed.');
          SettingsStore.setSocketStatus('closed');
        },
      );
    }
  }, [provider]);

  return socketStatus;
}
