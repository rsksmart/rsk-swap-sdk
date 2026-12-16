import { describe, expect, test } from '@jest/globals'
import { BTC_DECIMALS, EVM_NATIVE_DECIMALS, TOKEN_REGISTRIES, TOKEN_REGISTRY, findToken } from './tokens'
import { BITCOIN_NETWORKS } from './environment'

describe('findToken should', () => {
  test('return the entry of a token that is in the registry', () => {
    expect(findToken(TOKEN_REGISTRY, 'BTC', 'BTC')).toEqual({ type: 'native-btc', decimals: BTC_DECIMALS })
    expect(findToken(TOKEN_REGISTRY, '30', 'RBTC')).toEqual({ type: 'native-evm', decimals: EVM_NATIVE_DECIMALS })
  })

  test.each([
    ['1', 'RIF'],
    ['BTC', 'RBTC'],
    ['9999', 'ETH'],
    ['', '']
  ])('return undefined for the network %p and the token %p, which are not in the registry', (network, symbol) => {
    expect(findToken(TOKEN_REGISTRY, network, symbol)).toBeUndefined()
  })

  test.each([
    ['BTC', 'constructor'],
    ['BTC', 'toString'],
    ['BTC', '__proto__'],
    ['__proto__', 'toString'],
    ['constructor', 'name'],
    ['30', 'hasOwnProperty']
  ])('return undefined for the inherited keys %p and %p', (network, symbol) => {
    expect(findToken(TOKEN_REGISTRY, network, symbol)).toBeUndefined()
  })
})

describe('TOKEN_REGISTRIES should', () => {
  test('have a registry for every Bitcoin network', () => {
    expect(Object.keys(TOKEN_REGISTRIES).sort()).toEqual([...BITCOIN_NETWORKS].sort())
  })

  test('expose the mainnet registry as TOKEN_REGISTRY', () => {
    expect(TOKEN_REGISTRY).toBe(TOKEN_REGISTRIES.mainnet)
  })

  test('keep the networks of the mainnet registry and add only Lightning', () => {
    expect(Object.keys(TOKEN_REGISTRIES.mainnet).sort()).toEqual(['1', '30', '56', 'BTC', 'LN'])
  })

  test('hold native tokens only on testnet, on BTC, LN and chain 31', () => {
    const testnet = TOKEN_REGISTRIES.testnet
    expect(Object.keys(testnet).sort()).toEqual(['31', 'BTC', 'LN'])
    expect(Object.keys(testnet.BTC ?? {})).toEqual(['tBTC'])
    expect(Object.keys(testnet.LN ?? {})).toEqual(['tBTC'])
    expect(Object.keys(testnet[31] ?? {})).toEqual(['tRBTC'])
    expect(findToken(testnet, '31', 'tRBTC')).toEqual({ type: 'native-evm', decimals: EVM_NATIVE_DECIMALS })
    for (const tokens of Object.values(testnet)) {
      for (const token of Object.values(tokens)) {
        expect(token.type).toMatch(/^native-/)
        expect(token.address).toBeUndefined()
      }
    }
  })

  test('be empty on regtest', () => {
    expect(Object.keys(TOKEN_REGISTRIES.regtest)).toEqual([])
  })

  test.each([
    ['mainnet', 'BTC'],
    ['testnet', 'tBTC']
  ] as const)('hold the Lightning origin of %s as %s, native BTC with 8 decimals', (network, symbol) => {
    expect(findToken(TOKEN_REGISTRIES[network], 'LN', symbol)).toEqual({ type: 'native-btc', decimals: 8 })
  })

  test('not accept a testnet symbol on mainnet or a mainnet-only token on testnet', () => {
    expect(findToken(TOKEN_REGISTRIES.mainnet, 'BTC', 'tBTC')).toBeUndefined()
    expect(findToken(TOKEN_REGISTRIES.mainnet, '31', 'tRBTC')).toBeUndefined()
    expect(findToken(TOKEN_REGISTRIES.testnet, '30', 'RBTC')).toBeUndefined()
    expect(findToken(TOKEN_REGISTRIES.testnet, 'BTC', 'BTC')).toBeUndefined()
  })

  test('be frozen, at every level', () => {
    for (const registry of Object.values(TOKEN_REGISTRIES)) {
      expect(Object.isFrozen(registry)).toBe(true)
      for (const tokens of Object.values(registry)) {
        expect(Object.isFrozen(tokens)).toBe(true)
      }
    }
  })
})
