# E2E Tests with Maestro (Web)

This directory contains end-to-end tests using [Maestro](https://maestro.mobile.dev/).
They run against the **web build** of the POS app (`react-native-web`) driven by
Maestro's Chromium web driver — no Android/iOS build or emulator required.

**CI** (`.github/workflows/ci_e2e_tests_pos_web.yaml`) runs on pull requests
that touch `dapps/pos-app/**`: it waits for Vercel's `pos-demo` preview of the
PR head commit and runs the flows against the branch alias (no build in CI; a
manual `workflow_dispatch` against an explicit URL is also available). This
matters because the payment flows need the app's `/api/*` serverless functions
(the payment proxy in `dapps/pos-app/api/`), which only exist on a Vercel
deployment — a static `serve -s dist` build does **not** serve them.

- Non-payment flows (`invalid-amount`, `keypad`) work against any static server
  (`serve -s dist`).
- Payment flows (`payment-flow`, `payment-cancel`) require the `/api` proxy →
  run against `vercel dev` or a Vercel preview URL.
- Fresh installs start with Test Mode off, so the payment flows hit the real
  gateway after `launchApp: clearState: true`.

## Prerequisites

1. Install Maestro CLI:

   ```bash
   curl -Ls "https://get.maestro.mobile.dev" | bash
   ```

   You also need Google Chrome / Chromium installed.

2. Build and serve the web app (from `dapps/pos-app`):

   ```bash
   npm run web:build
   # canvaskit.wasm is emitted at dist/ root, but the bundle requests it from the
   # JS dir — place a copy there so a plain static server can find it:
   mkdir -p dist/_expo/static/js/web
   cp dist/canvaskit.wasm dist/_expo/static/js/web/canvaskit.wasm
   npx serve -s dist -l 8081
   ```

   To run the **payment** flows locally you need the `/api` proxy too — use
   `npx vercel dev --listen 8081` instead of `serve` (serves the static build
   _and_ the serverless functions; requires Vercel login + the pay-API env).

3. Provide merchant credentials **at test time**. Flows that need a merchant
   run `common/configure-merchant.yaml`, which types the credentials into the
   Settings screen (setting a throwaway PIN `1234`) right after
   `launchApp: clearState: true`. Pass them with `--env`:
   - `POS_E2E_MERCHANT_ID` — the test merchant's ID
   - `POS_E2E_CUSTOMER_API_KEY` — that merchant's customer API key

   The flow fails immediately with a clear message if either is missing.
   `invalid-amount`/`keypad` accept any non-empty values (they never call the
   gateway); `payment-flow`/`payment-cancel` need **valid** credentials +
   network to mint a real gateway QR.

   In CI they come from the `WPAY_MERCHANT_ID_SINGLE_NOKYC` and
   `WPAY_CUSTOMER_KEY_SINGLE_NOKYC` repository secrets — the single no-KYC test
   merchant (production gateway) shared with the WalletKit Maestro E2E. The job
   fails up front if they are not set. Do **not** set `EXPO_PUBLIC_DEFAULT_MERCHANT_ID` /
   `EXPO_PUBLIC_DEFAULT_CUSTOMER_API_KEY` on the Vercel preview for the tests —
   `EXPO_PUBLIC_*` values are inlined into the public JS bundle.

## Running Tests

The flow headers are parametrized as `url: ${APP_URL}`; pass the served URL via
`--env`:

```bash
export POS_E2E_MERCHANT_ID=…        # test merchant
export POS_E2E_CUSTOMER_API_KEY=…   # its customer API key
CREDS=(--env POS_E2E_MERCHANT_ID="$POS_E2E_MERCHANT_ID" --env POS_E2E_CUSTOMER_API_KEY="$POS_E2E_CUSTOMER_API_KEY")

# A single flow
maestro test --env APP_URL=http://localhost:8081 "${CREDS[@]}" e2e/keypad.yaml

# Filter by tag (payment | amount | settings)
maestro test --include-tags amount --env APP_URL=http://localhost:8081 "${CREDS[@]}" e2e/
```

Maestro reuses one browser (and its `localStorage`) across flows within a
single `maestro test <dir>` call, so CI runs each flow in its own process.
The credentials must never become public (this repo and its CI artifacts are
public). Maestro's debug output (`commands.json`, `maestro.log`) contains the
typed values and failure screenshots can show the Merchant ID, so CI uploads
only the junit reports and a scrubbed console log, then deletes any uploaded
file that still contains a credential and fails the job. Never upload
screenshots or debug output from these flows, and scrub local output before
sharing it.

Add `--headless` to run without a visible browser window (as CI does under xvfb).

## Test Files

| File                  | Tags       | Description                                                                                                                |
| --------------------- | ---------- | -------------------------------------------------------------------------------------------------------------------------- |
| `payment-flow.yaml`   | `payment`  | Start payment → enter $0.01 → charge → wait for QR → tap QR copies the payment link. Needs valid merchant creds + network. |
| `payment-cancel.yaml` | `payment`  | Same prelude as `payment-flow`, then cancel returns to a fresh amount screen (and cancels the payment at the gateway).     |
| `invalid-amount.yaml` | `amount`   | Charge button stays "Enter amount"/disabled at empty/`0`; enables once a non-zero amount is entered.                       |
| `keypad.yaml`         | `amount`   | Keypad decimal handling (single decimal, max 2 fractional digits) and backspace.                                           |
| `settings-theme.yaml` | `settings` | Opens the Theme bottom sheet, selects Dark, and verifies the updated setting.                                              |

Shared steps live in `common/*.yaml` (run via `runFlow`): `configure-merchant`
(credentials from `--env` → Settings) and `create-payment-qr` (the `$0.01`→QR
prelude).
Flows there are **not** picked up as standalone tests — neither by CI's
`e2e/*.yaml` glob nor by `maestro test e2e/`.

## Adding New Tests

1. Create a new `.yaml` file in this directory.
2. Start with the web header:
   ```yaml
   url: ${APP_URL}
   name: <description>
   tags:
     - <tag>
   ---
   - launchApp:
       clearState: true
   ```
3. Prefer `testID`-based selectors (`id: "..."`) over visible text.

### Web element-matching notes

- `react-native-web` renders `testID` as `data-testid`; Maestro matches it via `id:`.
- Maestro treats `id:`/`text:` selectors as **regex**. Avoid `.` / `$` / `(` `)` in
  raw selectors — the decimal key therefore has the id `key-decimal` (not `key-.`),
  and amount assertions escape the symbol, e.g. `text: "Charge \\$0.01"` and
  `text: "Euro \\(€\\)"`.
- Keypad ids: `key-0`…`key-9`, `key-decimal`, `key-erase`.
- `startRecording`/`stopRecording` are not supported on web — don't use them.

## Notes

- Amount and payment flows require merchant credentials via `--env` (see Prerequisites).
- Payment simulation (wallet connect + pay + success screen) is not yet
  implemented (pending backend support).
