import { deepFreeze } from '@rsksmart/bridges-core-sdk'

export const BITCOIN_NETWORKS = deepFreeze(['mainnet', 'testnet', 'regtest'] as const)

/** Bitcoin network that BIP21 payment addresses are validated against. */
export type BitcoinNetworkName = (typeof BITCOIN_NETWORKS)[number]

/** Configuration for a network environment the SDK can target. */
export interface RskSwapEnvironment {
  /** Base URL of the RSK Swap API for this environment. */
  api: string
  /** Bitcoin network that BIP21 payment addresses are validated against. */
  bitcoinNetwork: BitcoinNetworkName
}

export const RskSwapEnvironments = deepFreeze({
  Local: {
    api: 'http://localhost:8080/api',
    bitcoinNetwork: 'mainnet'
  },
  StagingMainnet: {
    api: 'https://rskswap.staging-mainnet.flyover.rif.technology/api',
    bitcoinNetwork: 'mainnet'
  },
  StagingTestnet: {
    api: 'https://rskswap.staging-testnet.flyover.rif.technology/api',
    bitcoinNetwork: 'testnet'
  },
  Testnet: {
    api: 'https://rskswap.testnet.flyover.rif.technology/api',
    bitcoinNetwork: 'testnet'
  },
  Mainnet: {
    api: 'https://rskswap.mainnet.flyover.rif.technology/api',
    bitcoinNetwork: 'mainnet'
  }
} as const satisfies Record<string, RskSwapEnvironment>)

/** Available environment for the RskSwapSDK */
export type RskSwapEnvironmentName = keyof typeof RskSwapEnvironments

export const RSK_SWAP_ENVIRONMENT_NAMES = deepFreeze(
  Object.keys(RskSwapEnvironments) as RskSwapEnvironmentName[]
)

export function isRskSwapEnvironmentName (value: unknown): value is RskSwapEnvironmentName {
  return typeof value === 'string' &&
    Object.prototype.hasOwnProperty.call(RskSwapEnvironments, value)
}
