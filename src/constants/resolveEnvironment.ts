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

export function resolveEnvironment (
  environment: RskSwapEnvironmentName | RskSwapEnvironment
): RskSwapEnvironment {
  if (typeof environment === 'string') {
    if (!isRskSwapEnvironmentName(environment)) {
      throw RskSwapError.invalidEnvironment(
        `unknown environment '${environment}', accepted names: ${RSK_SWAP_ENVIRONMENT_NAMES.join(', ')}`,
        { value: environment, accepted: RSK_SWAP_ENVIRONMENT_NAMES }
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
    throw RskSwapError.invalidEnvironment(
      `unknown bitcoinNetwork '${String(bitcoinNetwork)}', accepted values: ${BITCOIN_NETWORKS.join(', ')}`,
      { field: 'bitcoinNetwork', value: bitcoinNetwork, accepted: BITCOIN_NETWORKS }
    )
  }
  if (typeof api !== 'string') {
    throw RskSwapError.invalidEnvironment(`api '${String(api)}' must be a string`, { field: 'api', value: api })
  }
  let url: URL
  try {
    url = new URL(api)
  } catch {
    throw RskSwapError.invalidEnvironment(`api '${String(api)}' is not a valid URL`, { field: 'api', value: api })
  }
  if (url.username || url.password) {
    // The message names the api without its credentials, so they never reach a log
    const safeApi = `${url.protocol}//${url.host}${url.pathname}`
    throw RskSwapError.invalidEnvironment(`api '${safeApi}' must not include credentials`, { field: 'api', value: safeApi })
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    throw RskSwapError.invalidEnvironment(`api '${api}' must use http or https`, { field: 'api', value: api })
  }
  if (api.includes('?') || api.includes('#')) {
    throw RskSwapError.invalidEnvironment(`api '${api}' must not have a query string or a fragment`, { field: 'api', value: api })
  }
  if (url.protocol === 'http:' && !LOOPBACK_HOSTS.includes(url.hostname)) {
    throw RskSwapError.invalidEnvironment(
      `api '${api}' uses http, which is only allowed for localhost and 127.0.0.1`,
      { field: 'api', value: api }
    )
  }
  // Every request appends its route to the api, so it is stored in parsed form, without trailing slashes
  return deepFreeze({ api: url.href.replace(/\/+$/, ''), bitcoinNetwork })
}
