import { changellyProvider } from './changelly/changelly'
import { symbiosisProvider } from './symbiosis/symbiosis'
import { lifiProvider } from './lifi/lifi'
import { type ProviderDefinition } from './types'

export const PROVIDER_DEFINITIONS: readonly ProviderDefinition[] = [
  changellyProvider,
  symbiosisProvider,
  lifiProvider
]
