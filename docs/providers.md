# Swap providers

The SDK aggregates several third-party swap providers behind a single contract, [`SwapProviderClient`](../src/providers/types.ts), so `RskSwapSDK` can create and pay for a swap the same way regardless of which provider fulfills it.

## The contract

```ts
interface SwapProviderClient {
  createContext: (creationArgs: CreateSwapArgs) => ProviderContext
  validateAddress: (swap: Swap) => Promise<boolean>
  generateAction: (swap: CreateSwapResult) => Promise<SwapAction>
}
```

| Method | Required? | Purpose |
|---|---|---|
| `createContext` | always | Builds the local [`ProviderContext`](../src/providers/types.ts) (public + secret halves) for a swap before it's created. |
| `validateAddress` | always | Confirms the payment address the server returned for the swap can be trusted. |
| `generateAction` | always | Builds the [`SwapAction`](../src/providers/types.ts) the SDK consumer must perform to pay for the swap. |

## Bundled implementations

| Provider | Class | Notes |
|---|---|---|
| Changelly | [`ChangellyClient`](../src/providers/changelly/changelly.ts) | Pays by a BIP21 deposit address (Bitcoin origin) or a native/ERC20 EVM transaction. |
| Symbiosis | [`SymbiosisClient`](../src/providers/symbiosis/symbiosis.ts) | Attaches an ERC20 approval step via `executePreSteps` when the swap context calls for one. |
| LI.FI | [`LiFiClient`](../src/providers/lifi/lifi.ts) | Attaches an ERC20 approval step via `executePreSteps` for `'ERC20-PAYMENT'` actions. |

## Adding a new provider

1. Implement [`SwapProviderClient`](../src/providers/types.ts) in a new `src/providers/<name>/` directory.
2. Export a [`ProviderDefinition`](../src/providers/types.ts) next to the client, with the provider's `id`, the Bitcoin networks it supports in `bitcoinNetworks`, and a `create` function that builds the client from the SDK's Bitcoin network.
3. Add the definition to [`PROVIDER_DEFINITIONS`](../src/providers/definitions.ts).

The SDK registers a provider's client only when its Bitcoin network is one of the networks the definition declares. On any other network, asking for that provider fails with an `RskSwapError` (code `RskSwap-SDK-009`) that names the provider and the network. All the bundled providers support mainnet only today.

There is currently no public API for an SDK consumer to register their own provider at runtime — adding one means adding a client class and its definition to the SDK.
