import { type HttpClient } from '@rsksmart/bridges-core-sdk'
import { isNetworkFee, type CoinPrice, type Fee, type Swap, type SwapEstimation } from '../api'
import { estimateSwap, type SwapEstimationArgs } from './estimateSwap'
import { getPrices } from './getPrices'
import { getSwap, type SwapId } from './getSwap'

export interface UsdFee extends Fee {
  usd: number | null
}

export interface UsdFeeSummary {
  fees: UsdFee[]
  networkUsd: number | null
  serviceUsd: number | null
  totalUsd: number | null
  fullyPriced: boolean
}

export type SwapEstimationWithUsdFees = SwapEstimation & { usdFees: UsdFeeSummary }
export type SwapWithUsdFees = Swap & { usdFees: UsdFeeSummary }

const isUsd = (symbol?: string): boolean => symbol?.toUpperCase() === 'USD'
const isAddress = (symbol: string): boolean => symbol.startsWith('0x')

function resolveSymbol(symbol: string, known: string[]): string | undefined {
  if (isAddress(symbol)) return undefined
  const upper = symbol.toUpperCase()
  return known
    .filter(k => upper.endsWith(k))
    .sort((a, b) => b.length - a.length)[0]
}

const symbolCandidates = (symbol: string): string[] => isAddress(symbol)
  ? []
  : Array.from({ length: Math.max(symbol.length - 2, 1) }, (_, i) => symbol.toUpperCase().slice(i))

export function toUsdFees(fees: Fee[], prices: CoinPrice[]): UsdFeeSummary {
  const priceBySymbol = new Map(prices.map(p => [p.name.toUpperCase(), p.price]))
  const known = [...priceBySymbol.keys()]
  let networkUsd = 0
  let serviceUsd = 0
  let fullyPriced = true
  const usdFees = fees.map((fee): UsdFee => {
    let usd: number | null = null
    if (isUsd(fee.symbol)) {
      usd = Number(fee.amount)
    } else if (fee.symbol !== undefined && fee.decimals !== undefined) {
      const key = resolveSymbol(fee.symbol, known)
      if (key !== undefined) usd = Number(fee.amount) / 10 ** fee.decimals * priceBySymbol.get(key)!
    }
    if (usd === null) fullyPriced = false
    else if (isNetworkFee(fee.type)) networkUsd += usd
    else serviceUsd += usd
    return { ...fee, usd }
  })
  return fullyPriced
    ? { fees: usdFees, networkUsd, serviceUsd, totalUsd: networkUsd + serviceUsd, fullyPriced }
    : { fees: usdFees, networkUsd: null, serviceUsd: null, totalUsd: null, fullyPriced }
}

async function completePrices(apiUrl: string, client: HttpClient, fees: Fee[], given: CoinPrice[] = []): Promise<CoinPrice[]> {
  const known = given.map(p => p.name.toUpperCase())
  const missing = new Set<string>()
  for (const { symbol } of fees) {
    if (symbol === undefined || isUsd(symbol) || resolveSymbol(symbol, known) !== undefined) continue
    symbolCandidates(symbol).forEach(c => missing.add(c))
  }
  if (missing.size === 0) return given
  try {
    return [...given, ...await getPrices(apiUrl, client, { currencies: [...missing].join(',') })]
  } catch {
    return given
  }
}

export async function estimateSwapWithUsdFees(
  apiUrl: string,
  client: HttpClient,
  args: SwapEstimationArgs,
  prices?: CoinPrice[]
): Promise<SwapEstimationWithUsdFees[]> {
  const estimations = await estimateSwap(apiUrl, client, args)
  const allPrices = await completePrices(apiUrl, client, estimations.flatMap(e => e.fees), prices)
  return estimations.map(e => ({ ...e, usdFees: toUsdFees(e.fees, allPrices) }))
}

export async function getSwapWithUsdFees(
  apiUrl: string,
  client: HttpClient,
  id: SwapId,
  prices?: CoinPrice[]
): Promise<SwapWithUsdFees> {
  const swap = await getSwap(apiUrl, client, id)
  const allPrices = await completePrices(apiUrl, client, swap.usedFees, prices)
  return { ...swap, usdFees: toUsdFees(swap.usedFees, allPrices) }
}
