jest.mock('../src/store/LogStore', () => ({
  __esModule: true,
  default: { info: jest.fn(), warn: jest.fn(), error: jest.fn() },
}));

// ESM-only and used just for schnorr signing, which these tests don't cover.
jest.mock('@noble/secp256k1', () => ({ schnorr: {}, hashes: {} }));

import * as bip39 from 'bip39';
import * as bitcoin from 'bitcoinjs-lib';
import * as ecc from '@bitcoinerlab/secp256k1';
import BIP32Factory from 'bip32';

import BitcoinLib from '../src/lib/BitcoinLib';
import { BIP122_MAINNET_CAIP2 } from '../src/constants/Bitcoin';

const MNEMONIC =
  'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about';

// Reference derivation: the full path from the root for every address, as the
// library did before it cached the parent node.
function expectedAddresses(taproot: boolean): string[] {
  const root = BIP32Factory(ecc).fromSeed(bip39.mnemonicToSeedSync(MNEMONIC));
  return Array.from({ length: 20 }, (_, index) => {
    const child = root.derivePath(`m/${taproot ? 86 : 84}'/0'/0'/0/${index}`);
    return taproot
      ? bitcoin.payments.p2tr({
          pubkey: child.publicKey.slice(1),
          network: bitcoin.networks.bitcoin,
        }).address!
      : bitcoin.payments.p2wpkh({
          pubkey: child.publicKey,
          network: bitcoin.networks.bitcoin,
        }).address!;
  });
}

describe('BitcoinLib address derivation', () => {
  it('derives the same payment and ordinals addresses as the full-path derivation', async () => {
    const lib = await BitcoinLib.init({ mnemonic: MNEMONIC });

    expect([...lib.getAddresses(BIP122_MAINNET_CAIP2).keys()]).toEqual(
      expectedAddresses(false),
    );
    expect([
      ...lib.getAddresses(BIP122_MAINNET_CAIP2, ['ordinal']).keys(),
    ]).toEqual(expectedAddresses(true));
    // BIP84 test vector for this mnemonic (first receiving address).
    expect(lib.getAddress(BIP122_MAINNET_CAIP2)).toBe(
      'bc1qcr8te4kr609gcawutmrza0j4xv80jy8z306fyu',
    );
  });
});
