import { BITCOIN_NETWORKS, type BitcoinNetworkName } from '../constants/environment'
import { Routes } from '../api'
import { RskSwapError } from '../error/error'

/** Receives the warnings the SDK raises. `console` satisfies it. */
export interface SdkLogger {
  warn: (message: string) => void
}

const READ_TIMEOUT_MS = 10_000

type Report =
  | { kind: 'reported', network: BitcoinNetworkName }
  | { kind: 'not-reported' }
  | { kind: 'failed', reason: string }

const isBitcoinNetworkName = (value: unknown): value is BitcoinNetworkName =>
  typeof value === 'string' && (BITCOIN_NETWORKS as readonly string[]).includes(value)

/**
 * Checks, once per SDK instance, that the API serves the Bitcoin network the SDK was built for. The SDK never
 * adopts the API's network: it only compares and stops. A successful check, an API without the endpoint and a
 * mismatch are kept for the life of the instance; a failed read is not, so the next call tries again.
 */
export class ApiNetworkCheck {
  private pending: Promise<void> | undefined

  constructor (
    private readonly api: string,
    private readonly sdkNetwork: BitcoinNetworkName,
    private readonly logger: SdkLogger,
    private readonly skip: boolean
  ) {}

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
      const response = await fetch(new URL(this.api + Routes.getConfig).toString(), { signal: controller.signal })
      if (response.status === 404 || response.status === 405) return { kind: 'not-reported' }
      if (!response.ok) return { kind: 'failed', reason: `the API answered ${response.status}` }
      const body: unknown = await response.json()
      const network = typeof body === 'object' && body !== null ? (body as { bitcoinNetwork?: unknown }).bitcoinNetwork : undefined
      return isBitcoinNetworkName(network)
        ? { kind: 'reported', network }
        : { kind: 'failed', reason: 'the answer has no known bitcoinNetwork' }
    } catch (e) {
      const reason = e instanceof Error && e.name === 'AbortError' ? 'the request timed out' : e instanceof Error ? e.message : 'unknown error'
      return { kind: 'failed', reason }
    } finally {
      clearTimeout(timer)
    }
  }
}
