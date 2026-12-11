import { BITCOIN_NETWORKS, type BitcoinNetworkName } from '../constants/environment'
import { Routes } from '../api'
import { RskSwapError } from '../error/error'

/**
 * Receives the warnings the SDK raises. `console` satisfies it. `warn` must not throw: an exception would reach the
 * caller of the SDK method that raised the warning.
 */
export interface SdkLogger {
  warn: (message: string) => void
}

export interface ApiNetworkCheckOptions {
  api: string
  sdkNetwork: BitcoinNetworkName
  logger: SdkLogger
  /** When true, `verify` resolves without reading the API. */
  skip: boolean
}

const READ_TIMEOUT_MS = 10_000

type Report =
  | { kind: 'reported', network: BitcoinNetworkName }
  | { kind: 'not-reported' }
  | { kind: 'failed', reason: string }

const isBitcoinNetworkName = (value: unknown): value is BitcoinNetworkName =>
  typeof value === 'string' && (BITCOIN_NETWORKS as readonly string[]).includes(value)

const describeError = (e: unknown): string => {
  if (!(e instanceof Error)) return 'unknown error'
  return e.name === 'AbortError' ? 'the request timed out' : e.message
}

/**
 * Checks, once per SDK instance, that the API serves the Bitcoin network the SDK was built for. The SDK never
 * adopts the API's network: it only compares and stops. A successful check, an API without the endpoint and a
 * mismatch are kept for the life of the instance; a failed read is not, so the next call tries again.
 */
export class ApiNetworkCheck {
  private readonly api: string
  private readonly sdkNetwork: BitcoinNetworkName
  private readonly logger: SdkLogger
  private readonly skip: boolean
  private pending: Promise<void> | undefined

  constructor ({ api, sdkNetwork, logger, skip }: ApiNetworkCheckOptions) {
    this.api = api
    this.sdkNetwork = sdkNetwork
    this.logger = logger
    this.skip = skip
  }

  async verify (): Promise<void> {
    if (this.skip) return
    const attempt = this.pending ?? this.run()
    this.pending = attempt
    await attempt
  }

  private async run (): Promise<void> {
    const report = await this.read()
    if (report.kind === 'reported') {
      if (report.network !== this.sdkNetwork) {
        throw RskSwapError.apiNetworkMismatch(report.network, this.sdkNetwork)
      }
    } else if (report.kind === 'not-reported') {
      this.logger.warn(`RSK Swap SDK: the API has no /config endpoint, so the SDK cannot check that it serves ${this.sdkNetwork}. Continuing without the check.`)
    } else {
      // A failed read is the only outcome that is not kept: forgetting the attempt makes the next call read again.
      this.pending = undefined
      this.logger.warn(`RSK Swap SDK: could not read the Bitcoin network of the API (${report.reason}). Continuing without the check; it will be tried again on the next call.`)
    }
  }

  // This request does not go through the shared HTTP client, which drops the status of a failed response and the
  // SDK has to tell a missing endpoint (404 or 405) apart from any other failure.
  private async read (): Promise<Report> {
    const controller = new AbortController()
    const timer = setTimeout(() => { controller.abort() }, READ_TIMEOUT_MS)
    try {
      const response = await fetch(`${this.api}${Routes.getConfig}`, { signal: controller.signal })
      if (response.status === 404 || response.status === 405) return { kind: 'not-reported' }
      if (!response.ok) return { kind: 'failed', reason: `the API answered ${response.status}` }
      // Parsed apart from reading, so a SyntaxError (whose message quotes the start of the body) never reaches a warning
      const text = await response.text()
      let body: unknown
      try {
        body = JSON.parse(text)
      } catch {
        return { kind: 'failed', reason: 'the answer is not valid JSON' }
      }
      const network = typeof body === 'object' && body !== null ? (body as { bitcoinNetwork?: unknown }).bitcoinNetwork : undefined
      return isBitcoinNetworkName(network)
        ? { kind: 'reported', network }
        : { kind: 'failed', reason: 'the answer has no known bitcoinNetwork' }
    } catch (e) {
      return { kind: 'failed', reason: describeError(e) }
    } finally {
      clearTimeout(timer)
    }
  }
}
