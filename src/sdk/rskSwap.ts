import {
  type BlockchainConnection,
  type CaptchaTokenResolver,
  getHttpClient,
  type HttpClient
} from '@rsksmart/bridges-core-sdk'
import {
  type Swap,
  type SwapProvider,
  type SwapEstimation,
  type SwapLimits,
  type CoinPrice,
  type Token
} from '../api'
import { estimateSwap, type SwapEstimationArgs } from './estimateSwap'
import { createSwap, type CreateSwapArgs } from './createSwap'
import { getSwap, type SwapId } from './getSwap'
import {
  type RskSwapEnvironment,
  type RskSwapEnvironmentName
} from '../constants/environment'
import { resolveEnvironment } from '../constants/resolveEnvironment'
import { getProviders } from './getProviders'
import { getProvider } from './getProvider'
import { executeSwap } from './executeSwap'
import { getSwapLimits, type SwapLimitsArgs } from './getLimits'
import { getPrices, type GetPricesArgs } from './getPrices'
import { listTokens } from './listTokens'
import { type SwapAction, type SwapWithAction } from '../providers/types'
import { ProviderClientResolver } from '../providers/resolver'
import { getQrCode, type GetQrCodeArgs } from './getQrCode'
import { PROVIDER_DEFINITIONS } from '../providers/definitions'
import { type Network } from 'bitcoinjs-lib'
import { getBitcoinNetwork } from '../utils/chain'
import { ApiNetworkCheck, type SdkLogger } from './apiNetworkCheck'

/** Options to customize the {@link RskSwapSDK} instance. */
export interface RskSwapSDKOptions {
  /**
   * Resolver invoked to obtain a fresh reCAPTCHA token for each swap creation.
   * The SDK attaches the returned token as the `X-Captcha-Token` header. When
   * omitted, an empty token is sent; the API only verifies it when its captcha
   * feature flag is enabled.
   */
  captchaTokenResolver?: CaptchaTokenResolver
  /**
   * Receives the warnings the SDK raises, such as an API whose Bitcoin network could not be read.
   * Defaults to `console`.
   */
  logger?: SdkLogger
  /**
   * Skips the check that the API serves the same Bitcoin network as the SDK. Off by default.
   */
  skipApiNetworkCheck?: boolean
}

/** Class that represents the entrypoint to the RSK Swap SDK */
export class RskSwapSDK {
  private readonly httpClient: HttpClient
  private readonly environment: RskSwapEnvironment
  private readonly bitcoinNetwork: Network
  private connection: BlockchainConnection
  private readonly providerClientResolver: ProviderClientResolver
  private readonly apiNetworkCheck: ApiNetworkCheck

  /**
   * Create a RskSwapSDK client instance.
   *
   * @param { RskSwapEnvironmentName | RskSwapEnvironment } environment Name of the network environment to use, or an
   *   `{ api, bitcoinNetwork }` object for a setup the names do not cover, such as a local API on testnet.
   * @param { BlockchainConnection } connection Connection to the blockchain where the payments will be executed.
   * @param { RskSwapSDKOptions } options Optional SDK configuration (captcha token resolver, logger, skipApiNetworkCheck).
   * @throws {RskSwapError} INVALID_ENVIRONMENT if the name is unknown, or the object has an invalid `api` or `bitcoinNetwork`
   */
  constructor (
    environment: RskSwapEnvironmentName | RskSwapEnvironment,
    connection: BlockchainConnection,
    options?: RskSwapSDKOptions
  ) {
    this.connection = connection
    this.httpClient = getHttpClient(
      options?.captchaTokenResolver ?? (async () => Promise.resolve(''))
    )
    this.environment = resolveEnvironment(environment)
    this.bitcoinNetwork = getBitcoinNetwork(this.environment)
    this.apiNetworkCheck = new ApiNetworkCheck({
      api: this.environment.api,
      sdkNetwork: this.environment.bitcoinNetwork,
      logger: options?.logger ?? console,
      skip: options?.skipApiNetworkCheck === true
    })
    this.providerClientResolver = ProviderClientResolver.forNetwork(
      PROVIDER_DEFINITIONS,
      this.environment.bitcoinNetwork,
      this.bitcoinNetwork
    )
  }

  /**
   * Change the current network connection
   * @param { BlockchainConnection } connection the connection object
   */
  changeConnection (connection: BlockchainConnection): void {
    this.connection = connection
  }

  /**
   * Get the estimation for the given amount of each provider that supports that pair.
   *
   * @param { SwapEstimationArgs } estimationArgs The estimation arguments.
   * @returns { SwapEstimation[] } The estimation of each provider. Including fees and blocks to deliver.
   */
  async estimateSwap (
    estimationArgs: SwapEstimationArgs
  ): Promise<SwapEstimation[]> {
    return estimateSwap(this.environment.api, this.httpClient, estimationArgs)
  }

  /**
   * Create a new swap with a specific provider.
   *
   * @param { CreateSwapArgs } args The swap creation arguments.
   * @returns { SwapWithAction } The swap with the action to execute its payment
   *
   * @throws {RskSwapError} API_NETWORK_MISMATCH if the API serves another Bitcoin network than the SDK. The first call
   *   on an instance reads `GET /config` once to know it; see {@link RskSwapSDK.verifyApiNetwork}.
   */
  async createNewSwap (args: CreateSwapArgs): Promise<SwapWithAction> {
    await this.apiNetworkCheck.verify()
    return createSwap(this.environment.api, this.httpClient, this.providerClientResolver, args)
  }

  /**
   * Get the status of an existing swap.
   *
   * @param { SwapId } id The swap id. Includes the provider id and the id of the swap in the provider's system.
   * @returns { Swap } The swap information
   */
  async getSwapStatus (id: SwapId): Promise<Swap> {
    return getSwap(this.environment.api, this.httpClient, id)
  }

  /**
   * Get the list of available providers.
   *
   * @returns { SwapProvider[] } The list of the enabled providers to get swaps from.
   */
  async getProviders (): Promise<SwapProvider[]> {
    return getProviders(this.environment.api, this.httpClient)
  }

  /**
   * Get the list of supported tokens.
   *
   * @returns { Token[] } List of the supported token to perform swaps.
   */
  async listTokens (): Promise<Token[]> {
    return listTokens(this.environment.api, this.httpClient)
  }

  /**
   * Get the information of a specific provider.
   *
   * @param { string } id The provider id.
   * @returns { SwapProvider } The provider information.
   */
  async getProvider (id: string): Promise<SwapProvider> {
    return getProvider(this.environment.api, this.httpClient, id)
  }

  /**
   * Execute the payment of a swap. Depending on the action, this method will behave differently.
   * - Bitcoin payment: The method will return a BIP21 string for the user to pay.
   * - Native EVM token payment: The method will try to execute the payment transaction using the current {@link BlockchainConnection} and return the transaction hash.
   * - ERC20 token payment: The method will try to execute the payment transaction using the current {@link BlockchainConnection} and return the transaction hash. It will format the transaction data and destination accordingly.
   *
   * @param { SwapAction } action The action to execute the payment, as returned by the API.
   * @returns { string } The result of the action (BIP21 or transaction hash).
   */
  async executeSwap (action: SwapAction): Promise<string> {
    return executeSwap(this.connection, action)
  }

  /**
   * Get the limits for a swap pair. It will return the highest maximum limit and the lowest minimum limit among the limits of all the enabled providers.
   *
   * @param { SwapLimitsArgs } args The swap limits arguments.
   * @returns { SwapLimits } The swap limits
   */
  async getSwapLimits (args: SwapLimitsArgs): Promise<SwapLimits> {
    return getSwapLimits(this.environment.api, this.httpClient, args)
  }

  /**
   * Fetches the price(s) of the given currency/currencies in USD.
   * Supports multiple tokens IDs separated by commas.
   *
   * @param { GetPricesArgs } args The arguments containing the currencies.
   * @returns { CoinPrice[] } An array of coin names and their prices.
   */
  async getPrices (args: GetPricesArgs): Promise<CoinPrice[]> {
    return getPrices(this.environment.api, this.httpClient, args)
  }

  /**
   * Generates a QR code data URL for a payment request.
   *
   * Supports:
   * - `BIP-21` for Bitcoin payments.
   * - `EIP-681` for EVM native-token and ERC20 payments.
   *
   * @param { GetQrCodeArgs } args The QR-code type and payload.
   * @returns { string } A Base64 data URL representing the generated QR image.
   *
   * @throws { Error } For `BIP-21`, when the address is not a valid Bitcoin address for the SDK environment's network.
   * @throws {RskSwapError} For `BIP-21` only, API_NETWORK_MISMATCH if the API serves another Bitcoin network than the
   *   SDK. The first call on an instance reads `GET /config` once to know it; see {@link RskSwapSDK.verifyApiNetwork}.
   */
  async getQrCode (args: GetQrCodeArgs): Promise<string> {
    if (args.type === 'BIP-21') await this.apiNetworkCheck.verify()
    return getQrCode(args, this.bitcoinNetwork)
  }

  /**
   * Check that the API serves the same Bitcoin network as this SDK. It runs on its own before the first swap or
   * BIP-21 QR code; call it at startup to find out earlier.
   *
   * @throws {RskSwapError} API_NETWORK_MISMATCH if the API serves a different Bitcoin network
   */
  async verifyApiNetwork (): Promise<void> {
    await this.apiNetworkCheck.verify()
  }
}
