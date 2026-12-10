import { describe, test, expect } from '@jest/globals'
import {
  BITCOIN_NETWORKS,
  isRskSwapEnvironmentName,
  RSK_SWAP_ENVIRONMENT_NAMES,
  RskSwapEnvironments,
  type RskSwapEnvironment,
  type RskSwapEnvironmentName
} from './environment'
import { resolveEnvironment } from './resolveEnvironment'
import { RskSwapError } from '../error/error'
import { RSK_SWAP_ERROR_CODES } from '../error/codes'

const ACCEPTED_NAMES = 'Local, StagingMainnet, StagingTestnet, Testnet, Mainnet'

describe('resolveEnvironment', () => {
  describe('with an environment name', () => {
    test.each([
      ['Local', 'http://localhost:8080/api', 'mainnet'],
      ['StagingMainnet', 'https://rskswap.staging-mainnet.flyover.rif.technology/api', 'mainnet'],
      ['StagingTestnet', 'https://rskswap.staging-testnet.flyover.rif.technology/api', 'testnet'],
      ['Testnet', 'https://rskswap.testnet.flyover.rif.technology/api', 'testnet'],
      ['Mainnet', 'https://rskswap.mainnet.flyover.rif.technology/api', 'mainnet']
    ] as Array<[RskSwapEnvironmentName, string, string]>)('resolve %s to its API URL and Bitcoin network', (name, api, bitcoinNetwork) => {
      expect(resolveEnvironment(name)).toEqual({ api, bitcoinNetwork })
    })

    test('not select regtest from any name', () => {
      for (const name of RSK_SWAP_ENVIRONMENT_NAMES) {
        expect(resolveEnvironment(name).bitcoinNetwork).not.toBe('regtest')
      }
    })

    test('return frozen environments', () => {
      for (const name of RSK_SWAP_ENVIRONMENT_NAMES) {
        expect(Object.isFrozen(resolveEnvironment(name))).toBe(true)
      }
    })

    test.each(['Development', 'Unexpected', 'local', ''])('throw an RskSwapError that names %p and the accepted names', (name) => {
      // @ts-expect-error the name is not assignable to RskSwapEnvironmentName
      const resolve = (): RskSwapEnvironment => resolveEnvironment(name)
      expect(resolve).toThrow(RskSwapError)
      expect(resolve).toThrow(`Invalid environment: unknown environment '${name}', accepted names: ${ACCEPTED_NAMES}`)
      try {
        resolve()
      } catch (e) {
        expect((e as RskSwapError).code).toBe(RSK_SWAP_ERROR_CODES.INVALID_ENVIRONMENT.code)
      }
    })
  })

  describe('with a custom environment', () => {
    test.each([
      ['https://api.example.com/api', 'mainnet'],
      ['http://localhost:8080/api', 'testnet'],
      ['http://127.0.0.1:8080/api', 'regtest'],
      ['https://api.example.com/api', 'regtest']
    ] as Array<[string, RskSwapEnvironment['bitcoinNetwork']]>)('accept %s on %s', (api, bitcoinNetwork) => {
      expect(resolveEnvironment({ api, bitcoinNetwork })).toEqual({ api, bitcoinNetwork })
    })

    test('reject a Bitcoin network outside the accepted ones, naming it and the accepted values', () => {
      // @ts-expect-error "signet" is not assignable to the Bitcoin network type
      const resolve = (): RskSwapEnvironment => resolveEnvironment({ api: 'http://localhost:8080/api', bitcoinNetwork: 'signet' })
      expect(resolve).toThrow(RskSwapError)
      expect(resolve).toThrow(`unknown bitcoinNetwork 'signet', accepted values: ${BITCOIN_NETWORKS.join(', ')}`)
    })

    test.each([
      ['not a url', 'is not a valid URL'],
      ['', 'is not a valid URL'],
      ['ftp://api.example.com/api', 'must use http or https'],
      ['http://api.example.com/api', 'uses http, which is only allowed for localhost and 127.0.0.1'],
      ['http://localhost.evil.com/api', 'uses http, which is only allowed for localhost and 127.0.0.1'],
      ['http://localhost:8080/api?key=value', 'must not have a query string or a fragment'],
      ['http://localhost:8080/api#section', 'must not have a query string or a fragment'],
      ['http://localhost:8080/api?', 'must not have a query string or a fragment'],
      ['http://localhost:8080/api#', 'must not have a query string or a fragment']
    ])('reject the api %p', (api, reason) => {
      const resolve = (): RskSwapEnvironment => resolveEnvironment({ api, bitcoinNetwork: 'mainnet' })
      expect(resolve).toThrow(RskSwapError)
      expect(resolve).toThrow(`api '${api}' ${reason}`)
    })

    test.each([
      [['https://api.example.com/api']],
      [new URL('https://api.example.com/api')],
      [42],
      [null],
      [undefined]
    ])('reject the non-string api %p with the documented error', (api) => {
      // @ts-expect-error the api is not a string
      const resolve = (): RskSwapEnvironment => resolveEnvironment({ api, bitcoinNetwork: 'mainnet' })
      expect(resolve).toThrow(RskSwapError)
      expect(resolve).toThrow(`api '${String(api)}' must be a string`)
    })

    test.each([
      ['https://user:secret@api.example.com/api', 'https://api.example.com/api'],
      ['https://secret@api.example.com/api', 'https://api.example.com/api'],
      ['https://:secret@api.example.com:8443/api', 'https://api.example.com:8443/api'],
      ['http://user:secret@api.example.com/api', 'http://api.example.com/api']
    ])('reject the api %p for its credentials, without repeating them', (api, shown) => {
      const resolve = (): RskSwapEnvironment => resolveEnvironment({ api, bitcoinNetwork: 'mainnet' })
      expect(resolve).toThrow(RskSwapError)
      expect(resolve).toThrow(`api '${shown}' must not include credentials`)
      try {
        resolve()
      } catch (e) {
        expect((e as RskSwapError).message).not.toContain('secret')
        expect(JSON.stringify((e as RskSwapError).details)).not.toContain('secret')
      }
    })

    test.each([null, 42, undefined])('reject %p as the environment', (value) => {
      // @ts-expect-error the value is neither a name nor an environment object
      expect(() => resolveEnvironment(value)).toThrow('expected an environment name or an { api, bitcoinNetwork } object')
    })

    test.each([
      ['http://localhost:8080/api/', 'http://localhost:8080/api'],
      ['https://api.example.com/api///', 'https://api.example.com/api'],
      ['http://localhost:8080/', 'http://localhost:8080'],
      ['https://api.example.com/api/ ', 'https://api.example.com/api'],
      ['https://api.example.com ', 'https://api.example.com'],
      ['HTTPS://API.EXAMPLE.COM/api/', 'https://api.example.com/api']
    ])('store the api %p as %s', (api, expected) => {
      expect(resolveEnvironment({ api, bitcoinNetwork: 'mainnet' }).api).toBe(expected)
    })

    test('return a frozen copy that later changes to the given object do not affect', () => {
      const custom: RskSwapEnvironment = { api: 'http://localhost:8080/api', bitcoinNetwork: 'testnet' }
      const resolved = resolveEnvironment(custom)
      expect(resolved).not.toBe(custom)
      expect(Object.isFrozen(resolved)).toBe(true)
      ;(custom as { api: string }).api = 'https://changed.example.com/api'
      expect(resolved.api).toBe('http://localhost:8080/api')
    })
  })

  describe('environment names', () => {
    test('freeze the exported lists, so they cannot be changed at runtime', () => {
      expect(Object.isFrozen(RSK_SWAP_ENVIRONMENT_NAMES)).toBe(true)
      expect(Object.isFrozen(BITCOIN_NETWORKS)).toBe(true)
    })

    test('list exactly the environments of the map', () => {
      expect([...RSK_SWAP_ENVIRONMENT_NAMES]).toEqual(['Local', 'StagingMainnet', 'StagingTestnet', 'Testnet', 'Mainnet'])
      expect([...RSK_SWAP_ENVIRONMENT_NAMES]).toEqual(Object.keys(RskSwapEnvironments))
    })

    test.each(['Local', 'StagingMainnet', 'StagingTestnet', 'Testnet', 'Mainnet'])('accept %s as a name', (name) => {
      expect(isRskSwapEnvironmentName(name)).toBe(true)
    })

    test.each(['Development', 'constructor', '__proto__', 'toString', 'hasOwnProperty', '', 'local'])('reject %p as a name', (value) => {
      expect(isRskSwapEnvironmentName(value)).toBe(false)
    })

    test.each([undefined, null, 1, {}, ['Local']])('reject the non-string %p', (value) => {
      expect(isRskSwapEnvironmentName(value)).toBe(false)
    })
  })
})
