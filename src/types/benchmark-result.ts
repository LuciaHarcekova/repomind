import type { Evidence } from './capabilities.ts'

export interface IndexResult {
  /** Version reported by the running tool. */
  version: string
}

export type QueryResult =
  | { status: 'ok'; packages: readonly string[]; responseBytes: number }
  | { status: 'partial'; packages: readonly string[]; responseBytes: number; reason: string }
  | { status: 'unsupported'; reason: string }

export type ObservedResult =
  | (Extract<QueryResult, { status: 'ok' }> & { evidence: 'imports' })
  | (Extract<QueryResult, { status: 'partial' }> & { evidence: Evidence })
  | Extract<QueryResult, { status: 'unsupported' }>
