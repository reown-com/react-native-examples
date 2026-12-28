import {
  TRON_MAINNET_CHAINS,
  TRON_TEST_CHAINS,
  TRON_SIGNING_METHODS,
} from '@/constants/Tron';
import { getWalletAddressFromParams } from '@/utils/HelperUtil';
import { tronAddresses, tronWallets } from '@/utils/TronWalletUtil';
import LogStore, { serializeError } from '@/store/LogStore';
import { formatJsonRpcResult } from '@json-rpc-tools/utils';
import { SignClientTypes } from '@walletconnect/types';
import { getSdkError } from '@walletconnect/utils';
import { formatUserRejectedError } from '@/utils/JsonRpcUtil';

export async function approveTronRequest(
  requestEvent: SignClientTypes.EventArguments['session_request'],
) {
  const { params, id } = requestEvent;
  const { request } = params;

  try {
    const wallet =
      tronWallets[getWalletAddressFromParams(tronAddresses, params)];

    if (!wallet) {
      throw new Error('Wallet not found for address');
    }

    if (TRON_MAINNET_CHAINS[params.chainId]) {
      wallet.setFullNode(TRON_MAINNET_CHAINS[params.chainId].fullNode);
    } else if (TRON_TEST_CHAINS[params.chainId]) {
      wallet.setFullNode(TRON_TEST_CHAINS[params.chainId].fullNode);
    } else {
      throw new Error('Invalid chain id');
    }

    switch (request.method) {
      case TRON_SIGNING_METHODS.TRON_SIGN_MESSAGE:
        const signedMessage = await wallet.signMessage(request.params.message);
        const res = {
          signature: signedMessage,
        };
        return formatJsonRpcResult(id, res);

      case TRON_SIGNING_METHODS.TRON_SIGN_TRANSACTION:
        // Compatible with both new and old structures
        // New structure : request.params.transaction = transaction
        // Old structure: request.params.transaction = { transaction: transaction }
        const transaction =
          request.params.transaction?.transaction ?? request.params.transaction;
        if (!transaction) {
          throw new Error('Missing transaction parameter');
        }
        const signedTransaction = await wallet.signTransaction(transaction);

        return formatJsonRpcResult(id, signedTransaction);

      case TRON_SIGNING_METHODS.TRON_SEND_TRANSACTION:
        // Accept unsigned transaction, sign it, and broadcast
        const txToSend =
          request.params.transaction?.transaction ?? request.params.transaction;
        if (!txToSend) {
          throw new Error('Missing transaction parameter');
        }
        const signedTxToSend = await wallet.signTransaction(txToSend);
        const sendResult = await wallet.sendTransaction(signedTxToSend);
        return formatJsonRpcResult(id, sendResult);

      default:
        throw new Error(getSdkError('INVALID_METHOD').message);
    }
  } catch (error) {
    LogStore.error(
      `TRON request approval failed: ${
        error instanceof Error ? error.message : 'Unknown error'
      }`,
      'TronRequestHandler',
      'approveTronRequest',
      { error: serializeError(error) },
    );
    throw new Error(
      `Failed to approve TRON request: ${
        error instanceof Error ? error.message : 'Unknown error'
      }`,
    );
  }
}

export function rejectTronRequest(
  request: SignClientTypes.EventArguments['session_request'],
) {
  const { id } = request;

  return formatUserRejectedError(id);
}
