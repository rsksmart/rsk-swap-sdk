import { deepFreeze } from '@rsksmart/bridges-core-sdk'

export interface RskSwapErrorCode {
  code: string
  description: string
}

export const RSK_SWAP_ERROR_CODES = deepFreeze({
  UNTRUSTED_ADDRESS: {
    code: 'RskSwap-SDK-001',
    description: 'Untrusted destination address'
  },
  MANIPULATED_API_RESPONSE: {
    code: 'RskSwap-SDK-003',
    description: "The result returned with the API doesn't match with the request"
  },
  UNSUPPORTED_ACTION: {
    code: 'RskSwap-SDK-005',
    description: 'Unsupported action type'
  },
  UNSUPPORTED_TOKEN: {
    code: 'RskSwap-SDK-006',
    description: 'Unsupported origin token'
  },
  INSUFFICIENT_BALANCE: {
    code: 'RskSwap-SDK-007',
    description: 'Insufficient balance to cover the swap amount'
  },
  INVALID_ENVIRONMENT: {
    code: 'RskSwap-SDK-008',
    description: 'Invalid environment'
  },
  UNSUPPORTED_PROVIDER: {
    code: 'RskSwap-SDK-009',
    description: "Provider not available on the SDK's Bitcoin network"
  },
  API_NETWORK_MISMATCH: {
    code: 'RskSwap-SDK-010',
    description: 'API and SDK use different Bitcoin networks'
  }
} as const)
