import { describe, test, expect, jest } from '@jest/globals'
import { networks } from 'bitcoinjs-lib'
import { ProviderClientResolver } from './resolver'
import { RskSwapError } from '../error/error'
import { RSK_SWAP_ERROR_CODES } from '../error/codes'
import { type ProviderDefinition, type SwapProviderClient } from './types'

// eslint-disable-next-line @typescript-eslint/consistent-type-assertions
const fakeClient = (): SwapProviderClient => ({
  createContext: jest.fn(),
  validateAddress: jest.fn(),
  generateAction: jest.fn()
} as unknown as SwapProviderClient)

describe('ProviderClientResolver', () => {
  const mainnetOnlyClient = fakeClient()
  const bothNetworksClient = fakeClient()
  const createMainnetOnly = jest.fn<ProviderDefinition['create']>().mockReturnValue(mainnetOnlyClient)
  const createBothNetworks = jest.fn<ProviderDefinition['create']>().mockReturnValue(bothNetworksClient)
  const definitions: ProviderDefinition[] = [
    { id: 'MAINNET_ONLY', bitcoinNetworks: ['mainnet'], create: createMainnetOnly },
    { id: 'BOTH', bitcoinNetworks: ['mainnet', 'testnet'], create: createBothNetworks }
  ]

  describe('forNetwork', () => {
    test('register the providers that declare the network and build them with the SDK network', () => {
      jest.clearAllMocks()
      const resolver = ProviderClientResolver.forNetwork(definitions, 'mainnet', networks.bitcoin)
      expect(resolver.get('MAINNET_ONLY')).toBe(mainnetOnlyClient)
      expect(resolver.get('BOTH')).toBe(bothNetworksClient)
      expect(createMainnetOnly).toHaveBeenCalledWith(networks.bitcoin)
      expect(createBothNetworks).toHaveBeenCalledWith(networks.bitcoin)
    })

    test('leave out the providers that do not declare the network, without building them', () => {
      jest.clearAllMocks()
      const resolver = ProviderClientResolver.forNetwork(definitions, 'testnet', networks.testnet)
      expect(resolver.get('BOTH')).toBe(bothNetworksClient)
      expect(createMainnetOnly).not.toHaveBeenCalled()
      expect(createBothNetworks).toHaveBeenCalledWith(networks.testnet)
    })

    test('throw an RskSwapError that names the provider and the network when a left out provider is requested', () => {
      const resolver = ProviderClientResolver.forNetwork(definitions, 'regtest', networks.regtest)
      const get = (): unknown => resolver.get('MAINNET_ONLY')
      expect(get).toThrow(RskSwapError)
      expect(get).toThrow(`${RSK_SWAP_ERROR_CODES.UNSUPPORTED_PROVIDER.description}: MAINNET_ONLY does not support Bitcoin regtest`)
      try {
        get()
      } catch (e) {
        expect((e as RskSwapError).code).toBe(RSK_SWAP_ERROR_CODES.UNSUPPORTED_PROVIDER.code)
        expect((e as RskSwapError).details).toEqual({ provider: 'MAINNET_ONLY', bitcoinNetwork: 'regtest' })
      }
    })
  })

  describe('get', () => {
    test('throw a plain error for a provider that is not known at all', () => {
      const resolver = ProviderClientResolver.forNetwork(definitions, 'testnet', networks.testnet)
      expect(() => resolver.get('FOO')).toThrow('Provider FOO not supported')
      expect(() => resolver.get('FOO')).not.toThrow(RskSwapError)
    })

    test('return a client added with register', () => {
      const client = fakeClient()
      const resolver = new ProviderClientResolver().register('CUSTOM', client)
      expect(resolver.get('CUSTOM')).toBe(client)
      expect(() => resolver.get('OTHER')).toThrow('Provider OTHER not supported')
    })
  })
})
