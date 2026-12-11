import { type BlockchainConnection } from '@rsksmart/bridges-core-sdk'
import { type CreateSwapResult, type Swap } from '../api'
import { type CreateSwapRS } from '../api/bindings/data-contracts'
import { type CreateSwapArgs } from '../sdk/createSwap'
import { type PinnedToken } from '../constants/tokens'
import { type BitcoinNetworkName } from '../constants/environment'
import { type Network } from 'bitcoinjs-lib'

/** The context a provider client keeps around a swap, split into what is safe to send to the server and what must stay on the client. */
export interface ProviderContext {
  /** Context sent to the server as part of the swap. Must not contain private information. */
  publicContext: object
  /** Context kept only on the client (e.g. private keys, preimages) and never sent to the server. */
  secretContext: object
}

/**
 * Contract that every swap provider integration must implement (see `src/providers/*`, e.g. `ChangellyClient`, `SymbiosisClient`, `LiFiClient`).
 * A new provider is added by implementing this interface and declaring a {@link ProviderDefinition} for it.
 */
export interface SwapProviderClient {
  /** Builds the local {@link ProviderContext} for a swap before it's created, from the arguments the SDK consumer passed in. */
  createContext: (creationArgs: CreateSwapArgs) => ProviderContext
  /** Validates that the payment address returned by the server for this swap can be trusted. */
  validateAddress: (swap: Swap) => Promise<boolean>
  /** Builds the {@link SwapAction} the SDK consumer must perform to pay for the swap, once it's been created. `fromToken` is the origin token already resolved by the SDK from its token registry. */
  generateAction: (swap: CreateSwapResult, fromToken: PinnedToken) => Promise<SwapAction>
}

/** Declares a swap provider integration: the Bitcoin networks it supports and how to build its client. The SDK registers the client only when its Bitcoin network is one of them. */
export interface ProviderDefinition {
  /** Id the API uses for the provider, e.g. `CHANGELLY`. */
  id: string
  /** Bitcoin networks the provider supports. */
  bitcoinNetworks: readonly BitcoinNetworkName[]
  /** Builds the client with the Bitcoin network the SDK was created for. */
  create: (bitcoinNetwork: Network) => SwapProviderClient
}

/** The action an SDK consumer must perform to pay for a created swap. */
export interface SwapAction {
  /** The type of action to perform */
  type: CreateSwapRS['actionType']
  /** The data to perform the action. Format depends on the action itself */
  data: TxData | string
  /** Optional steps (e.g. an ERC20 approval) that must be executed on the connected blockchain before the action itself, such as an ERC20 `approve` call. */
  executePreSteps?: (connection: BlockchainConnection) => Promise<void>
  /** EVM chain id the action's transactions must be sent on. When set, {@link RskSwapSDK.executeSwap} only sends them while connected to that chain. */
  chainId?: number
  /** Network the swap is paid from. {@link RskSwapSDK.executeSwap} only sends EVM transactions when it is an EVM network. */
  fromNetwork?: string
}

/** A swap paired with the action required to pay for it. */
export interface SwapWithAction {
  swap: Swap
  action: SwapAction
}

/** The raw fields needed to submit an EVM transaction (native or contract call). */
export interface TxData {
  to: string
  data: string
  value: string
}
