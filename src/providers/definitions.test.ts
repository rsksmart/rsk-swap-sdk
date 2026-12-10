import { describe, test, expect } from '@jest/globals'
import { networks } from 'bitcoinjs-lib'
import { PROVIDER_DEFINITIONS } from './definitions'
import { ProviderClientResolver } from './resolver'
import { PROVIDER_ROUTERS } from '../constants/routers'

const PROVIDER_IDS = PROVIDER_DEFINITIONS.map(definition => definition.id)

describe('PROVIDER_DEFINITIONS', () => {
  test('have unique ids', () => {
    expect(new Set(PROVIDER_IDS).size).toBe(PROVIDER_IDS.length)
  })

  test.each(PROVIDER_IDS)('%s declares at least one Bitcoin network', (id) => {
    const definition = PROVIDER_DEFINITIONS.find(candidate => candidate.id === id)
    expect(definition?.bitcoinNetworks.length).toBeGreaterThan(0)
  })

  test.each(['LIFI', 'SYMBIOSIS'])('%s declares only mainnet, the network of the routers listed for it', (id) => {
    expect(Object.keys(PROVIDER_ROUTERS)).toContain(id)
    const definition = PROVIDER_DEFINITIONS.find(candidate => candidate.id === id)
    expect(definition?.bitcoinNetworks).toEqual(['mainnet'])
  })

  test('register every bundled provider on mainnet', () => {
    const resolver = ProviderClientResolver.forNetwork(PROVIDER_DEFINITIONS, 'mainnet', networks.bitcoin)
    for (const id of PROVIDER_IDS) {
      expect(() => resolver.get(id)).not.toThrow()
    }
  })

  test.each([
    ['testnet', networks.testnet],
    ['regtest', networks.regtest]
  ] as const)('register no bundled provider on %s', (networkName, network) => {
    const resolver = ProviderClientResolver.forNetwork(PROVIDER_DEFINITIONS, networkName, network)
    for (const id of PROVIDER_IDS) {
      expect(() => resolver.get(id)).toThrow(`${id} does not support Bitcoin ${networkName}`)
    }
  })
})
