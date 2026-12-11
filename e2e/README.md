# e2e.com spike

Spike to evaluate [e2e](https://e2e.com) as a replacement for Maestro. It ports
one Maestro flow and runs next to `.maestro/`, not instead of it.

| e2e test | Maestro flow it ports |
| --- | --- |
| `tests/connect.e2e.ts` | `.maestro/connect_approve_sign.yaml` (+ `flows/connect_*.yaml`) |
| `tests/wallet-smoke.e2e.ts` | `.maestro/flows/connect_launch_wallet.yaml` |

Locator-only (`getByTestId` / `getByText`): no `agents` block, no model key.

## Run locally (iOS)

Needs Node 24.8+, a booted iOS simulator, and the **internal Release** builds of
the wallet (`wallets/rn_cli_wallet`) and the dApp (`dapps/appkit-wagmi`)
installed on it. A debug build loads JS from Metro, and the debug dApp links to
the internal wallet scheme, so the cross-app test needs the internal builds.

```bash
npm ci --ignore-scripts
```

```bash
E2E_IOS_DEVICE="iPhone 17 Pro" DAPP_APP_PATH=/path/to/RNAppKit.app npx e2e run --target ios
```

The single-app smoke also works against a debug wallet with Metro running:

```bash
APP_ID=com.walletconnect.web3wallet.rnsample.debug npx e2e run tests/wallet-smoke.e2e.ts --target ios
```

Results, traces (`trace.md` with the screen tree at failure), screenshots and
videos land in `.e2e/`.

## CI

`.github/workflows/ci_e2e_spike_connect.yaml` (dispatch only) builds both apps,
runs the Maestro connect suite, then runs this suite on the same simulator
`repeat` times, and writes both outcomes and the e2e duration to the job
summary.

## Env

| Variable | Default |
| --- | --- |
| `APP_ID` | `com.walletconnect.web3wallet.rnsample.internal` |
| `DAPP_APP_ID` | `com.walletconnect.web3modal.rnsample.internal` |
| `DAPP_APP_PATH` | unset: the dApp is not reinstalled, so it keeps its state |
| `E2E_IOS_DEVICE` / `E2E_ANDROID_DEVICE` | any booted simulator / emulator |
