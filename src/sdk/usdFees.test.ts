import { describe, expect, test, jest } from '@jest/globals'
import { type HttpClient } from '@rsksmart/bridges-core-sdk'
import { estimateSwapWithUsdFees, getSwapWithUsdFees, toUsdFees } from './usdFees'
import { type CoinPrice, type Fee, type Swap, type SwapEstimation } from '../api'
import { type SwapEstimationArgs } from './estimateSwap'

const url = 'http://localhost:8080'
const args: SwapEstimationArgs = { fromAmount: BigInt(1), toToken: 'RBTC', fromToken: 'BTC', toChainId: '30', fromChainId: 'BTC' }

const symbiosisFees: Fee[] = [
  { type: 'FIXED_MINER_FEE', amount: BigInt(1000), symbol: 'BTC', decimals: 8 },
  { type: 'FIXED_SERVICE_FEE', amount: BigInt(2000), symbol: 'symBTC', decimals: 8 },
  { type: 'FIXED_SERVICE_FEE', amount: BigInt(3_000_000), symbol: 'sUSDC', decimals: 6 },
  { type: 'FIXED_NETWORK_FEE', amount: BigInt(4_000_000), symbol: 'USDT0', decimals: 6 }
]
const prices: CoinPrice[] = [
  { name: 'BTC', price: 100_000 },
  { name: 'USDC', price: 1 },
  { name: 'USDT0', price: 1 },
  { name: 'RBTC', price: 90_000 }
]

const estimation = (fees: Fee[]): SwapEstimation => ({
  providerId: 'SYMBIOSIS',
  fromNetwork: 'BTC',
  toNetwork: '30',
  fromToken: 'BTC',
  toToken: 'RBTC',
  total: BigInt(1),
  requiredConfirmations: 1,
  fees
})

function mockClient (routes: Record<string, unknown>): HttpClient {
  const get = jest.fn(async (u: string) => {
    const route = Object.keys(routes).find(r => u.startsWith(url + r))
    if (route === undefined) throw new Error('unexpected request ' + u)
    const value = routes[route]
    if (value instanceof Error) throw value
    return value
  })
  return { get, post: jest.fn<any>(), getCaptchaToken: jest.fn<any>() } as unknown as HttpClient
}

describe('toUsdFees should', () => {
  test('convert each fee with its own decimals and price into one total', () => {
    const result = toUsdFees(symbiosisFees, prices)
    expect(result.fees.map(f => f.usd)).toEqual([1, 2, 3, 4])
    expect(result.networkUsd).toBeCloseTo(5)
    expect(result.serviceUsd).toBeCloseTo(5)
    expect(result.totalUsd).toBeCloseTo(10)
    expect(result.fullyPriced).toBe(true)
  })
  test('count USD fees at face value', () => {
    const result = toUsdFees([{ type: 'FIXED_GAS_FEE', amount: 1.5, symbol: 'USD' }], [])
    expect(result.networkUsd).toBe(1.5)
    expect(result.fullyPriced).toBe(true)
  })
  test('return null totals and mark the result not fully priced when a fee has no price', () => {
    const result = toUsdFees([
      { type: 'FIXED_SERVICE_FEE', amount: BigInt(1), symbol: 'UNKNOWN', decimals: 18 },
      { type: 'FIXED_SERVICE_FEE', amount: BigInt(1) },
      { type: 'FIXED_SERVICE_FEE', amount: BigInt(1000), symbol: 'BTC', decimals: 8 }
    ], prices)
    expect(result.fees.map(f => f.usd)).toEqual([null, null, 1])
    expect(result.networkUsd).toBeNull()
    expect(result.serviceUsd).toBeNull()
    expect(result.totalUsd).toBeNull()
    expect(result.fullyPriced).toBe(false)
  })
  test('not price a token address', () => {
    const result = toUsdFees([{ type: 'FIXED_SERVICE_FEE', amount: BigInt(1), symbol: '0xabcdef0123456789abcdef0123456789abcdcafe', decimals: 18 }], [{ name: 'CAFE', price: 1 }])
    expect(result.fees[0]!.usd).toBeNull()
    expect(result.fullyPriced).toBe(false)
  })
  test('price a wrapped token as its underlying token', () => {
    const result = toUsdFees([{ type: 'FIXED_SERVICE_FEE', amount: BigInt(100_000_000), symbol: 'sRBTC', decimals: 8 }], prices)
    expect(result.totalUsd).toBe(90_000)
  })
  test('not price a token as another token whose symbol it ends with', () => {
    const result = toUsdFees([
      { type: 'FIXED_SERVICE_FEE', amount: BigInt(1), symbol: 'RBTC', decimals: 8 },
      { type: 'FIXED_SERVICE_FEE', amount: BigInt(1), symbol: 'USDRIF', decimals: 18 }
    ], [{ name: 'BTC', price: 100_000 }, { name: 'RIF', price: 0.05 }])
    expect(result.fees.map(f => f.usd)).toEqual([null, null])
  })
})

describe('estimateSwapWithUsdFees should', () => {
  test('send no price request when the given prices cover every fee', async () => {
    const client = mockClient({ '/swaps/estimate': [estimation(symbiosisFees)] })
    const result = (await estimateSwapWithUsdFees(url, client, args, prices))[0]!
    expect(result.usdFees.totalUsd).toBeCloseTo(10)
    expect(result.fees).toEqual(symbiosisFees)
    expect(client.get).toHaveBeenCalledTimes(1)
  })
  test('request only the missing prices, once for all estimations', async () => {
    const client = mockClient({
      '/swaps/estimate': [estimation(symbiosisFees), estimation([symbiosisFees[2]!])],
      '/price-feeder': [{ name: 'USDC', price: 1 }, { name: 'USDT0', price: 1 }]
    })
    const results = await estimateSwapWithUsdFees(url, client, args, [{ name: 'BTC', price: 100_000 }])
    expect(results[0]!.usdFees.totalUsd).toBeCloseTo(10)
    expect(results[1]!.usdFees.totalUsd).toBeCloseTo(3)
    expect(client.get).toHaveBeenCalledTimes(2)
    const priceUrl = new URL((client.get as jest.Mock).mock.calls[1]![0] as string)
    expect(priceUrl.searchParams.get('currencies')?.split(',')).toEqual(['SUSDC', 'USDC', 'USDT0'])
  })
  test('fetch the exact symbol when only a shorter one is supplied', async () => {
    const client = mockClient({
      '/swaps/estimate': [estimation([
        { type: 'FIXED_SERVICE_FEE', amount: BigInt(100_000_000), symbol: 'RBTC', decimals: 8 },
        { type: 'FIXED_SERVICE_FEE', amount: BigInt(10n ** 18n), symbol: 'USDRIF', decimals: 18 }
      ])],
      '/price-feeder': [{ name: 'RBTC', price: 90_000 }, { name: 'USDRIF', price: 1 }]
    })
    const result = (await estimateSwapWithUsdFees(url, client, args, [{ name: 'BTC', price: 100_000 }, { name: 'RIF', price: 0.05 }]))[0]!
    expect(result.usdFees.totalUsd).toBe(90_001)
    expect(new URL((client.get as jest.Mock).mock.calls[1]![0] as string).searchParams.get('currencies')).toBe('RBTC,USDRIF')
  })
  test('not request prices for fees whose symbol is a token address', async () => {
    const addressFee: Fee = { type: 'FIXED_SERVICE_FEE', amount: BigInt(1), symbol: '0xabcdef0123456789abcdef0123456789abcdef01', decimals: 18 }
    const client = mockClient({ '/swaps/estimate': [estimation([addressFee])] })
    const result = (await estimateSwapWithUsdFees(url, client, args))[0]!
    expect(result.usdFees.fullyPriced).toBe(false)
    expect(client.get).toHaveBeenCalledTimes(1)
  })
  test('return the estimations unpriced when the price request fails', async () => {
    const client = mockClient({ '/swaps/estimate': [estimation(symbiosisFees)], '/price-feeder': new Error('down') })
    const result = (await estimateSwapWithUsdFees(url, client, args))[0]!
    expect(result.usdFees.totalUsd).toBeNull()
    expect(result.usdFees.fullyPriced).toBe(false)
  })
})

describe('getSwapWithUsdFees should', () => {
  test('return the swap with its used fees in USD', async () => {
    const swap = { providerId: 'SYMBIOSIS', usedFees: symbiosisFees } as unknown as Swap
    const client = mockClient({ '/swaps': swap })
    const result = await getSwapWithUsdFees(url, client, { id: '1', providerId: 'SYMBIOSIS' }, prices)
    expect(result.usedFees).toEqual(symbiosisFees)
    expect(result.usdFees.totalUsd).toBeCloseTo(10)
    expect(client.get).toHaveBeenCalledTimes(1)
  })
})
