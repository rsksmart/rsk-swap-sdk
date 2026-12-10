import { deepFreeze } from '@rsksmart/bridges-core-sdk'
import { RskSwapError } from '../error/error'
import {
  BITCOIN_NETWORKS,
  isRskSwapEnvironmentName,
  RSK_SWAP_ENVIRONMENT_NAMES,
  RskSwapEnvironments,
  type RskSwapEnvironment,
  type RskSwapEnvironmentName
} from './environment'

const LOOPBACK_HOSTS = ['localhost', '127.0.0.1']

// A value that may carry credentials (user:pass@host) or a token (in a query string or a fragment) is not
// repeated in an error or in its details. The full-width and small forms of '@' count as '@'.
const shown = (value: string): string => {
  const end = value.search(/[?#]/)
  const base = end === -1 ? value : value.slice(0, end)
  return /[@\uFF20\uFE6B]/.test(base) ? '[hidden]' : base
}

const withoutTrailingSlashes = (value: string): string => {
  let end = value.length
  while (end > 0 && value.charAt(end - 1) === '/') end--
  return value.slice(0, end)
}

export function resolveEnvironment (
  environment: RskSwapEnvironmentName | RskSwapEnvironment
): RskSwapEnvironment {
  if (typeof environment === 'string') {
    if (!isRskSwapEnvironmentName(environment)) {
      throw RskSwapError.invalidEnvironment(
        `unknown environment '${shown(environment)}', accepted names: ${RSK_SWAP_ENVIRONMENT_NAMES.join(', ')}`,
        { value: shown(environment), accepted: RSK_SWAP_ENVIRONMENT_NAMES }
      )
    }
    return RskSwapEnvironments[environment]
  }
  if (typeof environment !== 'object' || environment === null) {
    throw RskSwapError.invalidEnvironment(
      'expected an environment name or an { api, bitcoinNetwork } object',
      { value: environment }
    )
  }
  return resolveCustomEnvironment(environment)
}

function resolveCustomEnvironment ({ api, bitcoinNetwork }: RskSwapEnvironment): RskSwapEnvironment {
  if (!BITCOIN_NETWORKS.includes(bitcoinNetwork)) {
    const network = typeof bitcoinNetwork === 'string' ? shown(bitcoinNetwork) : `<${typeof bitcoinNetwork}>`
    throw RskSwapError.invalidEnvironment(
      `unknown bitcoinNetwork '${network}', accepted values: ${BITCOIN_NETWORKS.join(', ')}`,
      { field: 'bitcoinNetwork', value: network, accepted: BITCOIN_NETWORKS }
    )
  }
  if (typeof api !== 'string') {
    throw RskSwapError.invalidEnvironment(`api must be a string, received ${typeof api}`, { field: 'api', received: typeof api })
  }
  let url: URL
  try {
    url = new URL(api)
  } catch {
    throw RskSwapError.invalidEnvironment(`api '${shown(api)}' is not a valid URL`, { field: 'api', value: shown(api) })
  }
  if (url.username || url.password) {
    // The message names the api without its credentials, so they never reach a log
    const safeApi = `${url.protocol}//${url.host}${url.pathname}`
    throw RskSwapError.invalidEnvironment(`api '${safeApi}' must not include credentials`, { field: 'api', value: safeApi })
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    throw RskSwapError.invalidEnvironment(`api '${shown(api)}' must use http or https`, { field: 'api', value: shown(api) })
  }
  if (api.includes('?') || api.includes('#')) {
    throw RskSwapError.invalidEnvironment(`api '${shown(api)}' must not have a query string or a fragment`, { field: 'api', value: shown(api) })
  }
  if (url.protocol === 'http:' && !LOOPBACK_HOSTS.includes(url.hostname)) {
    throw RskSwapError.invalidEnvironment(
      `api '${shown(api)}' uses http, which is only allowed for localhost and 127.0.0.1`,
      { field: 'api', value: shown(api) }
    )
  }
  // Every request appends its route to the api, so it is stored in parsed form, without trailing slashes
  return deepFreeze({ api: withoutTrailingSlashes(url.href), bitcoinNetwork })
}
