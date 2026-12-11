# API Reference

Table of everything exported from the package's public entry point ([`src/index.ts`](../src/index.ts)). Descriptions are the first line of each symbol's TSDoc comment, kept accurate by docs-dev alongside the code — see the linked source for the full comment and signature.

## Client

| Export | Kind | Description |
|---|---|---|
| [`RskSwapSDK`](../src/sdk/rskSwap.ts) | class | Class that represents the entrypoint to the RSK Swap SDK. One instance per `(environment, connection)` pair; see [`setup.md`](./setup.md) for the available environments. |
| [`RskSwapSDKOptions`](../src/sdk/rskSwap.ts) | interface | Options to customize the `RskSwapSDK` instance: `captchaTokenResolver`, `logger` and `skipApiNetworkCheck`. |
| [`SdkLogger`](../src/sdk/apiNetworkCheck.ts) | interface | Receives the warnings the SDK raises: an object with a `warn(message)` method. `console` satisfies it. |

## Method argument types

| Export | Kind | Description |
|---|---|---|
| [`SwapEstimationArgs`](../src/sdk/estimateSwap.ts) | interface | Arguments for `RskSwapSDK.estimateSwap`. |
| [`CreateSwapArgs`](../src/sdk/createSwap.ts) | type | Arguments for `RskSwapSDK.createNewSwap`; the provider-specific `context` is generated internally and can't be passed in. |
| [`SwapId`](../src/sdk/getSwap.ts) | interface | Identifies a swap univocally for `RskSwapSDK.getSwapStatus`. |
| [`SwapLimitsArgs`](../src/sdk/getLimits.ts) | interface | Arguments for `RskSwapSDK.getSwapLimits`. |
| [`GetPricesArgs`](../src/sdk/getPrices.ts) | interface | Arguments for `RskSwapSDK.getPrices`. |
| [`GetQrCodeArgs`](../src/sdk/getQrCode.ts) | type | The QR-code type and payload for `RskSwapSDK.getQrCode` — a discriminated union over `'BIP-21'`, `'EIP-681'`. |
| [`Bip21QrCodeArgs`](../src/sdk/getQrCode.ts) | interface | Payload for a `'BIP-21'` QR code. |
| [`Eip681QrCodeArgs`](../src/sdk/getQrCode.ts) | interface | Payload for a `'EIP-681'` QR code. |

## Swap execution types

| Export | Kind | Description |
|---|---|---|
| [`SwapAction`](../src/providers/types.ts) | interface | The action an SDK consumer must perform to pay for a created swap, returned as part of `SwapWithAction` and consumed by `RskSwapSDK.executeSwap`. |
| [`SwapWithAction`](../src/providers/types.ts) | interface | A swap paired with the action required to pay for it — the return type of `RskSwapSDK.createNewSwap`. |
| [`TxData`](../src/providers/types.ts) | interface | The raw fields needed to submit an EVM transaction (native or contract call). |

## API response types

Re-exported from the generated API bindings ([`src/api/bindings/data-contracts.ts`](../src/api/bindings/data-contracts.ts), synced via `npm run api-sync`); these don't carry a symbol-level TSDoc comment, so descriptions below summarize their fields instead.

| Export | Kind | Description |
|---|---|---|
| [`SwapEstimation`](../src/api/bindings/data-contracts.ts) | interface | A provider's estimation for a swap: total amount, required confirmations, optional estimated time, and fees. |
| [`Swap`](../src/api/bindings/data-contracts.ts) | interface | Full state of a swap: provider, addresses, amounts, status, fees, and provider-specific context. |
| [`SwapProvider`](../src/api/bindings/data-contracts.ts) | interface | An available swap provider's metadata and the token pairs it supports. |
| [`SwapPair`](../src/api/bindings/data-contracts.ts) | interface | An origin/destination token pair a provider supports. |
| [`SwapLimits`](../src/api/bindings/data-contracts.ts) | interface | The minimum and maximum amount that can be swapped for a pair. |
| [`Fee`](../src/api/bindings/data-contracts.ts) | interface | A single fee charged for a swap: its `FeeType` and amount. |
| [`Token`](../src/api/bindings/data-contracts.ts) | interface | A supported token's symbol, type, decimals, and per-network addresses. |
| [`CoinPrice`](../src/api/bindings/data-contracts.ts) | interface | The USD price of a named cryptocurrency, as returned by `RskSwapSDK.getPrices`. |
| [`GetSwapArgs`](../src/api/index.ts) | type | Raw (snake_case) query shape for the swap-status endpoint. **Not** the type accepted by `RskSwapSDK.getSwapStatus` — that method takes `SwapId` instead. This export doesn't back any method on `RskSwapSDK`'s current public surface. |

## Fees

| Export | Kind | Description |
|---|---|---|
| [`FeeType`](../src/api/feeType.ts) | const + type (same name) | Both a frozen runtime object of fee-type string constants (e.g. `FeeType.FIXED_NETWORK_FEE`) and the type alias for a `Fee`'s `type` field. Re-exported as a value (not `export type`) all the way through `index.ts`, so both the runtime object and the type are usable from the package entry point. |
| [`isNetworkFee`](../src/api/feeType.ts) | function | Checks whether a fee type represents a fixed network/miner fee (miner fee, destination network fee, or gas fee). |

## Environment

| Export | Kind | Description |
|---|---|---|
| [`RskSwapEnvironmentName`](../src/constants/environment.ts) | type | Available environment for the RskSwapSDK — `'Local' \| 'StagingMainnet' \| 'StagingTestnet' \| 'Testnet' \| 'Mainnet'`. |
| [`RskSwapEnvironment`](../src/constants/environment.ts) | interface | Configuration for a network environment the SDK can target: its API base URL and the Bitcoin network (`mainnet`, `testnet` or `regtest`) that BIP21 payment addresses are validated against. |
| [`RskSwapEnvironments`](../src/constants/environment.ts) | const | The concrete `RskSwapEnvironmentName -> RskSwapEnvironment` map, frozen (see [`setup.md`](./setup.md) for the base URL table). |
| [`RSK_SWAP_ENVIRONMENT_NAMES`](../src/constants/environment.ts) | const | The list of environment names, in the order of the map. |
| [`isRskSwapEnvironmentName`](../src/constants/environment.ts) | function | Type guard that checks whether a value is one of the environment names. |
| [`BitcoinNetworkName`](../src/constants/environment.ts) | type | Bitcoin network an environment validates BIP21 payment addresses against — `'mainnet' \| 'testnet' \| 'regtest'`. |
| [`BITCOIN_NETWORKS`](../src/constants/environment.ts) | const | The list of accepted Bitcoin networks. |

The `RskSwapSDK` constructor takes either an environment name or an `{ api, bitcoinNetwork }` object, for setups the names do not cover (for example a local API on testnet or regtest). No name selects regtest. The environment is fixed once the instance is built. The constructor throws an `RskSwapError` with code `RskSwap-SDK-008` when the name is unknown, when `bitcoinNetwork` is not one of the accepted networks, or when `api` is not a string, is not a valid URL, or has credentials, a query string or a fragment; `http` is accepted only for `localhost` and `127.0.0.1`. The `api` is stored in its parsed form, without trailing slashes, because the SDK appends each route to it. In the error, a value is shown without its query string and fragment, and as `[hidden]` if what remains contains `@` or one of its full-width forms; an `api` or a `bitcoinNetwork` that is not text is shown as its type. This keeps a password or a token from reaching a log. A password written without `@`, as in `https://host:secret/api`, and the path of the `api` are shown as given.

## API network check

Before the first `createNewSwap` or BIP-21 `getQrCode` on an instance, the SDK reads the Bitcoin network the API serves from `GET /api/config` and compares it with the network of its own environment. If they differ it throws an `RskSwapError` with code `RskSwap-SDK-010`, and the swap is not created. The error names both networks, for example `API and SDK use different Bitcoin networks: the API serves testnet and the SDK is set to mainnet`. The SDK never adopts the API's network: its own decides which addresses it accepts. An EIP-681 QR code does not depend on the Bitcoin network and does not trigger the check.

`RskSwapSDK.verifyApiNetwork()` runs the same check on demand, so an integrator can call it at startup. The network is read once per instance. Besides a match, there are three outcomes:

| The API answers | The SDK | Next call |
|---|---|---|
| `404` or `405`: it has no `/config` endpoint | Warns, continues without the check | Does not read again |
| Another network | Throws `RskSwap-SDK-010` | Throws again without reading |
| Anything else: a `5xx`, a network error, a timeout (10 seconds), an answer that is not JSON, or one without a `bitcoinNetwork` of `mainnet`, `testnet` or `regtest` | Warns, continues without the check | Reads again |

The warnings go to the `logger` option, which defaults to `console`. A warning never repeats the body, the status text or the headers the API answered. `skipApiNetworkCheck: true` turns the check off.

```javascript
const sdk = new RskSwapSDK('Mainnet', connection, {
  logger: { warn: (message) => Sentry.captureMessage(message, 'warning') }
})
await sdk.verifyApiNetwork()
```

## Extension point

The swap-provider integration contract (`SwapProviderClient`) and its bundled implementations are documented separately in [`providers.md`](./providers.md) — it isn't re-exported from `index.ts` since SDK consumers select a provider by `providerId` string rather than implementing the interface themselves today, but it's the extension point new provider integrations are built against.
