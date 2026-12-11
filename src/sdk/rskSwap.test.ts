import { describe, expect, test, beforeEach, afterEach, jest } from '@jest/globals'

import * as getProvidersMod from './getProviders'
import * as getProviderMod from './getProvider'
import * as estimateSwapMod from './estimateSwap'
import * as createSwapMod from './createSwap'
import * as getSwapMod from './getSwap'
import * as executeSwapMod from './executeSwap'
import * as getLimitsMod from './getLimits'
import * as listTokensMod from './listTokens'

import { RskSwapSDK } from './rskSwap'
import { type CreateSwapRQ as CreateSwapArgs } from '../api'
import { type BlockchainConnection } from '@rsksmart/bridges-core-sdk'
import { type SwapAction } from '../providers/types'
import { ProviderClientResolver } from '../providers/resolver'
import { ChangellyClient } from '../providers/changelly/changelly'
import { networks } from 'bitcoinjs-lib'
import { RskSwapEnvironments, type RskSwapEnvironment, type RskSwapEnvironmentName } from '../constants/environment'
import { RskSwapError } from '../error/error'
import { RSK_SWAP_ERROR_CODES } from '../error/codes'

jest.mock('./getProviders')
jest.mock('./getProvider')
jest.mock('./estimateSwap')
jest.mock('./createSwap')
jest.mock('./getSwap')
jest.mock('./executeSwap')
jest.mock('./getLimits')
jest.mock('./listTokens')

jest.mock('../providers/changelly/changelly', () => {
  const ChangellyClient = jest.fn().mockImplementation(() => {
    return {
      createContext: jest.fn(),
      validateAddress: jest.fn(),
      generateAction: jest.fn()
    }
  })
  return {
    ChangellyClient,
    changellyProvider: {
      id: 'CHANGELLY',
      bitcoinNetworks: ['mainnet'],
      create: (bitcoinNetwork: unknown) => new (ChangellyClient as any)(bitcoinNetwork)
    }
  }
})

describe('RskSwapSDK class should', () => {
  const apiUrl = 'http://localhost:8080/api'
  let sdk: RskSwapSDK
  let connectionMock: BlockchainConnection
  let fetchMock: jest.SpiedFunction<typeof fetch>
  const httpClientMatcher = expect.objectContaining({
    get: expect.any(Function),
    post: expect.any(Function),
    getCaptchaToken: expect.any(Function)
  })
  const serveNetwork = (bitcoinNetwork: string, status = 200): void => {
    fetchMock.mockImplementation(async () => new Response(JSON.stringify({ bitcoinNetwork }), { status }))
  }

  beforeEach(() => {
    fetchMock = jest.spyOn(globalThis, 'fetch')
    serveNetwork('mainnet')
    // eslint-disable-next-line @typescript-eslint/consistent-type-assertions
    connectionMock = jest.mocked({
      getChainHeight: async () => Promise.resolve(1)
    } as BlockchainConnection)
    sdk = new RskSwapSDK('Local', connectionMock)
  })
  afterEach(() => {
    fetchMock.mockRestore()
  })
  test('initialize properly', async () => {
    jest.clearAllMocks()
    sdk = new RskSwapSDK('Local', connectionMock)
    expect(sdk).toBeDefined()
    expect(ChangellyClient).toHaveBeenCalledTimes(1)
  })
  test.each([
    ['Mainnet', 'bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq', 'tb1qw508d6qejxtdg4y5r3zarvary0c5xw7kxpjzsx'],
    ['StagingMainnet', 'bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq', 'tb1qw508d6qejxtdg4y5r3zarvary0c5xw7kxpjzsx'],
    ['Local', 'bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq', 'tb1qw508d6qejxtdg4y5r3zarvary0c5xw7kxpjzsx'],
    ['StagingTestnet', 'tb1qw508d6qejxtdg4y5r3zarvary0c5xw7kxpjzsx', 'bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq'],
    ['Testnet', 'tb1qw508d6qejxtdg4y5r3zarvary0c5xw7kxpjzsx', 'bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq']
  ] as Array<[RskSwapEnvironmentName, string, string]>)('use the %s Bitcoin network for BIP21', async (envName, validAddress, otherNetworkAddress) => {
    jest.clearAllMocks()
    serveNetwork(RskSwapEnvironments[envName].bitcoinNetwork)
    sdk = new RskSwapSDK(envName, connectionMock)
    await expect(sdk.getQrCode({ type: 'BIP-21', data: { address: validAddress } })).resolves.toMatch(/^data:image\/png;base64,/)
    await expect(sdk.getQrCode({ type: 'BIP-21', data: { address: otherNetworkAddress } })).rejects.toThrow(`Invalid Bitcoin address: ${otherNetworkAddress}`)
  })
  test.each(['Unexpected', 'Development'])('throw an error on unexpected environment name %s', async (envName) => {
    // @ts-expect-error the name is not assignable to parameter of type RskSwapEnvironmentName
    expect(() => new RskSwapSDK(envName, connectionMock)).toThrow(
      `Invalid environment: unknown environment '${envName}', accepted names: Local, StagingMainnet, StagingTestnet, Testnet, Mainnet`
    )
  })
  test.each(['Mainnet', 'StagingMainnet', 'Local'] as RskSwapEnvironmentName[])('register every provider on %s', async (envName) => {
    jest.clearAllMocks()
    sdk = new RskSwapSDK(envName, connectionMock)
    const resolver: ProviderClientResolver = (sdk as any).providerClientResolver
    expect(ChangellyClient).toHaveBeenCalledWith(networks.bitcoin)
    for (const providerId of ['CHANGELLY', 'SYMBIOSIS', 'LIFI']) {
      expect(() => resolver.get(providerId)).not.toThrow()
    }
    expect((resolver.get('SYMBIOSIS') as any).bitcoinNetwork).toBe(networks.bitcoin)
  })
  test.each([
    ['Testnet', 'testnet'],
    ['StagingTestnet', 'testnet'],
    [{ api: apiUrl, bitcoinNetwork: 'regtest' }, 'regtest']
  ] as Array<[RskSwapEnvironmentName | RskSwapEnvironment, string]>)('register no provider on %j and name the provider and the network when one is requested', async (environment, networkName) => {
    jest.clearAllMocks()
    sdk = new RskSwapSDK(environment, connectionMock)
    const resolver: ProviderClientResolver = (sdk as any).providerClientResolver
    expect(ChangellyClient).not.toHaveBeenCalled()
    for (const providerId of ['CHANGELLY', 'SYMBIOSIS', 'LIFI']) {
      const get = (): unknown => resolver.get(providerId)
      expect(get).toThrow(RskSwapError)
      expect(get).toThrow(`${RSK_SWAP_ERROR_CODES.UNSUPPORTED_PROVIDER.description}: ${providerId} does not support Bitcoin ${networkName}`)
    }
    expect(() => resolver.get('FOO')).toThrow('Provider FOO not supported')
  })
  test('invoke estimateSwap properly', async () => {
    const mockResult: any = { value: 1 }
    jest.spyOn(estimateSwapMod, 'estimateSwap').mockResolvedValueOnce(mockResult)
    const args: estimateSwapMod.SwapEstimationArgs = {
      fromToken: 'ETH',
      toToken: 'BTC',
      fromAmount: BigInt(1),
      fromChainId: '1',
      toChainId: 'BTC'
    }
    const result = await sdk.estimateSwap(args)
    expect(result).toEqual(mockResult)
    expect(estimateSwapMod.estimateSwap).toHaveBeenCalledTimes(1)
    expect(estimateSwapMod.estimateSwap).toHaveBeenCalledWith(apiUrl, httpClientMatcher, args)
  })
  test('invoke createNewSwap properly', async () => {
    const mockResult: any = { value: 2 }
    jest.spyOn(createSwapMod, 'createSwap').mockResolvedValueOnce(mockResult)
    const args: CreateSwapArgs = {
      providerId: 'PROVIDER1',
      address: '0x123456789',
      fromToken: 'ETH',
      toToken: 'BTC',
      fromAmount: BigInt(1),
      refundAddress: '0x123456789',
      fromNetwork: '1',
      toNetwork: 'BTC',
      context: {}
    }
    const result = await sdk.createNewSwap(args)
    expect(result).toEqual(mockResult)
    expect(createSwapMod.createSwap).toHaveBeenCalledTimes(1)
    expect(createSwapMod.createSwap).toHaveBeenCalledWith(apiUrl, httpClientMatcher, expect.any(ProviderClientResolver), args)
  })
  describe('check the Bitcoin network of the API', () => {
    const swapArgs: CreateSwapArgs = {
      providerId: 'PROVIDER1',
      address: '0x123456789',
      fromToken: 'ETH',
      toToken: 'BTC',
      fromAmount: BigInt(1),
      refundAddress: '0x123456789',
      fromNetwork: '1',
      toNetwork: 'BTC',
      context: {}
    }
    const bip21 = { type: 'BIP-21', data: { address: 'bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq' } } as const
    const eip681 = { type: 'EIP-681', data: { address: '0x52908400098527886E0F7030069857D2E4169EE7' } } as const

    test('not create the swap when the API serves another Bitcoin network', async () => {
      serveNetwork('testnet')
      await expect(sdk.createNewSwap(swapArgs)).rejects.toMatchObject({
        code: 'RskSwap-SDK-010',
        details: { apiNetwork: 'testnet', sdkNetwork: 'mainnet' }
      })
      expect(createSwapMod.createSwap).not.toHaveBeenCalled()
    })
    test('read the network from the API of the environment before the first swap and only once', async () => {
      jest.spyOn(createSwapMod, 'createSwap').mockResolvedValue({} as any)
      await sdk.createNewSwap(swapArgs)
      await sdk.createNewSwap(swapArgs)
      expect(fetchMock).toHaveBeenCalledTimes(1)
      expect(fetchMock).toHaveBeenCalledWith(`${apiUrl}/config`, expect.anything())
    })
    test('stop a BIP-21 QR code when the API serves another Bitcoin network', async () => {
      serveNetwork('testnet')
      await expect(sdk.getQrCode(bip21)).rejects.toMatchObject({ code: 'RskSwap-SDK-010' })
    })
    test('not read the network of the API for an EIP-681 QR code', async () => {
      serveNetwork('testnet')
      await expect(sdk.getQrCode(eip681)).resolves.toMatch(/^data:image\/png;base64,/)
      expect(fetchMock).not.toHaveBeenCalled()
    })
    test('let the integrator check at startup with verifyApiNetwork', async () => {
      await expect(sdk.verifyApiNetwork()).resolves.toBeUndefined()
      serveNetwork('regtest')
      sdk = new RskSwapSDK('Local', connectionMock)
      await expect(sdk.verifyApiNetwork()).rejects.toMatchObject({
        code: 'RskSwap-SDK-010',
        details: { apiNetwork: 'regtest', sdkNetwork: 'mainnet' }
      })
    })
    test('skip the check when skipApiNetworkCheck is set', async () => {
      serveNetwork('testnet')
      jest.spyOn(createSwapMod, 'createSwap').mockResolvedValueOnce({} as any)
      sdk = new RskSwapSDK('Local', connectionMock, { skipApiNetworkCheck: true })
      await expect(sdk.createNewSwap(swapArgs)).resolves.toBeDefined()
      await expect(sdk.verifyApiNetwork()).resolves.toBeUndefined()
      expect(fetchMock).not.toHaveBeenCalled()
    })
    test('send its warnings to the logger option', async () => {
      serveNetwork('mainnet', 404)
      const logger = { warn: jest.fn<(message: string) => void>() }
      sdk = new RskSwapSDK('Local', connectionMock, { logger })
      await sdk.verifyApiNetwork()
      expect(logger.warn).toHaveBeenCalledTimes(1)
      expect(logger.warn).toHaveBeenCalledWith(expect.stringContaining('/config'))
    })
    test('send its warnings to the console when there is no logger option', async () => {
      serveNetwork('mainnet', 404)
      const consoleWarn = jest.spyOn(console, 'warn').mockImplementation(() => undefined)
      await sdk.verifyApiNetwork()
      expect(consoleWarn).toHaveBeenCalledTimes(1)
      consoleWarn.mockRestore()
    })
  })
  test('invoke getSwapStatus properly', async () => {
    const mockResult: any = { value: 3 }
    jest.spyOn(getSwapMod, 'getSwap').mockResolvedValueOnce(mockResult)
    const id = { providerId: 'P1', id: '123' }
    const result = await sdk.getSwapStatus(id)
    expect(result).toEqual(mockResult)
    expect(getSwapMod.getSwap).toHaveBeenCalledTimes(1)
    expect(getSwapMod.getSwap).toHaveBeenCalledWith(apiUrl, httpClientMatcher, id)
  })
  test('invoke getProviders properly', async () => {
    const mockResult: any = { value: 4 }
    jest.spyOn(getProvidersMod, 'getProviders').mockResolvedValueOnce(mockResult)
    const result = await sdk.getProviders()
    expect(result).toEqual(mockResult)
    expect(getProvidersMod.getProviders).toHaveBeenCalledTimes(1)
    expect(getProvidersMod.getProviders).toHaveBeenCalledWith(apiUrl, httpClientMatcher)
  })
  test('invoke getProvider properly', async () => {
    const mockResult: any = { value: 5 }
    jest.spyOn(getProviderMod, 'getProvider').mockResolvedValueOnce(mockResult)
    const id = 'PROVIDER1'
    const result = await sdk.getProvider(id)
    expect(result).toEqual(mockResult)
    expect(getProviderMod.getProvider).toHaveBeenCalledTimes(1)
    expect(getProviderMod.getProvider).toHaveBeenCalledWith(apiUrl, httpClientMatcher, id)
  })

  test('invoke executeSwap properly', async () => {
    const hash = 'a tx hash'
    jest.spyOn(executeSwapMod, 'executeSwap').mockResolvedValueOnce(hash)
    const action: SwapAction = {
      type: 'ERC20-PAYMENT',
      data: {
        to: '0x123456789',
        data: '0x123456789',
        value: '0x123456789'
      }
    }
    const result = await sdk.executeSwap(action)
    expect(result).toEqual(hash)
    expect(executeSwapMod.executeSwap).toHaveBeenCalledTimes(1)
    expect(executeSwapMod.executeSwap).toHaveBeenCalledWith(connectionMock, action)
  })

  test('invoke getSwapLimits properly', async () => {
    const mockResult: any = { value: 6 }
    jest.spyOn(getLimitsMod, 'getSwapLimits').mockResolvedValueOnce(mockResult)
    const args: getLimitsMod.SwapLimitsArgs = {
      fromToken: 'ETH',
      toToken: 'BTC',
      fromChainId: '1',
      toChainId: 'BTC'
    }
    const result = await sdk.getSwapLimits(args)
    expect(result).toEqual(mockResult)
    expect(getLimitsMod.getSwapLimits).toHaveBeenCalledTimes(1)
    expect(getLimitsMod.getSwapLimits).toHaveBeenCalledWith(apiUrl, httpClientMatcher, args)
  })
  test('invoke listTokens properly', async () => {
    const mockResult: any = { value: 7 }
    jest.spyOn(listTokensMod, 'listTokens').mockResolvedValueOnce(mockResult)
    const result = await sdk.listTokens()
    expect(result).toEqual(mockResult)
    expect(listTokensMod.listTokens).toHaveBeenCalledTimes(1)
    expect(listTokensMod.listTokens).toHaveBeenCalledWith(apiUrl, httpClientMatcher)
  })

  test('change connection correctly', () => {
    // eslint-disable-next-line @typescript-eslint/consistent-type-assertions
    const otherConnection = jest.mocked({} as BlockchainConnection)

    sdk.changeConnection(otherConnection)
    expect((sdk as any).connection).toBe(otherConnection)
    expect((sdk as any).connection).not.toBe(connectionMock)
  })
})
