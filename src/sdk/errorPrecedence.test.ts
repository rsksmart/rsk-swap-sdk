import { describe, expect, test } from '@jest/globals'
import { type BlockchainConnection } from '@rsksmart/bridges-core-sdk'
import { RskSwapSDK } from './rskSwap'
import { type CreateSwapArgs } from './createSwap'
import { RSK_SWAP_ERROR_CODES } from '../error/codes'
import { type BitcoinNetworkName } from '../constants/environment'

// No mocks: the real SDK, resolver, provider definitions and token registries, so the order of the
// checks is the one a consumer sees. Both checks fail before any request, so nothing reaches the API
describe('createNewSwap should check the provider before the origin token', () => {
  // eslint-disable-next-line @typescript-eslint/consistent-type-assertions
  const connection = { getChainHeight: async () => Promise.resolve(1) } as BlockchainConnection
  const api = 'http://127.0.0.1:9/api'

  const buildArgs = (providerId: string, fromNetwork: string, fromToken: string): CreateSwapArgs => ({
    providerId,
    address: '0x0000000000000000000000000000000000000001',
    fromToken,
    toToken: 'RBTC',
    fromAmount: BigInt(500),
    refundAddress: '0x0000000000000000000000000000000000000001',
    fromNetwork,
    toNetwork: '30'
  })

  const createSwapOn = async (bitcoinNetwork: BitcoinNetworkName, args: CreateSwapArgs): Promise<unknown> =>
    new RskSwapSDK({ api, bitcoinNetwork }, connection).createNewSwap(args)

  test.each([
    ['testnet', 'CHANGELLY', '31', 'tRBTC'],
    ['testnet', 'LIFI', 'BTC', 'tBTC']
  ] as const)('on %s throw UNSUPPORTED_PROVIDER for %s even when %s/%s is a token the SDK would take', async (network, providerId, fromNetwork, fromToken) => {
    await expect(createSwapOn(network, buildArgs(providerId, fromNetwork, fromToken)))
      .rejects.toMatchObject({ code: RSK_SWAP_ERROR_CODES.UNSUPPORTED_PROVIDER.code })
  })

  test.each([
    ['testnet', 'CHANGELLY', '30', 'RBTC'],
    ['regtest', 'SYMBIOSIS', 'BTC', 'BTC'],
    ['regtest', 'LIFI', '1', 'ETH']
  ] as const)('on %s throw UNSUPPORTED_PROVIDER, not UNSUPPORTED_TOKEN, for %s with %s/%s, which no registry of the network holds', async (network, providerId, fromNetwork, fromToken) => {
    await expect(createSwapOn(network, buildArgs(providerId, fromNetwork, fromToken)))
      .rejects.toMatchObject({ code: RSK_SWAP_ERROR_CODES.UNSUPPORTED_PROVIDER.code })
  })

  test('on mainnet, where the providers are available, throw UNSUPPORTED_TOKEN for a token of another network', async () => {
    await expect(createSwapOn('mainnet', buildArgs('CHANGELLY', '31', 'tRBTC')))
      .rejects.toMatchObject({ code: RSK_SWAP_ERROR_CODES.UNSUPPORTED_TOKEN.code })
  })
})
