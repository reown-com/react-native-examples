// A rejected request must carry WalletConnect's "user rejected" code (5000).
// With only a message, the dapp gets the generic -32000 instead, which viem
// reads as "invalid input" and answers by sending wallet_sendTransaction.

// The wallets load native and crypto modules that rejecting doesn't need.
jest.mock('../src/utils/BitcoinWalletUtil', () => ({}));
jest.mock('../src/utils/CantonWalletUtil', () => ({}));
jest.mock('../src/utils/EIP155WalletUtil', () => ({}));
jest.mock('../src/utils/SolanaWalletUtil', () => ({}));
jest.mock('../src/utils/StellarWalletUtil', () => ({}));
jest.mock('../src/utils/SuiWalletUtil', () => ({}));
jest.mock('../src/utils/TonWalletUtil', () => ({}));
jest.mock('../src/utils/TronWalletUtil', () => ({}));

import { rejectBitcoinRequest } from '../src/utils/BitcoinRequestHandlerUtil';
import { rejectCantonRequest } from '../src/utils/CantonRequestHandlerUtil';
import { rejectEIP155Request } from '../src/utils/EIP155RequestHandlerUtil';
import { rejectSolanaRequest } from '../src/utils/SolanaRequestHandlerUtil';
import { rejectStellarRequest } from '../src/utils/StellarRequestHandlerUtil';
import { rejectSuiRequest } from '../src/utils/SuiRequestHandlerUtil';
import { rejectTonRequest } from '../src/utils/TonRequestHandlerUtil';
import { rejectTronRequest } from '../src/utils/TronRequestHandlerUtil';

describe('rejecting a request', () => {
  it.each([
    ['Bitcoin', rejectBitcoinRequest],
    ['Canton', rejectCantonRequest],
    ['EIP155', rejectEIP155Request],
    ['Solana', rejectSolanaRequest],
    ['Stellar', rejectStellarRequest],
    ['Sui', rejectSuiRequest],
    ['TON', rejectTonRequest],
    ['Tron', rejectTronRequest],
  ])('%s answers with the user-rejected code', (_chain, reject) => {
    expect(reject({ id: 42 } as Parameters<typeof reject>[0])).toEqual({
      id: 42,
      jsonrpc: '2.0',
      error: { code: 5000, message: 'User rejected.' },
    });
  });
});
