import { type Network } from 'bitcoinjs-lib'
import { type BitcoinNetworkName } from '../constants/environment'
import { RskSwapError } from '../error/error'
import { type ProviderDefinition, type SwapProviderClient } from './types'

export class ProviderClientResolver {
  private readonly clients: Map<string, SwapProviderClient>
  private readonly unavailable: Map<string, BitcoinNetworkName>

  constructor () {
    this.clients = new Map()
    this.unavailable = new Map()
  }

  /** Builds a resolver with only the providers that declare the given Bitcoin network. The rest are remembered, so asking for one fails with an error that names it. */
  static forNetwork (
    definitions: readonly ProviderDefinition[],
    bitcoinNetworkName: BitcoinNetworkName,
    bitcoinNetwork: Network
  ): ProviderClientResolver {
    const resolver = new ProviderClientResolver()
    for (const definition of definitions) {
      if (definition.bitcoinNetworks.includes(bitcoinNetworkName)) {
        resolver.register(definition.id, definition.create(bitcoinNetwork))
      } else {
        resolver.unavailable.set(definition.id, bitcoinNetworkName)
      }
    }
    return resolver
  }

  register (providerId: string, client: SwapProviderClient): ProviderClientResolver {
    this.clients.set(providerId, client)
    return this
  }

  get (providerId: string): SwapProviderClient {
    const client = this.clients.get(providerId)
    if (client) {
      return client
    }
    const unavailableOn = this.unavailable.get(providerId)
    if (unavailableOn) {
      throw RskSwapError.unsupportedProvider(providerId, unavailableOn)
    }
    throw new Error(`Provider ${providerId} not supported`)
  }
}
