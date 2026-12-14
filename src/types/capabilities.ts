export interface BenchmarkTask {
  readonly kind: 'direct-importers'
  /** Full workspace manifest name, including scope. */
  readonly packageName: string
}

export type Support =
  | { status: 'supported' }
  | { status: 'partial'; reason: string }
  | { status: 'unsupported'; reason: string }

export type Capabilities = Readonly<Record<BenchmarkTask['kind'], Support>>
