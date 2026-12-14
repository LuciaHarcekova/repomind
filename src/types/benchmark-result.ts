export interface IndexResult {
  /** Version reported by the running tool. */
  version: string
}

export type QueryResult =
  | { status: 'ok'; packages: readonly string[]; responseBytes: number }
  | { status: 'partial'; packages: readonly string[]; responseBytes: number; reason: string }
  | { status: 'unsupported'; reason: string }
