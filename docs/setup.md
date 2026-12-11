# Setup

## Prerequisites

- **Node.js**: version pinned in [`.nvmrc`](../.nvmrc) (currently `v24.14.1`). If you use `nvm`, run `nvm use` from the project root.
- **Python 3**: required by the `prepare` npm script, which installs and configures `pre-commit` hooks on `npm i`.

## Install

```bash
npm install @rsksmart/rsk-swap-sdk
```

## Build from source

```bash
git clone git@github.com:rsksmart/rsk-swap-sdk.git
cd rsk-swap-sdk
npm i               # also runs the `prepare` script (pre-commit hooks)
npm run build:clean # removes lib/ and node_modules, reinstalls, and builds
```

`npm run build` on its own runs `tsc --noEmit` for type-checking followed by the Rollup bundle (`rollup -c --bundleConfigAsCjs`), producing `lib/cjs`, `lib/esm`, and the `lib/index.d.ts` declaration file referenced by `package.json`'s `main`/`module`/`types` fields.

## Testing

| Command | Purpose |
|---|---|
| `npm test` | Builds the SDK, then runs the Jest unit test suite (`--verbose`) |
| `npm run test:coverage` | Same, with coverage collected from `./src/**` |
| `npm run test:integration` | Runs the suite in [`integration-test/`](../integration-test), a separate npm package that installs this SDK from the local `lib` build and exercises it against a running RSK Swap API that serves the same Bitcoin network as the environment the tests use (`Local`, which is mainnet); otherwise `createNewSwap` stops with `RskSwap-SDK-010` |

## External dependencies

This SDK is a client library — it has no server or database of its own to stand up. At runtime it depends on:

- **The RSK Swap API** — the aggregator service this SDK talks to. Selected via the `environment` argument passed to the [`RskSwapSDK`](../src/sdk/rskSwap.ts) constructor (see [`api.md`](./api.md)): either one of the names below, which maps to a base URL and a Bitcoin network (see [`src/constants/environment.ts`](../src/constants/environment.ts)), or an `{ api, bitcoinNetwork }` object for any other setup, such as a local API on testnet or regtest:

  | Environment | API base URL | Bitcoin network |
  |---|---|---|
  | `Local` | `http://localhost:8080/api` | `mainnet` |
  | `StagingMainnet` | `https://rskswap.staging-mainnet.flyover.rif.technology/api` | `mainnet` |
  | `StagingTestnet` | `https://rskswap.staging-testnet.flyover.rif.technology/api` | `testnet` |
  | `Testnet` | `https://rskswap.testnet.flyover.rif.technology/api` | `testnet` |
  | `Mainnet` | `https://rskswap.mainnet.flyover.rif.technology/api` | `mainnet` |

  `Development` was removed in this version; use `StagingMainnet`.

- **A `BlockchainConnection`** (from [`@rsksmart/bridges-core-sdk`](https://github.com/rsksmart/bridges-core-sdk)) — passed into the `RskSwapSDK` constructor and used to broadcast EVM transactions during `executeSwap`. It must not be read-only.
- **Third-party swap providers** (Changelly, Symbiosis, LI.FI) — reached through the RSK Swap API. See [`providers.md`](./providers.md).
