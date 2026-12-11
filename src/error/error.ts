import { BridgeError, type ErrorDetails } from '@rsksmart/bridges-core-sdk'
import { type Swap } from '../index'
import { RSK_SWAP_ERROR_CODES, type RskSwapErrorCode } from './codes'
import { type SwapWithAction, type SwapAction } from '../providers/types'
import { sanitizeSwap } from '../utils/sanitization'

export class RskSwapError extends BridgeError {
  private readonly _code: string

  constructor (args: ErrorDetails & { code: string }) {
    super(args)
    this._code = args.code
  }

  get code (): string {
    return this._code
  }

  static withCause (errorCode: RskSwapErrorCode, swap?: Swap | SwapWithAction): RskSwapError {
    return new RskSwapError({
      timestamp: Date.now(),
      recoverable: true,
      message: errorCode.description,
      code: errorCode.code,
      details: { swap: swap ? sanitizeSwap(swap) : undefined }
    })
  }

  static untrustedAddress (swap: Swap): RskSwapError {
    const sanitizedSwap = sanitizeSwap(swap)
    return new RskSwapError({
      timestamp: Date.now(),
      recoverable: true,
      message: RSK_SWAP_ERROR_CODES.UNTRUSTED_ADDRESS.description,
      code: RSK_SWAP_ERROR_CODES.UNTRUSTED_ADDRESS.code,
      details: {
        cause: `Address returned by the server (${swap.paymentAddress}) does not meet the requirements for the client to consider it as valid`,
        swap: sanitizedSwap
      }
    })
  }

  static invalidApiResponse (request: unknown, response: unknown): RskSwapError {
    return new RskSwapError({
      timestamp: Date.now(),
      recoverable: true,
      message: RSK_SWAP_ERROR_CODES.MANIPULATED_API_RESPONSE.description,
      code: RSK_SWAP_ERROR_CODES.MANIPULATED_API_RESPONSE.code,
      details: { request, response }
    })
  }

  static unsupportedToken (network: string, token: string): RskSwapError {
    return new RskSwapError({
      timestamp: Date.now(),
      recoverable: true,
      message: RSK_SWAP_ERROR_CODES.UNSUPPORTED_TOKEN.description,
      code: RSK_SWAP_ERROR_CODES.UNSUPPORTED_TOKEN.code,
      details: { cause: `Token ${token} is not supported on ${network}`, network, token }
    })
  }

  static unsupportedAction (action: SwapAction): RskSwapError {
    return new RskSwapError({
      timestamp: Date.now(),
      recoverable: true,
      message: RSK_SWAP_ERROR_CODES.UNSUPPORTED_ACTION.description,
      code: RSK_SWAP_ERROR_CODES.UNSUPPORTED_ACTION.code,
      details: { action }
    })
  }

  static invalidEnvironment (cause: string, details: Record<string, unknown>): RskSwapError {
    return new RskSwapError({
      timestamp: Date.now(),
      recoverable: false,
      message: `${RSK_SWAP_ERROR_CODES.INVALID_ENVIRONMENT.description}: ${cause}`,
      code: RSK_SWAP_ERROR_CODES.INVALID_ENVIRONMENT.code,
      details: { cause, ...details }
    })
  }

  static unsupportedProvider (providerId: string, bitcoinNetwork: string): RskSwapError {
    return new RskSwapError({
      timestamp: Date.now(),
      recoverable: false,
      message: `${RSK_SWAP_ERROR_CODES.UNSUPPORTED_PROVIDER.description}: ${providerId} does not support Bitcoin ${bitcoinNetwork}`,
      code: RSK_SWAP_ERROR_CODES.UNSUPPORTED_PROVIDER.code,
      details: { provider: providerId, bitcoinNetwork }
    })
  }

  static apiNetworkMismatch (apiNetwork: string, sdkNetwork: string): RskSwapError {
    return new RskSwapError({
      timestamp: Date.now(),
      recoverable: false,
      message: `${RSK_SWAP_ERROR_CODES.API_NETWORK_MISMATCH.description}: the API serves ${apiNetwork} and the SDK is set to ${sdkNetwork}`,
      code: RSK_SWAP_ERROR_CODES.API_NETWORK_MISMATCH.code,
      details: { apiNetwork, sdkNetwork }
    })
  }
}
