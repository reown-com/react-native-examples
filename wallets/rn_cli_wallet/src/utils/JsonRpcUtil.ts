import type { JsonRpcError } from '@json-rpc-tools/utils';
import { getSdkError } from '@walletconnect/utils';

// Built by hand because formatJsonRpcError throws on codes outside the server
// range, and passing it just the message would send the generic -32000.
export function formatUserRejectedError(id: number): JsonRpcError {
  return { id, jsonrpc: '2.0', error: getSdkError('USER_REJECTED') };
}
